import { describe, expect, it } from 'vitest';
import { SR, jobs } from './throat';

describe('the voices', () => {
  const all = new Map<string, Float32Array>(); for (const j of jobs((k, d) => all.set(k, d))) j();
  it('are finite, never clip, and start and end at silence', () => {
    expect(all.size).toBeGreaterThan(30);
    for (const [k, d] of all) {
      let peak = 0; for (const v of d) peak = Math.max(peak, Math.abs(v)); // NaN never wins, so check the ends too
      expect(d.every(Number.isFinite), k).toBe(true); expect(peak, k).toBeGreaterThan(0.05); expect(peak, k).toBeLessThan(1);
      if (!k.startsWith('murmur')) { expect(Math.abs(d[0]), k).toBeLessThan(0.01); expect(Math.abs(d[d.length - 1]), k).toBeLessThan(0.02); expect(d.length / SR, k).toBeLessThan(1.7); }
    }
  });
});
describe('the dogs', () => {
  it('have barks and growls that differ in shape, not only in level', () => {
    const got = new Map<string, Float32Array>(); for (const j of jobs((k, d) => got.set(k, d)).slice(0, -2)) j();
    for (const kind of ['bark-1', 'growl-1']) {
      const takes = [...got].filter(([k]) => k.startsWith(kind)).map(([, d]) => { let turns = 0; for (let i = 1; i < d.length; i++) if (d[i - 1] < 0 && d[i] >= 0) turns++; return [d.length / SR, turns / (d.length / SR)]; });
      expect(takes.length).toBeGreaterThanOrEqual(3);
      for (let a = 0; a < takes.length; a++) for (let b = a + 1; b < takes.length; b++) expect(Math.abs(Math.log(takes[a][0] / takes[b][0])) + Math.abs(Math.log(takes[a][1] / takes[b][1])), `${kind} ${a} ${b}`).toBeGreaterThan(0.08);
    }
  });
});
