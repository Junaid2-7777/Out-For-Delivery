import { describe, expect, it } from 'vitest';
import { Ledger, debriefFacts, link, reviewFacts, stem } from './ledger';
import type { DebriefReq, ReviewsReq } from './schema';

const ride = (over: Partial<NonNullable<ReviewsReq['ride']>> = {}): NonNullable<ReviewsReq['ride']> => ({ secondsLeft: 20, condition: 100, bites: 0, hits: 0, nearMisses: 0, horns: 0, driftSeconds: 0, chasers: [], ...over });
const req = (over: Partial<ReviewsReq> = {}): ReviewsReq => ({ kind: 'reviews', want: ['late'], customer: 'Farah', dish: 'Birthday cake', note: 'Please do not tilt the box.', traits: [], drop: 'Lotus Flats', ride: ride(), ...over });
const tied = (text: string, r: ReviewsReq, end: 'late' | 'good' = 'late'): [string, string][] => { const f = reviewFacts(r, end); return link(text, f).map((l) => [text.slice(l.start, l.end), f[l.fact].label]); };

describe('words to facts', () => {
  it('ties a word to the fact that holds it', () => {
    expect(tied('The dogs bit the cake. He honked. Still late.', req({ ride: ride({ bites: 2, horns: 5 }) }))).toEqual([
      ['dogs', 'Bitten by dogs twice'], ['cake', 'Birthday cake'], ['honked', 'Honked the whole way'], ['late', 'Ending: arrived late']]);
  });
  it('makes no link when nothing matches', () => {
    expect(tied('I have already forgiven you.', req())).toEqual([]);
    expect(tied('The dogs and the horn were loud.', req())).toEqual([]);
  });
  it('never ties small words, parts of words or one fact twice', () => {
    expect(tied('Do not do the pancakes.', req())).toEqual([]);
    expect(tied('Cake? What cake?', req())).toHaveLength(1);
    expect(stem('honking')).toBe(stem('honked')); expect(stem('biting')).toBe(stem('bites')); expect(stem('later')).not.toBe(stem('late'));
  });
  it('leaves out what the model was not told', () => {
    const labels = reviewFacts(req({ ride: ride({ horns: 2, driftSeconds: 3, nearMisses: 1 }) }), 'good').map((f) => f.label).join();
    expect(labels).not.toMatch(/Honked|Skidded|Squeezed|Bitten|Crashed/);
    expect(reviewFacts(req({ ride: null }), 'good').some((f) => f.label.startsWith('Bag'))).toBe(false);
  });
  it('puts a chaser\u2019s own history first in its grudge', () => {
    const r: DebriefReq = { kind: 'debrief', end: { cause: 'busted', by: 'cop', zone: 'market' }, earnings: 120, deliveries: 1, failures: 0, seconds: 60, orders: [], stats: { nearMisses: 0, wrecks: 0, chaserOnChaser: 0, redLights: 2, bites: 0 },
      style: { side: 'left', sideShare: 0.8, driftShare: 0.1, favourite: null, hideout: 'underpass', topSpeed: 18 }, nemeses: [{ kind: 'cop', name: 'SI Verghese', meetings: 2, lastTactic: null, lastOutcome: '' }] };
    const f = debriefFacts(r, 'cop'), t = 'The underpass again. You turn left.';
    expect(f[0].label).toBe('SI Verghese has met you twice');
    expect(link(t, f).map((l) => t.slice(l.start, l.end))).toEqual(['underpass', 'turn']);
    expect(debriefFacts(r, null)[0].label).toBe('Caught by the police, at the market');
  });
});

describe('ledger', () => {
  const s = (ms: number, at: number) => ({ ms, at, model: 'm' });
  it('counts only lines that were used, and averages over calls', () => {
    const l = new Ledger();
    l.record('review', 'A', 'x', [], s(400, 1000)); l.record('review', 'B', 'x', [], s(400, 1000)); l.record('order', 'C', 'x', [], s(1000, 2000)); l.record('order', 'unused', 'x', [], s(9000, 3000));
    l.use('A', 'the door', 5200); l.use('A', 'the door', 9000); l.use('B', 'the door', 5200); l.use('C', 'the slip', 5200); l.use('nobody wrote this', 'the slip'); l.local();
    expect(l.tally()).toEqual({ lines: 3, local: 1, calls: 2, avgMs: 700, late: 0, lateMs: 0 });
    expect(l.find('A')).toMatchObject({ neededAt: 5200, readyAt: 1000, moment: 'the door' });
    l.begin(); expect(l.tally()).toEqual({ lines: 0, local: 0, calls: 0, avgMs: 0, late: 0, lateMs: 0 });
  });
  it('owns up to a line that landed late, and forgets one that was replaced', () => {
    const l = new Ledger();
    l.record('dispatch', 'Old', 'x', [], s(500, 100)); l.use('Old', 'the report', 1000);
    l.record('dispatch', 'New', 'x', [], s(900, 1400)); l.drop('Old'); l.use('New', 'the report', 1000);
    expect(l.tally()).toMatchObject({ lines: 1, late: 1, lateMs: 400 });
  });
  it('stays small, and keeps what is on the page', () => {
    const l = new Ledger();
    l.record('review', 'kept', 'x', [], s(1, 1)); l.use('kept', 'the door', 2);
    for (let i = 0; i < 600; i++) l.record('review', `r${i}`, 'x', [], s(1, 1));
    expect(l.find('kept')).not.toBeNull(); expect(l.find('r0')).toBeNull(); expect(l.find('r599')).not.toBeNull();
  });
});
