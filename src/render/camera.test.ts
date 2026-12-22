import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import type { GameCtx } from '../types';
import { VIEW, across, downward, turnTo, turnView } from '../game/view';
import { ChaseCamera, trail } from './camera';

const DEG = 180 / Math.PI, DT = 1 / 60;

/** A rider on an empty plain, moved by hand. */
function ride(h: number, speed = 20, aspect = 16 / 9) {
  const player = { x: 0, z: 0, y: 0, h, vx: 0, vz: 0, speed, forward: speed, alive: true, grounded: true };
  const ctx = { player, chasers: [], settings: { reducedMotion: false, shake: true } } as unknown as GameCtx, rig = new ChaseCamera();
  rig.resize(aspect * 900, 900); rig.snap(ctx);
  const step = (rate = 0, dt = DT) => {
    player.h = turnTo(0, player.h + rate * dt); player.vx = Math.sin(player.h) * speed; player.vz = Math.cos(player.h) * speed;
    player.x += player.vx * dt; player.z += player.vz * dt; rig.update(ctx, player.x, player.z, dt); rig.cam.updateMatrixWorld();
  };
  /** where a ground point is drawn: -1 to 1, right and up */
  const seen = (ahead = 0) => new THREE.Vector3(player.x + Math.sin(player.h) * ahead, 0, player.z + Math.cos(player.h) * ahead).project(rig.cam);
  /** how far the rider's way ahead is off straight up, in degrees */
  const off = () => turnTo(VIEW.yaw, player.h + Math.PI) * DEG;
  return { player, step, seen, off };
}

afterEach(() => turnView(0));

describe('the turning view', () => {
  it('goes the short way round', () => {
    expect(turnTo(3, -3)).toBeCloseTo(Math.PI * 2 - 6); expect(turnTo(-3, 3)).toBeCloseTo(6 - Math.PI * 2);
    expect(turnTo(0, Math.PI * 6 + 0.1)).toBeCloseTo(0.1); expect(turnTo(0.2, 0.1)).toBeCloseTo(-0.1);
    for (let a = -20; a < 20; a += 0.37) for (let b = -20; b < 20; b += 0.41) {
      const d = turnTo(a, b); expect(Math.abs(d)).toBeLessThanOrEqual(Math.PI + 1e-9); expect(Math.cos(a + d - b)).toBeCloseTo(1);
    }
  });

  it('keeps north up as it always was for a rider facing north', () => {
    const r = ride(Math.PI); r.step(); expect(VIEW.yaw).toBeCloseTo(0); expect(across(3, 5)).toBeCloseTo(3); expect(downward(3, 5)).toBeCloseTo(5);
  });

  it.each([['wide', 16 / 9], ['phone', 390 / 844]])('draws the rider low in the middle, heading up, whichever way they ride: %s', (_, aspect) => {
    for (let h = -Math.PI; h < Math.PI; h += Math.PI / 6) {
      const r = ride(h, 20, aspect); for (let i = 0; i < 240; i++) r.step();
      const at = r.seen(), on = r.seen(15);
      expect(Math.abs(at.x)).toBeLessThan(0.05); expect(at.y).toBeLessThan(0); expect(at.y).toBeGreaterThan(-0.72);
      expect(Math.abs(on.x - at.x)).toBeLessThan(0.02); expect(on.y - at.y).toBeGreaterThan(0.2);
    }
  });

  it('shows a right turn going right from every heading', () => {
    for (let h = -Math.PI; h < Math.PI; h += Math.PI / 6) for (const way of [1, -1]) {
      const r = ride(h); for (let i = 0; i < 60; i++) r.step();
      for (let i = 0; i < 90; i++) { r.step(-2 * way); expect(across(Math.sin(r.player.h), Math.cos(r.player.h)) * way).toBeGreaterThan(0); expect(Math.abs(r.off())).toBeLessThan(45); }
    }
  });

  it('crosses the seam without spinning back, and never overshoots', () => {
    for (const way of [1, -1]) {
      const r = ride(0); let was = VIEW.yaw, all = 0;
      const look = () => { const d = turnTo(was, VIEW.yaw); was = VIEW.yaw; all += d; expect(d * way).toBeGreaterThan(-1e-4); expect(Math.abs(d) * DEG).toBeLessThan(6); };
      for (let i = 0; i < 240; i++) { r.step(3 * way); look(); }
      for (let i = 0; i < 120; i++) { r.step(); look(); }
      expect(all).toBeCloseTo(12 * way, 2); expect(r.off()).toBeCloseTo(0, 1);
    }
  });

  it('ends up in the same place at any frame rate', () => {
    const yaws = [30, 60, 144].map((hz) => { const r = ride(0); for (let i = 0; i < hz; i++) r.step(2, 1 / hz); return VIEW.yaw; });
    expect(Math.abs(turnTo(yaws[0]!, yaws[2]!)) * DEG).toBeLessThan(4);
  });
});

describe('camera follow', () => {
  it('stays the same distance behind when a frame is late', () => {
    let at = 0, t = 0; const v = 20, gap: number[] = [];
    for (let i = 0; i < 300; i++) { const dt = i > 100 && i % 17 === 0 ? 0.05 : 1 / 60, was = v * t; t += dt; at = trail(at, was, v * t, 11 * dt); if (i > 100) gap.push(v * t - at); }
    expect(Math.max(...gap) - Math.min(...gap)).toBeLessThan(0.001);
    expect(gap[0]).toBeCloseTo(v / 11, 2);
  });
  it.each([['full motion', false, 16], ['reduced motion', true, 9]])('does not yank the street backwards in a head-on crash: %s', (_, reducedMotion, most) => {
    const player = { x: 0, z: 0, y: 0, h: Math.PI, vx: 0, vz: -20, speed: 20, forward: 20, alive: true, grounded: true };
    const ctx = { player, chasers: [], settings: { reducedMotion, shake: false } } as unknown as GameCtx, rig = new ChaseCamera(); rig.resize(1600, 900); rig.snap(ctx);
    const step = () => { player.z += player.vz * DT; const was = rig.focus.z; rig.update(ctx, 0, player.z, DT); return (rig.focus.z - was) / DT; };
    for (let i = 0; i < 180; i++) step();
    player.vz = 0; player.speed = player.forward = 0; let back = 0;
    for (let i = 0; i < 240; i++) back = Math.max(back, step());
    expect(back).toBeLessThan(most); expect(rig.focus.z - player.z).toBeCloseTo(1.5, 1);
  });
  it('comes to rest on a still point and shrugs off a tiny step', () => {
    let at = 5; for (let i = 0; i < 120; i++) at = trail(at, 0, 0, 0.18);
    expect(at).toBeCloseTo(0, 6); expect(trail(3, 0, 1, 1e-4)).toBeCloseTo(3, 2);
  });
});
