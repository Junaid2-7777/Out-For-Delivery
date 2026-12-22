/**
 * The tune, as data. Sixteen bars in D with a flat second, a major third and a
 * raised seventh (the bright, slightly crooked colour of Bhairav), form AABA:
 * a two-bar hook, sung by the pluck and answered by the reed; the hook lifted
 * a fourth; a bridge where the reed leads; the hook doubled, then a stop-time end.
 * Midi notes, sixteen steps to a bar, 0 is a rest. music.test.ts checks it.
 */
const o = 0;
export const SCALE = [2, 3, 6, 7, 9, 10, 1]; // D Eb F# G A Bb C#
export const BARS = 16;

export type Chord = 'D' | 'E' | 'G' | 'A';
/** E is E flat major, G is G minor, A is A7 without its fifth (E natural is outside the scale). */
export const VOICING: Record<Chord, readonly number[]> = { D: [62, 66, 69], E: [63, 67, 70], G: [62, 67, 70], A: [61, 67, 69] };
export const ROOT: Record<Chord, number> = { D: 38, E: 39, G: 43, A: 45 };
/** the note a bass jumps to above each root: a fifth, except over A where that would leave the scale */
export const FIFTH: Record<Chord, number> = { D: 7, E: 7, G: 7, A: 4 };
/** two chords a bar */
export const HARMONY = 'DD ED DD EA DD ED GG AD GG DD EE AA DD ED GE AD'.replace(/ /g, '').split('') as Chord[];

const HOOK = [74, o, o, 74, o, o, 78, o, 81, o, o, 79, o, 78, o, o], TWIST = [75, o, 78, o, 74, o, o, o, o, o, o, o, o, o, o, o];
const REST = new Array<number>(16).fill(0);
/** the pluck: calls */
export const CALL: readonly (readonly number[])[] = [
  HOOK, TWIST, HOOK, TWIST,
  HOOK, TWIST, [74, o, o, 74, o, o, 79, o, 82, o, o, 81, o, 79, o, o], [81, o, 79, o, 73, o, 75, o, 74, o, o, o, o, o, o, o],
  REST, [o, o, o, o, o, o, o, o, 81, o, 78, o, 81, o, 86, o], REST, [o, o, o, o, o, o, o, o, 73, o, 75, o, 78, o, 79, 81],
  HOOK, TWIST, [82, o, o, 82, o, o, 79, o, 79, o, o, 78, o, 75, o, o], [73, o, o, 75, o, o, 73, o, 74, o, o, o, 86, o, o, o],
];
const ANSWER = [o, o, o, o, o, o, o, o, 69, o, 70, o, 69, o, 66, o], TURN = [o, o, o, o, o, o, o, o, 69, o, o, 70, o, o, 73, o];
/** the reed: answers, then leads the bridge */
export const REPLY: readonly (readonly number[])[] = [
  REST, ANSWER, REST, TURN,
  REST, ANSWER, REST, [o, o, o, o, o, o, o, o, o, o, 66, o, 69, o, 74, o],
  [79, o, o, o, o, o, 82, o, 81, o, o, o, 79, o, o, o], [78, o, o, o, o, o, 74, o, o, o, o, o, o, o, o, o], [79, o, o, o, o, o, 75, o, 82, o, o, o, 79, o, o, o], [81, o, o, o, o, o, o, o, o, o, o, o, o, o, o, o],
  [62, o, o, 62, o, o, 66, o, 69, o, o, 67, o, 66, o, o], ANSWER, [70, o, o, 70, o, o, 67, o, 67, o, o, 66, o, 63, o, o], [61, o, o, 63, o, o, 61, o, 62, o, o, o, 74, o, o, o],
];
/** steps until the next note, so held notes sing for as long as the line leaves them */
export const REPLY_LEN = REPLY.map((bar) => bar.map((n, i) => { if (!n) return 0; let k = i + 1; while (k < 16 && !bar[k]) k++; return Math.min(k - i, 9); }));

export const chordAt = (bar: number, s: number): Chord => HARMONY[(bar % BARS) * 2 + (s >= 8 ? 1 : 0)];
/** A second voice under the hook: the nearest chord note at least a third below, so it always agrees with the band. */
export function under(n: number, c: Chord): number {
  for (let k = n - 3; k > n - 12; k--) if (VOICING[c].some((v) => (v - k) % 12 === 0)) return k;
  return n - 12;
}
/** Tanpura: fifth, tonic, tonic, low tonic, one to a beat. It rests under E flat, where the tonic would grind. */
export const droneAt = (bar: number, s: number): number => (s % 4 || chordAt(bar, s) === 'E' ? 0 : [57, 62, 62, 50][s / 4]);
/** A step below or above the next root, whichever the scale allows: it leans into the change. */
export function approach(bar: number): number {
  const r = ROOT[chordAt((bar + 1) % BARS, 0)];
  return SCALE.includes((r + 1) % 12) ? r + 1 : r - 1;
}
/** The bass, as a midi note or 0: root, push, octave pop, fifth, octave, lean. */
export function bassAt(bar: number, s: number, half: boolean): number {
  const c = chordAt(bar, s), r = ROOT[c];
  if (bar === 15 && !half) return s === 0 || s === 6 ? r : s === 3 ? 39 : s === 8 ? r : s === 12 ? r + 12 : 0; // stop time, with the band
  if (half) return s === 0 || s === 8 ? r : s === 6 ? ROOT[chordAt(bar, 0)] + 12 : s === 11 ? r + FIFTH[c] : s === 14 ? approach(bar) : 0;
  return s === 0 || s === 3 || s === 8 ? r : s === 6 || s === 12 ? r + 12 : s === 10 ? r + FIFTH[c] : s === 14 && bar % 2 ? r + FIFTH[c] : s === 15 ? approach(bar) : 0;
}
