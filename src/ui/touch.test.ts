import { describe, expect, it } from 'vitest';
import { Stick } from './touch';

describe('touch steering', () => {
  it('ignores a tremble, is gentle near the middle and still reaches full lock', () => {
    const s = new Stick(); s.start(100);
    expect(s.move(105)).toBe(0);
    expect(s.move(116)).toBeLessThan(0.15);
    expect(s.move(130)).toBeLessThan(0.45);
    expect(s.move(156)).toBe(1);
  });
  it('makes the same thumb count for more while drifting, without waiting for it to move', () => {
    const s = new Stick(); s.start(100); const calm = s.move(130);
    expect(s.drift(true)).toBeGreaterThan(calm * 2);
    expect(s.move(138)).toBe(1);
    expect(s.drift(false)).toBeLessThan(0.6);
    s.end(); expect(s.drift(true)).toBe(0);
  });
  it('reverses at once, however far the thumb has gone', () => {
    const s = new Stick(); s.start(100); s.move(260);
    expect(s.steer).toBe(1);
    expect(s.move(234)).toBeLessThan(0.05);
    expect(s.move(206)).toBeLessThan(-0.2);
  });
  it('holds its sign while easing off a little', () => {
    const s = new Stick(); s.start(100); s.move(160);
    expect(s.move(152)).toBeGreaterThan(0.3);
  });
});
