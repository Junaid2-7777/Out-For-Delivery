import { describe, expect, it } from 'vitest';
import type { GameCtx } from '../types';
import { COLS, ROWS, WorldMap, colX, rowZ } from '../world/map';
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

  it.each([0, 1, 2, 3, 4, 5])('clears the water off kicker %i at speed and is fished out when short', (i) => {
    const c = world(), k = c.map.ramps[i], s = Math.sin(k.h), q = Math.cos(k.h), seen: string[] = [];
    c.bus.on('bigAir', () => seen.push('air')); c.bus.on('splash', () => seen.push('splash'));
    c.player.place(k.x - s * 9, k.z - q * 9, k.h, 15);
    for (let n = 0; n < 200 && !seen.length; n++) c.player.step(c, none, DT);
    expect(seen).toEqual(['air']); expect(c.map.drivable(c.player.x, c.player.z)).toBe(true);
    // coming down short, over the water, puts the rider back on dry ground rather than ending anything
    seen.length = 0; c.player.x = k.x + s * 5; c.player.z = k.z + q * 5; Object.assign(c.player, { y: 0.3, vy: -6, grounded: false, kicked: true });
    for (let n = 0; n < 200 && !seen.length; n++) c.player.step(c, none, DT);
    expect(seen).toEqual(['splash']); expect(c.map.drivable(c.player.x, c.player.z)).toBe(true);
  });

  it('takes a wall straight after a big landing as a bump', () => {
    const hits = [0, 0.8].map((landT) => {
      const c = world(); let hit: { strength: number; heavy: boolean } | null = null;
      c.bus.on('impact', (e) => { hit ??= e; });
      c.player.place(c.map.spawn.x, c.map.spawn.z, Math.PI / 2, 24); Object.assign(c.player, { landT });
      for (let n = 0; n < 90 && !hit; n++) { c.player.vx = 24; c.player.step(c, none, DT); }
      return hit!;
    });
    expect(hits[0]).toMatchObject({ heavy: true }); expect(hits[1]).toMatchObject({ heavy: false, strength: 6 });
  });

  it('never ends a step inside a building or with a broken number', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const c = world(), r = new Rng(seed); let ctl = none;
      for (let i = 0; i < 120 * 40; i++) {
        if (i % 30 === 0) ctl = { ...none, steer: r.int(-1, 1), drift: r.chance(0.4) };
        c.player.step(c, ctl, DT);
        if (!Number.isFinite(c.player.x + c.player.z + c.player.h)) throw new Error('NaN');
        if (c.player.y <= 0 && !c.map.drivable(c.player.x, c.player.z)) throw new Error(`inside a wall at ${c.player.x},${c.player.z}`);
      }
    }
  });
});

describe('map', () => {
  it('has square rows and every spot on open ground, all connected', () => {
    const map = new WorldMap(), f = new FlowField(map);
    expect(map.layout.length).toBe(ROWS); expect(map.layout.every((r) => r.length === COLS)).toBe(true);
    f.aim(map.spawn.x, map.spawn.z);
    for (const s of [...map.pickups, ...map.drops]) {
      expect(map.drivable(s.x, s.z), s.id).toBe(true);
      expect(f.metres(s.x, s.z), s.id).toBeLessThan(700);
      if (s.id !== 'd_pavilion') expect(map.solid(map.col(s.doorX + (s.doorX - s.x)), map.row(s.doorZ + (s.doorZ - s.z))), `${s.id} has a wall for its door`).toBe(true);
    }
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (!map.solid(c, r)) expect(f.metres(colX(c), rowZ(r)), `${c},${r}`).toBeLessThan(1000);
  });
  it('has no road that ends in a wall, and no street tile with a single way out', () => {
    const map = new WorldMap();
    for (const r of map.roads) for (let t = r.from; t <= r.to; t += 5) expect(map.drivable(r.axis === 'x' ? t : r.at, r.axis === 'x' ? r.at : t), `${r.id} at ${t}`).toBe(true);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (map.solid(c, r)) continue;
      const out = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => !map.solid(c + a, r + b));
      // the only stubs are the ones a kicker turns into a way across the water, and the pier end it lands towards
      if (out.length < 2) expect(map.ramps.some((k) => Math.abs(map.col(k.x) - c) < 3 && map.row(k.z) === r), `${c},${r}`).toBe(true);
    }
  });

  it('keeps every order a short ride', () => {
    const map = new WorldMap(), f = new FlowField(map);
    for (const p of map.pickups) {
      const near = map.drops.filter((d) => { const m = Math.abs(p.x - d.x) + Math.abs(p.z - d.z); return m > 80 && m < 150; });
      expect(near.length, p.id).toBeGreaterThan(1);
      f.aim(p.x, p.z);
      for (const d of near) expect(f.metres(d.x, d.z), `${p.id} to ${d.id}`).toBeLessThan(230);
    }
    for (const d of map.drops) expect(Math.min(...map.pickups.map((p) => Math.hypot(p.x - d.x, p.z - d.z))), d.id).toBeLessThan(130);
  });
});
