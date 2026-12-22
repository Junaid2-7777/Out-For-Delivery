import { midi } from './kit';

/**
 * The city's voices. Nobody says a word of any language: a buzz and some breath go
 * through three moving resonances, so it has the shape of talk and none of the
 * meaning. Every line is worked out in plain arithmetic, kept as a
 * small buffer, and played back as one node (voice.ts). In the game a worker does the
 * sums, so no frame ever waits for them.
 */
export type Who = 'cop' | 'uncle' | 'rival' | 'chai' | 'glad' | 'cross' | 'dog' | 'crowd';
export type Line = 'go' | 'near' | 'win' | 'ouch';

export const SR = 22050;
/** first three resonances of an open mouth, by shape */
const MOUTH = { a: [780, 1260, 2550], o: [470, 860, 2450], e: [500, 1820, 2500], i: [310, 2200, 2950], u: [330, 780, 2300], x: [540, 1400, 2450], m: [260, 1050, 2200] } as const;
type Shape = keyof typeof MOUTH;
/** opening consonant, mouth shape, optional shape it slides to, length, pitch at each end in semitones, level */
interface Syl { c: '' | 'b' | 'd' | 'g' | 'm' | 'h' | 'w' | 'y'; v: Shape; v2?: Shape; len: number; p0: number; p1: number; g?: number; gap?: number }
interface Throat { f0: number; size: number; rough: number; breath: number; tilt: number; loud?: number; vib?: number }

const THROAT: Record<Who, Throat> = {
  cop: { f0: 138, size: 0.98, rough: 0.12, breath: 0.05, tilt: 0.5, loud: 1 },
  uncle: { f0: 118, size: 0.9, rough: 0.3, breath: 0.1, tilt: 0.78 },
  rival: { f0: 205, size: 1.12, rough: 0.03, breath: 0.16, tilt: 0.38 },
  chai: { f0: midi(57), size: 1.0, rough: 0.05, breath: 0.05, tilt: 0.66, vib: 0.5 },
  glad: { f0: 250, size: 1.17, rough: 0.02, breath: 0.09, tilt: 0.42 },
  cross: { f0: 190, size: 1.05, rough: 0.22, breath: 0.08, tilt: 0.7 },
  dog: { f0: 300, size: 1.25, rough: 0.5, breath: 0.35, tilt: 0.6 },
  crowd: { f0: 180, size: 1.05, rough: 0.05, breath: 0.1, tilt: 0.35 },
};

const y = (c: Syl['c'], v: Shape, len: number, p0: number, p1: number, o: Partial<Syl> = {}): Syl => ({ c, v, len, p0, p1, ...o });
/** Several takes of each line; a take is never heard twice in a row. */
export const LINES: Partial<Record<`${Who}-${Line}`, Syl[][]>> = {
  'cop-go': [[y('b', 'a', 0.13, 3, 4), y('d', 'o', 0.1, 1, 1), y('b', 'a', 0.34, 6, 0, { v2: 'o', g: 1.1 })], [y('h', 'o', 0.12, 2, 4), y('h', 'o', 0.12, 4, 5), y('d', 'a', 0.12, 2, 2), y('g', 'a', 0.3, 5, -2)], [y('w', 'a', 0.18, 0, 5), y('b', 'e', 0.1, 4, 4), y('b', 'e', 0.1, 4, 4), y('d', 'u', 0.26, 3, -1)], [y('', 'e', 0.2, 3, 7, { v2: 'i' }), y('b', 'o', 0.1, 6, 6), y('d', 'a', 0.38, 4, -3)], [y('g', 'a', 0.1, 6, 6), y('g', 'a', 0.1, 6, 6), y('m', 'o', 0.16, 3, 4), y('b', 'a', 0.24, 7, 2)]],
  'cop-win': [[y('', 'a', 0.16, 1, 4), y('h', 'a', 0.42, 7, 2, { g: 1.1 })], [y('h', 'm', 0.2, 0, 0), y('b', 'a', 0.1, 4, 4), y('d', 'a', 0.36, 5, -3)]],
  'cop-ouch': [[y('w', 'o', 0.36, 9, -4, { v2: 'u' })], [y('', 'a', 0.12, 6, 8), y('y', 'a', 0.34, 8, -5, { v2: 'o' })], [y('h', 'e', 0.14, 9, 7), y('m', 'o', 0.4, 6, -6, { v2: 'u' })]],
  'uncle-go': [[y('b', 'a', 0.1, 2, 3), y('g', 'a', 0.1, 4, 5), y('b', 'a', 0.1, 5, 6), y('d', 'o', 0.1, 7, 7), y('b', 'a', 0.32, 10, 2, { g: 1.15 })], [y('', 'o', 0.24, 3, 8, { v2: 'e' }), y('d', 'a', 0.1, 7, 7), y('g', 'o', 0.1, 7, 6), y('m', 'a', 0.3, 9, 1)], [y('m', 'e', 0.09, 3, 3), y('b', 'e', 0.09, 4, 4), y('m', 'e', 0.09, 5, 5), y('b', 'e', 0.09, 6, 6), y('w', 'a', 0.36, 9, 3)], [y('h', 'a', 0.26, 8, 3, { v2: 'o' }), y('d', 'e', 0.09, 6, 7), y('b', 'a', 0.09, 8, 8), y('d', 'a', 0.26, 9, 0)], [y('d', 'u', 0.1, 1, 2), y('d', 'u', 0.1, 3, 4), y('g', 'e', 0.12, 6, 7), y('h', 'a', 0.4, 11, 4, { v2: 'a', g: 1.1 })]],
  'uncle-near': [[y('', 'e', 0.3, 5, 9, { v2: 'i' })], [y('h', 'a', 0.14, 7, 9), y('y', 'o', 0.24, 9, 3)], [y('b', 'a', 0.08, 6, 6), y('d', 'a', 0.08, 8, 8), y('b', 'e', 0.2, 10, 5)], [y('', 'o', 0.36, 9, 4, { v2: 'a' })]],
  'uncle-ouch': [[y('', 'a', 0.16, 8, 6), y('y', 'o', 0.42, 7, -5, { v2: 'u' })], [y('b', 'u', 0.12, 4, 4), y('w', 'a', 0.38, 8, -6, { v2: 'u' })], [y('', 'e', 0.1, 9, 9), y('', 'e', 0.1, 8, 7), y('y', 'a', 0.4, 6, -5, { v2: 'x' })]],
  'rival-go': [[y('h', 'e', 0.09, 7, 6), y('h', 'e', 0.09, 5, 4), y('h', 'e', 0.09, 3, 2), y('h', 'e', 0.14, 1, -1, { gap: 0.05 })], [y('y', 'u', 0.16, 2, 9), y('h', 'u', 0.24, 10, 4, { v2: 'o' })], [y('m', 'm', 0.14, 0, 0), y('h', 'a', 0.1, 5, 5), y('h', 'a', 0.2, 3, 1, { v2: 'e' })], [y('w', 'i', 0.1, 4, 8), y('y', 'a', 0.12, 7, 7), y('b', 'a', 0.28, 5, 9, { v2: 'e' })], [y('', 'o', 0.13, 6, 3), y('h', 'o', 0.13, 6, 3), y('d', 'i', 0.22, 8, 11)]],
  'rival-near': [[y('', 'u', 0.26, 2, 9, { v2: 'i' })], [y('d', 'i', 0.08, 5, 5), y('d', 'u', 0.18, 8, 4)], [y('h', 'a', 0.08, 6, 6), y('h', 'a', 0.2, 9, 5)]],
  'rival-ouch': [[y('', 'e', 0.3, 10, -2, { v2: 'u' })], [y('w', 'a', 0.1, 6, 8), y('h', 'a', 0.1, 8, 7), y('w', 'a', 0.26, 6, -4)]],
  // sung in the band's key: A up to D and back, the way a cart is heard before it is seen
  'chai-go': [[y('', 'a', 0.34, 0, 0, { v2: 'i' }), y('y', 'a', 0.5, 5, 5, { v2: 'o' }), y('', 'o', 0.3, 1, 0)], [y('g', 'a', 0.18, 5, 5), y('m', 'a', 0.18, 5, 5), y('g', 'a', 0.6, 6, 0, { v2: 'x' })], [y('m', 'a', 0.16, 0, 0), y('', 'a', 0.3, 5, 5, { v2: 'e' }), y('d', 'o', 0.16, 6, 6), y('y', 'a', 0.5, 5, 0)], [y('h', 'e', 0.4, 0, 5, { v2: 'i' }), y('w', 'a', 0.5, 8, 5, { v2: 'o' })]],
  'glad-win': [[y('', 'o', 0.1, 0, 3), y('w', 'a', 0.13, 4, 7), y('w', 'i', 0.32, 9, 12, { v2: 'i', g: 1.05 })], [y('y', 'a', 0.13, 5, 7), y('y', 'a', 0.13, 7, 9), y('y', 'e', 0.3, 12, 7)], [y('m', 'm', 0.26, 2, 5), y('m', 'a', 0.34, 9, 4)], [y('h', 'a', 0.1, 6, 6), y('h', 'a', 0.1, 8, 8), y('y', 'e', 0.34, 10, 12, { v2: 'i' })], [y('', 'u', 0.3, 4, 11, { v2: 'a' }), y('d', 'i', 0.14, 9, 7)], [y('d', 'a', 0.1, 4, 4), y('d', 'i', 0.1, 7, 7), y('d', 'u', 0.1, 9, 9), y('w', 'a', 0.28, 12, 9)]],
  'glad-go': [[y('h', 'a', 0.12, 4, 6), y('y', 'o', 0.22, 7, 5)]],
  'cross-win': [[y('b', 'a', 0.1, 4, 4), y('b', 'a', 0.1, 6, 6), y('b', 'a', 0.1, 8, 8), y('g', 'a', 0.36, 11, 0, { g: 1.1 })], [y('', 'e', 0.3, 3, 9), y('d', 'o', 0.1, 8, 8), y('d', 'o', 0.32, 7, -2)], [y('h', 'm', 0.2, -2, -3), y('b', 'u', 0.1, 4, 5), y('b', 'a', 0.34, 8, -1)], [y('', 'a', 0.14, 9, 8), y('m', 'e', 0.12, 4, 4), y('g', 'o', 0.4, 6, -4, { v2: 'u' })], [y('d', 'e', 0.09, 5, 5), y('d', 'e', 0.09, 5, 5), y('d', 'e', 0.09, 5, 5), y('h', 'm', 0.3, 2, -4)]],
  'crowd-win': [[y('', 'a', 0.9, 0, 5, { v2: 'e' })], [y('h', 'o', 0.35, 0, 4), y('y', 'a', 0.6, 6, 2, { v2: 'o' })], [y('', 'o', 0.8, 5, -1, { v2: 'u' })]],
};
/** dogs by size: small and shrill to big and slow */
export const DOGS = [1.55, 1.2, 0.95, 0.68];
/** ways of barking and of growling that every size of dog has */
export const BARKS = 5, GROWLS = 3;

const COPIES = 1.6; // level of a voice before its throat shapes it
/** A noise that is the same every time, so a take never changes between visits. */
function dice(seed: number): () => number { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let v = Math.imul(a ^ (a >>> 15), 1 | a); v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v; return ((v ^ (v >>> 14)) >>> 0) / 4294967296; }; }

/** Works out one line, peak near 0.8. */
export function speak(th: Throat, line: readonly Syl[], seed = 1, tune = 0): Float32Array<ArrayBuffer> {
  const rnd = dice(seed), total = line.reduce((s, q) => s + q.len + (q.gap ?? 0.012) + (q.c ? 0.03 : 0), 0) + 0.12, n = Math.ceil(total * SR), out = new Float32Array(n);
  const s1 = [0, 0, 0], s2 = [0, 0, 0], A = [0, 0, 0], B = [0, 0, 0], G = [0, 0, 0]; let i = 0, ph = 0, lp = 0, amp = 0, jit = 0, cur = [...MOUTH.x] as number[], clock = 0, peak = 1e-6;
  const put = (shape: readonly number[]) => { for (let k = 0; k < 3; k++) { const f = Math.min(shape[k] * th.size, SR * 0.45), bw = [80, 110, 170][k] * 1.15, r = Math.exp((-Math.PI * bw) / SR); B[k] = -r * r; A[k] = 2 * r * Math.cos((2 * Math.PI * f) / SR); G[k] = (1 - r) * [2.4, 1.5, 0.9][k] * (k === 1 ? -1 : 1) * 3; } };
  const run = (len: number, level: number, tone: number, air: number, shape: (u: number) => readonly number[], pitch: (u: number) => number) => {
    const m = Math.floor(len * SR);
    for (let j = 0; j < m && i < n; j++, i++) {
      if (j % 32 === 0) { const w = shape(j / m); for (let k = 0; k < 3; k++) cur[k] += (w[k] - cur[k]) * 0.34; put(cur); jit = (rnd() - 0.5) * th.rough * 0.16; }
      clock = i / SR; amp += (level - amp) * 0.006;
      const f = th.f0 * Math.pow(2, (pitch(j / m) + tune) / 12 + (th.vib ? (th.vib / 12) * Math.sin(clock * 33) * Math.min(1, j / m * 2) : 0)) * (1 + jit); ph += f / SR;
      let x = 0; if (ph >= 1) { ph -= 1; x = (SR / f) * 0.12 * (1 - (th.rough && rnd() < th.rough * 0.5 ? 0.45 : 0)); }
      lp += (x - lp) * th.tilt; const src = lp * tone + (rnd() - 0.5) * (air + th.breath) * 1.3; let v = 0;
      for (let k = 0; k < 3; k++) { const q = G[k] * src + A[k] * s1[k] + B[k] * s2[k]; s2[k] = s1[k]; s1[k] = q; v += q; }
      out[i] = v * amp;
    }
  };
  for (const q of line) {
    const to = MOUTH[q.v], end = MOUTH[q.v2 ?? q.v], g = q.g ?? 1;
    if (q.c === 'b' || q.c === 'd' || q.c === 'g') { const lock = q.c === 'b' ? [220, 700, 2100] : q.c === 'd' ? [260, 1700, 2700] : [260, 1500, 1900]; run(0.022, 0.05, 0.5, 0, () => lock, () => q.p0); cur = [...lock]; run(0.008, 1.1 * g, 0.2, 1.6, () => lock, () => q.p0); }
    else if (q.c === 'm') run(0.045, 0.5 * g, 1, 0, () => MOUTH.m, () => q.p0);
    else if (q.c === 'h') run(0.035, 0.4 * g, 0.1, 1, () => to, () => q.p0);
    else if (q.c === 'w' || q.c === 'y') run(0.04, 0.6 * g, 1, 0, () => (q.c === 'w' ? MOUTH.u : MOUTH.i), () => q.p0);
    run(q.len, g, 1, 0, (u) => to.map((a, k) => a + (end[k] - a) * u * u), (u) => q.p0 + (q.p1 - q.p0) * u * u);
    run(q.gap ?? 0.012, 0.12, 0.4, 0, () => end, () => q.p1);
  }
  run(0.12, 0, 0.6, 0, () => cur.slice(), () => line[line.length - 1].p1);
  if (th.loud) { // a hand-held loudhailer: thin, overdriven, with the far wall answering
    let a = 0, b = 0, last = 0; for (let j = 0; j < n; j++) { const x = Math.tanh(out[j] * COPIES * 2.2); a += (x - a) * 0.55; b += (a - b) * 0.13; const e = a - b; out[j] = e + (j > 1900 ? out[j - 1900] * 0.2 : 0); last = e; } void last;
  }
  for (let j = 0; j < n; j++) peak = Math.max(peak, Math.abs(out[j]));
  const tail = Math.min(n, 600); for (let j = 0; j < n; j++) out[j] *= (0.8 / peak) * Math.min(1, j / 60) * (j > n - tail ? (n - j) / tail : 1);
  return out;
}

const b0 = { gap: 0.001 };
/** a plain woof, a yap, a rolled one, a long complaint, a huff */
const BARK: Syl[][] = [
  [y('', 'u', 0.035, -3, 5, { v2: 'a', ...b0 }), y('', 'a', 0.07, 7, 2, { v2: 'o', g: 1.2, ...b0 }), y('', 'o', 0.045, 0, -7, { v2: 'u', g: 0.5 })],
  [y('', 'e', 0.02, 4, 10, { ...b0 }), y('', 'a', 0.045, 12, 6, { v2: 'e', g: 1.2 })],
  [y('', 'm', 0.13, -9, -7, { g: 0.7, ...b0 }), y('', 'o', 0.03, -2, 5, { v2: 'a', ...b0 }), y('', 'a', 0.08, 6, 0, { v2: 'o', g: 1.2 })],
  [y('', 'u', 0.04, 0, 6, { v2: 'a', ...b0 }), y('', 'a', 0.13, 8, 5, { v2: 'e', g: 1.1, ...b0 }), y('', 'e', 0.1, 4, -5, { v2: 'u', g: 0.6 })],
  [y('h', 'o', 0.09, -6, -4, { ...b0 }), y('', 'u', 0.12, -3, -9, { g: 0.8 })],
];
/** One bark, or a howl that lands on a note of the key. */
export function woof(size: number, howl: boolean, seed: number, kind = 0): Float32Array<ArrayBuffer> {
  const th = { ...THROAT.dog, f0: howl ? midi(62) : 235 * size, size: howl ? 1.1 : 0.72 + size * 0.42, rough: howl ? 0.08 : kind === 1 ? 0.3 : 0.55, breath: howl ? 0.12 : kind === 4 ? 0.7 : 0.3, vib: howl ? 0.4 : 0 };
  return speak(th, howl ? [[y('w', 'u', 0.3, 0, 12, { v2: 'o' }), y('', 'o', 0.62, 12, 11.6), y('', 'o', 0.36, 11.6, 5, { v2: 'u' })], [y('w', 'o', 0.18, 4, 9, { v2: 'u' }), y('', 'u', 0.4, 9, 8.6), y('', 'o', 0.6, 12, 2, { v2: 'u' })]][kind % 2] : BARK[kind], seed);
}
/** A growl for as long as a breath lasts: held back, building up, or breaking off in a snarl. */
export function growl(size: number, seed: number, kind: number): Float32Array<ArrayBuffer> {
  const d = speak({ f0: 62 + 30 * size, size: 0.62 + size * 0.36, rough: 0.7, breath: 0.35, tilt: 0.6 }, [
    [y('', 'm', 0.5, 0, 1, { v2: 'o', g: 0.8, ...b0 }), y('', 'o', 0.45, 1, -2, { v2: 'u' })],
    [y('', 'm', 0.4, -3, 0, { g: 0.45, ...b0 }), y('', 'o', 0.5, 0, 4, { v2: 'x', ...b0 }), y('', 'x', 0.3, 5, 6, { v2: 'e', g: 1.2 })],
    [y('', 'u', 0.35, 0, 2, { v2: 'o', ...b0 }), y('', 'x', 0.16, 4, 7, { v2: 'a', g: 1.3, gap: 0.05 }), y('', 'o', 0.35, 1, -3, { v2: 'm', g: 0.7 })],
  ][kind], seed), rate = 21 + kind * 4 + size * 3; // the throat flutters, faster in a small dog
  for (let i = 0, ph = 0; i < d.length; i++) { ph += (rate * (1 + 0.12 * Math.sin(i / 2900))) / SR; d[i] *= 0.62 + 0.38 * Math.sin(ph * 6.2832); }
  return d;
}

/** Everybody's lines, as a list of small jobs, then two busy lanes of different lengths, which loop together without lining up again for minutes. */
export function jobs(give: (key: string, d: Float32Array<ArrayBuffer>) => void): (() => void)[] {
  const out: (() => void)[] = [], r = dice(4), shapes: Shape[] = ['a', 'o', 'e', 'x', 'u', 'i'], cs: Syl['c'][] = ['b', 'd', 'g', 'm', 'w', 'y', ''];
  for (const [key, takes] of Object.entries(LINES)) takes!.forEach((l, i) => out.push(() => give(`${key}-${i}`, speak(THROAT[key.split('-')[0] as Who], l, 7 + i * 13))));
  DOGS.forEach((s, i) => { for (let k = 0; k < BARKS; k++) out.push(() => give(`bark-${i}-${k}`, woof(s, false, 31 + i * 5 + k, k))); for (let k = 0; k < GROWLS; k++) out.push(() => give(`growl-${i}-${k}`, growl(s, 90 + i * 7 + k, k))); });
  for (let k = 0; k < 2; k++) out.push(() => give(`howl-${k}`, woof(1, true, 77 + k, k)));
  for (const [name, seconds, people] of [['murmur2', 7.3, 15], ['murmur', 6.1, 13]] as const) {
    const len = Math.floor(SR * seconds), mur = new Float32Array(len);
    for (let q = 0; q < people; q++) out.push(() => { // half-heard haggling; the end wraps round to the start
      const line = Array.from({ length: 5 + ((r() * 4) | 0) }, () => { const p = r() * 7 - 2; return y(cs[(r() * 7) | 0], shapes[(r() * 6) | 0], 0.08 + r() * 0.12, p, p + r() * 4 - 2); });
      const b = speak({ f0: 105 + r() * 150, size: 0.9 + r() * 0.3, rough: 0.1, breath: 0.08, tilt: 0.25 }, line, q), at = (r() * len) | 0, g = 0.12 + r() * 0.16; for (let j = 0; j < b.length; j++) mur[(at + j) % len] += b[j] * g;
    });
    out.push(() => give(name, mur));
  }
  return out;
}
