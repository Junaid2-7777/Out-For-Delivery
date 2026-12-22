import { describe, expect, it } from 'vitest';
import { Game } from '../game/game';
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
  });
});
