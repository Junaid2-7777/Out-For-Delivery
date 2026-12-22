import type { Condition, GameCtx, System, Vehicle, VehicleKind } from '../types';
import { CFG, COLOURS } from '../game/config';
import { angleDelta, clamp, hyp } from '../game/math';
import { Rng } from '../game/rng';
import { across, downward } from '../game/view';
import { collideBodies, collideWorld } from './collide';
import { FRAME } from './frame';
import { HAZARDS, LaneGraph, blankEdge, curve, railAt, type Edge, type RailPose } from './traffic-lanes';

export type Light = 'green' | 'amber' | 'red';
type Quirk = 'none' | 'stop' | 'wrong';

interface Spec { r: number; halfLen: number; mass: number; speed: [number, number]; accel: number; colours: readonly number[] }
const C = COLOURS;
export const SPECS: Record<VehicleKind, Spec> = {
  car: { r: 1.05, halfLen: 1.0, mass: 6, speed: [7.5, 10], accel: 4, colours: [C.sky, C.mint, C.lilac, C.offwhite, C.terracotta, C.concrete] },
  auto: { r: 0.85, halfLen: 0.55, mass: 3, speed: [6.5, 8.5], accel: 4, colours: [C.marigold] },
  bus: { r: 1.35, halfLen: 2.9, mass: 40, speed: [6, 7], accel: 2.2, colours: [C.terracotta, C.mint] },
  tempo: { r: 1.15, halfLen: 1.5, mass: 9, speed: [6, 8], accel: 3, colours: [C.sky, C.concrete, C.mint] },
  bike: { r: 0.55, halfLen: 0.35, mass: 1.4, speed: [8, 10], accel: 6, colours: [C.offwhite, C.terracotta, C.sky] },
  cyclist: { r: 0.55, halfLen: 0.35, mass: 1, speed: [4.6, 5.4], accel: 3, colours: [C.mint, C.lilac] },
};
const FLEET: VehicleKind[] = [
  'car', 'auto', 'bike', 'car', 'auto', 'bus', 'car', 'tempo', 'auto', 'cyclist', 'car', 'bike', 'auto', 'car', 'car', 'auto', 'bike', 'tempo',
  'car', 'auto', 'bus', 'cyclist', 'car', 'auto', 'bike', 'car',
];
const EXTRA: VehicleKind[] = ['auto', 'car', 'bike', 'auto', 'car', 'tempo', 'auto', 'car'];
const GREEN = 9, AMBER = 1.5, CLEAR = 0.8, HALF = GREEN + AMBER + CLEAR;
const BRAKE = 9;
/** AI thinks at 20 Hz, spread across steps; movement runs every step. */
const THINK = 6;

/** A vehicle plus its place on the rails. street.ts reads blink, brake and convoy to draw lamps. */
export interface RailVehicle extends Vehicle {
  edge: Edge; s: number;
  /** curve chosen for the junction ahead */
  next: number;
  /** junction curve this vehicle has the right to; others keep out of it */
  hold: number;
  cruise: number; accel: number; want: number;
  lat: number; latWant: number;
  /** two-wheelers weave: latWant is then the middle of the weave, and this the metres ridden that it follows */
  sways: boolean; trip: number;
  /** which way it leans out of the path of an oncoming rider, or 0 */
  shy: number;
  /** offset from the rail left over from a knock, steered out as it drives */
  ox: number; oz: number; oh: number;
  spin: number;
  /** what this module last wrote, so nudges from other systems can be seen */
  wx: number; wz: number;
  loose: boolean;
  /** seconds blocked with the way open, and seconds stationary for any reason */
  wait: number; idle: number; ghost: number;
  quirk: Quirk; quirkT: number;
  /** -1 right, 1 left, 2 both */
  blink: number; brake: boolean; convoy: boolean;
  hitAt: number; honkAt: number; blockedByPlayer: boolean;
  gapMin: number; gapRel: number; gapHit: boolean;
  own: Edge;
  /** sine and cosine of `ah`, the heading they were last worked out for: the others ask for them far more often than it turns */
  ah: number; sin: number; cos: number;
}
function aim(v: RailVehicle): void { if (v.ah !== v.h) { v.ah = v.h; v.sin = Math.sin(v.h); v.cos = Math.cos(v.h); } }

const pose: RailPose = { x: 0, z: 0, h: 0 };

/** Ambient vehicles on left-hand lanes, the signal, player-vehicle contact and near misses. */
export class Traffic implements System {
  /** signal state for travel along each axis */
  readonly lights: { x: Light; z: Light } = { x: 'green', z: 'red' };
  graph: LaneGraph | null = null;
  private rng = new Rng(1);
  private clock = 0; private tick = 0; private ids = 0;
  private cond: Condition = 'clear_evening'; private rush = false;
  private redAt = -99; private chain = 0; private chainAt = -99; private quirkIn = 4;
  private fx = 0; private fz = 0;

  reset(ctx: GameCtx): void {
    this.graph ??= new LaneGraph(ctx.map);
    this.rng = new Rng(ctx.run.seed ^ 0x51f15e);
    this.clock = this.rng.range(0, HALF * 2); this.tick = 0; this.ids = 0; this.cond = 'clear_evening'; this.rush = false;
    this.redAt = this.chainAt = -99; this.chain = 0; this.quirkIn = 4;
    this.focus(ctx); this.signal(0);
    ctx.vehicles.length = 0;
    for (const k of FLEET) this.add(ctx, k, true);
    if (ctx.run.mode === 'rush') this.addRush(ctx, true);
  }

  /** Sets the first scene of a shift: a slow one to skim past, then one coming the other way. */
  opening(ctx: GameCtx): void {
    const g = this.graph!, p = ctx.player, list = ctx.vehicles as RailVehicle[];
    for (const [offset, north, ahead] of [[7, true, 36], [3, false, 88]] as const) {
      const z = p.z - ahead, v = list.find((k) => k.kind === (north ? 'auto' : 'car') && !k.convoy && Math.abs(k.x) > 12);
      const e = g.lanes.find((l) => l.road?.id === 'avenue' && l.offset === offset && Math.cos(l.hs[0]) < 0 === north && (l.zs[0] - z) * (l.zs[l.zs.length - 1] - z) < 0);
      if (!v || !e) continue;
      for (const w of list) if (w !== v && w.edge === e && Math.abs(w.z - z) < 14) this.settle(ctx, w, false);
      v.edge = e; v.s = Math.abs(z - e.zs[0]); v.hold = -1; v.speed = v.want = v.cruise = north ? 7 : 8.5; v.lat = v.latWant = 0;
      railAt(e, v.s, pose); v.x = v.px = v.wx = pose.x; v.z = v.pz = v.wz = pose.z; v.h = v.ph = pose.h;
      v.vx = Math.sin(v.h) * v.speed; v.vz = Math.cos(v.h) * v.speed; this.choose(v);
    }
  }

  private addRush(ctx: GameCtx, first: boolean): void { if (this.rush) return; this.rush = true; for (const k of EXTRA) this.add(ctx, k, first); }

  private add(ctx: GameCtx, kind: VehicleKind, first: boolean, colour?: number): RailVehicle {
    const s = SPECS[kind], g = this.graph!;
    const v: RailVehicle = {
      id: this.ids++, kind, colour: colour ?? this.rng.pick(s.colours), halfLen: s.halfLen, r: s.r, mass: s.mass, speed: 0, shunted: 0, honk: 0, nearMissAt: -99,
      x: 0, z: 0, h: 0, y: 0, vy: 0, vx: 0, vz: 0, px: 0, pz: 0, ph: 0, py: 0,
      edge: g.lanes[0], s: 0, next: -1, hold: -1, cruise: this.rng.range(s.speed[0], s.speed[1]), accel: s.accel, want: 0, lat: 0, latWant: 0, sways: false, trip: 0, shy: 0,
      ox: 0, oz: 0, oh: 0, spin: 0, wx: 0, wz: 0, loose: false, wait: 0, idle: 0, ghost: 0, quirk: 'none', quirkT: 0, blink: 0, brake: false, convoy: false,
      hitAt: -99, honkAt: -99, blockedByPlayer: false, gapMin: 99, gapRel: 0, gapHit: false, own: blankEdge(-1, 'uturn'), ah: 0, sin: 0, cos: 1,
    };
    this.settle(ctx, v, first);
    ctx.vehicles.push(v);
    return v;
  }

  // ------------------------------------------------------------ placing

  private focus(ctx: GameCtx): void {
    const p = ctx.player;
    this.fx = p.x + p.vx * CFG.camera.lookAhead; this.fz = p.z + p.vz * CFG.camera.lookAhead;
  }
  /** Outside the picture, with room for a bus and a wide monitor. */
  private hidden(x: number, z: number, pad = 0): boolean {
    const dx = x - this.fx, dz = z - this.fz, down = downward(dx, dz);
    return Math.abs(across(dx, dz)) > 52 + pad || down < -40 * FRAME.tall - pad || down > 28 * FRAME.tall + pad;
  }

  /** Finds a clear stretch of lane near the player but out of shot, and parks the vehicle's rail position there. */
  private settle(ctx: GameCtx, v: RailVehicle, first: boolean): boolean {
    const g = this.graph!, lanes = g.lanes.length, p = ctx.player, rng = this.rng, list = ctx.vehicles as RailVehicle[], sp = hyp(p.vx, p.vz) || 1, lead = v.halfLen + v.r + 1;
    let bestE: Edge | null = null, bestS = 0, best = -1e9;
    // The city is bigger than the part worth filling: roll again for free when a lane is nowhere near.
    for (let i = 0, n = 0; i < 160 && n < 48; i++) {
      const at = Math.floor(rng.next() * lanes), reach = g.reach[at];
      if (Math.abs(g.mx[at] - p.x) > reach || Math.abs(g.mz[at] - p.z) > reach) continue;
      const e = g.lanes[at];
      n++;
      if ((v.kind === 'bus' && !e.main) || e.len < lead * 2) continue;
      const s = rng.range(lead, e.len - lead);
      const score = this.rate(list, v, p, sp, e, s, first);
      if (score > best) { best = score; bestE = e; bestS = s; }
    }
    if (!bestE) {
      if (!first) return false;
      // Nothing free on the first pass: any lane will do, far from the player.
      const fits = g.lanes.filter((e) => (v.kind !== 'bus' || e.main) && e.len > 20 && this.hidden(e.xs[0], e.zs[0]));
      bestE = rng.pick(fits.length ? fits : g.lanes); bestS = bestE.len * rng.range(0.3, 0.7);
    }
    v.edge = bestE; v.s = bestS; v.hold = -1;
    v.lat = v.latWant = v.ox = v.oz = v.oh = v.spin = v.y = v.vy = v.py = 0;
    v.loose = false; v.shunted = 0; v.wait = v.idle = v.ghost = 0; v.quirk = 'none'; v.blink = 0; v.gapMin = 99; v.gapHit = false; v.honk = 0;
    v.speed = v.want = v.cruise * 0.8; v.sways = false; v.trip = bestS;
    this.choose(v);
    railAt(bestE, bestS, pose);
    v.x = v.px = v.wx = pose.x; v.z = v.pz = v.wz = pose.z; v.h = v.ph = pose.h;
    v.vx = Math.sin(v.h) * v.speed; v.vz = Math.cos(v.h) * v.speed;
    return true;
  }

  /** How good a spot is for a vehicle coming back into play; -1e9 when it will not do. */
  private rate(list: RailVehicle[], v: RailVehicle, p: GameCtx['player'], sp: number, e: Edge, s: number, first: boolean): number {
    railAt(e, s, pose);
    const { x, z } = pose, dx = x - p.x, dz = z - p.z, d = hyp(dx, dz);
    if (first ? d < 13 : !this.hidden(x, z, 3)) return -1e9;
    const along = (dx * p.vx + dz * p.vz) / sp, side = Math.abs(dx * p.vz - dz * p.vx) / sp;
    if (d < 31 && along > 0 && side < 7) return -1e9;
    for (let j = 0; j < list.length; j++) {
      const w = list[j], wide = 6 + w.halfLen + v.halfLen, ex = w.x - x;
      if (ex < wide && ex > -wide && w !== v && hyp(ex, w.z - z) < wide) return -1e9;
    }
    for (let j = 0; j < HAZARDS.length; j++) if (hyp(HAZARDS[j].x - x, HAZARDS[j].z - z) < 9) return -1e9;
    // Near, ahead of the player and driving toward the picture is best.
    const fx = this.fx - x, fz = this.fz - z, fd = hyp(fx, fz) || 1;
    const toward = (Math.sin(pose.h) * fx + Math.cos(pose.h) * fz) / fd;
    return -Math.max(0, fd - 55) * 0.05 + toward * 1.1 + clamp(along / 60, -1, 1) * 1.5 + this.rng.next() * 1.2;
  }

  private choose(v: RailVehicle): void {
    const g = this.graph!, list = v.edge.next, long = v.kind === 'bus' || v.convoy;
    let total = 0, pickId = -1;
    for (const id of list) {
      const t = g.edges[id].turn;
      const w = long ? (g.edges[id].main && (t === 'straight' || t === 'uturn') ? 1 : 0) : t === 'uturn' ? 0 : t === 'straight' ? 2.2 : 1;
      if (w <= 0) continue;
      total += w;
      if (this.rng.next() * total < w) pickId = id;
    }
    v.next = pickId < 0 ? list[0] : pickId;
  }

  // ------------------------------------------------------------ step

  step(ctx: GameCtx, dt: number): void {
    if (!this.graph) this.reset(ctx);
    this.tick++;
    this.focus(ctx);
    this.signal(dt);
    if (ctx.run.condition !== this.cond) this.condition(ctx);
    const list = ctx.vehicles as RailVehicle[];
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      v.px = v.x; v.pz = v.z; v.ph = v.h; v.py = v.y;
      v.honk = Math.max(0, v.honk - dt);
      if (v.shunted > 0 && !v.loose) this.unhook(v);
      if (v.loose) { this.slide(ctx, v, dt); continue; }
      if ((this.tick + i) % THINK === 0) this.think(ctx, v, dt * THINK);
      if (!v.loose) this.ride(ctx, v, dt);
    }
    this.contact(ctx, dt);
    for (let i = 0; i < list.length; i++) { const v = list[i]; v.wx = v.x; v.wz = v.z; }
    this.redLight(ctx);
    if ((this.quirkIn -= dt) <= 0) { this.quirkIn = this.rng.range(3.5, 7); this.startQuirk(ctx); }
  }

  private condition(ctx: GameCtx): void {
    this.cond = ctx.run.condition;
    if (this.cond === 'evening_rush') this.addRush(ctx, false);
    if (this.cond === 'vip_movement') {
      const lane = this.graph!.lanes.filter((e) => e.road?.id === 'avenue' && e.offset === 3 && e.len > 34).sort((a, b) => hyp(b.xs[0] - this.fx, b.zs[0] - this.fz) - hyp(a.xs[0] - this.fx, a.zs[0] - this.fz))[0];
      if (!lane) return;
      for (let i = 0; i < 5; i++) {
        const v = this.add(ctx, 'car', false, i === 2 ? C.offwhite : C.ink);
        v.convoy = true; v.edge = lane; v.s = 4 + i * 6.6; v.cruise = 9; v.blink = 2;
        railAt(lane, v.s, pose); v.x = v.px = v.wx = pose.x; v.z = v.pz = v.wz = pose.z; v.h = v.ph = pose.h;
        this.choose(v);
      }
      // Anyone already there makes way.
      for (const w of ctx.vehicles as RailVehicle[]) if (!w.convoy && w.edge === lane) this.settle(ctx, w, false);
    }
  }

  private signal(dt: number): void {
    this.clock = (this.clock + dt) % (HALF * 2);
    const t = this.clock % HALF, on: Light = t < GREEN ? 'green' : t < GREEN + AMBER ? 'amber' : 'red';
    this.lights.x = this.clock < HALF ? on : 'red'; this.lights.z = this.clock < HALF ? 'red' : on;
  }

  /** Decides a target speed and a sideways target for the next twentieth of a second. */
  private think(ctx: GameCtx, v: RailVehicle, dt: number): void {
    const g = this.graph!, list = ctx.vehicles as RailVehicle[], hull = v.halfLen + v.r;
    // Too far to matter, or hopelessly stuck where nobody can see: bring it back near the player.
    // Someone riding fast leaves traffic behind, so what is behind comes round to the front sooner.
    const bx = v.x - this.fx, bz = v.z - this.fz, q = ctx.player, behind = q.speed > 6 && bx * q.vx + bz * q.vz < -34 * q.speed;
    const away = Math.abs(across(bx, bz)) > 84 || Math.abs(downward(bx, bz)) > 72 * FRAME.tall || behind;
    if (!v.convoy && (v.kind !== 'bus' || v.wait > 14) && (away || v.wait > 14) && this.hidden(v.x, v.z, 2) && this.settle(ctx, v, false)) return;

    aim(v); const fx = v.sin, fz = v.cos, lane = v.edge.turn === 'lane';
    let cap = v.cruise, red = false, byPlayer = false, blocked = false, queued = false;

    if (v.quirkT > 0) v.quirkT -= dt; else if (v.quirk !== 'none') { v.quirk = 'none'; v.blink = 0; }
    if (v.quirk === 'stop') cap = 0;
    if (v.quirk === 'wrong') cap = 3.4;
    if (v.ox * v.ox + v.oz * v.oz > 1.5) cap = Math.min(cap, 3.6);

    if (!lane) cap = Math.min(cap, v.edge.turn === 'straight' ? 9 : v.edge.turn === 'uturn' ? 4 : v.edge.main ? 6 : 4.8);
    else {
      const left = v.edge.len - v.s, next = g.edges[v.next];
      const via = next.turn === 'straight' ? 9 : next.turn === 'uturn' ? 4 : 4.8;
      cap = Math.min(cap, Math.sqrt(via * via + 2 * 4.5 * left));
      if (v.quirk === 'none' && !v.convoy) v.blink = left < 26 ? (next.turn === 'left' ? 1 : next.turn === 'right' || next.turn === 'uturn' ? -1 : 0) : 0;
      if (v.hold >= 0 && v.hold !== v.next && v.s > Math.min(hull + 0.5, v.edge.len - 1)) v.hold = -1; // tail is clear of the last junction
      if (v.hold !== v.next && left < 7 + v.speed * v.speed / 8 + hull) {
        const light = v.edge.signal ? this.lights[v.edge.signal] : 'green', toLine = left - hull + 1.2;
        const canStop = toLine > v.speed * v.speed / (2 * BRAKE);
        red = !v.convoy && light !== 'green' && (light === 'red' || (canStop && v.idle < 9)) && toLine > -1;
        if (!red && this.mayEnter(list, v, next)) v.hold = v.next;
        else { cap = Math.min(cap, stopIn(left - hull + 1.2, 0)); blocked = !red; }
      }
    }

    if (v.ghost > 0) v.ghost -= dt;
    else for (let i = 0; i < list.length; i++) {
      const w = list[i]; if (w === v) continue;
      const dx = w.x - v.x, dz = w.z - v.z;
      if (dx * dx + dz * dz > 700) continue;
      const along = dx * fx + dz * fz;
      if (along > 26 || along < -1) continue;
      aim(w); const dot = fx * w.sin + fz * w.cos;
      let gap = 99, lead = 0;
      const sameLane = w.edge === v.edge && !w.loose;
      if (sameLane) {
        if (w.s <= v.s || Math.abs(w.lat - v.lat) > v.r + w.r) continue;
        gap = w.s - v.s - hull - w.halfLen - w.r; lead = w.speed;
      } else if (!w.loose && !lane && w.edge.id === v.edge.next[0]) { // the lane this curve comes out on
        gap = v.edge.len - v.s + w.s - hull - w.halfLen - w.r; lead = w.speed;
      } else {
        // A corner of the other body can stick out sideways when it is turned.
        const reach = v.r + w.r + 0.25 + w.halfLen * Math.sqrt(Math.max(0, 1 - dot * dot)) * 0.8;
        if (Math.abs(dx * fz - dz * fx) > reach) continue;
        const off = w.loose || Math.abs(w.ox) + Math.abs(w.oz) > 0.8;
        if (dot < 0.35 && !off && !(v.quirk === 'wrong' || w.quirk === 'wrong')) continue;
        if (along < 0.4 && w.id > v.id) continue; // side by side: one of the two gives way
        gap = along - hull - w.r - w.halfLen * Math.abs(dot); lead = w.speed * Math.max(0, dot);
        if (v.quirk === 'wrong' && dot < 0) { v.quirk = 'none'; v.quirkT = 0; }
      }
      const c = stopIn(gap - 1.1, lead);
      if (c < cap) { cap = c; blocked = true; if (sameLane) queued = true; }
    }

    // The player, and chasers lying in the road.
    const p = ctx.player;
    let sways = v.kind === 'bike' || v.kind === 'cyclist';
    const sway = sways ? weave(v) : 0; let lat = sway, shied = false;
    {
      const dx = p.x - v.x, dz = p.z - v.z, along = dx * fx + dz * fz, side = dx * fz - dz * fx; // + is left
      if (along > 0 && along < 24) {
        const pv = p.vx * fx + p.vz * fz;
        if (Math.abs(side) < v.r + p.r + 0.35) {
          const c = stopIn(along - hull - p.r - 0.8, pv);
          if (c < cap) { cap = c; byPlayer = true; blocked = true; }
        }
        // Coming the wrong way: flinch and lean on the horn. The lean turns the nose, which moves the rider across it, so only a clear change of side turns it back, or it dithers.
        if (pv < -4 && Math.abs(side) < 3 && lane) {
          if (!v.shy || Math.abs(side) > 1) v.shy = side > 0 ? -1 : 1;
          lat += 0.8 * v.shy; shied = true;
          this.toot(ctx, v, 2);
        }
      }
    }
    if (!shied) v.shy = 0;
    for (let i = 0; i < ctx.chasers.length; i++) {
      const c = ctx.chasers[i]; if (c.dead || (c.state !== 'wrecked' && c.state !== 'stunned' && c.state !== 'sleep' && c.state !== 'eating')) continue;
      const dx = c.x - v.x, dz = c.z - v.z, along = dx * fx + dz * fz;
      if (along < 0 || along > 18 || Math.abs(dx * fz - dz * fx) > v.r + c.r + 0.2) continue;
      const k = stopIn(along - hull - c.r - 0.8, 0);
      if (k < cap) { cap = k; blocked = true; }
    }

    if (lane) {
      const h = v.edge.hs[0], lx = Math.cos(h), lz = -Math.sin(h), hx = Math.sin(h), hz = Math.cos(h);
      railAt(v.edge, v.s, pose);
      const rx = pose.x, rz = pose.z;
      for (let i = 0; i < HAZARDS.length; i++) {
        const k = HAZARDS[i], dx = k.x - rx, dz = k.z - rz, along = dx * hx + dz * hz;
        if (along < -hull - k.r - 1 || along > 17) continue;
        const side = dx * lx + dz * lz, need = k.r + v.r + 0.4;
        if (Math.abs(side - lat) < need) { lat = side > -0.4 ? side - need : side + need; sways = false; }
      }
      if (v.quirk === 'wrong') { lat = -v.edge.offset * 2 - 0.6; sways = false; }
      // Round a parked player rather than waiting for ever.
      if (v.blockedByPlayer && v.wait > 2.2 && v.quirk !== 'wrong') { lat -= 2.5; if (v.wait > 3.5) cap = Math.max(cap, 1.6); }
    }
    v.sways = sways; v.latWant = sways ? lat - sway : lat;

    v.want = cap; v.blockedByPlayer = byPlayer || (v.blockedByPlayer && v.wait > 1);
    v.brake = cap < v.speed - 0.8 || v.speed < 0.3;
    if (v.speed < 0.5) {
      v.idle += dt;
      if (v.idle > 14 && !red && !queued && lane && v.hold !== v.next && left(v) < hull + 5 && !this.crossed(list, v) && this.room(list, v, g.edges[v.next])) v.hold = v.next;
      if (!red) v.wait += dt;
      if (byPlayer && v.wait > 0.5) this.toot(ctx, v, 1.6);
      else if (blocked && v.wait > 3) this.toot(ctx, v, 5);
      if (v.wait > 9 && !red && !queued) { // enough: squeeze through, and take the junction at the first gap
        v.ghost = 2;
        const atLine = lane && v.hold !== v.next && left(v) < hull + 5, shut = atLine && this.crossed(list, v);
        if (atLine && !shut) v.hold = v.next;
        if (!shut && !v.blockedByPlayer) v.wait = 4;
      }
    } else if (v.speed > 1.5) v.wait = v.idle = 0;
  }

  private toot(ctx: GameCtx, v: RailVehicle, every: number): void {
    if (ctx.time - v.honkAt < every) return;
    v.honkAt = ctx.time + (v.id % 5) * 0.12; v.honk = 0.35;
  }

  /** A junction curve is free when nobody holds one that crosses it and there is room on the far side. */
  private mayEnter(list: RailVehicle[], v: RailVehicle, e: Edge): boolean {
    const g = this.graph!;
    if (!this.room(list, v, e)) return false;
    for (let i = 0; i < list.length; i++) {
      const w = list[i]; if (w === v) continue;
      if (w.edge === v.edge && w.s > v.s && (w.hold !== w.next || w.speed < 1)) return false; // not our turn yet
      if (w.hold >= 0 && g.clashes(e.id, w.hold)) return false;
      // Someone at their own line has waited longer for ground we would cross, and could go: after them.
      if (w.idle > v.idle + 2 && w.hold < 0 && w.edge.turn === 'lane' && w.edge.node === e.node && g.clashes(e.id, w.next) && left(w) < w.halfLen + w.r + 3
        && !(w.edge.signal && this.lights[w.edge.signal] !== 'green') && this.room(list, w, g.edges[w.next])) return false;
    }
    return true;
  }

  private room(list: RailVehicle[], v: RailVehicle, e: Edge): boolean {
    const g = this.graph!, out = e.next[0], need = v.halfLen * 2 + v.r * 2 + 1.5, short = g.edges[out].len < 30;
    let used = 0;
    for (let i = 0; i < list.length; i++) {
      const w = list[i]; if (w === v) continue;
      const on = w.edge.id === out;
      if (on && w.s - w.halfLen - w.r < need && w.speed < 2.5) return false;
      // Short links between junctions fill up with whoever is already on the way in.
      if (short && (on || (w.hold >= 0 && w.hold !== v.hold && g.edges[w.hold].next[0] === out && w.edge !== g.edges[out] && (w.edge.id === w.hold || w.next === w.hold)))) used += w.halfLen * 2 + w.r * 2 + 1.2;
    }
    return used === 0 || !short || used + need <= g.edges[out].len + 3;
  }

  /** True while somebody is physically on a curve that cuts across the one we want. */
  private crossed(list: RailVehicle[], v: RailVehicle): boolean {
    for (let i = 0; i < list.length; i++) { const w = list[i]; if (w !== v && w.hold >= 0 && w.edge.id === w.hold && this.graph!.clashes(v.next, w.hold)) return true; }
    return false;
  }

  /** On the rails. */
  private ride(ctx: GameCtx, v: RailVehicle, dt: number): void {
    // Anything that nudged us since last step becomes an offset to steer out of.
    v.ox += v.x - v.wx; v.oz += v.z - v.wz;
    const dv = v.want - v.speed;
    v.speed = Math.max(0, v.speed + clamp(dv, -BRAKE * dt, v.accel * dt));
    v.s += v.speed * dt; v.trip += v.speed * dt;
    while (v.s >= v.edge.len) this.advance(v);
    railAt(v.edge, v.s, pose);
    const move = Math.min(1, v.speed / 4), latStep = 2.4 * move * dt, before = v.lat;
    // The weave is followed step by step: catching up with it once per decision shook every two-wheeler twenty times a second.
    v.lat += clamp((v.sways ? v.latWant + weave(v) : v.latWant) - v.lat, -latStep, latStep);
    const off = v.ox === 0 && v.oz === 0 ? 0 : hyp(v.ox, v.oz);
    if (off > 0) { const k = Math.max(0, 1 - ((0.25 + 0.6 * v.speed) * dt) / off); v.ox *= k; v.oz *= k; }
    v.oh += clamp(-v.oh, -2 * (0.15 + move) * dt, 2 * (0.15 + move) * dt);
    const lx = Math.cos(pose.h), lz = -Math.sin(pose.h);
    v.x = pose.x + lx * v.lat + v.ox; v.z = pose.z + lz * v.lat + v.oz;
    const drift = v.speed > 0.5 ? clamp((v.lat - before) / (v.speed * dt), -0.4, 0.4) : 0;
    const wantH = pose.h + drift + v.oh;
    v.h += angleDelta(v.h, wantH) * Math.min(1, dt * 14);
    aim(v); v.vx = v.sin * v.speed; v.vz = v.cos * v.speed;
    if (v.y > 0 || v.vy > 0) this.fall(v, dt);
    if (off > 0.05) collideWorld(ctx.map, v, 0, 1);
  }

  private fall(v: RailVehicle, dt: number): void {
    v.vy -= CFG.scooter.gravity * dt; v.y += v.vy * dt;
    if (v.y <= 0) { v.y = 0; v.vy = v.vy < -4 ? -v.vy * 0.3 : 0; }
  }

  private advance(v: RailVehicle): void {
    const g = this.graph!, e = v.edge;
    v.s -= e.len;
    if (e === v.own) { v.edge = g.edges[e.next[0]]; v.s += e.node; v.blink = 0; this.choose(v); }
    else if (e.turn === 'lane') { v.edge = g.edges[v.next]; v.hold = v.next; }
    else { v.edge = g.edges[e.next[0]]; if (!v.convoy) v.blink = 0; this.choose(v); }
  }

  // ------------------------------------------------------------ knocked about

  private unhook(v: RailVehicle): void {
    v.loose = true; v.hold = -1; v.quirk = 'none'; v.wait = 0; v.blink = v.convoy ? 2 : 0; v.brake = true;
    if (Math.abs(v.spin) < 0.4) v.spin = (this.rng.chance(0.5) ? 1 : -1) * this.rng.range(0.8, 2.2);
  }

  private slide(ctx: GameCtx, v: RailVehicle, dt: number): void {
    v.shunted = Math.max(0, v.shunted - dt);
    v.x += v.vx * dt; v.z += v.vz * dt;
    const sp = hyp(v.vx, v.vz), k = sp > 0 ? Math.max(0, 1 - (3.2 * dt) / sp) * Math.exp(-1.1 * dt) : 0;
    v.vx *= k; v.vz *= k;
    v.h += v.spin * dt; v.spin *= Math.exp(-2.1 * dt);
    if (v.y > 0 || v.vy > 0) this.fall(v, dt);
    const ox = Math.sin(v.h) * v.halfLen, oz = Math.cos(v.h) * v.halfLen;
    const hit = collideWorld(ctx.map, v, 0.35, 0.9, ox, oz) ?? collideWorld(ctx.map, v, 0.35, 0.9, -ox, -oz);
    if (hit && hit.speed > 2) v.spin = -v.spin * 0.6;
    v.speed = v.vx * Math.sin(v.h) + v.vz * Math.cos(v.h);
    if (sp > 1.5) { const list = ctx.vehicles as RailVehicle[]; for (let i = 0; i < list.length; i++) if (list[i] !== v) this.bump(v, list[i]); }
    if (v.shunted <= 0 && sp < 2.5) this.rejoin(ctx, v);
  }

  /** Vehicle against vehicle, only while one of them is sliding. Pile-ups welcome. */
  private bump(a: RailVehicle, b: RailVehicle): void {
    const dx = b.x - a.x, dz = b.z - a.z, reach = a.halfLen + a.r + b.halfLen + b.r;
    if (dx * dx + dz * dz > reach * reach) return;
    const ax = Math.sin(a.h) * a.halfLen, az = Math.cos(a.h) * a.halfLen, bx = Math.sin(b.h) * b.halfLen, bz = Math.cos(b.h) * b.halfLen;
    const vx = b.vx, vz = b.vz;
    for (let i = -1; i <= 1; i += 2) for (let k = -1; k <= 1; k += 2) collideBodies(a, b, 0.3, ax * i, az * i, bx * k, bz * k);
    const d = hyp(b.vx - vx, b.vz - vz);
    if (d > 1.2 && !b.loose) { b.shunted = Math.min(1.4, 0.5 + d * 0.15); b.spin = clamp((ax * (b.vz - vz) - az * (b.vx - vx)) * 0.2, -3, 3); this.unhook(b); }
  }

  /** Back to the nearest lane, keeping the gap as an offset it steers out of. */
  private rejoin(ctx: GameCtx, v: RailVehicle): void {
    const g = this.graph!;
    let best = 1e9, be: Edge | null = null, bs = 0;
    for (const e of g.lanes) {
      if ((v.kind === 'bus' || v.convoy) && !e.main) continue;
      const h = e.hs[0], s = clamp((v.x - e.xs[0]) * Math.sin(h) + (v.z - e.zs[0]) * Math.cos(h) + 1.5, 0.5, e.len - 0.5);
      railAt(e, s, pose);
      const d = hyp(pose.x - v.x, pose.z - v.z) + 2.5 * Math.abs(angleDelta(v.h, h));
      if (d < best && ctx.map.sees(v.x, v.z, pose.x, pose.z)) { best = d; be = e; bs = s; }
    }
    if (!be || best > 40) { // nowhere to go: sit still until it is out of shot
      v.vx = v.vz = 0; v.wait += 1 / CFG.sim.hz;
      if (this.hidden(v.x, v.z)) this.settle(ctx, v, false);
      return;
    }
    v.edge = be; v.s = bs; v.loose = false; v.speed = 0; v.want = 0; v.lat = v.latWant = 0; v.wait = 0; v.hold = -1;
    railAt(be, bs, pose);
    v.ox = v.x - pose.x; v.oz = v.z - pose.z; v.oh = angleDelta(pose.h, v.h); v.wx = v.x; v.wz = v.z;
    this.choose(v);
  }

  // ------------------------------------------------------------ the player

  private contact(ctx: GameCtx, _dt: number): void {
    const p = ctx.player, playing = ctx.run.phase === 'playing', bus = ctx.bus;
    const list = ctx.vehicles as RailVehicle[];
    for (let i = 0; i < list.length; i++) {
      const v = list[i], dx = p.x - v.x, dz = p.z - v.z;
      if (dx * dx + dz * dz > 110) { v.gapMin = 99; v.gapHit = false; continue; }
      aim(v); const fx = v.sin, fz = v.cos;
      const t = clamp(dx * fx + dz * fz, -v.halfLen, v.halfLen);
      const gap = hyp(dx - fx * t, dz - fz * t) - v.r - p.r;
      if (gap < 0 && p.y < 1.6) {
        const vx = v.vx, vz = v.vz, sp = p.speed, rvx = p.vx - vx, rvz = p.vz - vz;
        const hit = collideBodies(p, v, 0.4, 0, 0, fx * t, fz * t);
        v.gapHit = true;
        if (hit && hit.speed > 2) {
          const ix = v.vx - vx, iz = v.vz - vz, dv = hyp(ix, iz) * 1.6;
          v.vx = vx + ix * 1.6; v.vz = vz + iz * 1.6;
          if (dv > 1.4 || (hit.speed > 7 && v.kind !== 'bus')) {
            v.shunted = clamp(0.7 + dv * 0.14, 0.9, 1.7);
            v.spin = clamp((fz * t * ix - fx * t * iz) * 0.55 + (rvx * fz - rvz * fx) * 0.05 * (t >= 0 ? 1 : -1), -5, 5);
            if (hit.speed > 8) v.vy = Math.min(4.5, dv * 0.5);
            this.unhook(v);
          } else { v.speed *= 0.4; v.vx = vx; v.vz = vz; }
          if (ctx.time - v.hitAt > 0.5) {
            v.hitAt = ctx.time;
            bus.emit('impact', { x: hit.x, z: hit.z, strength: hit.speed, with: 'vehicle', nx: hit.nx, nz: hit.nz, heavy: hit.speed > CFG.scooter.heavyTraffic });
            bus.emit('vehicleHit', { vehicle: v, strength: hit.speed });
            if (sp > 3) this.toot(ctx, v, 1);
          }
        }
      }
      if (!playing) continue;
      const rel = hyp(p.vx - v.vx, p.vz - v.vz);
      if (gap < v.gapMin) { v.gapMin = gap; v.gapRel = rel; }
      else if (gap > v.gapMin + 0.18) {
        if (v.gapMin < CFG.score.nearMissDist && v.gapRel > CFG.score.nearMissSpeed && !v.gapHit && (v.speed > 1 || v.loose) && p.alive && ctx.time - v.nearMissAt > CFG.score.nearMissCooldown) {
          v.nearMissAt = ctx.time;
          this.chain = ctx.time - this.chainAt < 3 ? this.chain + 1 : 1; this.chainAt = ctx.time;
          bus.emit('nearMiss', { x: (p.x + v.x) / 2, z: (p.z + v.z) / 2, count: this.chain });
          if (this.rng.chance(0.6)) this.toot(ctx, v, 1);
        }
        v.gapMin = gap > 3 ? 99 : Math.min(gap, 98); v.gapRel = rel;
        if (gap > 3) v.gapHit = false;
      }
    }
  }

  private redLight(ctx: GameCtx): void {
    if (ctx.run.phase !== 'playing') return;
    const p = ctx.player, { signals } = ctx.map; let s: (typeof signals)[number] | null = null;
    for (const k of signals) if (Math.abs(p.x - k.x) < k.half && Math.abs(p.z - k.z) < k.half) { s = k; break; }
    if (!s) return;
    const wasX = Math.abs(p.px - s.x) >= s.half, wasZ = Math.abs(p.pz - s.z) >= s.half;
    if (!wasX && !wasZ) return;
    if (this.lights[wasX ? 'x' : 'z'] !== 'red' || ctx.time - this.redAt < 4) return;
    this.redAt = ctx.time;
    ctx.bus.emit('redLight', { x: p.x, z: p.z });
  }

  // ------------------------------------------------------------ local colour

  /** Now and then an auto or a two-wheeler does something daft where the player can see it coming. */
  private startQuirk(ctx: GameCtx): void {
    const p = ctx.player, g = this.graph!, sp = p.speed || 1;
    for (const v of ctx.vehicles as RailVehicle[]) {
      if (v.kind !== 'auto' && v.kind !== 'bike' && v.kind !== 'cyclist') continue;
      if (v.loose || v.edge.turn !== 'lane' || v.quirk !== 'none' || v.hold >= 0 || v.speed < 3 || v.s < 6 || v.edge.len - v.s < 26 || this.hidden(v.x, v.z)) continue;
      const dx = v.x - p.x, dz = v.z - p.z, d = hyp(dx, dz), along = (dx * p.vx + dz * p.vz) / sp;
      if (d < 13 || along < 0 || this.rng.chance(0.4)) continue;
      const roll = this.rng.next();
      if (roll < 0.4) { v.quirk = 'stop'; v.quirkT = this.rng.range(1.3, 2.4); v.blink = 1; return; }
      const back = g.opposite(v.edge, v.x, v.z);
      if (!back || !this.clearFor(ctx, v, back.edge, back.s)) continue;
      if (roll < 0.65 && v.kind !== 'auto' && !v.edge.main) { v.quirk = 'wrong'; v.quirkT = 4.5; return; }
      if (Math.abs(v.lat) > 0.9 || Math.abs(v.ox) + Math.abs(v.oz) > 0.3) continue;
      // U-turn: a private curve across the road, joined part-way along the opposite lane.
      const h = v.edge.hs[0], s1 = back.s - 5;
      if (s1 < 2) continue;
      railAt(v.edge, v.s, pose);
      const x0 = pose.x, z0 = pose.z;
      railAt(back.edge, s1, pose);
      curve(v.own, x0, z0, h, pose.x, pose.z, pose.h, 6);
      v.own.node = s1; v.own.next[0] = back.edge.id; v.own.main = v.edge.main;
      v.edge = v.own; v.s = 0; v.blink = -1;
      return;
    }
  }

  private clearFor(ctx: GameCtx, v: RailVehicle, e: Edge, s: number): boolean {
    for (const w of ctx.vehicles as RailVehicle[]) if (w !== v && w.edge === e && w.s > s - 38 && w.s < s + 12) return false;
    return true;
  }
}

/** The speed from which it can still stop behind something `gap` ahead that is itself moving. */
function stopIn(gap: number, moving: number): number { const m = Math.max(0, moving); return Math.sqrt(m * m + 2 * BRAKE * 0.62 * Math.max(0, gap)); }
const weave = (v: RailVehicle) => 0.7 * Math.sin(v.trip * 0.13 + v.id);
const left = (v: RailVehicle) => v.edge.len - v.s;
