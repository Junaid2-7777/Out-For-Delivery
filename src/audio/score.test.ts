import { describe, expect, it } from 'vitest';
import { BARS, CALL, HARMONY, REPLY, REPLY_LEN, SCALE, VOICING, bassAt, chordAt, droneAt, under } from './score';

const pc = (n: number) => ((n % 12) + 12) % 12, tones = (bar: number, s: number) => VOICING[chordAt(bar, s)].map(pc);
describe('the tune', () => {
  it('has sixteen full bars', () => {
    expect([CALL.length, REPLY.length, HARMONY.length]).toEqual([BARS, BARS, BARS * 2]);
    for (const b of [...CALL, ...REPLY]) expect(b.length).toBe(16);
  });
  it('never leaves the scale', () => {
    for (const v of Object.values(VOICING)) for (const n of v) expect(SCALE).toContain(pc(n));
    for (let b = 0; b < BARS; b++) for (let s = 0; s < 16; s++) for (const n of [CALL[b][s], REPLY[b][s], bassAt(b, s, false), bassAt(b, s, true)]) if (n) expect(SCALE, `bar ${b} step ${s} note ${n}`).toContain(pc(n));
  });
  it('gives the second voice and the drone notes that agree', () => {
    for (let b = 0; b < BARS; b++) for (let s = 0; s < 16; s++) {
      if (CALL[b][s]) { const u = under(CALL[b][s], chordAt(b, s)); expect(tones(b, s)).toContain(pc(u)); expect(CALL[b][s] - u).toBeGreaterThanOrEqual(3); }
      if (droneAt(b, s)) expect([1, 11], `bar ${b} step ${s}`).not.toContain(pc(droneAt(b, s) - bassAt(b, s, true)));
    }
  });
  it('lands on chord tones where each chord arrives', () => {
    for (let b = 0; b < BARS; b++) for (const s of [0, 8]) for (const n of [CALL[b][s], REPLY[b][s]]) if (n && !(n === 69 || n === 81)) expect(tones(b, s), `bar ${b} step ${s} note ${n}`).toContain(pc(n));
  });
  it('keeps held reed notes a semitone clear of the bass and of the pluck', () => {
    for (let b = 0; b < BARS; b++) for (let s = 0; s < 16; s++) if (REPLY_LEN[b][s] >= 4) for (let k = 0; k < REPLY_LEN[b][s] && s + k < 16; k += 1) {
      const c = CALL[b][s + k], root = bassAt(b, s + k, false);
      if (c) expect([1, 11], `bar ${b} step ${s + k}`).not.toContain(pc(c - REPLY[b][s]));
      if (root && (s + k) % 8 === 0) expect([1, 11], `bar ${b} step ${s + k} bass`).not.toContain(pc(root - REPLY[b][s]));
    }
  });
});
