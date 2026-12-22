import { describe, expect, it } from 'vitest';
import { Governor, PHONE, STEPS } from './tiers';

/** Runs `secs` of play where a frame takes cost(step) seconds; returns every step used, in order. */
function play(g: Governor, secs: number, cost: (step: number, i: number) => number): number[] {
  const seen = [g.step]; let t = 0, i = 0;
  while (t < secs) { const d = cost(g.step, i++); t += d; const s = g.frame(d); if (s !== seen.at(-1)) seen.push(s); }
  return seen;
}

describe('automatic quality', () => {
  it('leaves a healthy machine alone', () => { expect(play(new Governor(), 60, () => 1 / 60)).toEqual([0]); });
  it('ignores hitches and hidden tabs', () => { expect(play(new Governor(), 60, (_, i) => (i % 50 === 0 ? 0.25 : 1 / 60))).toEqual([0]); });
  it('steps down until it is smooth, then stays', () => { const g = new Governor(); expect(play(g, 60, (s) => [0.03, 0.024, 0.0165, 0.012][s])).toEqual([0, 1, 2]); });
  it('goes to the last step and stops on a very slow machine', () => { const g = new Governor(); play(g, 60, (s) => 0.09 * 0.8 ** s); expect(g.step).toBe(STEPS.length - 1); expect(g.done).toBe(true); });
  it('starts a phone in the middle and still finds the floor', () => { expect(PHONE.length).toBe(STEPS.length); const g = new Governor(1); expect(play(g, 60, (s) => [0.04, 0.026, 0.021, 0.015][s])).toEqual([1, 2, 3]); });
  it('undoes a step that buys nothing and never tries again', () => { const g = new Governor(); expect(play(g, 60, () => 1 / 30)).toEqual([0, 1, 0]); expect(g.done).toBe(true); });
});
