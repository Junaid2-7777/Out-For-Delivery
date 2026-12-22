import type { Chaser, ChaserKind, EndCause, GameCtx, ModeId, RunState, RunSummary, Settings, UpgradeId } from '../types';
import { WorldMap } from '../world/map';
import { FlowField } from '../world/flow';
import { FRAME } from '../world/frame';
import { Traffic } from '../world/traffic';
import { StreetLife } from '../world/street';
import { Director } from '../actors/director';
import { Parade } from '../actors/parade';
import { Scooter, type Controls } from '../actors/scooter';
import { Orders } from '../play/orders';
import { Scoring } from '../play/scoring';
import { Upgrades } from '../play/upgrades';
import { ShiftWriter } from '../ai/writer';
import { Store } from '../save/store';
import { Bus } from './bus';
import { CFG } from './config';
import { addHeat } from './heat';
import { angleDelta, clamp, hyp } from './math';
import { Rng, daySeed } from './rng';

const STEP = 1 / CFG.sim.hz;

/** The moments big enough for an impact frame, and how long its two drawings stay up, in seconds. */
export type Blow = 'crash' | 'chaser' | 'perfect' | 'special' | 'bust' | 'final';
export const BLOWS: Record<Blow, readonly [number, number]> = {
  crash: [0.07, 0.04], chaser: [0.065, 0.035], perfect: [0.065, 0.035], special: [0.07, 0.04], bust: [0.07, 0.04], final: [0.16, 0.1],
};
/** Seconds between two of them, so each stays an event. */
const BLOW_GAP = 4;
declare module '../types' {
  interface GameEvents {
    /** an impact frame starts; time stands still for `seconds`. n points from the culprit to the rider */
    blow: { cause: Blow; x: number; z: number; nx: number; nz: number; seconds: number };
  }
}

export function freshRun(mode: ModeId, seed: number): RunState {
  return {
    mode, seed, phase: 'title', time: 0, earnings: 0, multiplier: 1, multiplierHold: 0, heat: mode === 'rush' ? 3 : mode === 'free' ? 0 : 1,
    scooterHp: CFG.scooter.hp, maxHp: CFG.scooter.hp, bust: 0, ended: null, order: null, deliveries: 0, failures: 0, results: [], upgrades: [], active: null,
    stats: { nearMisses: 0, wrecks: 0, chaserOnChaser: 0, redLights: 0, bites: 0, topSpeed: 0, bestMultiplier: 1, bestDrift: 0, propsBroken: 0, distance: 0 },
    style: { leftTurns: 0, rightTurns: 0, driftTime: 0, zoneTime: {}, lostChasersAt: {} },
    metKinds: [], condition: 'clear_evening', calm: 0, first: false, specialPay: 0, rescued: false,
  };
}

/** Owns the simulation and the rules of a run. Knows nothing about rendering. */
export class Game {
  readonly ctx: GameCtx;
  readonly store = new Store();
  readonly writer: ShiftWriter;
  readonly route: FlowField;
  readonly traffic = new Traffic();
  readonly street = new StreetLife();
  readonly director = new Director();
  readonly parade = new Parade();
  readonly orders: Orders;
  readonly scoring: Scoring;
  readonly upgrades: Upgrades;
  /** 0..1 position between the last two fixed steps */
  alpha = 0;
  timeScale = 1;
  autopilot = false;
  private acc = 0;
  private hitStop = 0; private slowT = 0; private slowTo = 1;
  private slowReady = 0;
  private blowCd = 0; private due: { cause: Blow; x: number; z: number; nx: number; nz: number; wait: number; stop: number } | null = null; private hit = { x: 0, z: 0, nx: 1, nz: 0, at: -9 }; private downed = { x: 0, z: 0, at: -9 };
  private endT = 0; private offerT = -1; private lastHeat = 1; private patched = false; private summary: RunSummary | null = null;
  private pilot: Controls = { steer: 0, drift: false, brake: false, horn: false, use: false };
  private pilotAim = { x: 0, z: 0 }; private stuck = 0;
  onOffer: (c: UpgradeId[]) => void = () => {};
  onSummary: (s: RunSummary) => void = () => {};

  constructor() {
    const map = new WorldMap(), bus = new Bus(), seed = (Math.random() * 2 ** 31) | 0;
    this.ctx = { map, bus, rng: new Rng(seed), time: 0, run: freshRun('shift', seed), player: new Scooter(), chasers: [], vehicles: [], settings: this.store.data.settings, items: [] };
    this.route = new FlowField(map);
    this.writer = new ShiftWriter(this.ctx, this.store);
    this.orders = new Orders(this.writer, this.route);
    this.scoring = new Scoring(this.ctx);
    this.upgrades = new Upgrades(this.ctx);
    this.wire();
    this.store.leaving.push(() => this.bankBest());
  }

  private wire(): void {
    const { ctx } = this, { bus } = ctx, H = CFG.heat;
    bus.on('impact', (e) => {
      Object.assign(this.hit, { x: e.x, z: e.z, nx: e.nx, nz: e.nz, at: ctx.time });
      const o = ctx.run.order;
      if (ctx.run.phase !== 'playing') return;
      if (e.with === 'prop') return;
      if (o && e.strength > 6) { o.hits++; this.orders.damage(ctx, clamp((e.strength - 6) * CFG.order.knock, 2, 10)); }
      if (e.strength > 9) this.freeze(CFG.feel.hitStop * clamp(e.strength / 18, 0.5, 1.4));
      if (e.with === 'vehicle' && e.strength > 4) this.heat(H.vehicleHit);
      if (e.heavy) this.hurt(null); else if (e.strength > 7) this.scoring.halve(ctx, 'Ouch');
    });
    bus.on('bite', () => {
      const r = ctx.run; if (r.phase !== 'playing') return;
      this.freeze(0.03);
      r.stats.bites++; if (r.order) r.order.bites++;
      ctx.player.slowed = 0.55; this.orders.damage(ctx, CFG.order.bite); this.scoring.halve(ctx, 'Bitten');
    });
    bus.on('land', (e) => { if (e.strength > 5.5) this.orders.damage(ctx, (e.strength - 5) * 2.5); });
    bus.on('splash', () => { if (ctx.run.phase !== 'playing') return; this.scoring.halve(ctx, 'Splash'); bus.emit('popup', { text: 'Splash! Take a longer run-up', tone: 'bad' }); this.orders.damage(ctx, 15); });
    bus.on('redLight', () => { if (!ctx.run.upgrades.includes('tatkal')) this.heat(H.redLight); });
    bus.on('nearMiss', (e) => {
      // Slow motion is a treat, not a tax: only for a chain, and not again for a while.
      if (ctx.settings.slowmo && e.count >= 3 && ctx.time > this.slowReady) { this.slow(CFG.feel.nearMissSlow, CFG.feel.nearMissSlowTime); this.slowReady = ctx.time + CFG.feel.slowCooldown; }
    });
    bus.on('chaserWreck', (e) => {
      const p = ctx.player, dx = p.x - e.x, dz = p.z - e.z; Object.assign(this.downed, { x: e.x, z: e.z, at: ctx.time });
      // Two steps late, in case this was the last of a special, which is the bigger news.
      if (e.chaser.kind !== 'dogs' && hyp(dx, dz) < 24) this.blow('chaser', e.x, e.z, dx, dz, 0.09, 3); else this.freeze(0.09);
      if (ctx.settings.slowmo) this.slow(0.4, 0.26);
    });
    bus.on('playerHurt', (e) => {
      const p = ctx.player, h = this.hit, fresh = ctx.time - h.at < 0.1;
      if (e.hp > 0) this.blow('crash', fresh ? h.x : p.x, fresh ? h.z : p.z, fresh ? h.nx : -p.vx, fresh ? h.nz : -p.vz);
    });
    bus.on('specialEnd', (e) => { const p = ctx.player, d = this.downed, near = ctx.time - d.at < 1; if (e.wiped) this.blow('special', near ? d.x : p.x, near ? d.z : p.z, near ? p.x - d.x : 1, near ? p.z - d.z : 0); });
    bus.on('chaserWake', (e) => this.met(e.chaser.kind));
    bus.on('chaserSpawn', (e) => { if (e.chaser.kind !== 'dogs') this.met(e.chaser.kind); });
    bus.on('orderDone', (e) => {
      const r = ctx.run;
      if (e.result.delivered) this.bankTiers(e.result.multiplier);
      this.scoring.bank(ctx);
      if (e.result.outcome === 'perfect') this.blow('perfect', ctx.player.x, ctx.player.z, 1, 0);
      if (e.result.delivered) { this.heat(H.delivery); r.calm = H.relax; this.offerT = 0.85;
        // Once a shift, a flawless drop earns a repair: the way back from a bad minute is riding well.
        if (!this.patched && e.result.outcome === 'perfect' && r.scooterHp < r.maxHp) { this.patched = true; r.scooterHp++; bus.emit('popup', { text: 'Perfect drop: scooter patched up', tone: 'good' }); } }
      else if (r.failures >= CFG.order.maxFailures && r.mode !== 'free') this.end('deactivated', null);
      else this.offerT = -0.8; // no upgrade, but the next order still comes
    });
  }

  /** A big multiplier at the door pays in kind as well as cash. */
  private bankTiers(m: number): void {
    const r = this.ctx.run, at = CFG.score.bankAt, tier = m >= at[2] ? 3 : m >= at[1] ? 2 : m >= at[0] ? 1 : 0;
    if (!tier) return;
    r.earnings += CFG.score.bankPay * tier;
    if (tier >= 2 && r.active) r.active.charge = 1;
    if (tier >= 3) r.scooterHp = Math.min(r.maxHp, r.scooterHp + 1);
    this.ctx.bus.emit('bank', { tier: tier as 1 | 2 | 3, bonus: CFG.score.bankPay * tier });
  }

  private met(k: ChaserKind): void { if (!this.ctx.run.metKinds.includes(k)) this.ctx.run.metKinds.push(k); }
  heat(v: number): void { addHeat(this.ctx.run, v); }
  freeze(s: number): void { this.hitStop = Math.max(this.hitStop, s); }
  /** Asks for an impact frame. The biggest news of the moment wins; if it is too soon after the last one, only `stop` seconds of hit stop are left of it. */
  private blow(cause: Blow, x: number, z: number, nx: number, nz: number, stop = 0, wait = 0): void {
    const r = this.ctx.run, n = hyp(nx, nz) || 1, rank = (b: Blow) => Object.keys(BLOWS).indexOf(b);
    if (r.phase === 'title' || r.phase === 'summary' || (this.due && rank(this.due.cause) > rank(cause))) return;
    this.due = { cause, x, z, nx: nx / n, nz: nz / n, wait, stop };
  }
  private strike(): void {
    const d = this.due; if (!d || d.wait > 0) return; this.due = null;
    if (this.blowCd > 0) { this.freeze(d.stop); return; }
    const [a, b] = BLOWS[d.cause]; this.blowCd = BLOW_GAP; this.freeze(a + b + 0.04); // and a breath more, so nobody rides blind while the dots clear
    this.ctx.bus.emit('blow', { cause: d.cause, x: d.x, z: d.z, nx: d.nx, nz: d.nz, seconds: a + b });
  }
  slow(to: number, s: number): void { this.slowTo = to; this.slowT = Math.max(this.slowT, s); }

  /** A heavy hit. Chaser rams call this through the director's impact events. */
  hurt(by: Chaser | null): void {
    const { run: r, player: p, bus } = this.ctx;
    if (p.invuln > 0 || r.phase !== 'playing' || r.mode === 'free') return;
    // Everyone gets one delivery: the last segment holds for the first minute until something has been handed over.
    if (!r.deliveries && r.scooterHp === 1 && r.time < 60) { p.invuln = CFG.scooter.invuln; return; }
    r.scooterHp--; p.invuln = CFG.scooter.invuln;
    this.scoring.halve(this.ctx, 'Wrecked');
    this.orders.damage(this.ctx, CFG.order.hurt);
    if (r.phase !== 'playing') return;
    const near = by ?? this.nearestChaser(5);
    bus.emit('playerHurt', { hp: r.scooterHp, by: near?.kind ?? null, byName: near?.name ?? null });
    if (r.scooterHp <= 0) this.end('wrecked', near);
  }

  private nearestChaser(max: number): Chaser | null {
    let best: Chaser | null = null, bd = max;
    for (const c of this.ctx.chasers) { if (c.dead || c.state === 'sleep') continue; const d = hyp(c.x - this.ctx.player.x, c.z - this.ctx.player.z); if (d < bd) { bd = d; best = c; } }
    return best;
  }

  /** Whoever is actually alongside, never the bikes parked across the road. */
  private arrester(): Chaser | null {
    const p = this.ctx.player; let best: Chaser | null = null, bd = 1e9;
    for (const c of this.ctx.chasers) { if (c.kind !== 'cop' || c.dead || c.parked) continue; const d = hyp(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; best = c; } }
    return best;
  }

  /** Attract mode: the real game, ridden by the autopilot, behind the title. */
  attract(): void { this.setup('free'); this.autopilot = true; this.setPhase('title'); this.parade.start(this.ctx); }

  start(mode: ModeId): void {
    this.setup(mode); this.autopilot = false;
    this.setPhase('playing');
    this.ctx.run.condition = mode === 'daily' || mode === 'shift' ? this.writer.condition() : 'clear_evening';
    this.writer.beginRun(this.ctx);
    this.orders.reset(this.ctx);
    this.director.reset(this.ctx);
    this.traffic.opening(this.ctx);
    this.ctx.bus.emit('runStart', { mode });
  }

  /** A run left with R or from the pause screen still counts towards the personal best. */
  private bankBest(): void {
    const r = this.ctx.run, best = this.store.data.best, key = this.store.bestKey(r.mode);
    if (r.mode === 'free' || !['playing', 'paused', 'picking'].includes(r.phase) || r.earnings <= (best[key] ?? 0)) return;
    best[key] = r.earnings; this.store.save();
  }

  private setup(mode: ModeId): void {
    this.bankBest();
    const { ctx } = this, seed = mode === 'daily' ? daySeed() : (Math.random() * 2 ** 31) | 0;
    ctx.rng = new Rng(seed); ctx.time = 0; ctx.run = freshRun(mode, seed);
    // Only the plain shift goes easy on newcomers: the daily is the same city for everyone.
    const runs = mode === 'shift' ? this.store.data.runs : 99;
    ctx.run.first = runs === 0; this.director.patience = runs < 2 ? 2 : 1;
    const s = ctx.map.spawn; ctx.player.place(s.x, s.z, s.h, 9);
    this.hitStop = this.slowT = this.endT = this.slowReady = this.blowCd = 0; this.due = null; this.hit.at = this.downed.at = -9; this.offerT = -1; this.acc = 0; this.summary = null; this.patched = false;
    this.lastHeat = Math.floor(ctx.run.heat);
    // Personal grudges would make the daily a different city for everyone.
    this.director.grudges = mode === 'daily' ? [] : this.store.data.grudges;
    this.upgrades.reset(ctx); this.scoring.reset(); this.traffic.reset(ctx); this.street.reset(ctx); this.director.reset(ctx);
  }

  private setPhase(p: RunState['phase']): void { this.ctx.run.phase = p; this.ctx.bus.emit('phase', { phase: p }); }

  pause(on: boolean): void {
    if (on && this.ctx.run.phase === 'playing') this.setPhase('paused');
    else if (!on && this.ctx.run.phase === 'paused') this.setPhase('playing');
  }

  pick(id: UpgradeId): void {
    if (this.ctx.run.phase !== 'picking') return;
    this.upgrades.take(this.ctx, id); this.setPhase('playing'); this.orders.next(this.ctx);
  }

  setSettings(s: Settings): void { Object.assign(this.ctx.settings, s); this.store.data.settings = this.ctx.settings; this.store.save(); this.ctx.bus.emit('settings', this.ctx.settings); }

  end(cause: EndCause, by: Chaser | null): void {
    const { run: r, player: p, map, bus } = this.ctx;
    if (r.phase !== 'playing') return;
    p.alive = false; r.ended = cause; this.freeze(0.18);
    if (cause === 'wrecked') p.tumble();
    if (cause === 'wrecked' || cause === 'busted') {
      const h = this.hit, fresh = cause === 'wrecked' && this.ctx.time - h.at < 0.1, x = fresh ? h.x : by ? (p.x + by.x) / 2 : p.x, z = fresh ? h.z : by ? (p.z + by.z) / 2 : p.z;
      this.blow(cause === 'wrecked' ? 'final' : 'bust', x, z, fresh ? h.nx : by ? p.x - by.x : 1, fresh ? h.nz : by ? p.z - by.z : 0);
    }
    const d = this.store.data, key = this.store.bestKey(r.mode), best = d.best[key] ?? 0, before = d.rating;
    const delivered = r.results.length ? r.results.reduce((s, o) => s + o.stars, 0) / r.results.length : before;
    d.rating = clamp(before * 0.85 + delivered * 0.15, 1, 5);
    d.deliveries += r.deliveries; d.runs++;
    if (r.mode !== 'free' && r.earnings > best) d.best[key] = r.earnings;
    this.store.save();
    this.summary = {
      mode: r.mode, cause, by: by?.kind ?? null, byName: by?.name ?? null, zone: map.zone(p.x, p.z), earnings: r.earnings,
      best: Math.max(best, r.earnings), isBest: r.earnings > best && r.earnings > 0, time: r.time, deliveries: r.deliveries, results: r.results,
      stats: r.stats, style: r.style, metKinds: r.metKinds, specialPay: r.specialPay, ratingBefore: before, ratingAfter: d.rating,
    };
    this.endT = cause === 'quit' ? 0.01 : 1.9;
    this.setPhase('ending');
    bus.emit('runEnd', this.summary);
  }

  /** Advance by a real frame. Returns the scaled time that passed, for effects. */
  frame(real: number, controls: Controls): number {
    const { ctx } = this, r = ctx.run;
    real = Math.min(real, CFG.sim.maxFrame);
    if (r.phase === 'paused' || r.phase === 'summary') { this.timeScale = r.phase === 'paused' ? 0 : 0.12; if (r.phase === 'paused') return 0; }
    else if (r.phase === 'picking') this.timeScale = 0.03;
    else if (r.phase === 'ending') this.timeScale = 0.45;
    else this.timeScale = this.slowT > 0 ? this.slowTo : 1;
    this.slowT -= real; this.blowCd -= real;
    if (this.hitStop > 0) { this.hitStop -= real; this.strike(); return 0; }
    if (r.phase === 'ending' && (this.endT -= real) <= 0) { this.setPhase('summary'); this.onSummary(this.summary!); }
    const dt = real * this.timeScale;
    this.acc += dt;
    const c = this.autopilot ? this.drive() : controls;
    while (this.acc >= STEP) { this.acc -= STEP; this.step(c); }
    this.strike();
    this.alpha = FRAME.mix = this.acc / STEP;
    return dt;
  }

  private step(c: Controls): void {
    const { ctx } = this, r = ctx.run, playing = r.phase === 'playing';
    ctx.time += STEP; if (this.due) this.due.wait--;
    const t = this.orders.target(ctx);
    if (t) this.route.aim(t.x, t.z);
    ctx.player.step(ctx, c, STEP);
    this.traffic.step(ctx, STEP);
    this.street.step(ctx, STEP);
    if (r.phase !== 'title') this.director.step(ctx, STEP); else this.parade.step(ctx, STEP);
    if (!playing || r.phase !== 'playing') return;
    r.time += STEP; r.calm = Math.max(0, r.calm - STEP);
    this.upgrades.control(ctx, c.use, c.horn, c.brake, STEP);
    this.orders.step(ctx, STEP);
    this.scoring.step(ctx, STEP);
    this.heat(CFG.heat.perSecond * STEP);
    const level = Math.floor(r.heat);
    if (level !== this.lastHeat) { ctx.bus.emit('heat', { level, up: level > this.lastHeat }); this.lastHeat = level; }
    if (r.bust >= 1) { this.end('busted', this.arrester()); return; }
    if (this.offerT > 0) {
      this.offerT -= STEP;
      if (this.offerT <= 0) {
        this.offerT = -1;
        const choices = this.upgrades.offer(ctx);
        if (choices.length) { this.setPhase('picking'); ctx.bus.emit('upgradeOffer', { choices }); this.onOffer(choices); }
        else this.orders.next(ctx);
      }
    } else if (!r.order && this.offerT < 0 && this.offerT > -1) { this.offerT += STEP; if (this.offerT >= -0.01) { this.offerT = -1; this.orders.next(ctx); } }
  }

  /** Rides toward the order, or wanders between drops on the title screen. Also used by the test harness. */
  private drive(): Controls {
    const { ctx } = this, p = ctx.player, c = this.pilot, t = this.orders.target(ctx);
    if (!t) { const d = this.parade.goal(ctx); this.route.aim(d.x, d.z); }
    if (!this.route.next(p.x, p.z, this.pilotAim, 3)) { this.pilotAim.x = 0; this.pilotAim.z = 0; }
    if (t && hyp(t.x - p.x, t.z - p.z) < 14) { this.pilotAim.x = t.x; this.pilotAim.z = t.z; }
    const want = Math.atan2(this.pilotAim.x - p.x, this.pilotAim.z - p.z), d = angleDelta(p.h, want);
    this.stuck = p.speed < 2 ? this.stuck + 1 : 0;
    c.steer = this.stuck > 40 ? 1 : clamp(-d * 2.2, -1, 1);
    c.drift = Math.abs(d) > 0.75 && p.speed > 9; c.brake = !t && p.speed > 11.5; c.use = !!ctx.run.active && ctx.run.active.charge >= 1 && Math.floor(ctx.time * 2) % 2 === 0;
    if (ctx.run.order?.spec.traits.includes('cash') && t && ctx.run.order.phase === 'toDrop' && hyp(t.x - p.x, t.z - p.z) < 9) c.brake = true;
    return c;
  }
}
