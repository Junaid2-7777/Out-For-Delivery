import type { ActiveOrder, GameCtx, OrderOutcome, OrderResult, OrderSpec, Spot, System } from '../types';
import type { ShiftWriter } from '../ai/writer';
import type { FlowField } from '../world/flow';
import { CFG } from '../game/config';
import { addHeat } from '../game/heat';
import { clamp, dist } from '../game/math';
import { Rng } from '../game/rng';

const O = CFG.order;

/** The first order of every run is handmade and simple, so a run starts with no waiting. */
const FIRST: Omit<OrderSpec, 'id'>[] = [
  { customer: 'Mrs. Fernandes', dish: 'Masala dosa, extra chutney', note: 'Straight up the avenue. Even you can manage.', traits: [], tipMult: 1, source: 'handmade' },
  { customer: 'Gym Bro Nikhil', dish: '12 boiled eggs', note: 'Need protein in 10 min or gains are cancelled.', traits: [], tipMult: 1.1, source: 'handmade' },
  { customer: 'Night-shift Priya', dish: 'Filter coffee x4', note: 'Stand-up in ten minutes. Please.', traits: [], tipMult: 1.1, source: 'handmade' },
];

/** The first order of the first shift: right at Station Road, then left at the college. Two corners in nine seconds. */
const VERY_FIRST: Omit<OrderSpec, 'id'> = { customer: 'Ammini Teacher', dish: 'Masala dosa, extra chutney', note: 'Right at Station Road, then left. Do not dawdle.', traits: [], tipMult: 1, source: 'handmade' };

/** Order lifecycle: pickup, drop, clock, condition, theft, pay and stars. */
export class Orders implements System {
  private near = false; private saved = false; private thief: Spot = { id: 'thief', name: '', zone: 'street', x: 0, z: 0, doorX: 0, doorZ: 0 };
  private lastDrop = '';
  /** Visits to each district, carried from shift to shift, so the jobs keep opening up new parts of the city. */
  private seen = new Map<string, number>();
  /** Its own stream, one per order, so a run's jobs never depend on how it was ridden. */
  private rng = new Rng(1);
  private count = 0;
  constructor(private writer: ShiftWriter, private route: FlowField) {}

  reset(ctx: GameCtx): void {
    ctx.run.order = null; this.lastDrop = ''; this.near = false;
    if (ctx.run.mode === 'daily') this.seen.clear(); // the daily starts everyone level
    this.count = 0; this.reseed(ctx);
    if (ctx.run.phase === 'title') return;
    const lesson = ctx.run.first ? ctx.map.drops.find((d) => d.id === 'd_college') : undefined;
    const spec: OrderSpec = { id: 'first', ...(lesson ? VERY_FIRST : FIRST[this.rng.int(0, FIRST.length - 1)]) };
    const pickup = ctx.map.pickups[0], drop = lesson ?? ctx.map.drops[0];
    this.make(ctx, spec, pickup, drop);
    this.collect(ctx, ctx.run.order!);
  }

  private make(ctx: GameCtx, spec: OrderSpec, pickup: Spot, drop: Spot): void {
    const d = this.pathLength(pickup, drop), cold = spec.traits.includes('cold');
    const limit = Math.max(O.minTime, O.slack + d * O.secondsPerMetre) * (cold ? 0.8 : 1) * (ctx.run.first ? O.first.time : 1);
    const order: ActiveOrder = {
      spec, pickup, drop, phase: 'toPickup', timeLimit: limit, timeLeft: limit, condition: 100,
      baseFare: Math.round((O.baseFare + d * O.farePerMetre) / 5) * 5,
      stopTimer: 0, stolenBy: null, honkedAtDrop: false, bites: 0, hits: 0, nearMisses: 0,
    };
    ctx.run.order = order; this.near = this.saved = false; this.lastDrop = drop.id;
    for (const s of [pickup, drop]) this.seen.set(s.zone, (this.seen.get(s.zone) ?? 0) + 1);
    ctx.bus.emit('orderNew', { order });
  }

  private pathLength(a: Spot, b: Spot): number { return Math.abs(a.x - b.x) + Math.abs(a.z - b.z); }

  private reseed(ctx: GameCtx): void { this.rng = new Rng(ctx.run.seed ^ Math.imul(++this.count, 0x9e3779b1)); }

  /** Next order: pickup close to the player, drop a good ride away. The daily picks by order number, so everyone gets the same jobs. */
  next(ctx: GameCtx): void {
    this.reseed(ctx);
    const daily = ctx.run.mode === 'daily', last = daily ? ctx.map.drops.find((d) => d.id === this.lastDrop) : null;
    const p = last ?? ctx.player, spec = this.writer.nextOrder(ctx), step = daily ? this.count - 2 : ctx.run.deliveries;
    const picks = [...ctx.map.pickups].filter((s) => dist(s.x, s.z, p.x, p.z) > 35).sort((a, b) => dist(a.x, a.z, p.x, p.z) - dist(b.x, b.z, p.x, p.z));
    // Left to the nearest shop, a run never leaves the old centre. So the second job lies straight along MG Road, in one of the two districts east of the line.
    const near = picks[this.rng.chance(0.7) ? 0 : 1] ?? ctx.map.pickups[0], east = ctx.run.seed & 1 ? 'p_bytes' : 'p_jalebi';
    const pickup = (!daily && !ctx.run.first && ctx.run.deliveries === 1 && picks.find((s) => s.id === east)) || near;
    const drops = ctx.map.drops.filter((d) => d.id !== this.lastDrop && this.pathLength(pickup, d) > 80 && this.pathLength(pickup, d) < 90 + 60 * (1 + step * 0.4));
    this.make(ctx, spec, pickup, this.fresh(drops.length ? drops : ctx.map.drops.filter((d) => this.pathLength(pickup, d) > 60)));
  }

  /** Draws one drop, favouring the districts that have had the fewest visits. */
  private fresh(list: Spot[]): Spot {
    const w = list.map((d) => 1 / (1 + (this.seen.get(d.zone) ?? 0)) ** 2);
    let left = this.rng.next() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i++) if ((left -= w[i]) <= 0) return list[i];
    return list[list.length - 1];
  }

  private collect(ctx: GameCtx, o: ActiveOrder): void {
    o.phase = 'toDrop'; o.timeLeft = o.timeLimit;
    const t = o.spec.traits;
    ctx.player.turnMul = t.includes('heavy') ? 0.84 : 1;
    ctx.player.ramMul = t.includes('heavy') ? 1.6 : 1;
    if (t.includes('vip')) addHeat(ctx.run, CFG.heat.vip);
    ctx.bus.emit('orderPickup', { order: o });
  }

  /** Where the rider should be heading. While the bag is stolen, that is the thief. */
  target(ctx: GameCtx): Spot | null {
    const o = ctx.run.order;
    if (o && o.stolenBy !== null) for (let i = 0; i < ctx.chasers.length; i++) { const c = ctx.chasers[i]; if (c.id === o.stolenBy) { this.thief.x = c.x; this.thief.z = c.z; return this.thief; } }
    return o ? (o.phase === 'toPickup' ? o.pickup : o.drop) : null;
  }

  damage(ctx: GameCtx, amount: number): void {
    const o = ctx.run.order;
    if (!o || o.phase !== 'toDrop' || o.stolenBy !== null || o.condition <= 0) return;
    let a = amount * (o.spec.traits.includes('fragile') ? O.fragile : 1) * (ctx.run.first ? O.first.damage : 1);
    // One knock too many leaves the bag hanging by a handle, once per order: a last chance instead of a surprise.
    if (!this.saved && o.condition - a <= 0) { this.saved = true; a = Math.max(0, o.condition - O.thread); ctx.bus.emit('popup', { text: 'Bag hanging by one handle', tone: 'bad' }); }
    // The opening order gets battered but never lost: the first customer always answers the door.
    o.condition = Math.max(o.spec.id === 'first' ? 8 : 0, o.condition - a);
    ctx.bus.emit('orderDamage', { amount: a, condition: o.condition });
    if (o.condition <= 0) this.finish(ctx, 'ruined');
  }

  step(ctx: GameCtx, dt: number): void {
    const o = ctx.run.order, p = ctx.player;
    if (!o || !p.alive) return;
    if (o.phase === 'toPickup') {
      if (dist(p.x, p.z, o.pickup.x, o.pickup.z) < O.pickupRadius + 1) this.collect(ctx, o);
      return;
    }
    o.timeLeft -= dt;
    if (o.spec.traits.includes('spill') && p.driftTime > 0.9) this.damage(ctx, 14 * dt);
    if (o.lost) { this.finish(ctx, 'stolen'); return; }
    if (o.stolenBy !== null) return;
    const d = dist(p.x, p.z, o.drop.x, o.drop.z);
    if (!this.near && this.route.metres(p.x, p.z) < O.nearAt) { this.near = true; ctx.bus.emit('orderNear', { order: o, distance: d }); }
    // Whoever stops a bike's length short for cash still gets paid: the customer walks over.
    const radius = (ctx.run.upgrades.includes('longarm') ? O.longArmRadius : O.dropRadius) + (o.spec.traits.includes('cash') && p.speed < O.cashSpeed ? 2.5 : 0);
    if (d < radius) {
      if (o.spec.traits.includes('cash')) {
        if (p.speed < O.cashSpeed) o.stopTimer += dt; else o.stopTimer = Math.max(0, o.stopTimer - dt);
        if (o.stopTimer < O.cashStop) return;
      }
      this.finish(ctx, o.timeLeft < 0 ? 'late' : o.condition < 45 ? 'damaged' : o.condition > 92 && o.timeLeft > o.timeLimit * 0.25 ? 'perfect' : 'good');
    } else o.stopTimer = 0;
    // Hopelessly late food is cancelled by the customer.
    if (o.timeLeft < -25) this.finish(ctx, 'ruined');
  }

  finish(ctx: GameCtx, outcome: OrderOutcome): void {
    const o = ctx.run.order;
    if (!o) return;
    const run = ctx.run, t = o.spec.traits, delivered = outcome !== 'ruined' && outcome !== 'stolen';
    const lateBy = Math.max(0, -o.timeLeft);
    const timeShare = clamp(o.timeLeft / o.timeLimit, 0, 1);
    let tip = 60 * o.spec.tipMult * (0.35 + timeShare * (t.includes('hot') ? 1.6 : 1)) * (o.condition / 100);
    if (t.includes('vip')) tip *= 3;
    if (lateBy > 0) tip *= t.includes('cold') ? 0 : 0.25;
    if (t.includes('quiet') && o.honkedAtDrop) tip = 0;
    tip *= 1 + t.length * 0.25;
    const mult = run.multiplier;
    const rush = run.mode === 'rush' ? 2 : 1;
    const pay = delivered ? Math.round((o.baseFare + tip) * mult * rush) : 0;
    let stars = outcome === 'perfect' ? 5 : outcome === 'good' ? 4 : outcome === 'late' ? (lateBy > 10 ? 2 : 3) : outcome === 'damaged' ? 2 : 1;
    if (t.includes('quiet') && o.honkedAtDrop) stars = Math.max(1, stars - 2);
    const result: OrderResult = {
      spec: o.spec, drop: o.drop, outcome, delivered, lateBy, condition: o.condition, pay, tip: delivered ? Math.round(tip) : 0,
      multiplier: mult, stars, honkedAtDrop: o.honkedAtDrop, bites: o.bites, hits: o.hits, review: null,
    };
    result.review = this.writer.reviewFor(ctx, o, result);
    run.results.push(result);
    run.order = null;
    ctx.player.turnMul = 1; ctx.player.ramMul = 1;
    if (delivered) { run.deliveries++; run.earnings += pay; } else run.failures++;
    ctx.bus.emit('orderDone', { result });
  }
}
