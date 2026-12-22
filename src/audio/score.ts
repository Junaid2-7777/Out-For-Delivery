import { BEATS, FILLS, LIGHT, type Beat, type Skin } from './kit';
import type { Band, Level, Song } from './songs/song';

/**
 * Reads a song. songs/song.ts is what a composer writes; this turns it into arrays the band can walk
 * through one step at a time: notes and lengths, chords, drum steps, and a few takes of every tune with
 * small turns in them. Done once a song, away from the ride. score.test.ts checks every song.
 */
const NOTE = /^(~?)([A-G])([#b]?)(\d)$/, SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const pc = (n: number): number => ((n % 12) + 12) % 12;
/** 'F#4' to 66, 0 if it is not a note */
export function note(x: string): number { const m = NOTE.exec(x); return m ? 12 * (+m[4] + 1) + SEMI[m[2]] + (m[3] === '#' ? 1 : m[3] === 'b' ? -1 : 0) : 0; }
const words = (x: string) => x.trim().split(/\s+/);

/** Bass lines, as steps: R root, O octave, F fifth, T third, A leans into the next chord. */
export const LINES: Record<string, string> = {
  film: 'R..R..O.R.F.O..A|R..R..O.R.F.O.FA', half: 'R.....O.R..F..A.', two: 'R.......F.....A.|R.......F...R.A.', walk: 'R...T...F...A...', run: 'R.R.R.R.R.R.R.A.', gallop: 'R.RRR.RRR.RRR.RA', surf: 'R.R.F.R.R.R.F.A.',
  disco: 'R.O.R.O.R.O.R.OA', funk: 'R..R..O...R.F.O.|R..R..O.R...O.AA', oompah: 'R...F...R...F.A.', dub: '....R..R.F..R...|R..R....F...O...', stomp: 'R..R....R..O..A.', tiptoe: 'R.....F.R.....F.', pedal: 'R...............', pulse: 'R.R.R.R.R.R.R.R.',
};
/** Chord rhythms: x short, o short and soft, L held until the next one. */
export const COMPS: Record<string, string> = {
  offbeat: '..x...x...x...x.', long: '..L.......L.....', pad: 'L.......L.......', skank: '....x.......x...|....x.......x.o.', charleston: 'x.....x.........|x.....x...o.....', pump: 'x.oox.oox.oox.oo', stabs: 'x.....x.....x...', tremolo: 'xoxoxoxoxoxoxoxo',
};

export interface Chord { name: string; /** its notes, as a name for a print */ key: string; root: number; v: readonly number[]; fifth: number; third: number }
/** one way through a tune: a note or 0 for each step, and how many steps it lasts */
export interface Take { n: Uint8Array; len: Uint8Array }
export interface Part { name: string; bars: number; harmony: Chord[]; lead: Take[][]; second: Take[]; stops: (Float32Array | null)[]; /** bars whose second half is empty, for a lick */ hole: boolean[] }
export interface Hits { bars: number; steps: [skin: Skin, v: number, light: boolean][][] ; hand: boolean }
export interface Player { name: string; band: Band; beat: Hits; bass: string; comp: string; arp: string }
export interface Entry { part: Part; player: Player; up: number; name: string }
export interface Book { name: string; song: Song; scale: number[]; /** semitones from D to the key, -5 to 6: tunes the drums */ tune: number; drone: number[]; play: Partial<Record<Level, Entry[]>>; out: Entry | null; licks: Take[]; parts: Map<string, Part>; /** the scale's note a sixth above the tonic */ sixth: number }

const chars = (x: string) => x.replace(/[|\s]/g, '');
const level = (c: string) => (c === '.' ? 0 : c === 'x' ? 1 : +c / 10);
export function hits(b: Beat): Hits {
  const lanes = (Object.keys(b) as (keyof Beat)[]).filter((k): k is Skin => k !== 'fill').map((k) => [k, chars(b[k]!)] as const);
  const bars = Math.max(1, ...lanes.map(([, s]) => s.length / 16));
  return { bars, hand: b.fill !== 'kit', steps: Array.from({ length: bars * 16 }, (_, i) => lanes.flatMap(([k, s]) => { const v = level(s[i % s.length]); return v ? [[k, v, LIGHT.has(k)] as [Skin, number, boolean]] : []; })) };
}
export const FILL = { hand: FILLS.hand.map(hits), kit: FILLS.kit.map(hits) };

/** How long each note rings: until the next one, a `-`, sixteen steps, or a bar whose chord it does not belong to. */
function lengths(n: Uint8Array, cut: ReadonlySet<number>, harmony: readonly Chord[]): Uint8Array {
  const len = new Uint8Array(n.length); for (let i = 0; i < n.length; i++) if (n[i]) { let k = i + 1; while (k < n.length && k - i < 16 && !n[k] && !cut.has(k) && (k % 16 || !harmony.length || harmony[k >> 3].v.some((v) => pc(v) === pc(n[i])))) k++; len[i] = k - i; } return len;
}
export function line(text: string, bars: number, where: string, harmony: readonly Chord[] = []): Take {
  const n = new Uint8Array(bars * 16), cut = new Set<number>(), rows = text.split('|');
  if (rows.length !== bars) throw new Error(`${where}: ${rows.length} bars, the harmony has ${bars}`);
  rows.forEach((r, b) => { const w = words(r); if (w.length !== 16) throw new Error(`${where} bar ${b}: ${w.length} steps, not 16`); w.forEach((x, s) => { if (x === '-') cut.add(b * 16 + s); else if (x !== '.') { const m = note(x); if (!m) throw new Error(`${where} bar ${b} step ${s}: "${x}" is not a note`); n[b * 16 + s] = m; } }); });
  return { n, len: lengths(n, cut, harmony) };
}

/** The scale's next note up (1) or down (-1). */
export function near(scale: readonly number[], n: number, by: 1 | -1): number { for (let k = n + by; ; k += by) if (scale.includes(pc(k))) return k; }
/**
 * The same tune with small turns in it, the way a player who is bored of it would: a flick from above,
 * a note struck again, a step filled in. Only on some of the notes it could, and always inside the scale.
 */
export function takes(t: Take, scale: readonly number[]): Take[] {
  const turn = (kind: 0 | 1 | 2): Take => {
    const n = t.n.slice(), len = t.len.slice(); let seen = kind;
    const put = (i: number, k: number, note: number) => { n[i + k] = note; len[i + k] = len[i] - k; len[i] = k; };
    for (let i = 0; i < n.length; i++) {
      const a = t.n[i], l = t.len[i]; if (!a || l < 2) continue; let k = i + l; const b = k < n.length ? t.n[k] : 0;
      if (kind === 0 && l >= 4 && i % 4 === 0 && seen++ % 3 === 0) { put(i, 1, near(scale, a, 1)); const m = i + 1; n[m + 1] = a; len[m + 1] = len[m] - 1; len[m] = 1; } // a turn: note, neighbour, note
      if (kind === 1 && l >= 5 && seen++ % 2 === 1) put(i, 3, a);
      if (kind === 2 && b && Math.abs(a - b) > 2 && Math.abs(a - b) < 6 && seen++ % 2 === 0) { k = l - 1; put(i, k, near(scale, a, b > a ? 1 : -1)); }
    }
    return { n, len };
  };
  return [t, turn(0), turn(1), turn(2)];
}

const books = new Map<Song, Book>();
/** A song, read. The first time takes a moment, so the band asks for it early. */
export function book(song: Song): Book { let b = books.get(song); if (!b) books.set(song, b = read(song)); return b; }

function read(song: Song): Book {
  const at = song.name, scale = words(song.scale).map((x) => pc(note(x + '4'))), tonic = scale[0], tune = ((tonic - 2 + 17) % 12) - 5;
  const chords = new Map(Object.entries(song.chords).map(([name, x]) => { const [root, ...v] = words(x).map(note); if (!root || v.length < 3 || v.includes(0)) throw new Error(`${at} chord ${name}: write a bass root and three notes`);
    const third = root + pc(v.map((n) => pc(n - root)).find((i) => i === 3 || i === 4) ?? 0); return [name, { name, key: v.join(), root, v, third, fifth: scale.includes(pc(root + 7)) ? root + 7 : third }] as const; }));
  const parts = new Map(Object.entries(song.sections).map(([name, x]) => {
    const rows = x.harmony.split('|').map(words), bars = rows.length, where = `${at}.${name}`;
    const harmony = rows.flatMap((r, i) => { if (r.length !== 2) throw new Error(`${where} harmony bar ${i}: write two chords`); return r.map((c) => { const k = chords.get(c); if (!k) throw new Error(`${where} harmony bar ${i}: no chord "${c}"`); return k; }); });
    const all = (v: string | string[] | undefined, what: string) => (v === undefined ? [] : [v].flat()).map((s, i) => line(s, bars, `${where} ${what} ${i + 1}`, harmony));
    const lead = all(x.lead, 'lead').map((t) => takes(t, scale)), second = all(x.second, 'second');
    const hole = Array.from({ length: bars }, (_, b) => { for (let s = 7; s < 16; s++) if (lead.some((l) => l[0].n[b * 16 + s]) || second.some((l) => l.n[b * 16 + s])) return false; return true; });
    const stops = Array.from({ length: bars }, (_, b) => { const s = x.stops?.[b]; return s ? Float32Array.from(chars(s), level) : null; });
    return [name, { name, bars, harmony, lead, second, stops, hole }] as const;
  }));
  const players = new Map(Object.entries(song.bands).map(([name, band]) => {
    const own = band.drums ? song.drums?.[band.drums] ?? (BEATS as Record<string, Beat>)[band.drums] : {}; if (!own) throw new Error(`${at} band ${name}: no drum pattern "${band.drums}"`);
    const steps = (x: string | undefined, table: Record<string, string>, ok: RegExp) => { const s = x ? chars(table[x] ?? x) : ''; if (s && (!ok.test(s) || s.length % 16)) throw new Error(`${at} band ${name}: "${x}" is not a pattern`); return s; };
    return [name, { name, band, beat: hits(own), bass: steps(band.bass?.[0], LINES, /^[ROFTA.]+$/), comp: steps(band.chords?.[0], COMPS, /^[xoL.]+$/), arp: band.arp?.[0] ?? '' }] as const;
  }));
  const entry = (x: string): Entry => { const m = /^([^:]+):([^:+]+)(?:\+(\d+))?$/.exec(x), part = m && parts.get(m[1]), player = m && players.get(m[2]); if (!part || !player) throw new Error(`${at} play: "${x}" is not a section and a band`); return { part, player, up: +(m[3] ?? 0), name: x }; };
  const play: Book['play'] = {}; for (const l of ['calm', 'chase', 'boil', 'night', 'title', 'mellow'] as const) if (song.play[l]) play[l] = words(song.play[l]!).map(entry);
  const d5 = 74 + tune; let sixth = d5 + 7; sixth = near(scale, sixth, 1);
  return { name: at, song, scale, tune, play, parts, sixth, out: song.play.out ? entry(song.play.out) : null, drone: song.drone ? words(song.drone).map(note) : [], licks: (song.licks ?? []).map((x, i) => line(x, 1, `${at} lick ${i + 1}`)) };
}

/** The arrangement a level uses: its own, or the nearest the song has. */
export const FALLBACK: Record<Level, readonly Level[]> = { calm: ['calm'], chase: ['chase', 'calm'], boil: ['boil', 'chase', 'calm'], night: ['night', 'calm'], title: ['title', 'calm'], mellow: ['mellow', 'title', 'calm'] };
export function arrangement(b: Book, l: Level): Entry[] { for (const k of FALLBACK[l]) if (b.play[k]) return b.play[k]!; throw new Error(`${b.name} has no calm arrangement`); }
/** Where an arrangement goes when it has been through: back to the top, past the intro. */
export const again = (list: readonly Entry[]): number => (list.length > 1 && list[0].part.name === 'intro' ? 1 : 0);
export const bpmOf = (b: Book, l: Level): number => b.song.bpm[l] ?? b.song.bpm.calm;
export const swingOf = (b: Book, l: Level): number => { const s = b.song.swing; return typeof s === 'number' ? s : s[l] ?? s.calm; };
export const seconds = (b: Book, l: Level): number => arrangement(b, l).reduce((a, e) => a + e.part.bars, 0) * 240 / bpmOf(b, l);

/** A second voice under the tune: the nearest chord note at least a third below, so it always agrees with the band. */
export function under(n: number, c: Chord): number { for (let k = n - 3; k > n - 12; k--) if (c.v.some((v) => (v - k) % 12 === 0)) return k; return n - 12; }
/** A step below or above the next root, whichever the scale allows: it leans into the change. */
export function lean(b: Book, next: Chord): number { const r = next.root; return b.scale.includes(pc(r + 1)) ? r + 1 : b.scale.includes(pc(r - 1)) ? r - 1 : near(b.scale, r, -1); }
/** The bass at a step, as a midi note or 0. */
export function bassAt(b: Book, pattern: string, bar: number, s: number, c: Chord, next: Chord): number {
  switch (pattern[(bar * 16 + s) % pattern.length]) { case 'R': return c.root; case 'O': return c.root + 12; case 'F': return c.fifth; case 'T': return c.third; case 'A': return lean(b, next); default: return 0; }
}
/** The open strings, one to a beat. They rest under a chord a semitone off the tonic, where they would grind. */
export function droneAt(b: Book, c: Chord, s: number): number { const d = pc(c.root - b.scale[0]); return s % 4 || !b.drone.length || d === 1 || d === 11 ? 0 : b.drone[(s / 4) % b.drone.length]; }

/** Chooses from n things, never the one it chose last. */
export class Picker {
  private last = new Map<string, number>();
  pick(key: string, n: number, rnd = Math.random): number { const was = this.last.get(key); let i = n < 2 ? 0 : was === undefined ? Math.floor(rnd() * n) : Math.floor(rnd() * (n - 1)); if (n > 1 && was !== undefined && i >= was) i++; i = Math.min(i, n - 1); this.last.set(key, i); return i; }
  note(key: string, i: number): void { this.last.set(key, i); }
  used(key: string): boolean { return this.last.has(key); }
}
