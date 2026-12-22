import { describe, expect, it } from 'vitest';
import type { GameCtx } from '../types';
import { WorldMap, colX, rowZ } from '../world/map';
import { FlowField } from '../world/flow';
import { Bus } from '../game/bus';
import { Rng } from '../game/rng';
import { CFG } from '../game/config';
import { Scooter, type Controls } from './scooter';

const DT = 1 / 120;
const none: Controls = { steer: 0, drift: false, brake: false, horn: false, use: false };
function world() {
  const map = new WorldMap(), bus = new Bus(), player = new Scooter();
  player.place(map.spawn.x, map.spawn.z, map.spawn.h, 9);
  return { map, bus, player } as unknown as GameCtx;
}

describe('scooter', () => {
  it('rides north from spawn and reaches top speed', () => {
    const c = world(), z = c.player.z;
    for (let i = 0; i < 360; i++) c.player.step(c, none, DT);
    expect(c.player.z).toBeLessThan(z - 30);
    expect(c.player.speed).toBeGreaterThan(CFG.scooter.topSpeed * 0.9);
  });

  it('steers right for positive input', () => {
    const c = world();
    for (let i = 0; i < 60; i++) c.player.step(c, { ...none, steer: 1 }, DT);
    expect(c.player.x).toBeGreaterThan(c.map.spawn.x);
  });

  it('slides in a drift and kicks forward on release', () => {
    const c = world(); let tier = 0;
    c.bus.on('driftBoost', (e) => { tier = e.tier; });
    for (let i = 0; i < 200; i++) c.player.step(c, none, DT);
    for (let i = 0; i < 80; i++) c.player.step(c, { ...none, steer: 1, drift: true }, DT);
    expect(c.player.skidding).toBe(true);
    c.player.step(c, none, DT);
    expect(tier).toBeGreaterThan(0);
  });

  it('never ends a step inside a building or with a broken number', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const c = world(), r = new Rng(seed); let ctl = none;
      for (let i = 0; i < 120 * 40; i++) {
        if (i % 30 === 0) ctl = { ...none, steer: r.int(-1, 1), drift: r.chance(0.4) };
        c.player.step(c, ctl, DT);
        if (!Number.isFinite(c.player.x + c.player.z + c.player.h)) throw new Error('NaN');
        if (!c.map.drivable(c.player.x, c.player.z)) throw new Error(`inside a wall at ${c.player.x},${c.player.z}`);
      }
    }
  });
});

describe('map', () => {
  it('has square rows and every spot on open ground, all connected', () => {
    const map = new WorldMap(), f = new FlowField(map);
    expect(map.layout.every((r) => r.length === 30)).toBe(true);
    f.aim(map.spawn.x, map.spawn.z);
    for (const s of [...map.pickups, ...map.drops]) {
      expect(map.drivable(s.x, s.z), s.id).toBe(true);
      expect(f.metres(s.x, s.z), s.id).toBeLessThan(600);
    }
    for (let r = 0; r < 30; r++) for (let c = 0; c < 30; c++) if (!map.solid(c, r)) expect(f.metres(colX(c), rowZ(r)), `${c},${r}`).toBeLessThan(1000);
  });
});
