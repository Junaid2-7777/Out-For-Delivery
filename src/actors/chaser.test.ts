import { describe, expect, it } from 'vitest';
import type { GameCtx, Grudge, ModeId } from '../types';
import { Bus } from '../game/bus';
import { freshRun } from '../game/game';
import { angleDelta, clamp } from '../game/math';
import { Rng } from '../game/rng';
import { FlowField } from '../world/flow';
import { WorldMap } from '../world/map';
import { Traffic } from '../world/traffic';
import { Director, isAgent } from './director';
import { Scooter } from './scooter';

const DT = 1 / 120;

function sim(seed: number, seconds: number, opt: { mode?: ModeId; heat?: number; grudges?: Grudge[]; each?: (ctx: GameCtx, t: number) => void } = {}) {
  const map = new WorldMap(), bus = new Bus(), run = freshRun(opt.mode ?? 'shift', seed);
  const ctx: GameCtx = {
    map, bus, rng: new Rng(seed), time: 0, run, player: new Scooter(), chasers: [], vehicles: [], items: [],
    settings: { volume: 0, music: 0, shake: false, slowmo: false, reducedMotion: false, quality: 'low' },
  };
  if (opt.heat) run.heat = opt.heat;
  ctx.player.place(map.spawn.x, map.spawn.z, map.spawn.h, 9);
  run.phase = 'playing';
  const d = new Director(), log: Record<string, number> = {}, n = (k: string) => { log[k] = (log[k] ?? 0) + 1; };
  d.grudges = opt.grudges ?? [];
  const lines: string[] = [];
  let firstTouch = 1e9, inSight = 0;
  bus.on('bite', () => { n('bite'); firstTouch = Math.min(firstTouch, ctx.time); });
  bus.on('impact', (e) => { if (e.with === 'chaser') { n(e.heavy ? 'ram' : 'bump'); firstTouch = Math.min(firstTouch, ctx.time); } });
  bus.on('chaserWreck', (e) => { n('wreck'); n(`wreck:${e.chaser.kind}:${e.by}`); });
  bus.on('chaserWake', () => n('wake')); bus.on('chaserLost', (e) => n(`lost:${e.chaser.kind}`));
  bus.on('orderStolen', () => n('stolen')); bus.on('orderRecovered', () => n('recovered'));
  bus.on('chaserSpawn', (e) => {
    n(`spawn:${e.chaser.kind}`); if (e.announced) lines.push(e.announced);
    if (e.chaser.kind !== 'dogs' && Math.hypot(e.chaser.x - ctx.player.x, e.chaser.z - ctx.player.z) < 44) inSight++;
  });
  d.reset(ctx);
  const traffic = new Traffic(); traffic.reset(ctx);
  const route = new FlowField(map), aim = { x: 0, z: 0 }, stuck = new Map<number, { x: number; z: number; t: number }>();
  let goal = 0, stuckP = 0, close = 0, near = 0, maxPop = 0, nan = 0, inside = 0, worstStuck = 0;
  const setOrder = () => {
    const drop = map.drops[goal ? ctx.rng.int(0, map.drops.length - 1) : 0];
    run.order = {
      spec: { id: 't', customer: '', dish: '', note: '', traits: [], tipMult: 1, source: 'offline' }, pickup: map.pickups[0], drop, phase: 'toDrop',
      timeLimit: 60, timeLeft: 60, condition: 100, baseFare: 40, stopTimer: 0, stolenBy: null, honkedAtDrop: false, bites: 0, hits: 0, nearMisses: 0,
    };
  };
  setOrder();
  for (let i = 0; i < seconds / DT; i++) {
    ctx.time += DT; run.time += DT; run.heat = Math.min(5, run.heat + 0.02 * DT);
    const p = ctx.player, o = run.order!;
    if (Math.hypot(p.x - o.drop.x, p.z - o.drop.z) < 8 || o.timeLeft < -20) { goal++; setOrder(); }
    route.aim(run.order!.drop.x, run.order!.drop.z); route.next(p.x, p.z, aim, 3);
    const dh = angleDelta(p.h, Math.atan2(aim.x - p.x, aim.z - p.z));
    stuckP = p.speed < 2 ? stuckP + 1 : 0;
    p.step(ctx, { steer: stuckP > 40 ? 1 : clamp(-dh * 2.2, -1, 1), drift: Math.abs(dh) > 0.75 && p.speed > 9, brake: false, horn: false, use: false }, DT);
    traffic.step(ctx, DT); d.step(ctx, DT);
    opt.each?.(ctx, ctx.time);
    if (i % 12) continue;
    if (ctx.chasers.some((c) => c.state === 'chase' && Math.hypot(c.x - p.x, c.z - p.z) < 14)) close++;
    if (ctx.chasers.some((c) => c.state === 'chase' && Math.hypot(c.x - p.x, c.z - p.z) < 32)) near++;
    maxPop = Math.max(maxPop, ctx.chasers.length);
    for (const c of ctx.chasers) {
      if (!Number.isFinite(c.x + c.z + c.h + c.vx + c.vz + c.y)) nan++;
      map.near(c.x, c.z, 0.1, (b) => { if (c.x > b.x0 + 0.05 && c.x < b.x1 - 0.05 && c.z > b.z0 + 0.05 && c.z < b.z1 - 0.05) inside++; });
      const s = stuck.get(c.id), far = Math.hypot(c.x - p.x, c.z - p.z) > 9 && isAgent(c) && c.want > 1;
      if (!s || c.state !== 'chase' || !far || Math.hypot(c.x - s.x, c.z - s.z) > 1.5) stuck.set(c.id, { x: c.x, z: c.z, t: ctx.time });
      else worstStuck = Math.max(worstStuck, ctx.time - s.t);
    }
  }
  return { ctx, log, lines, firstTouch, maxPop, nan, inside, worstStuck, goal, inSight, close: close / (seconds * 10), near: near / (seconds * 10) };
}

describe('chasers', () => {
  it('survive three minutes on several seeds', () => {
    let wrecks = 0, early = 0;
    for (const seed of [1, 7, 42, 99]) {
      const t0 = performance.now(), r = sim(seed, 180), ms = performance.now() - t0;
      if (process.env.VERBOSE) console.log(seed, Math.round(ms), 'ms', JSON.stringify({ ...r.log, firstTouch: r.firstTouch, close: r.close, near: r.near, pop: r.maxPop, stuck: r.worstStuck, goal: r.goal }));
      expect(r.nan).toBe(0); expect(r.inside).toBe(0); expect(r.inSight).toBe(0);
      expect(r.worstStuck).toBeLessThan(6); expect(r.maxPop).toBeLessThan(24);
      if (r.firstTouch < 16) early++; // a clean line can dodge the opening pounce, but not every time
      wrecks += r.log.wreck ?? 0;
    }
    expect(wrecks).toBeGreaterThan(4); expect(early).toBeGreaterThan(2);
  }, 60000);

  it('never chase in free mode', () => {
    const r = sim(3, 40, { mode: 'free' });
    expect(r.log.bite ?? 0).toBe(0); expect(r.log.wake ?? 0).toBe(0);
    expect(r.ctx.chasers.every((c) => c.state === 'sleep')).toBe(true);
  });

  it('carry every grudge tactic and announce it once', () => {
    const all: Grudge[][] = [
      [g('cop', 'roadblock_favourite'), g('dogs', 'split_flank'), g('uncle', 'spawn_on_sight'), g('rival', 'faster_steal')],
      [g('cop', 'wait_at_favourite'), g('dogs', 'ambush_lane'), g('uncle', 'take_shortcut'), g('rival', 'block_drop')],
      [g('cop', 'early_backup'), g('dogs', 'long_leash'), g('uncle', 'brake_check'), g('rival', 'shadow_you')],
      [g('cop', 'cut_through_market'), g('dogs', 'bigger_pack')],
    ];
    for (const grudges of all) {
      const r = sim(11, 60, { heat: 4.2, grudges });
      if (process.env.VERBOSE) console.log(grudges.map((x) => x.tactic).join(), JSON.stringify(r.log), r.maxPop, r.worstStuck);
      expect(r.nan + r.inside).toBe(0); expect(r.maxPop).toBeLessThan(24); expect(r.worstStuck).toBeLessThan(6);
      expect(new Set(r.lines).size).toBe(r.lines.length); expect(r.lines.length).toBe(grudges.length);
    }
  }, 60000);

  it('rival steals, and gives up the order one way or the other', () => {
    let stolen = 0, back = 0, gone = 0;
    for (const seed of [2, 3, 4, 8, 21, 34]) {
      const r = sim(seed, 90, { heat: 4.5, grudges: [g('rival', 'faster_steal')], each: (ctx) => { const o = ctx.run.order!; if (o.lost) { gone++; o.lost = false; o.stolenBy = null; } } });
      stolen += r.log.stolen ?? 0; back += r.log.recovered ?? 0;
    }
    if (process.env.VERBOSE) console.log('stolen', stolen, 'back', back, 'gone', gone);
    expect(stolen).toBeGreaterThan(0); expect(back + gone).toBeGreaterThan(0);
  }, 60000);

  it('oil spins them, biscuits feed the dogs', () => {
    let spun = 0, ate = 0;
    sim(6, 25, { heat: 3, each: (ctx) => {
      const near = ctx.chasers.find((c) => c.kind !== 'dogs' && c.state === 'chase');
      ctx.items.length = 0;
      if (near && ctx.time > 12) ctx.items.push({ id: 1, kind: 'oil', x: near.x, z: near.z, r: 1.5, ttl: 9, y: 0 });
      if (ctx.time < 6) ctx.items.push({ id: 2, kind: 'biscuits', x: -20, z: 50, r: 1.4, ttl: 9, y: 0 });
      for (const c of ctx.chasers) { if (c.kind !== 'dogs' && (c.state === 'stunned' || c.state === 'wrecked')) spun++; if (c.state === 'eating') ate++; }
    } });
    expect(spun).toBeGreaterThan(0); expect(ate).toBeGreaterThan(0);
  });

  it('fill the bust ring when the player stops beside the cop', () => {
    let bust = 0;
    sim(5, 40, { heat: 2.2, each: (ctx, t) => { if (t > 8) { ctx.player.vx = ctx.player.vz = 0; } bust = Math.max(bust, ctx.run.bust); } });
    expect(bust).toBe(1);
  });
});

function g(kind: Grudge['kind'], tactic: Grudge['tactic']): Grudge { return { kind, tactic, name: `Nemesis ${kind}`, line: `${kind} ${tactic}`, source: 'offline' }; }
