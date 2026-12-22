import type { ZoneId } from '../types';
import { midi } from './kit';
import type { Take } from './takes';

/**
 * The city going about its day: birds, tools, bells and feet, each in a few versions.
 * Nothing here loops. Every district has a list for the day and one for the night, dealt
 * like cards, so what you hear depends on where you are and is never the same twice running.
 */
const R = Math.random;
type Note = readonly [at: number, f: number, to: number, d: number];
/** small whistled songs: when, from, to, how long */
const SONG: Note[][] = [
  [[0, 2100, 2500, 0.09], [0.13, 2700, 2300, 0.1], [0.27, 2350, 3000, 0.14]],
  [[0, 2900, 2600, 0.06], [0.09, 2900, 2600, 0.06], [0.18, 2900, 2600, 0.06], [0.32, 2200, 2050, 0.18]],
  [[0, 1900, 2300, 0.16], [0.22, 2300, 1900, 0.12], [0.4, 2600, 2700, 0.07], [0.5, 2600, 2700, 0.07]],
  [[0, 3100, 2400, 0.12], [0.2, 2500, 2900, 0.08], [0.34, 3100, 2200, 0.2]],
];
const CHIRPS = [[0, 0.1], [0, 0.07, 0.21, 0.28], [0, 0.16, 0.23], [0, 0.05, 0.1, 0.15, 0.32], [0, 0.24]];

const PARTS = {
  sparrow: { n: 5, sec: 0.5, loose: 0.08, make: ({ k }, o, t, v, r) => { for (const d of CHIRPS[v]) { const f = (3500 + v * 210 + R() * 500) * r; k.tone(o, t + d, { f, to: f * (v % 2 ? 1.3 : 0.74), glide: 0.045, g: 0.16, a: 0.006, d: 0.05 }); } } },
  songbird: { n: 4, sec: 0.75, loose: 0.06, make: ({ k }, o, t, v, r) => { for (const [d, f, to, l] of SONG[v]) k.tone(o, t + d, { f: f * r, to: to * r, glide: l, g: 0.15, a: 0.014, hold: l * 0.5, d: l * 0.7, vib: 18, vibRate: 11 }); } },
  /** a rising two-note call from the top of a tree, each one a little keener */
  treetop: { n: 3, sec: 2.6, loose: 0.03, make: ({ k }, o, t, v, r) => { for (let i = 0; i < 3 + v % 2; i++) { const f = (880 + v * 60) * 1.07 ** i * r, u = t + i * (0.62 - v * 0.05); k.tone(o, u, { f, g: 0.1, a: 0.02, d: 0.1 }); k.tone(o, u + 0.13, { f: f * 1.12, to: f * 1.5, glide: 0.22, g: 0.15, a: 0.03, hold: 0.1, d: 0.16 }); } } },
  crow: { n: 4, sec: 1.3, loose: 0.07, make: ({ k }, o, t, v, r) => { for (let i = 0; i < [2, 1, 3, 2][v]; i++) { const f = (560 + v * 45 - i * 20) * r, u = t + i * [0.42, 0, 0.33, 0.55][v]; k.tone(o, u, { type: 'sawtooth', f, to: f * 0.8, glide: 0.24, g: 0.15, a: 0.02, hold: 0.08, d: 0.14, lp: 1900, lpTo: 1100, q: 2.5, vib: 90, vibRate: 47 }); k.hiss(o, u, { f: 1500, q: 1.6, g: 0.1, a: 0.02, hold: 0.06, d: 0.12 }); } } },
  pigeon: { n: 3, sec: 1.4, loose: 0.05, make: ({ k }, o, t, v, r) => { for (const [d, l] of [[[0, 0.1], [0.2, 0.34], [0.72, 0.16]], [[0, 0.3], [0.46, 0.12], [0.68, 0.12]], [[0, 0.12], [0.22, 0.12], [0.46, 0.42]]][v]) { k.tone(o, t + d, { f: 370 * r, to: (410 - v * 15) * r, glide: l, g: 0.2, a: 0.05, hold: l * 0.6, d: 0.12, vib: 60, vibRate: 21 }); k.tone(o, t + d, { f: 740 * r, to: 800 * r, glide: l, g: 0.05, a: 0.05, hold: l * 0.5, d: 0.1, vib: 60, vibRate: 21 }); } } },
  gull: { n: 4, sec: 1.4, loose: 0.08, make: ({ k }, o, t, v, r) => { for (let i = 0; i < [3, 1, 5, 2][v]; i++) { const long = v === 1 || v === 3, f = (1000 + v * 70) * r; k.tone(o, t + i * [0.24, 0, 0.15, 0.5][v], { type: 'sawtooth', f, to: f * 1.4 - i * 70, glide: long ? 0.14 : 0.06, g: 0.15, a: 0.03, hold: long ? 0.24 : 0.04, d: long ? 0.24 : 0.1, lp: 2600, lpTo: 1700, q: 2.5, vib: 40, vibRate: 11 }); } } },
  owl: { n: 3, sec: 1.6, loose: 0.05, make: ({ k }, o, t, v, r) => { for (const [d, l] of [[[0, 0.3], [0.7, 0.12], [0.95, 0.36]], [[0, 0.12], [0.22, 0.12], [0.5, 0.42]], [[0, 0.5]]][v]) k.tone(o, t + d, { f: (395 + v * 28) * r, to: (372 + v * 28) * r, glide: l, g: 0.24, a: 0.05, hold: l * 0.6, d: 0.16, vib: 14, vibRate: 6 }); } },
  cricket: { n: 5, sec: 0.55, loose: 0.05, make: ({ k }, o, t, v, r) => { for (let j = 0; j < [4, 3, 6, 9, 2][v]; j++) k.tone(o, t + j * [0.034, 0.042, 0.03, 0.05, 0.12][v], { f: (3600 + v * 260) * r, g: 0.12, a: 0.006, hold: 0.008, d: 0.014 + (v === 4 ? 0.03 : 0) }); } },
  frog: { n: 4, sec: 0.8, loose: 0.1, make: ({ k }, o, t, v, r) => { for (let c = 0; c < [1, 2, 3, 2][v]; c++) for (let j = 0; j < 5; j++) k.tone(o, t + c * 0.24 + j * 0.022, { type: 'triangle', f: (330 + v * 95) * r, to: (420 + v * 110) * r, g: 0.22 - Math.abs(2 - j) * 0.04, a: 0.003, d: 0.018 }); } },
  /** a bell somewhere: a school yard, a clock, a gate, a string of glass in a window */
  farbell: { n: 5, sec: 2.6, loose: 0, make: (s, o, t, v) => {
    if (v === 0) for (let i = 0; i < 9; i++) s.k.tone(o, t + i * 0.09 + R() * 0.012, { type: 'triangle', f: 1244 * (1 + (i % 2) * 0.004), g: 0.07, a: 0.002, d: 0.22 });
    else if (v === 1) for (const [d, n] of [[0, 69], [0.75, 66], [1.5, 62]]) for (const [m, g, l] of [[1, 0.2, 0.95], [2.02, 0.09, 0.6], [3.1, 0.04, 0.25]]) s.k.tone(o, t + d, { f: midi(n) * m, g, a: 0.005, d: l });
    else if (v === 2) for (let i = 0; i < 7; i++) s.k.tone(o, t + i * 0.19 + R() * 0.12, { f: midi([93, 86, 98, 90, 86, 93, 81][i]), g: 0.06 + R() * 0.03, a: 0.002, d: 0.7 });
    else if (v === 3) for (const d of [0, 0.5]) for (const [m, g, l] of [[1, 0.17, 0.8], [2.76, 0.06, 0.3]]) s.k.tone(o, t + d, { f: 660 * m, g, a: 0.003, d: l });
    else for (let i = 0; i < 4; i++) s.k.tone(o, t + i * 0.13, { f: midi(98 - (i % 2) * 5), g: 0.07, a: 0.002, d: 0.4 });
  } },
  hammer: { n: 4, sec: 1.5, loose: 0.08, make: ({ k }, o, t, v, r) => { for (const [i, d] of [[0, 0.3, 0.6], [0, 0.17, 0.52, 0.69], [0, 0.42], [0, 0.22, 0.44, 0.66, 1.05]][v].entries()) { const g = 0.16 - i * 0.012; for (const m of [1, 2.7, 4.3]) k.tone(o, t + d + R() * 0.02, { type: 'triangle', f: (520 + v * 170) * m * r, g: g / m, a: 0.001, d: 0.16 / m ** 0.5 }); k.hiss(o, t + d, { f: 2600, q: 1.2, g: 0.1, d: 0.02 }); } } },
  clank: { n: 4, sec: 1.4, loose: 0.08, make: ({ k }, o, t, v) => {
    if (v < 2) for (let i = 0; i < 7; i++) k.tone(o, t + i * (0.07 + v * 0.05) + R() * 0.03, { type: 'triangle', f: 900 + R() * 1500, g: 0.09, a: 0.001, d: 0.08 }); // chain over a lip
    else for (const [m, d] of [[1, 1], [1.62, 0.7], [2.4, 0.45], [3.9, 0.2]]) k.tone(o, t, { type: 'triangle', f: (v === 2 ? 196 : 262) * m, g: 0.15 / m ** 0.5, a: 0.002, d }); } },
  buoy: { n: 3, sec: 2, loose: 0.03, make: ({ k }, o, t, v) => { for (const [d, g] of [[[0, 1], [0.55, 0.6]], [[0, 0.8], [0.8, 1]], [[0, 1], [0.3, 0.4], [0.95, 0.7]]][v]) for (const [m, l] of [[1, 0.9], [2.4, 0.5], [3.7, 0.2]]) k.tone(o, t + d, { f: 587 * m, g: (0.13 * g) / m ** 0.6, a: 0.004, d: l }); } },
  ladle: { n: 4, sec: 0.8, loose: 0.1, make: ({ k }, o, t, v) => { for (const d of [[0, 0.11, 0.3], [0, 0.07, 0.14, 0.21], [0, 0.35], [0, 0.18, 0.25, 0.52]][v]) { const f = 1500 + R() * 700 + v * 160; k.tone(o, t + d, { type: 'triangle', f, g: 0.1, a: 0.001, d: 0.1 }); k.tone(o, t + d, { f: f * 2.4, g: 0.035, a: 0.001, d: 0.05 }); } } },
  sizzle: { n: 3, sec: 1.5, loose: 0.1, make: ({ k }, o, t, v) => { k.hiss(o, t, { type: 'highpass', f: 3600 + v * 500, g: 0.085, a: 0.03 + v * 0.05, hold: 0.25 + v * 0.1, d: 0.8 }); for (let i = 0; i < 8; i++) k.hiss(o, t + R() * 0.9, { f: 3000 + R() * 3000, q: 4, g: 0.12, a: 0.001, d: 0.012 }); } },
  lift: { n: 3, sec: 0.9, loose: 0, make: (s, o, t, v) => { for (const [i, n] of [[86, 81], [90], [81, 86, 90]][v].entries()) s.k.tone(o, t + i * 0.17, { f: midi(n), g: 0.12, a: 0.003, d: 0.5 }); } },
  hoopla: { n: 4, sec: 1.1, loose: 0.03, make: (s, o, t, v) => { if (v === 1) for (let i = 0; i < 8; i++) s.k.hiss(o, t + i * 0.1 + R() * 0.02, { f: 1900, q: 1.4, g: 0.16, a: 0.001, d: 0.03 }); else if (v === 3) s.k.tone(o, t, { f: 640, to: 1500, glide: 0.5, g: 0.1, a: 0.03, hold: 0.4, d: 0.15, vib: 60, vibRate: 9 }); else for (let i = 0; i < 3 + v; i++) s.k.tone(o, t + i * 0.12, { type: 'triangle', f: v ? 1568 : 1175, g: 0.1, a: 0.001, d: 0.35 }); } },
  shutter: { n: 3, sec: 1, loose: 0.08, make: ({ k }, o, t, v) => { for (let i = 0; i < 12; i++) k.hiss(o, t + (i / 12) ** (0.7 + v * 0.4) * 0.6, { f: 1100 + v * 200 + i * 40, q: 1.6, g: 0.12, a: 0.002, d: 0.03 }); k.tone(o, t + 0.64, { type: 'triangle', f: 160 + v * 25, to: 90, g: 0.24, a: 0.002, d: 0.16 }); } },
  /** somebody walking past: sandals, shoes, a pair out of step, a child running */
  steps: { n: 5, sec: 1.7, loose: 0.08, make: ({ k }, o, t, v) => { const gap = [0.48, 0.42, 0.3, 0.24, 0.52][v], m = [3, 4, 5, 6, 3][v]; for (let i = 0; i < m; i++) { const u = t + i * gap * (0.95 + R() * 0.1), g = 0.5 + 0.5 * Math.sin(((i + 0.7) / m) * Math.PI); k.hiss(o, u, { type: 'lowpass', f: 900 + v * 260, to: 380, g: 0.2 * g, a: 0.003, d: 0.045 }); if (v === 0 || v === 4) k.hiss(o, u + 0.09, { f: 2200, q: 1.4, g: 0.1 * g, a: 0.004, d: 0.025 }); else k.tone(o, u, { type: 'triangle', f: 230 + v * 30, to: 130, g: 0.1 * g, a: 0.002, d: 0.04 }); } } },
  /** another small engine a street away, coming and going */
  passby: { n: 4, sec: 2.8, loose: 0.08, make: ({ k }, o, t, v, r) => { const f = [118, 86, 150, 62][v] * r; k.tone(o, t, { type: 'sawtooth', f: f * 1.06, to: f * 0.88, glide: 2.2, g: 0.13, a: 1, hold: 0.2, d: 1.4, lp: 700, lpTo: 340, vib: 50, vibRate: 13 + v * 3 }); k.hiss(o, t, { f: 620, to: 380, q: 0.6, g: 0.07, a: 1, hold: 0.1, d: 1.5 }); } },
  drip: { n: 5, sec: 0.7, loose: 0.12, make: ({ k }, o, t, v) => { for (let i = 0; i < 2 + v; i++) { const f = 620 + R() * 900; k.tone(o, t + i * 0.12 + R() * 0.05, { f, to: f * 1.7, glide: 0.035, g: 0.13, a: 0.002, d: 0.04 }); } } },
  wave: { n: 4, sec: 3.1, loose: 0.1, make: ({ k }, o, t, v) => { k.hiss(o, t, { f: 420 + v * 60, to: 1150 + v * 130, q: 0.5, g: 0.3, a: 0.7 + v * 0.12, d: 1.6 }); k.hiss(o, t + 0.8 + v * 0.1, { type: 'highpass', f: 2600, g: 0.075, a: 0.15, d: 1.6 }); } },
  gust: { n: 4, sec: 3.1, loose: 0.12, make: ({ k }, o, t, v) => { k.hiss(o, t, { f: 1500 + v * 350, to: 2300 - v * 200, q: 0.6, g: 0.085, a: 0.9 + v * 0.1, hold: 0.2, d: 1.5 }); for (let i = 0; i < 9; i++) k.hiss(o, t + 0.5 + R() * 1.6, { f: 3000 + R() * 2200, q: 2, g: 0.05, a: 0.01, d: 0.05 }); } },
} satisfies Record<string, Take>;
export type CityName = keyof typeof PARTS;
/** All built on the spot, so even the same version is never quite the same twice, and none of them takes up memory. */
export const CITY = Object.fromEntries(Object.entries(PARTS).map(([k, q]) => [k, { ...q, fresh: true }])) as Record<CityName, Take>;
/** `horn` and `dog` are played by whoever owns them. */
export type Heard = CityName | 'horn' | 'dog';

const L = (s: string) => s.split(' ') as Heard[];
export const DAY: Record<ZoneId, Heard[]> = {
  main: L('horn horn crow passby steps sparrow horn shutter'), street: L('horn sparrow crow passby steps farbell horn ladle'), hub: L('horn lift passby steps pigeon sparrow horn'),
  market: L('ladle sizzle steps horn crow farbell steps ladle shutter passby'), fair: L('hoopla hoopla steps farbell horn hoopla sparrow sizzle'), colony: L('sparrow songbird treetop gust passby farbell songbird steps'),
  maidan: L('songbird gust sparrow crow steps treetop gust'), beach: L('wave gull wave steps wave gull gust'), harbour: L('gull clank buoy wave horn clank crow'),
  oldtown: L('pigeon hammer steps farbell sparrow hammer pigeon ladle'), techpark: L('lift passby songbird gust horn steps lift'), underpass: L('horn passby drip steps drip'),
};
export const NIGHT: Record<ZoneId, Heard[]> = {
  main: L('horn cricket passby dog steps cricket shutter'), street: L('cricket dog cricket passby owl horn cricket'), hub: L('cricket lift passby horn cricket dog'),
  market: L('ladle steps cricket shutter sizzle dog passby'), fair: L('hoopla steps hoopla cricket farbell horn'), colony: L('cricket owl cricket dog cricket gust frog'),
  maidan: L('cricket cricket frog owl gust cricket dog'), beach: L('wave cricket wave gust wave frog'), harbour: L('buoy wave clank cricket wave horn'),
  oldtown: L('cricket dog steps owl cricket farbell'), techpark: L('cricket lift gust passby cricket dog'), underpass: L('drip passby horn drip cricket'),
};
/** Those with the sense to stay in when it rains. */
export const DRY = new Set<Heard>(['sparrow', 'songbird', 'treetop', 'crow', 'pigeon', 'cricket', 'owl', 'hammer', 'gull']);
/** steady layers under it all: distant traffic, sea, people */
export const BED: Record<ZoneId, { hum: number; sea?: number; folk?: number }> = {
  main: { hum: 1, folk: 0.18 }, street: { hum: 0.7 }, hub: { hum: 0.9, folk: 0.18 }, market: { hum: 0.6, folk: 1 }, fair: { hum: 0.5, folk: 1 }, colony: { hum: 0.35 }, maidan: { hum: 0.4, folk: 0.4 },
  beach: { hum: 0.15, sea: 1 }, harbour: { hum: 0.5, sea: 0.7 }, oldtown: { hum: 0.4, folk: 0.6 }, techpark: { hum: 0.7 }, underpass: { hum: 1 },
};
