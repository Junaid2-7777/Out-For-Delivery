/** Shift goals: three small dares per run, read from the event bus. */
import type { ActiveOrder, Chaser, GameCtx, GameEvents, Vehicle, VehicleKind } from '../types';
import type { CardGoal } from '../save/store';
import type { Rng } from '../game/rng';

/** What the goals can see. Plain counters, reset when a run begins. */
export class Facts {
  horns = 0; kicks = 0; bigKicks = 0; lost = 0; lostMarket = 0; busPass = 0; chain = 0; redInOrder = 0; cleanDrift = 0; dogDrop = 0; lateSave = 0; hotDrop = 0; edgeDrop = 0;
  perfect = 0; cleanRow = 0; bank = 0; recovered = 0; trafficWreck = 0; busWreck = 0; copBus = 0; uncle = 0; rival = 0; unscratched = 0; fast = 0; earned = 0;
}
type Tier = 1 | 2 | 3;
export interface GoalDef { id: string; text: string; tier: Tier; need: number; value(f: Facts, c: GameCtx): number }
export const GOAL_PAY: Record<Tier, number> = { 1: 75, 2: 150, 3: 250 };

const g = (tier: Tier, id: string, text: string, need: number, value: GoalDef['value']): GoalDef => ({ id, text, tier, need, value });
export const GOALS: readonly GoalDef[] = [
  g(1, 'close5', 'Get 5 close calls', 5, (_f, c) => c.run.stats.nearMisses),
  g(1, 'x2', 'Reach a x2 multiplier', 1, (_f, c) => +(c.run.stats.bestMultiplier >= 2)),
  g(1, 'break8', 'Flatten 8 crates, cones or pots', 8, (_f, c) => c.run.stats.propsBroken),
  g(1, 'drop2', 'Deliver 2 orders', 2, (_f, c) => c.run.deliveries),
  g(1, 'fast', 'Hit 75 km/h', 1, (_f, c) => +(c.run.stats.topSpeed * 3.6 >= 75)),
  g(1, 'kick3', 'Let go of 3 drifts for a kick', 3, (f) => f.kicks),
  g(1, 'horn6', 'Honk 6 times. Be hated', 6, (f) => f.horns),
  g(1, 'lose1', 'Shake off a chaser', 1, (f) => f.lost),
  g(1, 'beach', 'Ride 15 s on the beach road', 15, (_f, c) => c.run.style.zoneTime.beach ?? 0),
  g(1, 'perfect1', 'Make one perfect drop', 1, (f) => f.perfect),
  g(1, 'buspass', 'Squeeze past a bus', 1, (f) => f.busPass),
  g(2, 'traffic', 'Let traffic wreck a chaser', 1, (f) => f.trafficWreck),
  g(2, 'red2', 'Run 2 red lights in one order', 2, (f) => f.redInOrder),
  g(2, 'drift2', 'Drift 2 s without a scratch', 1, (f) => f.cleanDrift),
  g(2, 'dogs3', 'Deliver with 3 dogs behind you', 1, (f) => f.dogDrop),
  g(2, 'x3', 'Reach a x3 multiplier', 1, (_f, c) => +(c.run.stats.bestMultiplier >= 3)),
  g(2, 'bank2', 'Deliver at x2 or better', 1, (f) => +(f.bank >= 1)),
  g(2, 'lose3', 'Shake off 3 chasers', 3, (f) => f.lost),
  g(2, 'clash', 'Make two chasers hit each other', 1, (_f, c) => c.run.stats.chaserOnChaser),
  g(2, 'chain3', 'Chain 3 close calls', 3, (f) => f.chain),
  g(2, 'big2', 'Get 2 big pink kicks', 2, (f) => f.bigKicks),
  g(2, 'clock', 'Deliver with under 5 s left', 1, (f) => f.lateSave),
  g(2, 'clean40', 'Hit nothing for 40 s', 40, (f) => f.unscratched),
  g(2, 'wreck3', 'Cause 3 wrecks', 3, (_f, c) => c.run.stats.wrecks),
  g(3, 'copbus', 'Wreck a cop with a bus', 1, (f) => f.copBus),
  g(3, 'uncle', 'Wreck the uncle\u2019s car', 1, (f) => f.uncle),
  g(3, 'rival', 'Wreck the Fatafat rider', 1, (f) => f.rival),
  g(3, 'steal', 'Take a stolen order back', 1, (f) => f.recovered),
  g(3, 'bank4', 'Deliver at x4 or better', 1, (f) => +(f.bank >= 3)),
  g(3, 'hot4', 'Deliver at heat 4', 1, (f) => f.hotDrop),
  g(3, 'perfect3', 'Make 3 perfect drops', 3, (f) => f.perfect),
  g(3, 'nobite', 'Deliver 3 in a row, no bites', 3, (f) => f.cleanRow),
  g(3, 'edge', 'Deliver on your last segment', 1, (f) => f.edgeDrop),
  g(3, 'market', 'Lose a chaser in the market lane', 1, (f) => f.lostMarket),
  g(3, 'rs1500', 'Earn Rs 1,500 in one shift', 1500, (_f, c) => c.run.earnings),
];
const byId = new Map(GOALS.map((d) => [d.id, d] as const));

/** After this many runs an unfinished goal gives up its place. */
const TRIES = 3;

/** One goal of each size. Unfinished ones stay on the card for a few runs, so a near miss is worth another go. */
export function drawGoals(rng: Rng, kept: readonly CardGoal[] = []): CardGoal[] {
  const gone = new Set(kept.map((k) => k.id));
  return ([1, 2, 3] as const).map((tier) => {
    const old = kept.find((k) => byId.get(k.id)?.tier === tier);
    if (old && old.tries >= 0 && old.tries < TRIES) return { ...old };
    return { id: rng.pick(GOALS.filter((d) => d.tier === tier && !gone.has(d.id))).id, tries: 0 };
  });
}

export interface LiveGoal { def: GoalDef; got: number; done: boolean; pay: number }
export const liveGoal = (id: string): LiveGoal | null => { const def = byId.get(id); return def ? { def, got: 0, done: false, pay: GOAL_PAY[def.tier] } : null; };

function nearestVehicle(list: readonly Vehicle[], x: number, z: number, max: number): VehicleKind | null {
  let kind: VehicleKind | null = null, bd = max;
  for (const v of list) { const d = Math.max(0, Math.hypot(v.x - x, v.z - z) - v.halfLen); if (d < bd) { bd = d; kind = v.kind; } }
  return kind;
}
const packBehind = (list: readonly Chaser[], x: number, z: number): number => { let n = 0; for (const c of list) if (c.kind === 'dogs' && !c.dead && c.state === 'chase' && Math.hypot(c.x - x, c.z - z) < 32) n++; return n; };

/** Feeds the counters from the bus. Only what happens while riding counts, never the title screen. */
export function watchFacts(ctx: GameCtx): { readonly facts: Facts; reset(): void; sample(): void } {
  const { bus } = ctx;
  let f = new Facts(), hitAt = 0, reds = 0, order: ActiveOrder | null = null;
  const on = <K extends keyof GameEvents>(k: K, fn: (e: GameEvents[K]) => void) => bus.on(k, (e) => { if (ctx.run.phase === 'playing') fn(e); });
  const hit = () => { hitAt = ctx.time; };
  on('horn', () => { f.horns++; });
  on('driftBoost', (e) => { f.kicks++; if (e.tier > 1) f.bigKicks++; });
  on('chaserLost', (e) => { f.lost++; if (e.zone === 'market') f.lostMarket++; });
  on('nearMiss', (e) => { f.chain = Math.max(f.chain, e.count); if (nearestVehicle(ctx.vehicles, e.x, e.z, 3) === 'bus') f.busPass++; });
  on('drift', (e) => { if (e.seconds >= 2 && ctx.time - hitAt > e.seconds) f.cleanDrift++; });
  on('impact', (e) => { if (e.with !== 'prop') hit(); });
  on('scrape', hit); on('bite', hit);
  on('redLight', () => { if (ctx.run.order) f.redInOrder = Math.max(f.redInOrder, ++reds); });
  on('orderNew', () => { reds = 0; });
  on('orderPickup', (e) => { order = e.order; });
  on('chaserWreck', (e) => {
    if (e.chaser.kind === 'uncle') f.uncle++; else if (e.chaser.kind === 'rival') f.rival++;
    if (e.by !== 'traffic') return;
    f.trafficWreck++;
    if (e.chaser.kind === 'cop' && nearestVehicle(ctx.vehicles, e.x, e.z, 4) === 'bus') f.copBus++;
  });
  on('orderRecovered', () => { f.recovered++; });
  on('bank', (e) => { f.bank = Math.max(f.bank, e.tier); });
  on('orderDone', (e) => {
    const p = ctx.player, r = e.result;
    f.cleanRow = r.delivered && !r.bites ? f.cleanRow + 1 : 0;
    if (!r.delivered) return;
    if (r.outcome === 'perfect') f.perfect++;
    if (order && order.timeLeft >= 0 && order.timeLeft < 5) f.lateSave++;
    if (ctx.run.heat >= 4) f.hotDrop++;
    if (ctx.run.scooterHp === 1) f.edgeDrop++;
    if (packBehind(ctx.chasers, p.x, p.z) >= 3) f.dogDrop++;
  });
  return {
    get facts() { return f; },
    // A run's first order is made just before runStart, so it is picked up here.
    reset() { f = new Facts(); hitAt = 0; reds = 0; order = ctx.run.order; },
    sample() { f.unscratched = Math.max(f.unscratched, ctx.time - hitAt); },
  };
}
