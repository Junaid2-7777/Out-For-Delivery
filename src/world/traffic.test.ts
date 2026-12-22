import { describe, expect, it } from 'vitest';
import type { GameCtx } from '../types';
import { Bus } from '../game/bus';
import { freshRun } from '../game/game';
import { Rng } from '../game/rng';
import { Scooter } from '../actors/scooter';
import { WorldMap } from './map';
import { Traffic, type RailVehicle } from './traffic';

const DT = 1 / 120;

function world(seed: number): GameCtx {
  const map = new WorldMap(), player = new Scooter();
  player.place(map.spawn.x, map.spawn.z, map.spawn.h, 9);
  return {
    map, bus: new Bus(), rng: new Rng(seed), time: 0, run: { ...freshRun('free', seed), phase: 'playing' }, player, chasers: [], vehicles: [], items: [],
    settings: { volume: 0, music: 0, shake: false, slowmo: false, reducedMotion: true, quality: 'low' },
  };
}

describe('traffic', () => {
  it.each([1, 7])('runs for three minutes without breaking (seed %i)', (seed) => {
    const ctx = world(seed), t = new Traffic();
    let hits = 0, misses = 0, solid = 0, bad = 0, pops = 0, stacked = 0;
    ctx.bus.on('vehicleHit', () => hits++); ctx.bus.on('nearMiss', () => misses++);
    t.reset(ctx);
    const mark = new Map<number, { x: number; z: number; at: number }>();
    let worst = 0, worstV = '';
    for (let i = 0; i < 180 * 120; i++) {
      if (i === 60 * 120) ctx.run.condition = 'evening_rush';
      if (i === 120 * 120) ctx.run.condition = 'vip_movement';
      ctx.time += DT;
      // A bad rider: wanders, brakes, and rides into things.
      const steer = Math.sin(ctx.time * 0.7 + seed) + 0.5 * Math.sin(ctx.time * 0.23);
      ctx.player.step(ctx, { steer: Math.abs(steer) > 0.9 ? Math.sign(steer) : 0, drift: false, brake: i % 2400 > 2100, horn: false, use: false }, DT);
      t.step(ctx, DT);
      for (const v of ctx.vehicles as RailVehicle[]) {
        if (!Number.isFinite(v.x + v.z + v.h + v.vx + v.vz + v.y)) bad++;
        if (ctx.map.tileAt(v.x, v.z) < 0) solid++;
        if (Math.hypot(v.x - v.px, v.z - v.pz) > 1 && Math.hypot(v.x - ctx.player.x, v.z - ctx.player.z) < 25) pops++;
        if (i % 60 === 0) for (const w of ctx.vehicles as RailVehicle[]) if (w.id > v.id && w.edge === v.edge && !w.loose && !v.loose && v.wait > 1 && Math.hypot(v.x - w.x, v.z - w.z) < 0.6 * (v.r + w.r)) stacked++;
        const m = mark.get(v.id);
        if (!m || Math.hypot(v.x - m.x, v.z - m.z) > 1) mark.set(v.id, { x: v.x, z: v.z, at: ctx.time });
        else if (ctx.time - m.at > worst) { worst = ctx.time - m.at; worstV = `${v.kind} ${v.id} on ${v.edge.road?.id ?? v.edge.turn} at ${v.x.toFixed(0)},${v.z.toFixed(0)} wait ${v.wait.toFixed(1)}`; }
      }
    }
    expect(hits + misses).toBeGreaterThan(0);
    expect(bad).toBe(0);
    expect(solid).toBe(0);
    expect(pops).toBe(0);
    expect(stacked).toBeLessThan(40);
    expect(worst, worstV).toBeLessThan(25);
    expect(ctx.vehicles.length).toBe(39);
  }, 20000);

  it('two-wheelers weave in long curves and never shiver', () => {
    const ctx = world(3), t = new Traffic(), was = new Map<number, { h: number; w: number }>(); let turns = 0, seconds = 0;
    t.reset(ctx);
    for (let i = 0; i < 60 * 120; i++) {
      ctx.time += DT; t.step(ctx, DT);
      if (i % 2) for (const v of ctx.vehicles as RailVehicle[]) {
        if ((v.kind !== 'bike' && v.kind !== 'cyclist') || v.loose || v.edge.turn !== 'lane') { was.delete(v.id); continue; }
        const m = was.get(v.id), w = m ? (v.h - m.h) * 60 : 0;
        if (m) { seconds += 2 * DT; if (w * m.w < 0 && Math.min(Math.abs(w), Math.abs(m.w)) > 0.1) turns++; }
        was.set(v.id, { h: v.h, w });
      }
    }
    expect(seconds).toBeGreaterThan(60);
    expect(turns / seconds).toBeLessThan(1); // it was about thirty a second
  });
});
