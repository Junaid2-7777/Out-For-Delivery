/**
 * The songbook, as data: every bar the band knows, in one table. The verse is
 * sixteen bars in D with a flat second, a major third and a
 * raised seventh (the bright, slightly crooked colour of Bhairav), form AABA:
 * a two-bar hook, sung by the pluck and answered by the reed; the hook lifted
 * a fourth; a bridge where the reed leads; the hook doubled, then a stop-time end.
 * Then the chorus, the line to hum: whistled on the title, blown by the whole band
 * at heat five. Then one short tune for each late-shift special.
 * Midi notes, sixteen steps to a bar, 0 is a rest. score.test.ts checks it.
 */
const o = 0;
export const SCALE = [2, 3, 6, 7, 9, 10, 1]; // D Eb F# G A Bb C#
export const BARS = 44;
/** where each part starts in the table */
export const PART = { verse: 0, chorus: 16, convoy: 24, squad: 32, dogs: 36, fleet: 40 } as const;

export type Chord = 'D' | 'E' | 'G' | 'A';
/** E is E flat major, G is G minor, A is A7 without its fifth (E natural is outside the scale). */
export const VOICING: Record<Chord, readonly number[]> = { D: [62, 66, 69], E: [63, 67, 70], G: [62, 67, 70], A: [61, 67, 69] };
export const ROOT: Record<Chord, number> = { D: 38, E: 39, G: 43, A: 45 };
/** the note a bass jumps to above each root: a fifth, except over A where that would leave the scale */
export const FIFTH: Record<Chord, number> = { D: 7, E: 7, G: 7, A: 4 };
/** two chords a bar */
const HARMONY_TEXT = 'DD ED DD EA DD ED GG AD GG DD EE AA DD ED GE AD' +
  ' DD ED DA DD DD ED GG AD' + ' DE DG DE DD DE DG DD ED' + ' DD GG DD EE' + ' DD DD EE DD' + ' DD AA DD ED';
export const HARMONY = HARMONY_TEXT.replace(/ /g, '').split('') as Chord[];

const HOOK = [74, o, o, 74, o, o, 78, o, 81, o, o, 79, o, 78, o, o], TWIST = [75, o, 78, o, 74, o, o, o, o, o, o, o, o, o, o, o];
/** a bar written out: notes and dots */
const bar = (x: string): number[] => x.split(' ').map((n) => (n === '.' ? 0 : +n));
const REST = new Array<number>(16).fill(0);
/** the pluck: calls */
export const CALL: readonly (readonly number[])[] = [
  HOOK, TWIST, HOOK, TWIST,
  HOOK, TWIST, [74, o, o, 74, o, o, 79, o, 82, o, o, 81, o, 79, o, o], [81, o, 79, o, 73, o, 75, o, 74, o, o, o, o, o, o, o],
  REST, [o, o, o, o, o, o, o, o, 81, o, 78, o, 81, o, 86, o], REST, [o, o, o, o, o, o, o, o, 73, o, 75, o, 78, o, 79, 81],
  HOOK, TWIST, [82, o, o, 82, o, o, 79, o, 79, o, o, 78, o, 75, o, o], [73, o, o, 75, o, o, 73, o, 74, o, o, o, 86, o, o, o],
  // chorus: a long A that leans on its neighbour, then walks home
  ...['81 . . . . . 82 . 81 . 79 . 78 . . .', '79 . . . 78 . 75 . 74 . . . . . . .', '81 . . . . . 82 . 85 . . . 86 . . .', '86 . . . 85 . 82 . 81 . . . . . . .',
    '81 . . . . . 82 . 81 . 79 . 78 . . .', '79 . . . 78 . 75 . 74 . . . . . 74 75', '79 . . 79 . . 78 . 79 . . . 82 . . .', '81 . . 79 . . 75 . 74 . . . . . . .',
    // convoy: a wedding band that will not get out of the road
    '74 . 74 75 74 . 78 . 79 . 78 . 75 . 74 .', '78 . 78 79 78 . 81 . 82 . 81 . 79 . 78 .', '81 . . 81 82 . 81 . 79 . . 79 81 . 79 .', '78 . 79 . 78 . 75 . 74 . . . 81 . 81 .',
    '74 . 74 75 74 . 78 . 79 . 78 . 75 . 74 .', '78 . 78 79 78 . 81 . 82 . 81 . 79 . 78 .', '86 . . 85 . . 82 . 81 . . 79 . . 78 .', '79 . 78 . 75 . 73 . 74 . . . 74 . . .',
    // squad: a two-tone siren that knows the key
    '81 . . . . . . . 74 . . . . . . .', '82 . . . . . . . 79 . . . . . . .', '81 . . . . . . . 78 . . . . . . .', '82 . . . . . . . 75 . . . . . . .',
    // dogs: howls
    '74 . . . . . . . 81 . . . . . . .', '. . . . . . . . . . . . . . . .', '75 . . . . . . . 82 . . . . . . .', '81 . . . 78 . . . 74 . . . . . . .',
    // fleet: on tiptoe
    '74 . . 75 . . 78 . . . 75 . 74 . . .', '73 . . 74 . . 75 . . . 74 . 73 . . .', '74 . . 75 . . 78 . 81 . . 82 . . 81 .', '79 . 78 . 75 . 73 . 74 . . . . . 86 .'].map(bar),
];
const ANSWER = [o, o, o, o, o, o, o, o, 69, o, 70, o, 69, o, 66, o], TURN = [o, o, o, o, o, o, o, o, 69, o, o, 70, o, o, 73, o];
/** the reed: answers, then leads the bridge */
export const REPLY: readonly (readonly number[])[] = [
  REST, ANSWER, REST, TURN,
  REST, ANSWER, REST, [o, o, o, o, o, o, o, o, o, o, 66, o, 69, o, 74, o],
  [79, o, o, o, o, o, 82, o, 81, o, o, o, 79, o, o, o], [78, o, o, o, o, o, 74, o, o, o, o, o, o, o, o, o], [79, o, o, o, o, o, 75, o, 82, o, o, o, 79, o, o, o], [81, o, o, o, o, o, o, o, o, o, o, o, o, o, o, o],
  [62, o, o, 62, o, o, 66, o, 69, o, o, 67, o, 66, o, o], ANSWER, [70, o, o, 70, o, o, 67, o, 67, o, o, 66, o, 63, o, o], [61, o, o, 63, o, o, 61, o, 62, o, o, o, 74, o, o, o],
  ...['. . . . . . . . . . . . . . 69 70', '. . . . . . . . . . 69 . 70 . 69 .', '. . . . . . . . . . . . . . . .', '. . . . . . . . . . 69 . 66 . 62 .',
    '. . . . . . . . . . . . . . 69 70', '. . . . . . . . . . 69 . 70 . 69 .', '. . . . . . . . . . . . . . . .', '. . . . . . . . . . 66 . 69 . 74 .',
    '. . . . . . . . . . . . . . . .', '. . . . . . . . . . . . . . . .', '. . . . . . . . . . . . . . . .', '. . . . . . . . . . 86 85 86 85 82 .',
    '. . . . . . . . . . . . . . . .', '. . . . . . . . . . . . . . . .', '. . . . . . . . . . . . . . . .', '. . . . . . . . . . 86 85 86 82 81 .',
    '62 . 62 . . 62 . . . . 66 . 69 . . .', '67 . 67 . . 67 . . . . 70 . 67 . . .', '62 . 62 . . 62 . . . . 66 . 69 . . .', '63 . 63 . . 63 . . . . 67 . 66 . 63 .',
    '62 . . 62 . 63 . . 62 . . . . . . .', '62 . . 62 . 63 . 66 . . 63 . 62 . . .', '63 . . 63 . 62 . . 63 . . . . . . .', '62 . . 62 . 63 . 66 . . 63 . 61 . . .',
    '. . . . . . . . . . . . . . . .', '. . . . . . . . . . . . . . . .', '. . . . . . . . . . . . . . . .', '. . . . . . . . . . 69 . 66 . 62 .'].map(bar),
];
/** steps until the next note, so held notes sing for as long as the line leaves them */
const lengths = (line: readonly (readonly number[])[]) => line.map((b) => b.map((n, i) => { if (!n) return 0; let k = i + 1; while (k < 16 && !b[k]) k++; return Math.min(k - i, 9); }));
export const REPLY_LEN = lengths(REPLY), CALL_LEN = lengths(CALL);

const span = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i);
export type SongId = 'title' | 'mellow' | 'calm' | 'chase' | 'boil' | 'night' | 'convoy' | 'squad' | 'dogs' | 'fleet';
/** Each section of the soundtrack: its speed, its swing and the bars it walks through. */
export const SONGS: Record<SongId, { bpm: number; swing: number; form: readonly number[] }> = {
  title: { bpm: 108, swing: 0.2, form: [...span(16, 8), ...span(0, 8)] },
  mellow: { bpm: 100, swing: 0.17, form: [...span(0, 8), ...span(16, 8)] },
  calm: { bpm: 114, swing: 0.2, form: span(0, 16) },
  chase: { bpm: 126, swing: 0.17, form: span(0, 24) },
  boil: { bpm: 138, swing: 0.08, form: [...span(16, 8), ...span(8, 8)] },
  night: { bpm: 112, swing: 0.17, form: [...span(16, 8), ...span(0, 4), ...span(8, 4)] },
  convoy: { bpm: 128, swing: 0.22, form: span(24, 8) },
  squad: { bpm: 142, swing: 0, form: span(32, 4) },
  dogs: { bpm: 118, swing: 0.24, form: span(36, 4) },
  fleet: { bpm: 122, swing: 0.24, form: span(40, 4) },
};

export const chordAt = (bar: number, s: number): Chord => HARMONY[(bar % BARS) * 2 + (s >= 8 ? 1 : 0)];
/** A second voice under the hook: the nearest chord note at least a third below, so it always agrees with the band. */
export function under(n: number, c: Chord): number {
  for (let k = n - 3; k > n - 12; k--) if (VOICING[c].some((v) => (v - k) % 12 === 0)) return k;
  return n - 12;
}
/** Tanpura: fifth, tonic, tonic, low tonic, one to a beat. It rests under E flat, where the tonic would grind. */
export const droneAt = (bar: number, s: number): number => (s % 4 || chordAt(bar, s) === 'E' ? 0 : [57, 62, 62, 50][s / 4]);
/** A step below or above the next root, whichever the scale allows: it leans into the change. */
export function approach(next: number): number {
  const r = ROOT[chordAt(next, 0)];
  return SCALE.includes((r + 1) % 12) ? r + 1 : r - 1;
}
/** The bass, as a midi note or 0: root, push, octave pop, fifth, octave, lean. */
export function bassAt(bar: number, s: number, half: boolean, next = (bar + 1) % BARS): number {
  const c = chordAt(bar, s), r = ROOT[c];
  if (bar === 15 && !half) return s === 0 || s === 6 ? r : s === 3 ? 39 : s === 8 ? r : s === 12 ? r + 12 : 0; // stop time, with the band
  if (bar >= PART.squad && bar < PART.dogs) return s === 14 ? (r === 38 ? 39 : r - 1 === 38 ? 38 : r === 43 ? 42 : r) : s % 2 ? 0 : r; // running
  if (bar >= PART.dogs && bar < PART.fleet) return s === 0 || s === 3 || s === 8 ? r : s === 11 ? r + 12 : s === 14 ? approach(next) : 0; // stomping
  if (bar >= PART.fleet) return s === 0 || s === 8 ? r : s === 6 || s === 14 ? r + FIFTH[c] : 0; // tiptoe
  if (half) return s === 0 || s === 8 ? r : s === 6 ? ROOT[chordAt(bar, 0)] + 12 : s === 11 ? r + FIFTH[c] : s === 14 ? approach(next) : 0;
  return s === 0 || s === 3 || s === 8 ? r : s === 6 || s === 12 ? r + 12 : s === 10 ? r + FIFTH[c] : s === 14 && bar % 2 ? r + FIFTH[c] : s === 15 ? approach(next) : 0;
}
