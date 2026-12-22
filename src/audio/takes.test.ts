import { describe, expect, it } from 'vitest';
import { DAY, NIGHT } from './city';
import { BEATS, HORNS, TAKES, hornBeat } from './sfx';
import { Deal, Seats } from './takes';

describe('the pack', () => {
  it('never repeats at once, and plays every version before any comes back', () => {
    const d = new Deal(); for (const n of [2, 3, 5, 8]) {
      let last = -1; for (let round = 0; round < 60; round++) { const seen = new Set<number>(); for (let i = 0; i < n; i++) { const v = d.next('k' + n, n); expect(v).not.toBe(last); last = v; seen.add(v); } expect(seen.size).toBe(n); }
    }
    expect(d.next('one', 1)).toBe(0);
  });
});
describe('the seats', () => {
  it('turn small sounds away when full, and always find room for one that matters', () => {
    const s = new Seats(3); for (let i = 0; i < 3; i++) expect(s.take(0, 1)).toBe(true);
    expect(s.take(0.5, 1)).toBe(false); expect(s.take(0.5, 2, true)).toBe(true); expect(s.busy(0.9)).toBe(3); expect(s.take(1.1, 1.5)).toBe(true); expect(s.busy(3)).toBe(0);
  });
});
describe('the effects', () => {
  it('have several versions of everything heard often', () => {
    for (const k of ['air', 'ping', 'gear', 'squeal', 'chirp', 'pop', 'stamp', 'till', 'thud', 'whistle', 'train', 'wreck', 'bag', 'scrape', 'snap', 'yelp', 'click', 'steps'] as const) expect(TAKES[k].n, k).toBeGreaterThanOrEqual(3);
    for (const [k, t] of Object.entries(TAKES)) { expect(t.n, k).toBeGreaterThan(0); expect(t.sec, k).toBeLessThan(3.2); }
  });
  it('give every kind of vehicle a horn of its own, with a few rhythms', () => {
    const seen = new Set<string>(); for (const [k, list] of Object.entries(HORNS)) { expect(BEATS[k as keyof typeof BEATS].length, k).toBeGreaterThanOrEqual(3); for (const h of list) { const id = h.f.join(); expect(seen.has(id), id).toBe(false); seen.add(id); } }
    expect(hornBeat('bus', true)).toBeGreaterThan(hornBeat('bus', false));
  });
  it('only ask the city for sounds that exist', () => {
    for (const list of [DAY, NIGHT]) for (const [zone, names] of Object.entries(list)) { expect(new Set(names).size, zone).toBeGreaterThanOrEqual(4); for (const n of names) if (n !== 'horn' && n !== 'dog') expect(TAKES[n], n).toBeDefined(); }
  });
});
