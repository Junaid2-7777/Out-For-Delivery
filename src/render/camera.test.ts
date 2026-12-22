import { describe, expect, it } from 'vitest';
import { trail } from './camera';

describe('camera follow', () => {
  it('stays the same distance behind when a frame is late', () => {
    let at = 0, t = 0; const v = 20, gap: number[] = [];
    for (let i = 0; i < 300; i++) { const dt = i > 100 && i % 17 === 0 ? 0.05 : 1 / 60, was = v * t; t += dt; at = trail(at, was, v * t, 11 * dt); if (i > 100) gap.push(v * t - at); }
    expect(Math.max(...gap) - Math.min(...gap)).toBeLessThan(0.001);
    expect(gap[0]).toBeCloseTo(v / 11, 2);
  });
  it('comes to rest on a still point and shrugs off a tiny step', () => {
    let at = 5; for (let i = 0; i < 120; i++) at = trail(at, 0, 0, 0.18);
    expect(at).toBeCloseTo(0, 6); expect(trail(3, 0, 1, 1e-4)).toBeCloseTo(3, 2);
  });
});
