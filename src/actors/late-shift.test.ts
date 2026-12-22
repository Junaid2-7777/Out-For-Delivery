import { describe, expect, it } from 'vitest';
import type { ChaserKind } from '../types';
import { Game } from '../game/game';
import { Agent } from './chaser-agent';
import { SPECIALS } from './director';

const idle = { steer: 0, drift: false, brake: false, horn: false, use: false };

/** A shift on autopilot that cannot be lost. */
function ride(kind: ChaserKind | null, time: number) {
  const g = new Game(), { ctx } = g, said: string[] = [];
  g.store.data.runs = 5; g.onOffer = (c) => g.pick(c[0]);
  ctx.bus.on('special', (e) => said.push(e.call)); ctx.bus.on('specialEnd', (e) => said.push(`${e.name} Rs ${e.pay}`));
  g.start('shift'); g.autopilot = true; ctx.run.time = time;
  // The seed decides who comes first.
  if (kind) { ctx.run.heat = 4.5; ctx.run.seed = SPECIALS.findIndex((s) => s.kind === kind) << 3; }
  const go = (seconds: number, stop = () => false) => {
    for (let i = 0; i < seconds * 60 && !stop(); i++) { ctx.run.scooterHp = 3; ctx.run.bust = 0; ctx.run.failures = 0; g.frame(1 / 60, idle); }
  };
  return { g, ctx, said, go };
}

/** One chaser at an offset from the rider, on the clear avenue. */
function beside(g: Game, kind: ChaserKind, dx: number, dz = 0): Agent {
  const p = g.ctx.player, a = new Agent(900, kind, 'Test'); a.place(p.x + dx, p.z + dz, p.h, 8); a.lastX = p.x; a.lastZ = p.z;
  g.ctx.chasers.push(a); return a;
}

describe('the late shift', () => {
  for (const s of SPECIALS) it(`${s.name}: is called, stays a small crowd, ends and pays`, () => {
    const r = ride(s.kind, 71); let most = 0;
    r.go(40, () => r.said.includes(s.call)); expect(r.said).toContain(s.call);
    const before = r.ctx.run.earnings;
    r.go(60, () => { most = Math.max(most, r.ctx.chasers.length); return r.said.some((t) => t.startsWith(s.name) && t.includes('Rs')); });
    expect(r.said.some((t) => t.startsWith(s.name) && t.includes('Rs'))).toBe(true);
    expect(r.ctx.run.earnings).toBeGreaterThanOrEqual(before + 150); expect(most).toBeLessThan(24);
  }, 60000);

  it('never starts in the first minute', () => {
    const r = ride('cop', 0); r.go(50);
    expect(r.said.some((t) => SPECIALS.some((s) => s.call === t))).toBe(false);
  }, 60000);
});

describe('ways out', () => {
  it('a drift kick slips the police', () => {
    const { g, ctx } = ride(null, 0), a = beside(g, 'cop', 2);
    ctx.run.bust = 0.8; ctx.bus.emit('driftBoost', { tier: 2, x: 0, z: 0 });
    expect(ctx.run.bust).toBeCloseTo(0.1); expect(a.state).toBe('stunned');
  });

  it('the rider is sent after a thief, and taking the bag back pays', () => {
    const { g, ctx } = ride(null, 0), a = beside(g, 'rival', 9), o = ctx.run.order!;
    o.stolenBy = a.id;
    expect(g.orders.target(ctx)).toMatchObject({ x: a.x, z: a.z });
    o.stolenBy = null; ctx.bus.emit('orderRecovered', {});
    expect(g.orders.target(ctx)).toBe(o.drop); expect(ctx.run.multiplier).toBeCloseTo(1.5);
  });

  it('the pass turns red lights into multiplier and never into heat', () => {
    const { ctx } = ride(null, 0), heat = ctx.run.heat;
    ctx.run.upgrades.push('tatkal'); ctx.bus.emit('redLight', { x: 0, z: 0 });
    expect(ctx.run.heat).toBe(heat); expect(ctx.run.multiplier).toBeCloseTo(1.3);
  });

  it('the helmet wrecks whoever rams it', () => {
    for (const worn of [false, true]) {
      const { g, ctx } = ride(null, 20), p = ctx.player; ctx.vehicles.length = 0;
      if (worn) ctx.run.upgrades.push('helmet');
      const a = beside(g, 'uncle', 2.2); a.h = -Math.PI / 2; a.vx = -14; a.vz = p.vz; a.setPhase('ram', 1);
      for (let i = 0; i < 12; i++) g.director.step(ctx, 1 / 120);
      expect(ctx.run.scooterHp).toBe(2); expect(a.state === 'wrecked').toBe(worn);
    }
  });
});

describe('a first shift', () => {
  it('meets one new kind of chaser per delivery, under a low sky, and never more than 22 at once', () => {
    const g = new Game(), { ctx } = g, met = new Set<ChaserKind>(); let most = 0;
    ctx.bus.on('chaserWake', (e) => met.add(e.chaser.kind)); ctx.bus.on('chaserSpawn', (e) => met.add(e.chaser.kind));
    g.onOffer = (c) => g.pick(c[0]); g.start('shift'); g.autopilot = true;
    expect(ctx.run.first).toBe(true); expect(ctx.run.order!.drop.id).toBe('d_college');
    const allowed: ChaserKind[] = ['dogs', 'cop', 'rival', 'uncle'];
    for (let i = 0; i < 90 * 60 && ctx.run.deliveries < 3; i++) {
      ctx.run.scooterHp = 3; ctx.run.bust = 0; ctx.run.failures = 0; g.frame(1 / 60, idle); most = Math.max(most, ctx.chasers.length);
      for (const k of met) expect(allowed.indexOf(k)).toBeLessThanOrEqual(ctx.run.deliveries);
      if (ctx.run.deliveries < 3) expect(ctx.run.heat).toBeLessThanOrEqual(3);
    }
    expect(met.has('dogs')).toBe(true); expect(most).toBeLessThanOrEqual(22);
  }, 60000);

  it('the police let go once, and only once', () => {
    const { g, ctx } = ride(null, 20), a = beside(g, 'cop', 1.8);
    ctx.run.bust = 0.999; for (let i = 0; i < 6; i++) g.director.step(ctx, 1 / 120);
    expect(ctx.run.rescued).toBe(true); expect(ctx.run.bust).toBeLessThan(0.4); expect(a.state).toBe('stunned');
    a.state = 'chase'; a.x = ctx.player.x + 1.8; a.z = ctx.player.z; ctx.run.bust = 0.999; for (let i = 0; i < 6; i++) g.director.step(ctx, 1 / 120);
    expect(ctx.run.bust).toBe(1);
  });
});
