import type { GameCtx, GroundItem, ZoneId } from '../types';
import { CFG } from '../game/config';
import { angleDelta, clamp, lerp, hyp } from '../game/math';
import type { WorldMap } from '../world/map';
import type { Agent } from './chaser-agent';
import { ChaserNav, type NavStyle } from './chaser-nav';

const HIST = 64;
const TOP = CFG.scooter.topSpeed;
const tmp = { x: 0, z: 0 };

/** What the chasers know about the player, always a little late, plus the routes they share. */
export class Sense {
  private hx = new Float32Array(HIST); private hz = new Float32Array(HIST);
  private hvx = new Float32Array(HIST); private hvz = new Float32Array(HIST);
  private head = 0;
  /** the player as remembered by the last look() */
  x = 0; z = 0; vx = 0; vz = 0;
  /** the player's current top speed without nitro: what fairness is measured against */
  top: number = TOP;
  /** the player is under the railway */
  roofed = false;
  readonly fields: Record<NavStyle, ChaserNav>;
  /** route to whoever the bone landed on */
  readonly preyNav: ChaserNav;

  constructor(map: WorldMap) {
    this.fields = { open: new ChaserNav(map, 'open'), road: new ChaserNav(map, 'road'), lanes: new ChaserNav(map, 'lanes'), dust: new ChaserNav(map, 'dust') };
    this.preyNav = new ChaserNav(map, 'open');
  }

  reset(ctx: GameCtx): void {
    const p = ctx.player;
    this.hx.fill(p.x); this.hz.fill(p.z); this.hvx.fill(p.vx); this.hvz.fill(p.vz); this.head = 0;
  }

  record(ctx: GameCtx): void {
    const p = ctx.player, i = (this.head = (this.head + 1) % HIST);
    this.hx[i] = p.x; this.hz[i] = p.z; this.hvx[i] = p.vx; this.hvz[i] = p.vz;
    const s = ctx.map.surface(p.x, p.z);
    this.top = TOP * (s === 'sand' ? CFG.scooter.sandDrag : 1);
    this.roofed = ctx.map.charAt(p.x, p.z) === 'u';
  }

  look(delay: number): void {
    const i = (this.head - Math.min(HIST - 1, Math.round(delay * CFG.sim.hz)) + HIST) % HIST;
    this.x = this.hx[i]; this.z = this.hz[i]; this.vx = this.hvx[i]; this.vz = this.hvz[i];
  }

  /** Shared route to the player in the chaser's own taste. */
  route(a: Agent): ChaserNav {
    const st: NavStyle = a.kind === 'dogs' || a.kind === 'rival' ? 'open' : a.tactic === 'cut_through_market' ? 'lanes' : a.tactic === 'take_shortcut' ? 'dust' : 'road';
    return this.fields[st];
  }
}

/** 0.94 of the player's top speed up close (1.04 late in a shift), level at 20 m, 1.12 past 45 m. No help after a mistake. */
export function fairTop(a: Agent, s: Sense, d: number, late = 0): number {
  if (a.dazed > 0) return s.top * 0.94;
  const near = 0.94 + 0.1 * late;
  return s.top * (d < 8 ? near : d < 20 ? lerp(near, Math.max(1, near), (d - 8) / 12) : lerp(1, 1.12, clamp((d - 20) / 25, 0, 1)));
}

/** Aims the body at a goal: straight when the way is clear, otherwise along the route. */
export function steerTo(ctx: GameCtx, a: Agent, gx: number, gz: number, field: ChaserNav | null): void {
  const dx = gx - a.x, dz = gz - a.z, len = hyp(dx, dz) || 1, w = a.r + 0.5;
  const ox = (-dz / len) * w, oz = (dx / len) * w, m = ctx.map;
  if (len < 4 || (m.sees(a.x + ox, a.z + oz, gx + ox, gz + oz) && m.sees(a.x - ox, a.z - oz, gx - ox, gz - oz))) { a.tx = gx; a.tz = gz; return; }
  if (field && field.next(a.x, a.z, tmp, 4)) { a.tx = tmp.x; a.tz = tmp.z; } else { a.tx = gx; a.tz = gz; }
}

/** Steers at a goal that is not the player, on the chaser's own route. */
export function travel(ctx: GameCtx, a: Agent, gx: number, gz: number): void {
  a.nav?.aim(gx, gz);
  steerTo(ctx, a, gx, gz, a.nav);
}

/** Lifts off when a wall is close ahead. The uncle's charge never asks. */
export function mindWalls(ctx: GameCtx, a: Agent): void {
  if (a.phase === 'ram' || a.phase === 'over') return;
  const f = a.speed; if (f < 9) return;
  const look = f * (a.kind === 'uncle' ? 0.4 : 0.5) + a.r;
  if (!ctx.map.drivable(a.x + (a.vx / f) * look, a.z + (a.vz / f) * look)) a.want = Math.min(a.want, a.kind === 'dogs' ? 10 : 8.5);
}

/** A half-competent swerve around traffic. Late and small on purpose: sometimes the bus wins. */
export function dodge(ctx: GameCtx, a: Agent): void {
  const f = a.speed; if (f < 7 || a.phase === 'ram' || a.phase === 'over') return;
  const ux = a.vx / f, uz = a.vz / f, look = f * 0.85 + 3;
  let best = look, swerve = 0;
  const { vehicles } = ctx;
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i], dx = v.x - a.x, dz = v.z - a.z, along = dx * ux + dz * uz;
    if (along < 0 || along > best + v.halfLen) continue;
    const lat = -dx * uz + dz * ux, w = a.r + v.r + v.halfLen * Math.abs(Math.sin(v.h) * -uz + Math.cos(v.h) * ux) + 0.45;
    if (Math.abs(lat) > w || v.vx * ux + v.vz * uz > f - 1.5) continue;
    best = along; swerve = (lat > 0 ? -1 : 1) * (w - Math.abs(lat) + 0.9);
  }
  if (!swerve) return;
  const x = a.x + ux * 7 - uz * swerve * 1.5, z = a.z + uz * 7 + ux * swerve * 1.5;
  if (ctx.map.drivable(x, z)) { a.tx = x; a.tz = z; }
}

/** 0 for the first half minute, 1 from a minute and a half on: a long shift gets steadily less forgiving. */
export function overtime(ctx: GameCtx): number { return ctx.run.mode === 'free' ? 0 : clamp((ctx.run.time - 32) / 40, 0, 1); }

/** Speed that settles into the 14 to 20 m ring while others are pressing. */
function standOff(ctx: GameCtx, d: number, top: number): number {
  const ps = ctx.player.speed;
  return d < 14 ? Math.min(top, ps * 0.6) : d < 20 ? Math.min(top, ps * 0.6 + (d - 14) * 0.07 * ps + 1) : top;
}

export function copThink(ctx: GameCtx, a: Agent, s: Sense, d: number): void {
  const p = ctx.player, top = fairTop(a, s, d, overtime(ctx));
  s.look(a.spec.delay);
  // Aim 0.6 s ahead, then pull alongside. The helper works the other side, wider.
  const lead = Math.min(0.6, d / 22) + a.spec.delay * 0.5;
  const px = s.x + s.vx * lead, pz = s.z + s.vz * lead;
  const ps = hyp(s.vx, s.vz), ux = ps > 1 ? s.vx / ps : Math.sin(p.h), uz = ps > 1 ? s.vz / ps : Math.cos(p.h);
  if (a.slot === 0 || d > 12) { const cross = (a.x - s.x) * -uz + (a.z - s.z) * ux; if (Math.abs(cross) > 1) a.side = cross > 0 ? 1 : -1; }
  const off = a.slot === 1 && d > 6 ? 6 : 1.7;
  let gx = px - uz * off * a.side, gz = pz + ux * off * a.side;
  if (!ctx.map.drivable(gx, gz)) { gx = s.x; gz = s.z; }
  steerTo(ctx, a, gx, gz, s.route(a));
  if (!a.pressing) a.want = standOff(ctx, d, top);
  else a.want = d < 7 ? Math.min(top, p.speed + Math.max(0, d - 1.7) * 2.2) : top;
  if (d < 2.4 && p.speed < 2) a.want = 0;
}

export function uncleThink(ctx: GameCtx, a: Agent, s: Sense, d: number, dt: number): void {
  const p = ctx.player;
  s.look(a.spec.delay);
  a.phaseT -= dt; a.cool -= dt;
  const top = fairTop(a, s, d, overtime(ctx)), facing = Math.abs(angleDelta(a.h, Math.atan2(p.x - a.x, p.z - a.z)));
  switch (a.phase) {
    case 'flash': // half a second of lights and horn: the player's cue to turn
      steerTo(ctx, a, s.x + s.vx * 0.3, s.z + s.vz * 0.3, s.route(a));
      a.want = Math.max(9, p.speed * 0.85);
      if (a.phaseT <= 0) {
        const t = clamp(d / 26, 0.2, 0.7);
        a.lockX = s.x + s.vx * t; a.lockZ = s.z + s.vz * t;
        // Aim past the player so he drives through the spot, not up to it.
        const ax = a.lockX - a.x, az = a.lockZ - a.z, l = hyp(ax, az) || 1;
        a.lockX += (ax / l) * 14; a.lockZ += (az / l) * 14;
        a.setPhase('ram', 0.7 + clamp((d - 14) / 26, 0, 0.35));
      }
      return;
    case 'ram':
      a.tx = a.lockX; a.tz = a.lockZ; a.want = 26 + 2 * overtime(ctx);
      if (a.phaseT <= 0) a.setPhase('over', 0.7);
      return;
    case 'over': // too much car, not enough brakes
      a.tx = a.x + Math.sin(a.h) * 10; a.tz = a.z + Math.cos(a.h) * 10; a.want = 11;
      if (a.phaseT <= 0) { a.setPhase('none', 0); a.cool = lerp(2.4, 0.8, overtime(ctx)); a.dazed = lerp(2, 0.8, overtime(ctx)); }
      return;
    case 'pass': { // brake_check: get in front, then stand on the brakes
      const ux = Math.sin(p.h), uz = Math.cos(p.h), along = (a.x - p.x) * ux + (a.z - p.z) * uz;
      let gx = s.x + ux * 17 - uz * 3.6 * a.side, gz = s.z + uz * 17 + ux * 3.6 * a.side;
      if (!ctx.map.drivable(gx, gz)) { gx = s.x + ux * 14; gz = s.z + uz * 14; }
      steerTo(ctx, a, gx, gz, s.route(a));
      a.want = Math.min(25, p.speed + 7);
      if (along > 9 && along < 24) { a.lockX = p.x + ux * 60; a.lockZ = p.z + uz * 60; a.setPhase('slam', 1.5); }
      else if (a.phaseT <= 0) { a.setPhase('none', 0); a.cool = 2; }
      return;
    }
    case 'slam':
      a.tx = a.lockX; a.tz = a.lockZ; a.want = a.phaseT > 1.1 ? p.speed : 0;
      if (a.phaseT <= 0) { a.setPhase('none', 0); a.cool = 3.5; }
      return;
  }
  steerTo(ctx, a, s.x + s.vx * 0.25, s.z + s.vz * 0.25, s.route(a));
  a.want = a.pressing ? top : standOff(ctx, d, top);
  if (!a.pressing || a.cool > 0 || !a.seen || ctx.run.phase !== 'playing') return;
  if (a.tactic === 'brake_check' && d < 20 && p.speed > 9 && facing < 1.2) { a.side = ctx.rng.chance(0.5) ? 1 : -1; a.setPhase('pass', 3.2); }
  else if (d > 9 && d < 32 && facing < 0.55) a.setPhase('flash', 0.5);
}

export function rivalThink(ctx: GameCtx, a: Agent, s: Sense, d: number): void {
  const p = ctx.player, o = ctx.run.order;
  s.look(a.spec.delay);
  const top = fairTop(a, s, d);
  if (a.phase === 'flee' || a.phase === 'leave') {
    const hd = hyp(a.homeX - a.x, a.homeZ - a.z);
    if (hd < 12) {
      // Keep running: whichever doorstep is far from the player and not behind him.
      let best = -1e9;
      for (const q of ctx.map.drops) {
        const v = hyp(q.x - p.x, q.z - p.z) - 0.5 * hyp(q.x - a.x, q.z - a.z);
        if (v > best && hyp(q.x - a.x, q.z - a.z) > 30) { best = v; a.homeX = q.x; a.homeZ = q.z; }
      }
    }
    travel(ctx, a, a.homeX, a.homeZ);
    a.want = a.phase === 'leave' ? s.top : s.top * (d < 14 ? 0.83 : 0.74);
    return;
  }
  if (!o || o.phase !== 'toDrop' || o.stolenBy !== null) {
    // Nothing to steal yet: hang about at a cheeky distance.
    steerTo(ctx, a, s.x, s.z, s.route(a)); a.want = standOff(ctx, d, top); return;
  }
  const dx = o.drop.x, dz = o.drop.z, dd = hyp(a.x - dx, a.z - dz), pd = hyp(p.x - dx, p.z - dz);
  const speed = a.tactic === 'faster_steal' && d > 6 ? top * 1.08 : top;
  // The snatch itself: he picks the spot where your paths cross, and commits to it.
  const lunge = (range: number) => d < range && a.seen;
  const snatch = () => {
    const t = meetIn(s.x - a.x, s.z - a.z, s.vx, s.vz, Math.max(14, a.speed), 1.4);
    // Past your elbow, not into your headlight: an arm's length to whichever side he is on.
    const ps = hyp(s.vx, s.vz) || 1, ux = s.vx / ps, uz = s.vz / ps, off = d > 3 ? ((a.x - s.x) * -uz + (a.z - s.z) * ux > 0 ? 1.7 : -1.7) : 0;
    let gx = s.x + s.vx * t - uz * off, gz = s.z + s.vz * t + ux * off;
    if (!ctx.map.drivable(gx, gz)) { gx = s.x; gz = s.z; }
    steerTo(ctx, a, gx, gz, s.route(a)); a.want = Math.max(speed, s.top * 1.1);
  };
  if (a.tactic === 'shadow_you') {
    if (pd < 70 || d > 24) { attack(ctx, a, s, d); a.want = speed; }
    else { steerTo(ctx, a, s.x, s.z, s.route(a)); a.want = d < 9 ? p.speed * 0.85 : Math.min(speed, p.speed + (d - 9)); }
    return;
  }
  if (a.tactic === 'block_drop') {
    if (lunge(9)) { snatch(); return; }
    travel(ctx, a, dx, dz); a.want = dd < 2.5 ? 0 : Math.min(s.top * 1.1, 2 + dd * 1.6);
    return;
  }
  // A fleet comes looking for you. One rider waits at the door.
  if (lunge(a.slot > 1 ? 55 : pd < 80 ? 48 : 20)) { snatch(); return; }
  // Ride to the drop and wait there, nose towards the customer you are about to disappoint.
  travel(ctx, a, dx, dz);
  a.want = dd < 15 ? 0 : Math.min(s.top * 1.08, 3 + dd);
}

function attack(ctx: GameCtx, a: Agent, s: Sense, d: number): void {
  const lead = Math.min(0.7, d / 26) + a.spec.delay * 0.5;
  let gx = s.x + s.vx * lead, gz = s.z + s.vz * lead;
  if (!ctx.map.drivable(gx, gz)) { gx = s.x; gz = s.z; }
  steerTo(ctx, a, gx, gz, s.route(a));
}

/** Seconds until a runner of speed v can meet a mover, capped. This is how a dog cuts a corner. */
export function meetIn(dx: number, dz: number, vx: number, vz: number, v: number, max: number): number {
  const a = vx * vx + vz * vz - v * v, b = 2 * (dx * vx + dz * vz), c = dx * dx + dz * dz;
  if (Math.abs(a) < 1e-3) return b < 0 ? Math.min(max, -c / b) : max;
  const q = b * b - 4 * a * c;
  if (q < 0) return max;
  const r = Math.sqrt(q), t1 = (-b - r) / (2 * a), t2 = (-b + r) / (2 * a), lo = Math.min(t1, t2), hi = Math.max(t1, t2), t = lo > 0 ? lo : hi;
  return t > 0 ? Math.min(max, t) : max;
}

/** Shared pack numbers, refreshed at 30 Hz. */
export interface PackMind { cx: number; cz: number; vx: number; vz: number; awake: number }

export function dogThink(ctx: GameCtx, a: Agent, s: Sense, d: number, dt: number, pack: PackMind, mates: readonly Agent[], prey: Agent | null): void {
  const p = ctx.player;
  s.look(a.spec.delay + (a.id % 5) * 0.025);
  let gx: number, gz: number, gvx = s.vx, gvz = s.vz, gd = d;
  if (prey) { gx = prey.x; gz = prey.z; gvx = prey.vx; gvz = prey.vz; gd = hyp(gx - a.x, gz - a.z); }
  else { gx = s.x; gz = s.z; }
  const lead = meetIn(gx - a.x, gz - a.z, gvx, gvz, Math.max(13, a.speed), a.tactic === 'ambush_lane' && a.slot % 2 ? 2 : 1.3);
  const ps = hyp(gvx, gvz) || 1, ux = gvx / ps, uz = gvz / ps;
  const ring = (a.slot % 2 ? 1 : -1) * (a.tactic === 'split_flank' ? clamp(gd * 0.55, 1.2, 10) : clamp(gd * 0.16, 0.5, 2.6));
  let ax = gx + gvx * lead - uz * ring, az = gz + gvz * lead + ux * ring;
  if (!ctx.map.drivable(ax, az)) { ax = gx; az = gz; }
  if (prey) { s.preyNav.aim(prey.x, prey.z); steerTo(ctx, a, ax, az, s.preyNav); } else steerTo(ctx, a, ax, az, s.route(a));

  // Boids on top: keep apart, keep together, keep in step.
  let sx = 0, sz = 0;
  for (let i = 0; i < mates.length; i++) {
    const m = mates[i]; if (m === a || m.packId !== a.packId || m.state === 'sleep') continue;
    const mx = a.x - m.x, mz = a.z - m.z, md = mx * mx + mz * mz;
    if (md < 5.3 && md > 1e-4) { const k = (2.3 - Math.sqrt(md)) / Math.sqrt(md); sx += mx * k; sz += mz * k; }
  }
  const tl = hyp(a.tx - a.x, a.tz - a.z) || 1, close = clamp((gd - 4) / 10, 0, 1);
  let hx = (a.tx - a.x) / tl + sx * 0.55 + ((pack.cx - a.x) * 0.02 + (pack.vx - a.vx) * 0.012) * close;
  let hz = (a.tz - a.z) / tl + sz * 0.55 + ((pack.cz - a.z) * 0.02 + (pack.vz - a.vz) * 0.012) * close;
  const hl = hyp(hx, hz) || 1; hx /= hl; hz /= hl;
  const reach = Math.max(2, Math.min(tl, 8));
  if (ctx.map.drivable(a.x + hx * 2, a.z + hz * 2)) { a.tx = a.x + hx * reach; a.tz = a.z + hz * reach; }

  // Five good seconds of sprint, then the tongue comes out.
  a.stamina = clamp(a.stamina - dt * (a.speed > 13 ? 1 / 7 : -1 / 4), 0, 1);
  if (a.stamina <= 0) a.cool = 2.2;
  a.cool -= dt;
  const sprint = a.cool > 0 ? 0.74 : 1.2 - 0.03 * (a.slot % 3);
  a.want = a.pressing || prey ? s.top * sprint * (gd > 25 ? 1.05 : 1) : standOff(ctx, gd, s.top);
  if (a.biteCd > 1) a.want *= 0.6; // the recoil after a bite opens a gap
  if (!prey && a.pressing && gd < 3.6 && a.biteCd <= 0 && a.y <= 0 && p.speed > 4 && p.alive) a.pounce(p, 8, 4);
}

/** Bait on the ground beats any plan. Returns the item to go for. */
export function smell(ctx: GameCtx, a: Agent): GroundItem | null {
  if (!ctx.items.length) return null;
  let best: GroundItem | null = null, bd = 1e9;
  for (const it of ctx.items) {
    const range = it.kind === 'biscuits' ? (a.kind === 'dogs' ? 16 : 0) : it.kind === 'decoy' ? (a.kind === 'uncle' || a.hasOrder ? 0 : 40) : 0;
    if (!range) continue;
    const d = hyp(it.x - a.x, it.z - a.z);
    if (d < range && d < bd && ctx.map.sees(a.x, a.z, it.x, it.z)) { bd = d; best = it; }
  }
  return best;
}

/** The zone where chasers get lost most often this run. The underpass until proven otherwise. */
export function favouriteZone(ctx: GameCtx): ZoneId {
  let best: ZoneId = 'underpass', n = 0;
  const l = ctx.run.style.lostChasersAt;
  for (const k in l) { const v = l[k as ZoneId] ?? 0; if (v > n) { n = v; best = k as ZoneId; } }
  return best;
}
