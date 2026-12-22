import { describe, expect, it } from 'vitest';
import { Game } from '../game/game';
import { addHeat } from '../game/heat';
import type { Chaser } from '../types';
import { Progress } from './progress-run';
import { absorb, freshSave } from '../save/store';

const idle = { steer: 0, drift: false, brake: false, horn: false, use: false };

/** Every order and offer of a daily run, ridden with a given wobble before the autopilot takes over. */
function daily(wobble: number, grudge = false): string[] {
  const g = new Game(), log: string[] = [];
  if (grudge) g.store.data.nemeses = [{ kind: 'dogs', name: 'Moti', tactic: 'bigger_pack', line: 'x', source: 'offline', meetings: 1, lastOutcome: 'lost you' }];
  g.ctx.bus.on('orderNew', (e) => log.push(`${e.order.spec.dish}|${e.order.pickup.id}|${e.order.drop.id}`));
  g.onOffer = (c) => { log.push(c.join()); g.pick(c[0]); };
  g.start('daily');
  for (let i = 0; i < wobble; i++) { g.frame(1 / 60, { ...idle, steer: 1 }); g.ctx.rng.next(); }
  for (let i = 0; i < 4; i++) {
    const o = g.ctx.run.order!;
    g.orders.finish(g.ctx, 'good');
    for (let n = 0; n < 200 && (g.ctx.run.order === o || !g.ctx.run.order); n++) { g.ctx.run.scooterHp = 3; g.ctx.run.bust = 0; g.frame(1 / 60, idle); }
  }
  return log;
}

describe('orders', () => {
  it('deals everyone the same Daily Shift, however they ride', () => {
    const a = daily(0);
    expect(a.length).toBeGreaterThan(7);
    expect(daily(37)).toEqual(a);
    expect(daily(5, true)).toEqual(a);
  });

  it('sends the second job out along MG Road, the same way for the same seed, and leaves the first shift alone', () => {
    const second = (seed: number, first = false) => {
      const g = new Game(); g.start('shift'); const { run, map, player } = g.ctx; run.seed = seed; run.first = first; run.deliveries = 1;
      player.x = map.drops[0].x; player.z = map.drops[0].z; g.orders.next(g.ctx); return run.order!.pickup.id;
    };
    expect([second(2), second(3), second(2)]).toEqual(['p_jalebi', 'p_bytes', 'p_jalebi']);
    expect(['p_jalebi', 'p_bytes']).not.toContain(second(2, true));
  });

  it('ends a theft the rider never undid as stolen and unpaid, even inside the drop ring', () => {
    const g = new Game(); g.start('shift');
    const o = g.ctx.run.order!, p = g.ctx.player;
    p.x = o.drop.x; p.z = o.drop.z; o.stolenBy = 99; o.lost = true;
    g.orders.step(g.ctx, 1 / 120);
    expect(g.ctx.run.results[0]).toMatchObject({ outcome: 'stolen', delivered: false, pay: 0 });
  });

  it('keeps the best of a run that was restarted', () => {
    const g = new Game(); g.start('shift'); g.ctx.run.earnings = 5000; g.start('shift');
    expect(g.store.data.best.shift).toBe(5000);
  });

  it('merges records from another tab instead of losing them', () => {
    const a = freshSave(), b = freshSave(); a.best.shift = 10; b.best.shift = 9000; b.best.rush = 5; a.lifetime = 700;
    absorb(a, b);
    expect(a.best).toEqual({ shift: 9000, rush: 5 }); expect(a.lifetime).toBe(700);
    b.lifetime = 5000; b.paint = 'mint'; b.pocket = 'biscuits'; b.goals = [{ id: 'x2', tries: 1 }]; b.rating = 3; absorb(a, b);
    expect(a).toMatchObject({ paint: 'mint', pocket: 'biscuits', goals: [{ id: 'x2', tries: 1 }], rating: 3, lifetime: 5000 });
  });

  it('keeps Free Ride free of heat, and pays nothing for wrecks once the run is over', () => {
    const g = new Game(); g.start('free'); const { ctx } = g, chaser = { kind: 'cop' } as Chaser;
    ctx.run.order = null; addHeat(ctx.run, 2); expect(ctx.run.heat).toBe(0);
    g.start('shift'); ctx.run.phase = 'ending'; ctx.bus.emit('chaserWreck', { chaser, by: 'wall', x: 0, z: 0 });
    expect(ctx.run.earnings).toBe(0); expect(ctx.run.stats.wrecks).toBe(0);
  });

  it('banks a run in progress when the tab closes, once', () => {
    const g = new Game(), p = new Progress(g.ctx, g.store); g.start('shift'); p.goals = [];
    g.ctx.run.earnings = 900; p.step(1); for (const f of g.store.leaving) f();
    expect(g.store.data.best.shift).toBe(900); expect(g.store.data.lifetime).toBe(1000);
    g.ctx.run.earnings = 950; p.step(1); for (const f of g.store.leaving) f(); for (const f of g.store.leaving) f();
    expect(g.store.data.lifetime).toBe(1050);
  });
});
