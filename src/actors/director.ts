import { TACTICS } from '../types';
import type { Chaser, ChaserKind, GameCtx, Grudge, System, Tactic, ZoneId } from '../types';
import type { Bus } from '../game/bus';
import { CFG } from '../game/config';
import { angleDelta, clamp, lerp, hyp } from '../game/math';
import { across, downward } from '../game/view';
import { collideBodies } from '../world/collide';
import { FRAME } from '../world/frame';
import { COLS, ROWS, colX, rowZ, type DogTerritory } from '../world/map';
import { Agent } from './chaser-agent';
import { Sense, copThink, dodge, dogThink, favouriteZone, mindWalls, overtime, rivalThink, smell, steerTo, travel, uncleThink, type PackMind } from './chaser-brains';
import { ChaserNav } from './chaser-nav';

type WreckedBy = 'player' | 'chaser' | 'traffic' | 'wall' | 'item';
type Solo = Exclude<ChaserKind, 'dogs'>;
const SOLOS: readonly Solo[] = ['cop', 'uncle', 'rival'];

/** Pacing and rules. Everything a designer would touch for the chase lives here. */
const D = {
  think: 4, // sim steps between decisions (30 Hz)
  maxAlive: 22, maxDogs: 17,
  spawnMin: 45, spawnMax: 72,
  gap: 3.5, // seconds between arrivals
  respawn: { cop: 6.5, uncle: 8, rival: 10 } as Record<Solo, number>,
  press: 2, nearCrowd: 3,
  bustRange: 3, bustSpeed: 9, bustTime: 1.5, bustGrab: 2.6, // seconds to fill while slow, and while he only has a hand on the rack
  bustDecay: 1.1,
  wreckTime: 6,
  carry: 16, // seconds to get the bag back
  biteCd: 1.6,
  wakeSpeed: 8, wakeRange: 32,
  openAt: 2.2, openerTime: 10,
  snatch: 2.9, // how far the rival can reach for the bag, from the side
  grab: [0.36, 0.75], // how much of the ring one police ram fills, early and late in a shift
  late: [45, 35], // from this second, over this many, the law stops being patient
  shake: [0.4, 0.7], // how much of the bust ring a drift kick of each tier knocks off
  specialAt: 58, specialFor: 16, specialGap: 13, specialPay: 150, specialStep: 50,
  specialEvery: 22, comboFrom: 3, crewMax: 5, // at heat 5: seconds from one start to the next, the first double act, bikes in one crew
  quiet: 3, stirGap: 1.5, strays: 3, // seconds without anything happening before the street makes its own fun
};

/** The late shift: every half minute somebody sends everybody. Regulars step back, one clear idea at a time. */
export const SPECIALS: { kind: ChaserKind; name: string; call: string }[] = [
  { kind: 'cop', name: 'Flying squad', call: 'Flying squad! Three bikes, one rider' },
  { kind: 'dogs', name: 'Dog parade', call: 'Dog parade! Every pack is up' },
  { kind: 'uncle', name: 'Wedding convoy', call: 'Wedding convoy! Three cars, no brakes' },
  { kind: 'rival', name: 'Fatafat fleet', call: 'Fatafat fleet! Guard your bag' },
];
/** Double acts for a long shift. The first kind leads and names the event. */
const COMBOS: { kinds: [Solo, ChaserKind]; name: string; call: string }[] = [
  { kinds: ['cop', 'uncle'], name: 'VIP motorcade', call: 'VIP motorcade! Police and three cars' },
  { kinds: ['uncle', 'dogs'], name: 'Baraat with dogs', call: 'Baraat with dogs! Cars behind, teeth below' },
  { kinds: ['cop', 'rival'], name: 'Fatafat police escort', call: 'Fatafat has a police escort now' },
  { kinds: ['uncle', 'cop'], name: 'Whole neighbourhood', call: 'The whole neighbourhood is out' },
];
/** Who may turn up in a first shift, by deliveries made. */
const FIRST_AT: Record<ChaserKind, number> = { dogs: 0, cop: 1, rival: 2, uncle: 3 };
const STRAYS = ['The Chai Stall Strays', 'The Bus Stop Three', 'The Back Lane Boys', 'The Bakery Regulars'];
/** seats from here up belong to a special */
const SPECIAL_SEAT = 5;

const DEFAULT_NAME: Record<Solo, [string, string]> = {
  cop: ['SI Verghese', 'Constable Biju'], uncle: ['Uncle Mathew', 'His brother-in-law'], rival: ['Fatafat Ravi', 'Fatafat Ravi'],
};

const PACK_SIZE: Record<string, number> = { colony: 5, maidan: 5, depot: 4, market: 4, harbour: 4, kund: 4, cloud: 3, mela: 4 };

interface Pack extends PackMind {
  id: number; land: DogTerritory;
  name: string; tactic: Tactic | null; line: string | null;
  awakeNow: boolean; present: boolean;
  chaseT: number; lostT: number; wakeCd: number; opener: boolean; near: number; pressing: boolean;
  /** bites landed this chase: a fed pack loses interest */
  bites: number;
  navs: ChaserNav[];
  /** the homeless pack: placed on demand, gone once it is out of sight */
  stray: boolean;
}

interface Tile { x: number; z: number; ch: string; zone: ZoneId; axis: 'x' | 'z' | null; /** a lone chaser may set off from here */ street: boolean }

/** Owns every chaser: heat-driven spawning, pacing, behaviour, collisions, wrecks and the bust ring. */
export class Director implements System {
  /** Grudges from earlier runs: each nemesis uses its tactic this run and announces it. */
  grudges: Grudge[] = [];
  /** how many times slower the bust ring fills: 2 for somebody's first shifts */
  patience = 1;

  private ctx: GameCtx | null = null;
  private bus: Bus | null = null;
  private agents: Agent[] = [];
  private sense: Sense | null = null;
  private packs: Pack[] = [];
  private tiles: Tile[] = [];
  private navPool: ChaserNav[] = [];
  private nextId = 1;
  private tick = 0;
  private gapT = 0;
  private cd: Record<Solo, [number, number]> = { cop: [0, 0], uncle: [0, 0], rival: [0, 0] };
  private announced = new Set<ChaserKind>();
  private biteT = 0; private blockT = 0; private bustPing = 0; private opened = false;
  private special: { name: string; kinds: ChaserKind[]; from: number; until: number; pay: number } | null = null; private thrillAt = 0; private stirT = 0; private missT = 0; private specialT = 0; private specialN = 0; private rivalMet = false;

  reset(ctx: GameCtx): void {
    if (this.sense === null || this.ctx?.map !== ctx.map) this.survey(ctx);
    if (this.bus !== ctx.bus) this.listen(ctx.bus);
    this.ctx = ctx;
    ctx.chasers.length = 0;
    this.agents = ctx.chasers as Agent[]; // the director is the only writer, so every entry is an Agent
    this.tick = 0; this.gapT = 0; this.biteT = this.bustPing = 0; this.blockT = 6; this.opened = this.rivalMet = false;
    this.special = null; this.specialT = D.specialAt; this.specialN = 0; this.thrillAt = this.stirT = this.missT = 0;
    for (const k of ['cop', 'uncle', 'rival'] as const) { this.cd[k][0] = 0; this.cd[k][1] = 4; }
    this.announced.clear();
    this.sense!.reset(ctx);
    const g = this.grudge('dogs');
    // A grudge naming a known pack belongs to it; any other name goes to the pack that opens the run.
    const owner = g ? this.packs.find((p) => p.land.name === g.name) ?? this.packs.find((p) => p.land.id === 'maidan') : undefined;
    for (const p of this.packs) {
      p.name = p === owner ? g!.name : p.land.name; p.line = p === owner ? g!.line : null; p.tactic = g ? g.tactic : null;
      if (p.stray) p.name = p.land.name;
      p.awakeNow = p.present = p.opener = p.pressing = false; p.chaseT = p.lostT = p.wakeCd = 0; p.awake = 0;
    }
    this.streamPacks(ctx, ctx.run.phase === 'title');
  }

  // ------------------------------------------------------------ set-up

  private survey(ctx: GameCtx): void {
    const { map } = ctx;
    this.sense = new Sense(map); this.navPool.length = 0; this.tiles.length = 0;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (map.solid(c, r)) continue;
      const ew = !map.solid(c - 1, r) && !map.solid(c + 1, r), ns = !map.solid(c, r - 1) && !map.solid(c, r + 1), ch = map.char(c, r);
      const wideX = r === 13 || r === 14 || r === 33 || r === 34, wideZ = c === 14 || c === 15;
      const x = colX(c), z = rowZ(r);
      const axis = wideX && wideZ ? null : wideX ? 'x' : wideZ ? 'z' : ew && !ns ? 'x' : ns && !ew ? 'z' : null;
      this.tiles.push({ x, z, ch, zone: map.zone(x, z), axis, street: '.=mcoq'.includes(ch) });
    }
    this.packs = map.dogs.map((land, id) => ({
      id, land, name: land.name, tactic: null, line: null, awakeNow: false, present: false, chaseT: 0, lostT: 0, wakeCd: 0, opener: false,
      near: 1e9, pressing: false, bites: 0, cx: land.x, cz: land.z, vx: 0, vz: 0, awake: 0,
      navs: land.beds.map((b) => { const n = new ChaserNav(map, 'open'); n.aim(b.x, b.z); return n; }), stray: false,
    }));
    // One more pack with no address: it turns up wherever the ride has gone quiet.
    this.packs.push({
      id: this.packs.length, land: { id: 'stray', name: STRAYS[0], x: 0, z: 0, r: 60, beds: [] }, name: STRAYS[0], tactic: null, line: null, awakeNow: false, present: false, chaseT: 0, lostT: 0, wakeCd: 0, opener: false,
      near: 1e9, pressing: false, bites: 0, cx: 0, cz: 0, vx: 0, vz: 0, awake: 0, navs: [new ChaserNav(map, 'open')], stray: true,
    });
  }

  private listen(bus: Bus): void {
    this.bus = bus;
    const thrill = () => { if (this.ctx) this.thrillAt = this.ctx.run.time; };
    for (const k of ['nearMiss', 'bite', 'chaserWreck', 'orderStolen', 'orderRecovered', 'orderDone', 'chaserWake', 'playerHurt', 'special'] as const) bus.on(k, thrill);
    bus.on('horn', (e) => {
      const ctx = this.ctx; if (!ctx || ctx.run.mode === 'free') return;
      const air = ctx.run.upgrades.includes('airhorn');
      for (const p of this.packs) {
        if (!p.present || p.awakeNow || p.wakeCd > 0) continue;
        if (this.agents.some((a) => a.packId === p.id && a.state === 'sleep' && hyp(a.x - e.x, a.z - e.z) < e.radius + 6)) this.wake(ctx, p, false);
      }
      for (const a of this.agents) {
        if (a.kind !== 'dogs' || a.dead || (a.state !== 'chase' && a.state !== 'eating')) continue;
        const dx = a.x - e.x, dz = a.z - e.z, d = hyp(dx, dz) || 1;
        if (d > e.radius) continue;
        const k = air ? 7 : 3.5;
        a.stun(air ? 2.4 : 0.4, air ? 9 * a.side : 0); a.vx = a.vx * 0.3 + (dx / d) * k; a.vz = a.vz * 0.3 + (dz / d) * k; a.hop(air ? 4 : 2);
      }
    });
    // The way out of the ring is a clean corner: the kick leaves him holding air.
    bus.on('driftBoost', (e) => {
      const ctx = this.ctx; if (!ctx || ctx.run.phase !== 'playing' || ctx.run.bust < 0.15) return;
      ctx.run.bust = Math.max(0, ctx.run.bust - D.shake[e.tier - 1]);
      for (const a of this.agents) if (a.kind === 'cop' && a.active && !a.parked && hyp(a.x - ctx.player.x, a.z - ctx.player.z) < D.bustRange + 1.5) a.stun(0.7, 5 * a.side);
      bus.emit('bustTick', { fill: ctx.run.bust }); bus.emit('popup', { text: 'Slipped the police', tone: 'good' });
    });
    bus.on('orderDone', (e) => {
      const ctx = this.ctx; if (!ctx || !e.result.delivered) return;
      for (const a of this.agents) {
        if (a.dead || a.state === 'sleep' || a.state === 'wrecked' || a.parked) continue;
        if (hyp(a.x - ctx.player.x, a.z - ctx.player.z) < 14) { a.stun(1.6, 4 * a.side); a.hop(2.5); }
      }
      ctx.run.bust = 0;
    });
  }

  private grudge(kind: ChaserKind): Grudge | null {
    const g = this.grudges.find((x) => x.kind === kind);
    return g && (TACTICS[kind] as readonly string[]).includes(g.tactic) ? g : null;
  }

  // ------------------------------------------------------------ the step

  step(ctx: GameCtx, dt: number): void {
    const s = this.sense; if (!s || this.ctx !== ctx) return;
    const { player: p, run } = ctx, free = run.mode === 'free', think = this.tick++ % D.think === 0, tdt = dt * D.think;
    s.record(ctx);
    this.biteT -= dt; this.gapT -= dt; this.blockT -= dt;
    if (think) {
      this.packsThink(ctx, tdt, free);
      if (!free) {
        for (let i = 0; i < SOLOS.length; i++) { const cd = this.cd[SOLOS[i]]; cd[0] -= tdt; cd[1] -= tdt; }
        if (this.tick % 12 === 1) { this.slots(ctx); if (run.phase === 'playing') this.pace(ctx); }
      }
    }
    const { agents } = this;
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i]; a.hold();
      if (a.dead) continue;
      if (a.state === 'sleep') { a.vx = a.vz = 0; continue; }
      this.clocks(ctx, a, dt);
      if (a.dead) continue;
      if ((this.tick + a.id) % D.think === 0) this.think(ctx, a, s, tdt);
      const hit = a.move(ctx, dt);
      if (hit && !a.limp && a.kind !== 'dogs') {
        // Lanes full of stalls forgive a car less.
        const limit = a.kind === 'uncle' && ctx.map.charAt(a.x, a.z) === 'm' ? 6 : a.spec.wreckAt;
        if (hit.speed > limit) this.crash(ctx, a, 'wall');
        else if (hit.speed > 5) { a.dazed = 2; if (a.phase === 'ram') a.setPhase('over', 0.5); }
      }
    }
    this.contacts(ctx, free);
    if (!free && run.phase === 'playing') this.misses(ctx, dt);
    if (!free) this.bust(ctx, dt);
    for (let i = agents.length - 1; i >= 0; i--) {
      const a = agents[i];
      if (!a.dead) continue;
      if (a.nav && a.kind !== 'dogs') this.navPool.push(a.nav);
      agents.splice(i, 1);
    }
  }

  private clocks(ctx: GameCtx, a: Agent, dt: number): void {
    a.age += dt; a.hitCd -= dt; a.oilCd -= dt; a.baitCd -= dt; a.biteCd -= dt; a.stealT -= dt; a.revT -= dt; a.ease -= dt;
    a.dazed = Math.max(0, a.dazed - dt);
    if (a.state === 'wrecked') { a.timer -= dt; if (a.timer <= 0) a.dead = true; }
    else if (a.state === 'stunned') { a.timer -= dt; if (a.timer <= 0) { a.state = 'chase'; a.spin = 0; a.lostT = 0; } }
    else if (a.state === 'eating') { a.timer -= dt; if (a.timer <= 0) { a.state = 'return'; a.age = 0; } }
    if (a.hasOrder) {
      const o = ctx.run.order;
      if (!o || o.stolenBy !== a.id) { a.hasOrder = false; if (a.phase === 'flee') a.setPhase('leave', 0); }
      else if ((a.carryT -= dt) <= 0) {
        // Gone. Orders ends it as stolen on its next step.
        o.lost = true; a.hasOrder = false; a.setPhase('leave', 0);
      }
    }
  }

  private think(ctx: GameCtx, a: Agent, s: Sense, dt: number): void {
    const p = ctx.player, d = hyp(p.x - a.x, p.z - a.z);
    if (a.state === 'wrecked') { a.alert = 0; return; }
    const loud = a.phase === 'flash' || a.phase === 'slam' ? 1 : a.state === 'chase' ? clamp(1.05 - d / 45, 0.1, a.kind === 'uncle' ? 0.6 : 0.9) : a.state === 'eating' ? 0.2 : 0.35;
    a.alert += (loud - a.alert) * (loud === 1 ? 1 : 0.25);
    this.oil(ctx, a);
    if (a.limp || a.pouncing) return;
    if (a.parked) {
      a.want = 0; a.alert = d < 40 ? 0.6 : 0.2;
      a.farT = d > 120 ? a.farT + dt : 0;
      if (a.farT > 3) { a.dead = true; return; }
      // The ambusher waits for a clean look, or for boredom.
      if (a.slot < 2 && ((d < 34 && ctx.map.sees(a.x, a.z, p.x, p.z)) || a.age > 14)) { a.parked = false; a.state = 'chase'; a.hop(1.5); }
      return;
    }
    if (a.kind === 'dogs') this.dog(ctx, a, s, d, dt); else this.solo(ctx, a, s, d, dt);
    if (a.limp || a.state === 'eating') return;
    if (ctx.run.ended === 'busted' && a.kind === 'cop' && d < 14) { this.pullOver(ctx, a); return; }
    if (a.kind !== 'dogs') dodge(ctx, a);
    mindWalls(ctx, a);
    if (a.ease > 0) a.want *= 0.75;
    if (!p.alive || ctx.run.phase === 'ending') a.want = Math.min(a.want, d < 7 ? 0 : 7);
    this.unstick(ctx, a, s, d, dt);
  }

  private solo(ctx: GameCtx, a: Agent, s: Sense, d: number, dt: number): void {
    const p = ctx.player, running = a.phase === 'flee' || a.phase === 'leave';
    a.farT = d > 95 && !a.hasOrder && !(a.kind === 'rival' && !running && ctx.run.order?.phase === 'toDrop') ? a.farT + dt : 0;
    if ((a.farT > 2.5 || (a.phase === 'leave' && d > 45)) && !this.inView(ctx, a.x, a.z)) {
      a.dead = true;
      if (a.slot < 2) this.cd[a.kind as Solo][a.slot] = a.phase === 'leave' ? D.respawn.rival : 1.5;
      return;
    }
    if (a.phase === 'leave' && a.kind !== 'rival') { travel(ctx, a, a.homeX, a.homeZ); a.want = hyp(a.homeX - a.x, a.homeZ - a.z) < 8 ? 0 : 13; return; }
    if (!running) {
      const bait = a.baitCd <= 0 ? smell(ctx, a) : null;
      if (bait) {
        a.tx = bait.x; a.tz = bait.z; a.want = Math.min(16, 4 + hyp(bait.x - a.x, bait.z - a.z) * 1.4); a.setPhase('none', 0);
        if (hyp(bait.x - a.x, bait.z - a.z) < 3) { a.state = 'search'; a.timer = 3.5; a.lastX = bait.x; a.lastZ = bait.z; a.lostZone = ctx.map.zone(p.x, p.z); a.baitCd = 13; }
        return;
      }
    }
    // Out of sight for a while means lost. The railway roof hides you even in a straight line.
    a.seen = ctx.map.sees(a.x, a.z, p.x, p.z) && (!s.roofed || d < 13);
    if (a.seen) { a.lostT = 0; s.look(a.spec.delay); a.lastX = s.x; a.lastZ = s.z; }
    else { a.lostT += dt; if (s.roofed || a.lostT < 0.1) a.lostZone = ctx.map.zone(p.x, p.z); if (a.lostT < 0.7) { a.lastX = p.x; a.lastZ = p.z; } }
    const guard = a.kind === 'rival' && (running || ctx.run.order?.phase === 'toDrop');
    if (a.state === 'chase' && !guard && a.lostT > (a.kind === 'uncle' ? 3 : 2.4) && d > 12) { a.state = 'search'; a.timer = ctx.rng.range(3, 5); a.setPhase('none', 0); a.cool = Math.max(a.cool, 0.8); }
    if (a.state === 'search') {
      if (a.seen && d < 34 && a.baitCd < 9.5) { a.state = 'chase'; return; }
      const ld = hyp(a.lastX - a.x, a.lastZ - a.z);
      if (ld > 5) { travel(ctx, a, a.lastX, a.lastZ); a.want = 14; }
      else { // looks left, looks right, scratches head
        const w = a.h + Math.sin(a.age * 2.2) * 1.2; a.tx = a.x + Math.sin(w) * 6; a.tz = a.z + Math.cos(w) * 6; a.want = 2.5;
      }
      if (ld < 14) a.timer -= dt; else a.timer -= dt * 0.4;
      if (a.timer <= 0) {
        ctx.bus.emit('chaserLost', { chaser: a, zone: a.lostZone });
        a.lostT = -2; a.state = 'chase';
        if (d > 60 && !this.inView(ctx, a.x, a.z)) { a.dead = true; this.cd[a.kind as Solo][Math.min(1, a.slot)] = 4; }
      }
      return;
    }
    if (!running) {
      // Far off, ride to where the player will be: cutting corners is how a slow bike catches a fast one.
      let t = d > 20 ? Math.min(1.8, d / 28) : 0;
      while (t > 0.2 && !ctx.map.drivable(p.x + p.vx * t, p.z + p.vz * t)) t -= 0.4;
      if (a.kind === 'rival') t = 0;
      s.route(a).aim(p.x + p.vx * Math.max(0, t), p.z + p.vz * Math.max(0, t));
    }
    if (a.kind === 'cop') copThink(ctx, a, s, d);
    else if (a.kind === 'uncle') uncleThink(ctx, a, s, d, dt);
    else {
      rivalThink(ctx, a, s, d);
      if (!running && this.canSteal(ctx, a) && ctx.run.phase === 'playing' && d < (a.tactic === 'faster_steal' ? 3.4 : D.snatch)
        && Math.abs(Math.sin(p.h) * (a.x - p.x) + Math.cos(p.h) * (a.z - p.z)) < d * 0.86) this.steal(ctx, a);
    }
  }

  /** Gotcha: the cop rolls up on your outside, nose level with yours, and parks. */
  private pullOver(ctx: GameCtx, a: Agent): void {
    const p = ctx.player, fx = Math.sin(p.h), fz = Math.cos(p.h), side = (a.x - p.x) * -fz + (a.z - p.z) * fx >= 0 ? 1 : -1;
    const gx = p.x - fz * side * 1.7 + fx * 0.4, gz = p.z + fx * side * 1.7 + fz * 0.4, behind = (gx - a.x) * fx + (gz - a.z) * fz;
    a.alert = 1;
    if (Math.sin(a.h) * fx + Math.cos(a.h) * fz < 0) { a.tx = a.x + Math.sin(a.h) * 6; a.tz = a.z + Math.cos(a.h) * 6; a.want = 0; return; } // met nose to nose: just stop
    // Always steer at a point up the road, so overshooting never turns him round.
    a.tx = gx + fx * 6; a.tz = gz + fz * 6;
    a.want = clamp(p.speed + behind * 4, 0, 14);
  }

  /** Nobody grinds in a corner: back off, turn, and if that fails, step out of trouble. */
  private unstick(ctx: GameCtx, a: Agent, s: Sense, d: number, dt: number): void {
    if (hyp(a.x - a.anchorX, a.z - a.anchorZ) > 4 || a.want < 3 || a.state === 'search') { a.anchorX = a.x; a.anchorZ = a.z; a.anchorT = 0; }
    else a.anchorT += dt;
    if (a.want > 3 && a.speed < 1.6 && a.revT <= 0) a.stuckT += dt; else if (a.speed > 3) a.stuckT = 0;
    if (a.stuckT > 0.6) {
      a.stuckT = 0; a.revT = a.kind === 'uncle' ? 0.95 : 0.55; if (a.phase === 'ram') a.setPhase('over', 0.3);
      a.revSign = angleDelta(a.h, Math.atan2(a.tx - a.x, a.tz - a.z)) > 0 ? 1 : -1;
    }
    if (a.anchorT > 3.2 && d > 6) {
      a.anchorT = 0;
      if (a.kind !== 'dogs' && !a.hasOrder && !this.inView(ctx, a.x, a.z)) { a.dead = true; this.cd[a.kind as Solo][Math.min(1, a.slot)] = 1; return; }
      const f = s.route(a), out = { x: 0, z: 0 };
      f.aim(ctx.player.x, ctx.player.z);
      if (f.next(a.x, a.z, out, 1)) { const h = Math.atan2(out.x - a.x, out.z - a.z); a.h = h; a.vx = Math.sin(h) * 6; a.vz = Math.cos(h) * 6; a.revT = 0; }
    }
  }

  // ------------------------------------------------------------ dogs

  private alive(): number { let n = 0; for (const a of this.agents) if (!a.dead) n++; return n; }

  /** Makes seats for n more by sending home sleeping packs nobody can see, furthest first. */
  private room(ctx: GameCtx, n: number): boolean {
    while (this.alive() > D.maxAlive - n) {
      let far: Pack | null = null, fd = 0;
      for (const k of this.packs) {
        if (!k.present || k.awakeNow || k.stray) continue;
        const d = hyp(k.land.x - ctx.player.x, k.land.z - ctx.player.z);
        if (d > fd && !this.agents.some((a) => a.packId === k.id && !a.dead && this.inView(ctx, a.x, a.z))) { fd = d; far = k; }
      }
      if (!far) return false;
      far.present = false; for (const a of this.agents) if (a.packId === far.id) a.dead = true;
    }
    return true;
  }

  /** Strays melt away as soon as they are out of the picture. */
  private scatter(ctx: GameCtx, k: Pack): void {
    let left = 0;
    for (const a of this.agents) if (a.packId === k.id && !a.dead) { if (this.inView(ctx, a.x, a.z)) left++; else a.dead = true; }
    if (!left) k.present = false;
  }

  /** Nothing has happened for a few seconds: somebody nearby takes an interest. */
  private stir(ctx: GameCtx): void {
    const { run, player: p } = ctx;
    if (run.time - this.thrillAt < D.quiet || run.time < this.stirT || run.calm > 3 || p.speed < 6) return;
    this.stirT = run.time + D.stirGap;
    if (!run.first) { this.gapT = 0; for (const k of ['cop', 'uncle', 'rival'] as const) this.cd[k][0] = Math.min(this.cd[k][0], 0.5); }
    for (const a of this.agents) if (a.kind === 'uncle' && a.state === 'chase' && a.phase === 'none' && !a.dead && hyp(a.x - p.x, a.z - p.z) < 40) { a.cool = 0; a.pressing = true; }
    const ax = p.x + p.vx * 1.5, az = p.z + p.vz * 1.5;
    let best: Pack | null = null, bd = 48;
    for (const k of this.packs) if (k.present && !k.stray && !k.awakeNow && k.wakeCd <= 0) for (const a of this.agents) if (a.packId === k.id && a.state === 'sleep' && !a.dead) { const d = hyp(a.x - ax, a.z - az); if (d < bd) { bd = d; best = k; } }
    if (best) { this.wake(ctx, best, true); if (best.awakeNow) return; }
    this.strays(ctx);
  }

  /** Three dogs out of a side street, just up the road from wherever this is. */
  private strays(ctx: GameCtx): void {
    const k = this.packs[this.packs.length - 1], p = ctx.player;
    if (!k?.stray || k.present || !this.room(ctx, D.strays)) return;
    const s = Math.max(1, p.speed), ux = p.vx / s, uz = p.vz / s, field = this.sense!.fields.open; field.aim(p.x, p.z);
    let best: Tile | null = null, bs = 1e9;
    for (let i = 0; i < this.tiles.length; i++) {
      const t = this.tiles[i], dx = t.x - p.x, dz = t.z - p.z;
      if (dx > 62 || dx < -62 || dz > 62 || dz < -62) continue;
      const d = hyp(dx, dz);
      if (d < 26 || d > 62 || t.ch === 's' || this.inView(ctx, t.x, t.z)) continue;
      const score = field.dist[ctx.map.tileAt(t.x, t.z)] * 4 - (dx * ux + dz * uz) * 0.9 + ctx.rng.range(0, 14);
      if (score < bs && this.clearOf(ctx, t.x, t.z)) { bs = score; best = t; }
    }
    if (!best) return;
    k.present = true; k.awakeNow = false; k.wakeCd = 0; k.name = ctx.rng.pick(STRAYS); k.land.x = best.x; k.land.z = best.z; k.navs[0].aim(best.x, best.z);
    for (let i = 0; i < D.strays; i++) {
      const a = new Agent(this.nextId++, 'dogs', k.name), ang = i * 2.1; a.packId = k.id; a.slot = i; a.side = i % 2 ? 1 : -1; a.nav = k.navs[0];
      a.place(best.x + Math.sin(ang) * 1.8, best.z + Math.cos(ang) * 1.8, Math.atan2(p.x - best.x, p.z - best.z)); a.contain(ctx); a.hold(); a.homeX = a.x; a.homeZ = a.z; a.state = 'sleep';
      this.agents.push(a);
    }
    this.wake(ctx, k, true);
  }

  /** A charge or a leap that only just misses is a close call like any other. */
  private misses(ctx: GameCtx, dt: number): void {
    const p = ctx.player; this.missT -= dt;
    const { agents } = this;
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i]; if (a.dead || a.kind === 'cop' || a.kind === 'rival') continue;
      const going = a.kind === 'dogs' ? a.pouncing : a.phase === 'ram';
      if (going) { a.missD = Math.min(a.missD, hyp(a.x - p.x, a.z - p.z)); a.missHp = Math.max(a.missHp, a.hitCd, a.biteCd > 1.2 ? 1 : 0); continue; }
      const d = a.missD, touched = a.missHp > 0; a.missD = 1e9; a.missHp = 0;
      if (touched || p.speed < 7 || this.missT > 0 || !p.alive || a.state === 'wrecked' || d > (a.kind === 'dogs' ? 1.9 : 4)) continue;
      this.missT = 3; ctx.bus.emit('nearMiss', { x: a.x, z: a.z, count: 1 });
    }
  }

  private dogsAlive(): number { let n = 0; for (const a of this.agents) if (a.kind === 'dogs' && !a.dead) n++; return n; }

  /** Packs exist only near the player, far outside the frame, so the budget goes where the eyes are. */
  private streamPacks(ctx: GameCtx, all: boolean): void {
    const p = ctx.player;
    for (const k of this.packs) {
      if (k.stray) { if (k.present && !k.awakeNow) this.scatter(ctx, k); continue; }
      const d = hyp(k.land.x - p.x, k.land.z - p.z);
      if (!k.present && (all || d < 118)) {
        let n = PACK_SIZE[k.land.id] ?? 4;
        if (ctx.run.condition === 'dog_day') n += 2;
        if (k.tactic === 'bigger_pack') n += 3;
        n = Math.min(n, D.maxDogs - this.dogsAlive(), D.maxAlive - this.alive());
        if (n < 3) continue;
        k.present = true; k.awakeNow = false; k.wakeCd = 0;
        const lane = k.tactic === 'ambush_lane' ? this.lane(k) : null;
        for (let i = 0; i < n; i++) {
          const a = new Agent(this.nextId++, 'dogs', k.name), bi = i % k.land.beds.length, bed = k.land.beds[bi];
          a.packId = k.id; a.tactic = k.tactic; a.slot = i; a.side = i % 2 ? 1 : -1; a.nav = k.navs[bi];
          const ang = (i / n) * 6.28 + ctx.rng.range(-0.4, 0.4), rad = ctx.rng.range(1.3, 3.4), at = lane && i % 2 ? lane : bed;
          a.place(at.x + Math.sin(ang) * rad, at.z + Math.cos(ang) * rad, ctx.rng.range(-3.1, 3.1));
          a.contain(ctx); a.hold(); a.homeX = a.x; a.homeZ = a.z; a.state = 'sleep';
          this.agents.push(a);
        }
      } else if (k.present && !all && d > 140 && !k.awakeNow) {
        k.present = false;
        for (const a of this.agents) if (a.packId === k.id) a.dead = true;
      }
    }
  }

  /** The far mouth of a lane in the territory, for dogs that hunt in pincers. */
  private lane(k: Pack): Tile | null {
    let best: Tile | null = null, bd = 18;
    for (const t of this.tiles) {
      if (!t.axis || t.ch === '=' || hyp(t.x - k.land.x, t.z - k.land.z) > k.land.r) continue;
      const d = Math.min(...k.land.beds.map((b) => hyp(t.x - b.x, t.z - b.z)));
      if (d > bd && d < 38) { bd = d; best = t; }
    }
    return best;
  }

  private packsThink(ctx: GameCtx, dt: number, free: boolean): void {
    const p = ctx.player, run = ctx.run;
    if (this.tick % 60 === 1) this.streamPacks(ctx, false);
    // The run opens with a chase: whichever pack lies along the way hears you coming.
    if (!free && !this.opened && run.phase === 'playing' && ctx.time > D.openAt) {
      this.opened = true;
      const ax = p.x + p.vx * 3.2, az = p.z + p.vz * 3.2;
      let best: Pack | null = null, bd = 75;
      for (const k of this.packs) if (k.present) for (const b of k.land.beds) { const d = hyp(b.x - ax, b.z - az); if (d < bd) { bd = d; best = k; } }
      if (best) this.wake(ctx, best, true);
    }
    const smelly = run.order?.phase === 'toDrop' && run.order.spec.traits.includes('smelly');
    const reach = run.time < D.openAt ? 0 : D.wakeRange + (smelly ? 12 : 0) + (run.heat >= 3 ? 7 : 0);
    for (let j = 0; j < this.packs.length; j++) {
      const k = this.packs[j]; if (!k.present) continue;
      k.wakeCd -= dt;
      let n = 0, x = 0, z = 0, vx = 0, vz = 0, near = 1e9, sees = false;
      for (let i = 0; i < this.agents.length; i++) {
        const a = this.agents[i]; if (a.packId !== k.id || a.dead) continue;
        const d = hyp(a.x - p.x, a.z - p.z);
        if (a.state === 'sleep') {
          if (!free && !k.awakeNow && k.wakeCd <= 0 && p.speed > D.wakeSpeed && d < reach && run.phase === 'playing') { this.wake(ctx, k, false); break; }
          continue;
        }
        if (a.state === 'return') continue;
        n++; x += a.x; z += a.z; vx += a.vx; vz += a.vz; near = Math.min(near, d); sees ||= a.seen;
      }
      if (!k.awakeNow) continue;
      k.awake = n; k.near = near;
      if (n === 0) { k.awakeNow = false; k.wakeCd = 6; continue; }
      k.cx = x / n; k.cz = z / n; k.vx = vx / n; k.vz = vz / n;
      k.chaseT += dt; k.lostT = sees ? 0 : k.lostT + dt;
      const leash = k.land.r * (k.tactic === 'long_leash' ? 1.6 : 1), out = hyp(k.cx - k.land.x, k.cz - k.land.z) > leash;
      if ((k.opener ? k.chaseT > D.openerTime : out || k.chaseT > 20) || k.lostT > (k.opener ? 6 : 3) || near > (k.opener ? 95 : 60) || k.bites >= (k.opener ? 2 : 3)) {
        let first: Agent | null = null;
        for (const a of this.agents) if (a.packId === k.id && a.state === 'chase') { a.state = 'return'; a.age = 0; first ??= a; }
        k.awakeNow = false; k.wakeCd = 7; k.pressing = false;
        if (first) ctx.bus.emit('chaserLost', { chaser: first, zone: ctx.map.zone(p.x, p.z) });
      }
    }
  }

  private wake(ctx: GameCtx, k: Pack, opener: boolean): void {
    let first: Agent | null = null;
    for (const a of this.agents) {
      if (a.packId !== k.id || a.dead || (a.state !== 'sleep' && a.state !== 'return')) continue;
      a.state = 'chase'; a.stamina = 1; a.cool = 0; a.age = 0; a.lostT = 0; a.seen = true; a.biteCd = 0.3; a.anchorT = 0;
      a.phaseT = opener ? 0.05 * a.slot : ctx.rng.range(0, 0.45); a.hop(3);
      first ??= a;
    }
    if (!first) return;
    k.awakeNow = true; k.bites = 0; k.chaseT = k.lostT = 0; k.opener = opener; k.cx = first.x; k.cz = first.z; k.vx = k.vz = 0;
    ctx.bus.emit('chaserWake', { chaser: first });
    if (k.line && !this.announced.has('dogs')) { this.announced.add('dogs'); ctx.bus.emit('chaserSpawn', { chaser: first, announced: k.line }); }
  }

  private dog(ctx: GameCtx, a: Agent, s: Sense, d: number, dt: number): void {
    const k = this.packs[a.packId], p = ctx.player;
    if (a.state === 'eating') { a.want = 0; return; }
    if (a.state === 'return') {
      const hd = hyp(a.homeX - a.x, a.homeZ - a.z);
      if (hd < 1.4) { a.state = 'sleep'; a.alert = 0; a.vx = a.vz = 0; return; }
      if ((a.age > 25 || d > 80) && !this.inView(ctx, a.x, a.z) && !this.inView(ctx, a.homeX, a.homeZ)) { a.place(a.homeX, a.homeZ, a.h); a.state = 'sleep'; return; }
      steerTo(ctx, a, a.homeX, a.homeZ, a.nav); a.want = hd < 4 ? 2 : 6.5; return;
    }
    // A dog that missed the pack's decision follows it home.
    if (!k.awakeNow) { a.state = 'return'; a.age = 0; return; }
    a.phaseT -= dt;
    a.seen = d < 14 || ctx.map.sees(a.x, a.z, p.x, p.z);
    const bait = smell(ctx, a);
    if (bait) {
      const bd = hyp(bait.x - a.x, bait.z - a.z);
      a.tx = bait.x; a.tz = bait.z; a.want = Math.min(14, 3 + bd * 2);
      if (bd < 1.5) { a.state = 'eating'; a.timer = bait.kind === 'biscuits' ? 4.5 : 3; a.want = 0; }
      return;
    }
    // Whoever is standing by the bone is dinner.
    let prey: Agent | null = null;
    for (let i = 0; i < ctx.items.length; i++) {
      const it = ctx.items[i]; if (it.kind !== 'bone') continue;
      let bd = hyp(p.x - it.x, p.z - it.z) + 4;
      for (const c of this.agents) if (c.kind !== 'dogs' && !c.dead) { const cd = hyp(c.x - it.x, c.z - it.z); if (cd < Math.min(bd, 30)) { bd = cd; prey = c; } }
    }
    a.pressing = k.pressing;
    s.route(a).aim(p.x, p.z);
    dogThink(ctx, a, s, d, dt, k, this.agents, prey);
    if (a.phaseT > 0) a.want = 0;
    if (prey && a.biteCd <= 0 && !prey.limp && hyp(prey.x - a.x, prey.z - a.z) < prey.r + 1.6) { a.biteCd = D.biteCd; prey.stun(0.9, 6 * a.side); }
  }

  // ------------------------------------------------------------ pacing

  /** The rectangle the camera can show, turned as the picture is, with a margin, led by the player's speed. */
  private inView(ctx: GameCtx, x: number, z: number): boolean {
    const p = ctx.player, dx = x - (p.x + p.vx * 0.62), dz = z - (p.z + p.vz * 0.62), down = downward(dx, dz);
    return Math.abs(across(dx, dz)) < 43 && down > -37 * FRAME.tall && down < 27 * FRAME.tall;
  }

  /** Two press, the rest hold back, and there is always a gap to dive through. */
  private slots(ctx: GameCtx): void {
    const p = ctx.player, toDrop = ctx.run.order?.phase === 'toDrop';
    // Deep into a shift a third one loses patience.
    const three = overtime(ctx) > 0.4;
    let k3 = 0, s3 = 1e9, k1 = 0, s1 = 1e9, k2 = 0, s2 = 1e9, sectors = 0, far: Agent | null = null, fd = 0;
    const offer = (key: number, score: number) => { if (score < s1) { s3 = s2; k3 = k2; s2 = s1; k2 = k1; s1 = score; k1 = key; } else if (score < s2) { s3 = s2; k3 = k2; s2 = score; k2 = key; } else if (score < s3) { s3 = score; k3 = key; } };
    const { agents, packs } = this;
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i]; if (!a.active || a.parked) continue;
      const dx = a.x - p.x, dz = a.z - p.z, d = hyp(dx, dz);
      if (d < 12) { sectors |= 1 << Math.floor(((Math.atan2(dx, dz) + Math.PI) / (Math.PI * 2)) * 7.999); if (d > fd) { fd = d; far = a; } }
      if (a.kind === 'dogs' || a.phase === 'flee' || a.phase === 'leave') continue;
      offer(a.id, d - (a.pressing ? 4 : 0) - (a.kind === 'uncle' && a.cool <= 0 ? 6 : 0) - (a.kind === 'rival' && toDrop ? 8 : 0));
    }
    for (let i = 0; i < packs.length; i++) { const k = packs[i]; if (k.awakeNow && k.awake > 0) offer(-1 - k.id, k.near - (k.pressing ? 4 : 0)); }
    for (let i = 0; i < packs.length; i++) { const k = packs[i]; k.pressing = k1 === -1 - k.id || k2 === -1 - k.id || (three && k3 === -1 - k.id); }
    for (let i = 0; i < agents.length; i++) { const a = agents[i]; if (a.kind !== 'dogs') a.pressing = a.id === k1 || a.id === k2 || (three && a.id === k3); }
    let free = 0; for (let i = 0; i < 8; i++) if (!(sectors & (1 << i))) free++;
    if (free < 2 && far) far.ease = 1;
  }

  private count(kind: Solo, slot: number): number { let n = 0; for (const a of this.agents) if (a.kind === kind && a.slot === slot && !a.dead) n++; return n; }

  private pace(ctx: GameCtx): void {
    const { run, player: p } = ctx, heat = run.heat;
    if (!p.alive || this.specials(ctx)) return;
    this.stir(ctx);
    if (run.calm > 0) return;
    const may = (k: ChaserKind) => !run.first || run.deliveries >= FIRST_AT[k];
    // The rival makes his entrance on the second order, whatever else is going on. He is too good a joke to save for experts.
    const o = run.order, worth = !!o && o.phase === 'toDrop' && o.stolenBy === null && hyp(o.drop.x - p.x, o.drop.z - p.z) >= 50;
    if (!this.rivalMet && run.deliveries > 0 && may('rival') && worth && this.count('rival', 0) === 0 && this.spawn(ctx, 'rival', 0)) { this.gapT = D.gap; return; }
    if (this.gapT > 0) return;
    let crowd = 0;
    for (const a of this.agents) if (a.active && !a.parked && hyp(a.x - p.x, a.z - p.z) < 15) crowd++;
    if (crowd >= D.nearCrowd + (overtime(ctx) > 0.4 ? 1 : 0) || run.time < 2.5) return;
    const cop = this.grudge('cop')?.tactic, uncle = this.grudge('uncle')?.tactic, early = run.condition === 'vip_movement' ? 1 : 0;
    const wants: [Solo, 0 | 1, number][] = WANTS;
    wants[0][2] = 2 - early; wants[1][2] = uncle === 'spawn_on_sight' ? 2 : 3; wants[2][2] = (cop === 'early_backup' ? 3 : 4) - early; wants[3][2] = 4;
    for (const [kind, slot, at] of wants) {
      if (!may(kind) || (run.first && slot === 1 && run.deliveries < 4)) continue;
      // A first shift meets each of them on time, whatever the flames say.
      if ((heat < at && !(run.first && slot === 0)) || this.cd[kind][slot] > 0 || this.count(kind, slot) > 0) continue;
      // The rival only turns up when there is something worth stealing.
      if (kind === 'rival' && !worth) continue;
      if (this.spawn(ctx, kind, slot)) { this.gapT = heat >= 5 ? 2.2 : D.gap; return; }
    }
    if (this.blockT <= 0 && heat >= 2 && (!run.first || run.deliveries >= 3) && (cop === 'roadblock_favourite' || heat >= 5)) {
      const zone = cop === 'roadblock_favourite' ? favouriteZone(ctx) : 'main';
      this.blockT = this.count('cop', 2) === 0 && this.roadblock(ctx, zone) ? 24 : 1.5;
    }
  }

  /** Runs the late shift. True while a special is on, so nobody else turns up. */
  private specials(ctx: GameCtx): boolean {
    const { run, player: p } = ctx, s = this.special;
    if (s) {
      let left = 0;
      if (s.kinds.includes('dogs')) for (const k of this.packs) if (k.awakeNow) left++;
      for (const a of this.agents) if (a.slot >= SPECIAL_SEAT && a.kind !== 'dogs' && s.kinds.includes(a.kind) && a.state !== 'wrecked' && !a.dead) left++;
      const thief = this.agents.some((a) => a.hasOrder);
      if (left && (run.time < s.until || thief)) return true;
      this.special = null; this.specialN++;
      // Once every flame is lit they come like buses, start to start.
      this.specialT = run.heat >= 5 ? Math.max(run.time + 5, s.from + D.specialEvery) : run.time + D.specialGap;
      for (const a of this.agents) if (a.slot >= SPECIAL_SEAT && a.kind !== 'dogs') this.dismiss(a);
      // Outlasting them pays, and pays more each time. Leaving none standing pays double.
      const wiped = !left && s.kinds[0] !== 'dogs', pay = s.pay * (wiped ? 2 : 1);
      run.earnings += pay; run.specialPay += pay;
      ctx.bus.emit('specialEnd', { kind: s.kinds[0], name: s.name, wiped, pay });
      return true;
    }
    if (run.time < this.specialT || run.heat < 4 || run.calm > 0 || this.agents.some((a) => a.hasOrder)) return false;
    // The seed picks who comes first, then they take turns. The fleet needs a bag to fight over.
    const o = run.order, bag = !!o && o.phase === 'toDrop' && hyp(o.drop.x - p.x, o.drop.z - p.z) > 60;
    const n = this.specialN, turn = (run.seed >>> 3) + n, duo = n >= D.comboFrom && (n - D.comboFrom) % 2 === 0 ? COMBOS[(turn >>> 1) % COMBOS.length] : null;
    const next = duo ?? SPECIALS[turn % SPECIALS.length], kinds: ChaserKind[] = duo ? duo.kinds : [SPECIALS[turn % SPECIALS.length].kind];
    if (kinds.includes('rival') && !bag) { if (run.time > this.specialT + 6) this.specialN++; return false; }
    // Three to begin with, one more every second time.
    const crew = Math.min(D.crewMax, 3 + (n >> 1));
    let came = 0;
    kinds.forEach((kind, i) => {
      if (i && !came) return;
      if (kind === 'dogs') { for (const k of this.packs) if (k.present && !k.awakeNow) { this.wake(ctx, k, true); if (k.awakeNow) came++; } if (!came || i) this.strays(ctx); if (this.packs[this.packs.length - 1].awakeNow) came++; return; }
      const seat = SPECIAL_SEAT + i * D.crewMax, was = this.agents.length;
      if (!this.spawn(ctx, kind, seat)) return;
      came++;
      const lead = this.agents[was];
      for (let j = 1; j < (duo ? 3 : crew); j++) this.spawn(ctx, kind, seat + j, lead, duo ? DEFAULT_NAME[kind][1] : next.name);
    });
    if (!came) { if (kinds[0] === 'dogs') this.specialN++; return false; }
    for (const a of this.agents) if (a.kind !== 'dogs' && a.slot < 2 && !a.parked) this.dismiss(a);
    const seconds = kinds[0] === 'dogs' ? D.openerTime : D.specialFor + (duo ? 3 : 0), pay = (D.specialPay + D.specialStep * n) * (duo ? 1.5 : 1);
    this.special = { name: next.name, kinds, from: run.time, until: run.time + seconds, pay };
    ctx.bus.emit('special', { kind: kinds[0], name: next.name, call: next.call, seconds, reward: pay });
    return true;
  }

  /** Done for now: peels off and rides home. */
  private dismiss(a: Agent): void { if (a.state !== 'wrecked' && !a.dead) { if (a.state === 'search') a.state = 'chase'; a.setPhase('leave', 0); } }

  private clearOf(ctx: GameCtx, x: number, z: number): boolean {
    for (const v of ctx.vehicles) if (hyp(v.x - x, v.z - z) < v.halfLen + v.r + 3.5) return false;
    for (const a of this.agents) if (hyp(a.x - x, a.z - z) < 4) return false;
    return true;
  }

  private spawn(ctx: GameCtx, kind: Solo, slot: number, lead: Agent | null = null, name = ''): boolean {
    if (!this.room(ctx, 1)) return false;
    const p = ctx.player, g = !lead && (slot !== 1 || kind !== 'cop') ? this.grudge(kind) : null;
    const wait = kind === 'cop' && g?.tactic === 'wait_at_favourite' && !this.announced.has('cop'), zone = wait ? favouriteZone(ctx) : null;
    const field = this.sense!.fields.road; field.aim(p.x, p.z);
    // A lone rival sets off from near the customer, so he is there first.
    const door = kind === 'rival' && !lead && slot === 0 ? ctx.run.order?.drop : null;
    let best: Tile | null = null, bs = 1e9;
    const far = zone || door ? 170 : D.spawnMax;
    for (let i = 0; i < this.tiles.length; i++) {
      const t = this.tiles[i], ex = t.x - p.x, ez = t.z - p.z;
      if (ex > far || ex < -far || ez > far || ez < -far) continue; // most of the city, for the price of a glance
      const d = hyp(ex, ez);
      if (d < D.spawnMin || d > far || (zone ? t.zone !== zone : !t.street) || this.inView(ctx, t.x, t.z)) continue;
      // Short ways in, real roads first, never twice the same corner.
      const score = lead ? hyp(t.x - lead.x, t.z - lead.z) : door ? Math.abs(hyp(t.x - door.x, t.z - door.z) - 25) : zone ? d : field.dist[ctx.map.tileAt(t.x, t.z)] * 5 + (t.ch === 'm' || t.ch === 'c' ? 30 : 0) + ctx.rng.range(0, 40)
        - ((t.x - p.x) * p.vx + (t.z - p.z) * p.vz) / Math.max(6, p.speed) * 0.7; // ahead beats behind
      if (score < bs && this.clearOf(ctx, t.x, t.z)) { bs = score; best = t; }
    }
    if (!best) return false;
    const a = new Agent(this.nextId++, kind, lead ? name : g?.name ?? DEFAULT_NAME[kind][slot === 1 ? 1 : 0]);
    a.slot = slot; a.tactic = g?.tactic ?? null; a.side = slot % 5 ? -1 : 1; a.nav = this.nav(ctx, kind === 'rival' ? 'open' : 'road');
    const out = { x: p.x, z: p.z }; field.next(best.x, best.z, out, 1);
    a.place(best.x, best.z, Math.atan2(out.x - best.x, out.z - best.z), wait ? 0 : 12);
    a.homeX = best.x; a.homeZ = best.z; if (kind === 'rival') this.rivalMet = true;
    a.lastX = p.x; a.lastZ = p.z; a.lostZone = ctx.map.zone(p.x, p.z); a.cool = lead ? 1 + (slot - SPECIAL_SEAT) * 0.8 : 1; a.lostT = -5;
    if (wait) { a.parked = true; a.state = 'search'; a.timer = 99; }
    this.agents.push(a);
    if (lead) return true;
    let line: string | null = null;
    if (g && !this.announced.has(kind)) { this.announced.add(kind); line = g.line; }
    ctx.bus.emit('chaserSpawn', { chaser: a, announced: line });
    return true;
  }

  private nav(ctx: GameCtx, style: 'open' | 'road'): ChaserNav {
    const n = this.navPool.pop() ?? new ChaserNav(ctx.map, style);
    if (n.style !== style) n.restyle(style);
    return n;
  }

  /** Two police bikes broadside across a road, with room to thread either side. */
  private roadblock(ctx: GameCtx, zone: ZoneId): boolean {
    if (!this.room(ctx, 2)) return false;
    const p = ctx.player, goal = ctx.run.order ? (ctx.run.order.phase === 'toDrop' ? ctx.run.order.drop : ctx.run.order.pickup) : p;
    let best: Tile | null = null, bs = 1e9;
    for (const t of this.tiles) {
      if (t.zone !== zone || !t.axis) continue;
      const d = hyp(t.x - p.x, t.z - p.z);
      if (d < 45 || d > 115 || this.inView(ctx, t.x, t.z)) continue;
      const score = d + hyp(t.x - goal.x, t.z - goal.z); // on the way to where you are going
      if (score < bs && this.clearOf(ctx, t.x, t.z)) { bs = score; best = t; }
    }
    if (!best) return false;
    const m = ctx.map, row = m.row(best.z), wide = row === 13 || row === 14 || row === 33 || row === 34 ? 'x' : m.col(best.x) === 14 || m.col(best.x) === 15 ? 'z' : null;
    // Never hidden under the railway: stand in the light, on the side you come from.
    const roof = best.ch === 'u' ? (p.x > best.x ? 13 : -13) : 0;
    if (roof && this.inView(ctx, best.x + roof, best.z)) return false;
    const cx = wide === 'z' ? colX(14) + 5 : best.x + roof, cz = wide === 'x' ? rowZ(row < 20 ? 13 : 33) + 5 : best.z, off = wide ? 4 : 1.9, along = best.axis === 'x';
    for (let i = 0; i < 2; i++) {
      const o = i ? off : -off, a = new Agent(this.nextId++, 'cop', 'Police roadblock');
      a.slot = 2 + i; a.nav = null; a.tactic = 'roadblock_favourite'; a.parked = true; a.state = 'search'; a.timer = 99;
      a.place(along ? cx : cx + o, along ? cz + o : cz, along ? (i ? 0 : Math.PI) : i ? Math.PI / 2 : -Math.PI / 2);
      this.agents.push(a);
    }
    return true;
  }

  // ------------------------------------------------------------ contact

  private oil(ctx: GameCtx, a: Agent): void {
    if (!ctx.items.length || a.oilCd > 0 || a.parked || a.speed < 4) return;
    for (const it of ctx.items) {
      if (it.kind !== 'oil') continue;
      const dx = it.x - a.x, dz = it.z - a.z, r = it.r + a.r * 0.6;
      if (dx * dx + dz * dz > r * r) continue;
      a.oilCd = 2.5;
      if (a.kind !== 'dogs' && a.speed > 15.5) this.wreck(ctx, a, 'item'); else a.stun(1.4, 11 * a.side);
      return;
    }
  }

  private wreck(ctx: GameCtx, a: Agent, by: WreckedBy): void {
    if (a.state === 'wrecked' || a.dead) return;
    if (a.kind === 'dogs') { a.stun(1.5, 12 * a.side); a.hop(4.5); return; }
    if (a.hasOrder) this.recover(ctx, a);
    a.state = 'wrecked'; a.timer = D.wreckTime; a.parked = false; a.setPhase('none', 0); a.alert = 0;
    a.spin = (a.kind === 'uncle' ? 6.5 : 11) * (a.id % 2 ? 1 : -1); a.mass *= 0.4; a.hop(a.kind === 'uncle' ? 4 : 5.5);
    if (a.slot < 2) this.cd[a.kind as Solo][a.slot] = D.respawn[a.kind as Solo] * (ctx.run.heat >= 5 ? 0.6 - 0.35 * overtime(ctx) : 1);
    // A crash nobody could see should not freeze the frame or pay out.
    if (hyp(a.x - ctx.player.x, a.z - ctx.player.z) < 55) ctx.bus.emit('chaserWreck', { chaser: a, by, x: a.x, z: a.z });
  }

  /** Mistakes happen where they can be enjoyed: off screen a crash is only a delay. */
  private crash(ctx: GameCtx, a: Agent, by: 'wall' | 'traffic'): void {
    if (hyp(a.x - ctx.player.x, a.z - ctx.player.z) < 36) this.wreck(ctx, a, by); else a.stun(0.4, 2 * a.side);
  }

  private canSteal(ctx: GameCtx, a: Agent): boolean {
    const o = ctx.run.order;
    return a.kind === 'rival' && a.stealT <= 0 && a.state === 'chase' && !a.hasOrder && a.phase === 'none' && !!o && o.phase === 'toDrop' && o.stolenBy === null && ctx.player.alive;
  }

  private steal(ctx: GameCtx, a: Agent): void {
    ctx.run.order!.stolenBy = a.id; a.hasOrder = true; a.carryT = ctx.run.first ? CFG.order.first.carry : D.carry; a.took = a.carryT; a.setPhase('flee', 0); a.homeX = a.x; a.homeZ = a.z;
    ctx.bus.emit('orderStolen', { chaser: a });
  }

  private recover(ctx: GameCtx, a: Agent): void {
    const o = ctx.run.order;
    a.hasOrder = false; a.stealT = 7; a.setPhase('none', 0);
    if (o && o.stolenBy === a.id) { o.stolenBy = null; ctx.bus.emit('orderRecovered', {}); }
  }

  private contacts(ctx: GameCtx, free: boolean): void {
    const { agents } = this, { vehicles } = ctx, p = ctx.player, n = agents.length;
    for (let i = 0; i < n; i++) {
      const a = agents[i];
      if (a.dead) continue;
      const ahl = a.spec.halfLen, dx = p.x - a.x, dz = p.z - a.z, pr = ahl + a.r + p.r + 0.4;
      if (dx * dx + dz * dz < pr * pr) this.meetPlayer(ctx, a, free);
      if (a.state === 'sleep') continue;
      const ax = ahl > 0 ? Math.sin(a.h) * ahl : 0, az = ahl > 0 ? Math.cos(a.h) * ahl : 0, ac = ahl > 0 ? 2 : 1;
      let shoved = false;
      for (let q = 0; q < vehicles.length; q++) {
        const v = vehicles[q], vx = v.x - a.x, vz = v.z - a.z, rr = ahl + a.r + v.halfLen + v.r;
        if (vx * vx + vz * vz > rr * rr) continue;
        const bx = Math.sin(v.h) * v.halfLen, bz = Math.cos(v.h) * v.halfLen;
        let hard = 0;
        // Three circles along the vehicle so a bike cannot slip through the middle of a bus.
        for (let k = 0; k < ac; k++) for (let m = -1; m <= 1; m++) {
          const hit = collideBodies(a, v, 0.35, k ? -ax : ax, k ? -az : az, bx * m, bz * m);
          if (hit) { shoved = true; if (hit.speed > hard) hard = hit.speed; }
        }
        if (hard > 4 && a.hitCd <= 0) {
          a.hitCd = 0.35; if (v.kind !== 'bus' && hard > 6) v.shunted = Math.max(v.shunted, clamp(hard / 12, 0.4, 1.3));
          if (hyp(a.x - p.x, a.z - p.z) < 60 && !a.limp) ctx.bus.emit('vehicleHit', { vehicle: v, strength: hard });
          if (a.kind === 'dogs') { if (hard > 7) this.wreck(ctx, a, 'traffic'); }
          else if (hard > a.spec.wreckAt + 1.5) this.crash(ctx, a, 'traffic');
          else if (hard > 7 && !a.limp && (a.kind !== 'rival' || hyp(a.x - p.x, a.z - p.z) < 36)) a.stun(0.6, 3.5 * a.side);
          else a.dazed = 2;
        }
      }
      for (let j = i + 1; j < n; j++) {
        const b = agents[j];
        if (b.dead || b.state === 'sleep') continue;
        const bhl = b.spec.halfLen, ex = b.x - a.x, ez = b.z - a.z, rr = ahl + a.r + bhl + b.r;
        if (ex * ex + ez * ez > rr * rr) continue;
        const bx = Math.sin(b.h) * bhl, bz = Math.cos(b.h) * bhl, bc = bhl > 0 ? 2 : 1;
        let hard = 0;
        for (let k = 0; k < ac; k++) for (let m = 0; m < bc; m++) {
          const hit = collideBodies(a, b, 0.45, k ? -ax : ax, k ? -az : az, m ? -bx : bx, m ? -bz : bz);
          if (hit) { shoved = true; if (hit.speed > hard) hard = hit.speed; }
        }
        if (hard > 0) { b.contain(ctx); this.meet(ctx, a, b, hard); }
      }
      if (shoved) a.contain(ctx);
    }
  }

  /** They get in each other's way. That is the joke, and the payout. */
  private meet(ctx: GameCtx, a: Agent, b: Agent, hard: number): void {
    const dogs = a.kind === 'dogs' || b.kind === 'dogs';
    if (dogs) {
      if (a.kind === b.kind) return;
      const dog = a.kind === 'dogs' ? a : b;
      if (hard > 7 && !dog.limp) this.wreck(ctx, dog, 'chaser');
      return;
    }
    if (a.hitCd > 0 && b.hitCd > 0) return;
    a.hitCd = b.hitCd = 0.3;
    // A special that trips over itself before you have seen it is a joke nobody hears.
    if (a.slot >= SPECIAL_SEAT && b.slot >= SPECIAL_SEAT && hyp(a.x - ctx.player.x, a.z - ctx.player.z) > 30) return;
    if (hard > 8.5) {
      // The heavier one shrugs unless it was a proper smash.
      if (b.kind !== 'uncle' || hard > 15) this.wreck(ctx, b, 'chaser');
      if (a.kind !== 'uncle' || hard > 15) this.wreck(ctx, a, 'chaser');
    } else if (hard > 4.5) {
      if (!a.limp && a.kind !== 'uncle') a.stun(0.7, 4 * a.side);
      if (!b.limp && b.kind !== 'uncle') b.stun(0.7, -4 * b.side);
    }
    a.dazed = b.dazed = 2;
  }

  private meetPlayer(ctx: GameCtx, a: Agent, free: boolean): void {
    const p = ctx.player, playing = ctx.run.phase === 'playing' && p.alive;
    if (a.kind === 'dogs') { this.meetDog(ctx, a, free, playing); return; }
    const hl = a.spec.halfLen, sx = Math.sin(a.h) * hl, sz = Math.cos(a.h) * hl;
    const pvx = p.vx, pvz = p.vz, avx = a.vx, avz = a.vz;
    let hit = collideBodies(a, p, 0.4, sx, sz);
    if (hl > 0) { const h2 = collideBodies(a, p, 0.4, -sx, -sz); if (h2 && (!hit || h2.speed > hit.speed)) hit = h2; }
    if (!hit) return;
    a.contain(ctx);
    if (!playing) return;
    const pfx = Math.sin(p.h), pfz = Math.cos(p.h), c = hit.speed, ram = p.ramMul;
    const mine = pvx * hit.nx + pvz * hit.nz, theirs = -(avx * hit.nx + avz * hit.nz);
    if (a.state === 'wrecked') { if (c > 4 && a.hitCd <= 0) { a.hitCd = 0.4; ctx.bus.emit('impact', { x: hit.x, z: hit.z, strength: Math.min(c, 5), with: 'chaser', nx: -hit.nx, nz: -hit.nz, heavy: false }); } return; }
    if (a.hasOrder && a.carryT < a.took - 0.8 && c > 1) { this.recover(ctx, a); if (c * ram < 8.5) a.stun(1.5, 9 * a.side); }
    else if (this.canSteal(ctx, a) && Math.abs(pfx * hit.nx + pfz * hit.nz) < 0.86) { this.steal(ctx, a); a.hitCd = 0.8; }
    if (a.hitCd > 0 || c < 2.2) return;
    a.hitCd = 0.3;
    const charge = a.kind === 'uncle' && (a.phase === 'ram' || a.phase === 'over' || a.phase === 'slam') && c > 5.5 && (theirs > 2 || a.phase === 'slam');
    const heavy = charge;
    // The police do not break scooters, they arrest people: a ram is a hand on the collar.
    if (a.kind === 'cop' && !a.parked && a.state === 'chase' && a.phase !== 'leave' && c > 5 && theirs > 2 && p.invuln <= 0) { ctx.run.bust = Math.min(1, ctx.run.bust + lerp(D.grab[0], D.grab[1], this.late(ctx)) / this.mercy(ctx)); this.bustPing = 0; }
    const won = !heavy && !a.parked && mine * ram > theirs + 2 && c * ram > (a.kind === 'uncle' ? 15 : 8.5);
    if (charge) { a.setPhase('over', 0.7); a.dazed = 2; }
    const braced = heavy && p.invuln <= 0 && ctx.run.upgrades.includes('helmet');
    ctx.bus.emit('impact', { x: hit.x, z: hit.z, strength: won ? Math.min(c, 6.8) : c, with: 'chaser', nx: -hit.nx, nz: -hit.nz, heavy: heavy || (a.parked && c > CFG.scooter.heavyHit) });
    if (won || braced || (a.parked && c > 7)) this.wreck(ctx, a, 'player');
  }

  private meetDog(ctx: GameCtx, a: Agent, free: boolean, playing: boolean): void {
    const p = ctx.player, dx = a.x - p.x, dz = a.z - p.z, d = hyp(dx, dz) || 1;
    const front = (Math.sin(p.h) * dx + Math.cos(p.h) * dz) / d, touch = d < a.r + p.r;
    if (a.state === 'sleep') {
      if (!touch) return;
      if (!free && playing) { const k = this.packs[a.packId]; if (!k.awakeNow) this.wake(ctx, k, false); }
    }
    // A sliding back wheel sweeps ankle-biters aside: drifting is how you shake a pack.
    const swept = p.drifting && p.skidding && d < a.r + p.r + 0.7 && playing && a.state === 'chase';
    if (((touch && front > 0.5) || swept) && p.speed > 9.5 && !a.limp) {
      // Bowled over: a yelp, a tumble, a wounded pride. He gets up.
      a.pouncing = false;
      const side = dx * -Math.cos(p.h) + dz * Math.sin(p.h) > 0 ? 1 : -1;
      const kick = p.speed * 0.8;
      if (free) { a.vx = 0; a.vz = 0; } else { a.stun(1.6, 13 * side); }
      a.vx = Math.sin(p.h) * kick - Math.cos(p.h) * side * 6; a.vz = Math.cos(p.h) * kick + Math.sin(p.h) * side * 6;
      a.hop(5);
      if (free) { a.x += (dx / d) * 0.8; a.z += (dz / d) * 0.8; }
      a.contain(ctx);
      if (playing && a.hitCd <= 0) { a.hitCd = 0.5; ctx.bus.emit('impact', { x: a.x, z: a.z, strength: 3.4, with: 'chaser', nx: -dx / d, nz: -dz / d, heavy: false }); }
      return;
    }
    if (touch && !a.limp) { collideBodies(a, p, 0.2); a.contain(ctx); }
    if (free || !playing || a.state !== 'chase' || a.biteCd > 0 || this.biteT > 0 || d > a.r + p.r + 0.3 || front > 0.62) return;
    a.biteCd = D.biteCd; this.biteT = 1.3; this.packs[a.packId].bites++; a.pouncing = false;
    ctx.bus.emit('bite', { x: a.x, z: a.z });
    // Got a mouthful of scooter, and the road that came with it.
    a.stun(0.8, 11 * a.side); a.vx *= 0.7; a.vz *= 0.7; a.hop(3);
  }

  /** How late in the shift it is, 0 to 1; see D.late. */
  private late(ctx: GameCtx): number { return clamp((ctx.run.time - D.late[0]) / D.late[1], 0, 1); }
  /** Newcomers get a slower ring, but not for ever. */
  private mercy(ctx: GameCtx): number { return lerp(this.patience, 1, this.late(ctx)); }

  /** Once a run the law drops its challan book. The ring empties, the bikes wobble and the scooter leaps away. */
  private letGo(ctx: GameCtx): void {
    const { run, player: p } = ctx;
    run.rescued = true; run.bust = 0.2; this.bustPing = 0;
    for (const a of this.agents) if (a.kind === 'cop' && a.active && !a.parked && hyp(a.x - p.x, a.z - p.z) < 14) { a.stun(1.8, 9 * a.side); a.hop(3); }
    p.boost = 0.9; p.boostAdd = 6.5; p.vx += Math.sin(p.h) * 6; p.vz += Math.cos(p.h) * 6;
    ctx.bus.emit('popup', { text: 'He dropped his challan book. Go!', tone: 'good' });
  }

  private bust(ctx: GameCtx, dt: number): void {
    const { run, player: p } = ctx;
    if (run.phase !== 'playing') return;
    let held = false;
    if (p.alive) for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (a.kind === 'cop' && a.state === 'chase' && a.phase !== 'leave' && !a.dead && hyp(a.x - p.x, a.z - p.z) < D.bustRange) { held = true; break; }
    }
    const before = run.bust;
    run.bust = held ? Math.min(1, before + dt / (p.speed < D.bustSpeed ? D.bustTime : D.bustGrab - 1.2 * overtime(ctx) - 0.6 * this.late(ctx)) / (run.time < 45 ? 1.4 : 1) / this.mercy(ctx)) : Math.max(0, before - dt / D.bustDecay);
    if (run.bust >= 1 && !run.rescued) this.letGo(ctx);
    this.bustPing -= dt;
    if (run.bust !== before && (this.bustPing <= 0 || run.bust === 0 || run.bust === 1)) { this.bustPing = 0.08; ctx.bus.emit('bustTick', { fill: run.bust }); }
  }
}

/** Reused every decision: kind, seat, heat it joins at. */
const WANTS: [Solo, 0 | 1, number][] = [['cop', 0, 2], ['uncle', 0, 3], ['cop', 1, 4], ['rival', 0, 3], ['uncle', 1, 4.5]];

/** Type guard for tools and tests that want to look inside. */
export const isAgent = (c: Chaser): c is Agent => c instanceof Agent;
