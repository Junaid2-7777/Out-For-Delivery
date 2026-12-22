import { describe, expect, it } from 'vitest';
import { SR, jobs } from './throat';
import { CALL, PART, SCALE, SONGS } from './score';

describe('the voices', () => {
  const all = new Map<string, Float32Array>(); for (const j of jobs((k, d) => all.set(k, d))) j();
  it('are finite, never clip, and start and end at silence', () => {
    expect(all.size).toBeGreaterThan(30);
    for (const [k, d] of all) {
      let peak = 0; for (const v of d) peak = Math.max(peak, Math.abs(v)); // NaN never wins, so check the ends too
      expect(d.every(Number.isFinite), k).toBe(true); expect(peak, k).toBeGreaterThan(0.05); expect(peak, k).toBeLessThan(1);
      if (k !== 'murmur') { expect(Math.abs(d[0]), k).toBeLessThan(0.01); expect(Math.abs(d[d.length - 1]), k).toBeLessThan(0.02); expect(d.length / SR, k).toBeLessThan(1.6); }
    }
  });
});
describe('the sections', () => {
  it('only walk through bars that exist, in whole phrases', () => { for (const s of Object.values(SONGS)) { expect(s.form.length % 4).toBe(0); for (const b of s.form) expect(CALL[b]).toBeDefined(); } });
  it('end the chorus on the key note', () => { const last = CALL[PART.convoy - 1].filter(Boolean).pop()!; expect(last % 12).toBe(SCALE[0]); });
});
