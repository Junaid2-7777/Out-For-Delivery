import { describe, expect, it } from 'vitest';
import { Stick } from './touch';

describe('touch steering', () => {
  it('reaches full lock within a thumb roll and ignores a tremble', () => {
    const s = new Stick(); s.start(100);
    expect(s.move(102)).toBe(0);
    expect(s.move(138)).toBe(1);
  });
  it('reverses at once, however far the thumb has gone', () => {
    const s = new Stick(); s.start(100); s.move(260);
    expect(s.steer).toBe(1);
    expect(s.move(236)).toBeLessThan(0.05);
    expect(s.move(215)).toBeLessThan(-0.2);
  });
  it('holds its sign while easing off a little', () => {
    const s = new Stick(); s.start(100); s.move(160);
    expect(s.move(152)).toBeGreaterThan(0.3);
  });
});
