import { BLOWS, type Blow } from '../game/game';
import type { VehicleKind } from '../types';
import { CITY } from './city';
import { Kit, midi } from './kit';
import { Deal, Seats, type Take } from './takes';

/** The scale going up, for chains that climb: D Eb F# G A Bb C# and round again. */
export const LADDER = [74, 75, 78, 79, 81, 82, 85, 86, 87, 90, 91, 93, 94, 97, 98];

export type HornKind = Exclude<VehicleKind, 'cyclist'> | 'uncle';
/** notes sounded together, how dull, how loud; sag is how far the note falls as the air runs out, run plays them one after another */
interface Horn { f: number[]; type?: OscillatorType; lp: number; q?: number; g: number; sag?: number; air?: number; run?: boolean; shake?: number }
/** Whoever is behind you can be told by ear. A vehicle keeps the horn it was born with. */
export const HORNS: Record<HornKind, Horn[]> = {
  car: [{ f: [349, 440], lp: 1700, g: 0.2 }, { f: [415, 494], lp: 2000, g: 0.17 }, { f: [294, 370], lp: 1500, g: 0.22 }, { f: [466], lp: 1500, q: 4, g: 0.26 }, { f: [392, 466], type: 'square', lp: 1500, g: 0.13 }],
  auto: [{ f: [520], type: 'square', lp: 1900, q: 3, g: 0.17, sag: 0.86, air: 0.12 }, { f: [440, 443], type: 'square', lp: 2300, q: 2, g: 0.12, shake: 45 }, { f: [622], type: 'triangle', lp: 2600, g: 0.27, sag: 0.8, air: 0.16 }],
  bus: [{ f: [175, 220, 262], lp: 1300, g: 0.17, air: 0.1 }, { f: [330, 392, 494, 392], lp: 1700, g: 0.24, run: true }, { f: [147, 185], lp: 1100, g: 0.25, air: 0.12 }],
  tempo: [{ f: [233, 277], lp: 1400, g: 0.21 }, { f: [208, 311], lp: 1500, g: 0.2, sag: 0.95 }, { f: [262, 330, 349], lp: 1300, g: 0.14, air: 0.08 }],
  bike: [{ f: [494], type: 'square', lp: 2000, q: 4, g: 0.15 }, { f: [587, 592], type: 'square', lp: 2200, g: 0.1, shake: 60 }, { f: [554, 659], lp: 2100, g: 0.14 }],
  uncle: [{ f: [246, 293], lp: 1700, q: 1.5, g: 0.21 }, { f: [246, 310], lp: 1500, q: 2, g: 0.21, sag: 0.94 }, { f: [233, 294], type: 'square', lp: 1200, g: 0.14, air: 0.08 }],
};
const HOLD: Record<HornKind, [number, number]> = { car: [0.08, 0.32], auto: [0.07, 0.2], bus: [0.16, 0.55], tempo: [0.11, 0.4], bike: [0.06, 0.18], uncle: [0.13, 0.62] };
/** rhythms: when, and whether the hand stays down */
export const BEATS: Record<HornKind, [number, number][][]> = {
  car: [[[0, 0]], [[0, 0], [0.19, 0]], [[0, 1]], [[0, 0], [0.18, 1]], [[0, 0], [0.16, 0], [0.32, 0]]],
  auto: [[[0, 0], [0.14, 0]], [[0, 1]], [[0, 0], [0.13, 0], [0.26, 1]], [[0, 0]]], bus: [[[0, 1]], [[0, 0], [0.3, 1]], [[0, 0]]], tempo: [[[0, 1]], [[0, 0], [0.22, 0]], [[0, 0], [0.24, 1]]],
  bike: [[[0, 0], [0.11, 0]], [[0, 0], [0.11, 0], [0.22, 0]], [[0, 1]], [[0, 0], [0.24, 0]]], uncle: [[[0, 1]], [[0, 0], [0.24, 1]], [[0, 0], [0.22, 0], [0.44, 1]], [[0, 1], [0.84, 0]]],
};
export const hornBeat = (kind: HornKind, long: boolean): number => HOLD[kind][+long];
const hornTake = (kind: HornKind, long: 0 | 1): Take => ({ n: HORNS[kind].length, sec: HOLD[kind][long] + 0.09, loose: 0.02, fresh: true, make: ({ k }, o, t, v, r) => {
  const h = HORNS[kind][v], len = HOLD[kind][long], one = len / h.f.length;
  h.f.forEach((f, i) => k.tone(o, h.run ? t + i * one : t, { type: h.type ?? 'sawtooth', f: f * r * (h.sag ? 1 : 0.985), to: f * r * (h.sag ?? 1), glide: h.sag ? len : 0.03, g: h.g, a: 0.012, hold: h.run ? one * 0.75 : len, d: h.run ? 0.03 : 0.06, lp: h.lp, q: h.q ?? 1.2, vib: h.shake, vibRate: 31 }));
  if (h.air) k.hiss(o, t, { f: 1900, q: 0.8, g: h.air, a: 0.01, hold: len * 0.6, d: 0.06 });
} });
const table = <K extends string>(list: [K, Take][]) => Object.fromEntries(list) as Record<K, Take>;
type HornKey = `horn-${HornKind}-${0 | 1}`;
const horns = table<HornKey>((Object.keys(HORNS) as HornKind[]).flatMap((h) => ([0, 1] as const).map((l) => [`horn-${h}-${l}`, hornTake(h, l)])));

type Mat = 'hard' | 'tin' | 'soft'; const FORCE = [0.28, 0.58, 1.05];
type HitKey = `hit-${Mat}-${0 | 1 | 2}`;
const hits = table<HitKey>((['hard', 'tin', 'soft'] as const).flatMap((m) => FORCE.map((s, i) => [`hit-${m}-${i as 0 | 1 | 2}`, { n: 4, sec: 0.17 + s * 0.24, loose: 0.05, make: (x: Sfx, o: AudioNode, t: number, v: number) => x.impact(o, t, s, m, v) }])));
type BlowKey = `blow-${Blow}`;
const blows = table<BlowKey>((Object.keys(BLOWS) as Blow[]).map((c) => [`blow-${c}`, { n: c === 'final' ? 1 : 3, sec: c === 'final' ? 0.9 : c === 'perfect' ? 0.76 : c === 'special' || c === 'bust' ? 0.6 : 0.52, loose: 0, make: (x: Sfx, o: AudioNode, t: number, v: number) => x.blow(o, t, BLOWS[c][0] + BLOWS[c][1], c, v) }]));
const R = Math.random;

/** Every effect worth printing. Each version is really a different sound, not the same one moved a little; loose adds the little on top. */
const MADE = {
  /** the rush of a hull going by: plain, in two gusts, with its tyres, quick and high, and with its engine falling away */
  air: { n: 5, sec: 0.42, loose: 0.05, make: ({ k }, o, t, v) => {
    if (v === 0) { k.hiss(o, t, { f: 500, to: 2300, q: 2.2, g: 1.1, a: 0.06, d: 0.24 }); k.tone(o, t, { type: 'sawtooth', f: 210, to: 120, glide: 0.2, g: 0.2, a: 0.05, d: 0.16, lp: 900 }); }
    else if (v === 1) { k.hiss(o, t, { f: 700, to: 1900, q: 1.6, g: 0.8, a: 0.04, d: 0.1 }); k.hiss(o, t + 0.12, { f: 1500, to: 520, q: 1.6, g: 0.75, a: 0.05, d: 0.17 }); k.tone(o, t, { f: 150, to: 95, g: 0.25, a: 0.04, d: 0.2 }); }
    else if (v === 2) { k.hiss(o, t, { f: 1500, to: 480, q: 1.1, g: 0.85, a: 0.07, d: 0.28 }); k.tone(o, t, { type: 'triangle', f: 310, to: 190, glide: 0.25, g: 0.2, a: 0.07, d: 0.2, vib: 80, vibRate: 38 }); }
    else if (v === 3) { k.hiss(o, t, { f: 1300, to: 4200, q: 2.8, g: 1, a: 0.045, d: 0.13 }); k.hiss(o, t + 0.02, { type: 'lowpass', f: 700, to: 200, g: 0.5, a: 0.04, d: 0.16 }); }
    else { k.tone(o, t, { type: 'sawtooth', f: 262, to: 148, glide: 0.16, g: 0.24, a: 0.05, d: 0.26, lp: 1300, lpTo: 500 }); k.hiss(o, t, { f: 900, to: 600, q: 0.9, g: 0.7, a: 0.08, d: 0.22 }); }
    k.hiss(o, t + 0.04, { f: 3000, to: 5200, q: 1.2, g: 0.22, a: 0.03, d: 0.1 }); // the air, above everything the band plays
  } },
  /** the score's answer to it, pitched up the chain: plucked, glassy, wooden, and with a grace note */
  ping: { n: 4, sec: 0.4, loose: 0, make: ({ k }, o, t, v, r) => { const f = midi(74) * r;
    if (v === 0) { k.tone(o, t, { type: 'triangle', f, g: 0.32, a: 0.004, d: 0.16 }); k.tone(o, t, { f: f * 2, g: 0.13, a: 0.003, d: 0.12 }); }
    else if (v === 1) { k.tone(o, t, { f, g: 0.28, a: 0.003, d: 0.3 }); k.tone(o, t, { f: f * 3, g: 0.09, a: 0.002, d: 0.16 }); k.tone(o, t, { f: f * 5.4, g: 0.035, a: 0.001, d: 0.05 }); }
    else if (v === 2) { k.tone(o, t, { type: 'triangle', f, g: 0.4, a: 0.002, d: 0.08 }); k.tone(o, t, { f: f * 3.9, g: 0.12, a: 0.001, d: 0.03 }); k.hiss(o, t, { f: 2600, q: 2, g: 0.2, a: 0.001, d: 0.015 }); }
    else { k.tone(o, t, { type: 'triangle', f: f * 0.75, g: 0.2, a: 0.002, d: 0.05 }); k.tone(o, t + 0.055, { type: 'triangle', f, g: 0.33, a: 0.003, d: 0.17 }); k.tone(o, t + 0.055, { f: f * 2, g: 0.1, a: 0.003, d: 0.1 }); }
  } },
  gear: { n: 5, sec: 0.16, loose: 0.08, fresh: true, make: ({ k }, o, t, v, r) => { k.tone(o, t, { type: 'triangle', f: (210 + v * 24) * r, to: 96 * r, glide: 0.03, g: 0.26, a: 0.001, d: 0.05 }); for (const d of [[0], [0, 0.03], [0, 0.045], [0, 0.02, 0.05], [0.012]][v]) k.hiss(o, t + d, { f: (1300 + v * 310) * r, q: 2.4, g: 0.3, a: 0.001, d: 0.02 }); if (v % 2) k.tone(o, t + 0.04, { type: 'sawtooth', f: 130, to: 170, g: 0.07, a: 0.006, d: 0.06, lp: 900 }); } },
  /** unburnt fuel in the pipe when the throttle shuts */
  pop: { n: 5, sec: 0.42, loose: 0.1, make: ({ k }, o, t, v) => { for (const d of [[0, 0.09], [0, 0.06, 0.2], [0, 0.13, 0.19, 0.29], [0.03], [0, 0.05, 0.1, 0.24]][v]) { const g = 0.7 + R() * 0.3; k.tone(o, t + d, { type: 'triangle', f: 190 + R() * 70, to: 80, g: 0.24 * g, a: 0.001, d: 0.035 }); k.hiss(o, t + d, { type: 'lowpass', f: 1500, to: 400, g: 0.24 * g, a: 0.001, d: 0.03 }); } } },
  /** brakes: a dry rub, a bird, a two-note groan, a shudder, a soft drum */
  squeal: { n: 5, sec: 0.5, loose: 0.07, fresh: true, make: ({ k }, o, t, v, r) => { const f = [980, 1280, 760, 1100, 620][v] * r;
    k.tone(o, t, { type: 'triangle', f, to: f * [0.93, 1.12, 0.84, 0.97, 0.9][v], glide: 0.3, g: 0.08, a: 0.04, hold: 0.1 + (v % 3) * 0.05, d: 0.16, lp: 2400, vib: v === 3 ? 110 : 25, vibRate: v === 3 ? 24 : 33 });
    if (v === 2) k.tone(o, t + 0.05, { type: 'triangle', f: f * 1.5, to: f * 1.3, glide: 0.2, g: 0.045, a: 0.04, hold: 0.06, d: 0.14 }); k.hiss(o, t, { f: 1500 + v * 260, to: 900, q: 1.4, g: 0.2, a: 0.02, hold: 0.08, d: 0.2 }); } },
  /** rubber letting go, at the very start of a slide */
  chirp: { n: 5, sec: 0.28, loose: 0.08, make: ({ k }, o, t, v) => { const f = 720 + v * 95; k.tone(o, t, { type: 'triangle', f: f * (v % 2 ? 1.25 : 0.8), to: f, glide: 0.05, g: 0.12, a: 0.006, hold: v * 0.012, d: 0.09, lp: 2600 }); k.hiss(o, t, { f: 1250 + v * 260, to: 1900 - v * 120, q: 2 + v * 0.4, g: 0.42, a: 0.006, d: 0.11 + (v % 3) * 0.03 }); if (v > 2) k.hiss(o, t + 0.07, { f: 1700, q: 3, g: 0.26, a: 0.006, d: 0.08 }); } },
  scrape: { n: 5, sec: 0.3, loose: 0.1, make: ({ k }, o, t, v) => { k.hiss(o, t, { f: 1700 + v * 370, to: 1500 + ((v * 3) % 5) * 420, q: 2.5 + v * 0.5, g: 0.28, a: 0.02, hold: 0.04, d: 0.14 }); for (let i = 0; i < 3; i++) k.hiss(o, t + R() * 0.16, { f: 2200 + R() * 2400, q: 5, g: 0.2, a: 0.002, d: 0.02 }); if (v % 2) k.tone(o, t, { type: 'triangle', f: 640 + v * 120, to: 520, g: 0.05, a: 0.02, d: 0.18 }); } },
  thud: { n: 5, sec: 0.24, loose: 0.08, make: ({ k }, o, t, v) => { const p = [1, 0.84, 1.18, 0.94, 1.08][v]; k.tone(o, t, { f: 118 * p, to: 46, glide: 0.06, g: 0.5, a: 0.001, d: 0.1 }); k.tone(o, t, { type: 'triangle', f: 290 * p, to: 140, g: 0.16, a: 0.001, d: 0.05 }); k.hiss(o, t, { f: 700 * p, q: 1, g: 0.3, d: 0.04 }); if (v === 1 || v === 3) k.hiss(o, t + 0.05, { f: 1500, q: 2, g: 0.16, a: 0.002, d: 0.03 }); if (v > 2) k.tone(o, t + 0.06, { type: 'sawtooth', f: 230, to: 300, g: 0.05, a: 0.006, d: 0.09, lp: 1300, vib: 90, vibRate: 27 }); } },
  stamp: { n: 4, sec: 0.2, loose: 0.03, make: ({ k }, o, t, v) => { const p = [1, 0.9, 1.1, 0.96][v]; k.tone(o, t, { type: 'triangle', f: 380 * p, to: 170, glide: 0.04, g: 0.3, a: 0.001, d: 0.06 }); k.tone(o, t, { f: 125 * p, to: 48, glide: 0.06, g: 0.8, a: 0.001, d: 0.13 }); k.hiss(o, t, { type: 'lowpass', f: 1500 * p, to: 300, g: 0.6, a: 0.001, d: 0.05 }); if (v % 2) k.hiss(o, t + 0.04, { f: 2300, q: 1.8, g: 0.14, a: 0.002, d: 0.025 }); } },
  paper: { n: 4, sec: 0.3, loose: 0.08, make: ({ k }, o, t, v) => { k.hiss(o, t, { f: 2100 + v * 300, to: 4600 - v * 500, q: 0.8, g: 0.26, a: 0.05, d: 0.12 }); for (let i = 0; i < 4 + v; i++) k.hiss(o, t + 0.02 + i * 0.026 + R() * 0.012, { f: 2600 + R() * 3000, q: 3, g: 0.34, a: 0.001, d: 0.012 }); k.hiss(o, t + 0.17, { type: 'lowpass', f: 1300, to: 420, g: 0.4, a: 0.002, d: 0.05 }); } },
  /** the food changing hands: carrier bag, card box, zip, two boxes, a clasp */
  bag: { n: 5, sec: 0.42, loose: 0.06, make: ({ k }, o, t, v) => {
    if (v === 0 || v === 3) for (let i = 0; i < 9; i++) k.hiss(o, t + i * 0.03 + R() * 0.02, { f: 3000 + R() * 2800, q: 2.4, g: 0.18, a: 0.002, d: 0.018 });
    if (v === 2) for (let i = 0; i < 16; i++) k.hiss(o, t + i * 0.014, { f: 1700 + i * 130, q: 3.4, g: 0.2, a: 0.001, d: 0.01 });
    if (v === 1 || v === 3) for (const d of v === 3 ? [0.05, 0.2] : [0]) { k.tone(o, t + d, { type: 'triangle', f: 270, to: 150, g: 0.26, a: 0.001, d: 0.07 }); k.hiss(o, t + d, { f: 950, q: 1.2, g: 0.26, a: 0.001, d: 0.05 }); }
    if (v === 4) for (const d of [0, 0.09]) { k.tone(o, t + d, { type: 'triangle', f: 1300 - d * 3000, g: 0.14, a: 0.001, d: 0.035 }); k.hiss(o, t + d, { f: 2400, q: 2, g: 0.26, a: 0.001, d: 0.018 }); }
  } },
  /** getting paid: lever and drawer, coins into a palm, notes counted off, a card machine's paper, a tin box */
  till: { n: 5, sec: 0.75, loose: 0.03, make: (s, o, t, v) => { const { k } = s;
    if (v === 0) { k.hiss(o, t, { f: 3200, q: 1.4, g: 0.4, d: 0.025 }); k.hiss(o, t + 0.07, { f: 1900, q: 1.4, g: 0.45, d: 0.05 }); }
    else if (v === 1) for (let i = 0; i < 6; i++) k.tone(o, t + i * 0.035 + R() * 0.03, { type: 'triangle', f: 2600 + R() * 1500, g: 0.12, a: 0.001, d: 0.06 });
    else if (v === 2) for (let i = 0; i < 6; i++) k.hiss(o, t + i * 0.042, { f: 2500 + (i % 2) * 700, to: 4000, q: 1.2, g: 0.3, a: 0.006, d: 0.025 });
    else if (v === 3) for (let i = 0; i < 9; i++) k.hiss(o, t + i * 0.024, { f: 2100 + (i % 3) * 260, q: 4, g: 0.3, a: 0.001, d: 0.012 });
    else for (const [f, d] of [[430, 0.16], [1160, 0.1], [2010, 0.06]]) k.tone(o, t, { type: 'triangle', f, g: 0.14, a: 0.001, d });
    for (const [n, g] of [[[98, 0.14], [103, 0.1]], [[103, 0.1]], [[98, 0.13]], [[93, 0.12], [98, 0.1]], [[98, 0.1], [102, 0.1]]][v]) k.tone(o, t + 0.12, { f: midi(n), g, a: 0.002, d: 0.45 });
  } },
  /** knuckles on a door */
  knock: { n: 4, sec: 0.5, loose: 0.05, fresh: true, make: ({ k }, o, t, v, r) => { for (const d of [[0, 0.13], [0, 0.1, 0.2], [0, 0.12, 0.3], [0, 0.17]][v]) { k.tone(o, t + d, { type: 'triangle', f: (300 + v * 40) * r, to: 170 * r, g: 0.34, a: 0.001, d: 0.06 }); k.hiss(o, t + d, { f: 1100 + v * 200, q: 1.8, g: 0.3, a: 0.001, d: 0.025 }); } } },
  snap: { n: 4, sec: 0.14, loose: 0.08, make: ({ k }, o, t, v) => { const p = [1, 1.18, 0.86, 1.05][v]; k.hiss(o, t, { f: 2100 * p, q: 1.5, g: 1.1, a: 0.001, d: 0.03 }); k.hiss(o, t + 0.035 + v * 0.009, { f: 1300 * p, q: 2, g: 0.85, a: 0.001, d: 0.03 }); k.tone(o, t, { f: 230 * p, to: 90, g: 0.5, a: 0.001, d: 0.08 }); if (v > 1) k.tone(o, t, { type: 'sawtooth', f: 150, to: 110, g: 0.2, a: 0.004, d: 0.1, lp: 900, q: 3, vib: 200, vibRate: 40 }); } },
  yelp: { n: 4, sec: 0.6, loose: 0.08, make: ({ k }, o, t, v) => { const [m, f, gap, fall] = [[3, 880, 0.13, 90], [2, 990, 0.18, 60], [4, 800, 0.1, 70], [1, 1080, 0, 0]][v]; for (let i = 0; i < m; i++) k.tone(o, t + i * gap, { type: 'triangle', f: f - i * fall, to: (f - i * fall) * (v === 3 ? 0.45 : 0.64), glide: v === 3 ? 0.3 : 0.1, g: 0.4 - i * 0.08, a: 0.008, hold: v === 3 ? 0.12 : 0, d: v === 3 ? 0.26 : 0.1, lp: 3000, vib: v === 3 ? 60 : 0, vibRate: 14 }); } },
  whistle: { n: 5, sec: 0.86, loose: 0.03, make: ({ k }, o, t, v) => { for (const [d, l] of [[[0, 0.09], [0.16, 0.34]], [[0, 0.5]], [[0, 0.07], [0.13, 0.07], [0.26, 0.28]], [[0, 0.24], [0.32, 0.24]], [[0, 0.3], [0.4, 0.07], [0.52, 0.07]]][v]) { k.tone(o, t + d, { type: 'triangle', f: 2280 + v * 40, g: 0.085, a: 0.012, hold: l, d: 0.05, vib: 130, vibRate: 30 + v * 2 }); k.hiss(o, t + d, { f: 2500, q: 6, g: 0.1, a: 0.01, hold: l, d: 0.04 }); } } },
  /** an engine at the head of a train, in fifths with the key */
  train: { n: 4, sec: 2.2, loose: 0.01, fresh: true, make: ({ k }, o, t, v) => { for (const [d, l] of [[[0, 0.5], [0.72, 1]], [[0, 1.4]], [[0, 0.3], [0.45, 0.3], [0.9, 0.8]], [[0, 0.9], [1.12, 0.35]]][v]) for (const n of [[57, 62, 66], [54, 57, 62], [57, 62], [50, 57, 66]][v]) k.tone(o, t + d, { type: 'sawtooth', f: midi(n) * 0.985, to: midi(n), glide: 0.1, g: v === 2 ? 0.07 : 0.05, a: 0.06, hold: l, d: 0.3, lp: 1500 }); } },
  wreck: { n: 5, sec: 0.82, loose: 0.05, make: (s, o, t, v) => s.wreck(o, t, v) },
  toot: { n: 4, sec: 0.46, loose: 0.015, fresh: true, make: (s, o, t, v) => s.toot(o, t, false, v) }, bigtoot: { n: 4, sec: 0.46, loose: 0.015, fresh: true, make: (s, o, t, v) => s.toot(o, t, true, v) },
  /** a bicycle bell: thumbed twice, trilled, one ding, a loose old one */
  tring: { n: 4, sec: 0.75, loose: 0.04, fresh: true, make: ({ k }, o, t, v, r) => { const f = (2500 + v * 170) * r; for (const [i, d] of [[0, 0.13], [0, 0.05, 0.1, 0.15, 0.2, 0.25], [0], [0, 0.09, 0.3]][v].entries()) { k.tone(o, t + d, { f, g: (v === 1 ? 0.13 : 0.22) - i * 0.008, a: 0.001, d: v === 1 ? 0.14 : 0.36 }); k.tone(o, t + d, { f: f * 1.51, g: 0.06, a: 0.001, d: 0.14 }); } } },
  /** a key on the counter: small, soft and woody */
  click: { n: 5, sec: 0.07, loose: 0.06, fresh: true, make: ({ k }, o, t, v, r) => { k.hiss(o, t, { f: (1500 + v * 420) * r, q: 2.2, g: 0.16, a: 0.001, d: 0.014 }); k.tone(o, t, { type: 'triangle', f: (420 + v * 70) * r, to: 260 * r, g: 0.1, a: 0.001, d: 0.025 }); } },
  spill: { n: 4, sec: 0.3, loose: 0.1, fresh: true, make: ({ k }, o, t, v, r) => { k.hiss(o, t, { type: 'lowpass', f: (900 + v * 220) * r, to: 250, q: 5 - v, g: 0.35, a: 0.004, d: 0.12 }); k.tone(o, t, { f: (260 + v * 30) * r, to: 130 * r, g: 0.18, d: 0.12 }); if (v % 2) for (const d of [0.05, 0.11]) k.tone(o, t + d, { f: 520, to: 880, glide: 0.04, g: 0.12, a: 0.003, d: 0.04 }); } },
  takeoff: { n: 3, sec: 0.42, loose: 0.05, make: (s, o, t, v) => s.takeoff(o, t, v) },
  tickLow: { n: 1, sec: 0.1, loose: 0, make: (s, o, t) => s.tock(o, t, false) }, tickHigh: { n: 1, sec: 0.1, loose: 0, make: (s, o, t) => s.tock(o, t, true) },
  heart: { n: 1, sec: 0.36, loose: 0, make: (s, o, t) => s.beat(o, t) },
  callcop: { n: 1, sec: 1.6, loose: 0, make: (s, o, t) => s.call(o, t, 'cop') }, calldogs: { n: 1, sec: 1.9, loose: 0, make: (s, o, t) => s.call(o, t, 'dogs') }, calluncle: { n: 1, sec: 1.8, loose: 0, make: (s, o, t) => s.call(o, t, 'uncle') }, callrival: { n: 1, sec: 1.6, loose: 0, make: (s, o, t) => s.call(o, t, 'rival') },
  won: { n: 1, sec: 1.9, loose: 0, make: (s, o, t) => s.callEnd(o, t, true) }, win: { n: 1, sec: 2.4, loose: 0, make: (s, o, t) => s.win(o, t) }, prize: { n: 1, sec: 2.1, loose: 0, make: (s, o, t) => s.prize(o, t) },
} satisfies Record<string, Take>;
const SMASH = ['wood', 'plastic', 'metal', 'pot', 'leaf'] as const, smashes = table<`smash-${(typeof SMASH)[number]}`>(SMASH.map((m) => [`smash-${m}`, { n: 4, sec: m === 'metal' ? 0.55 : 0.3, loose: 0.08, make: (s: Sfx, o: AudioNode, t: number, v: number) => s.smash(o, t, m, v) }]));
const STUFF: Record<string, (typeof SMASH)[number]> = { pot: 'pot', cone: 'plastic', chair: 'plastic', drum: 'metal', barrier: 'metal', lamp: 'metal', signal: 'metal', bush: 'leaf' };
export const TAKES = { ...MADE, ...horns, ...hits, ...blows, ...smashes, ...CITY } as Record<TakeName, Take>;
export type TakeName = keyof typeof MADE | keyof typeof CITY | HornKey | HitKey | BlowKey | `smash-${(typeof SMASH)[number]}`;
/** What a run is sure to need, printed before it does; the rest is printed the first time it is heard. */
const EARLY: TakeName[] = ['blow-crash', 'blow-chaser', 'wreck', 'callcop', 'calldogs', 'calluncle', 'callrival', 'air', 'ping', 'hit-tin-1', 'hit-tin-2', 'hit-hard-1', 'hit-hard-2', 'hit-tin-0', 'hit-hard-0', 'hit-soft-0', 'hit-soft-1', 'hit-soft-2', 'smash-wood', 'smash-plastic', 'smash-metal', 'smash-pot', 'chirp', 'pop', 'stamp', 'thud', 'scrape', 'till', 'bag', 'blow-perfect', 'blow-special', 'blow-bust', 'blow-final', 'won', 'win', 'prize'];
const RING: [number, number, number][] = [[0.18, 0.2, 0.19], [0.5, 0.55, 0.51], [1.1, 1.2, 1.12]];

/** One-shot sounds. Each takes an output node, so position and mixing stay outside. */
export class Sfx {
  constructor(readonly k: Kit, readonly deal = new Deal(), readonly seats = new Seats()) {}

  /** Plays the next version of a sound. rate is the pitch wanted. False when there was no seat for it. */
  shot(key: TakeName, o: AudioNode, t: number, g = 1, rate = 1, must = false, v = -1): boolean {
    const q = TAKES[key], w = q.loose ?? 0.04; if (!this.seats.take(t, t + q.sec, must)) return false;
    if (v < 0) v = this.deal.next(key, q.n); const r = rate * (1 + (R() * 2 - 1) * w);
    g *= 0.9 + R() * 0.16;
    if (q.fresh) { const u = this.k.ac.createGain(); u.gain.value = g; u.connect(o); q.make(this, u, t, v, r); if (!(this.k.ac instanceof OfflineAudioContext)) setTimeout(() => u.disconnect(), (t - this.k.ac.currentTime + q.sec) * 1000 + 300); return true; }
    this.k.hit(key + v, q.sec, o, t, g, (k, u, at) => q.make(k === this.k ? this : new Sfx(k), u, at, v, k === this.k ? r : 1), r); return true;
  }
  warm(names: readonly TakeName[] = EARLY): void { for (const key of names) { const q = TAKES[key]; if (!q.fresh) for (let v = 0; v < q.n; v++) this.k.print(key + v, q.sec, (k, o, t) => q.make(new Sfx(k), o, t, v, 1)); } }
  /** A driver leans on the horn. id picks the horn and its exact pitch, so a vehicle always sounds like itself; the rhythm is dealt. */
  horn(kind: HornKind, o: AudioNode, t: number, id: number, g = 1): void {
    const n = HORNS[kind].length, rate = 0.95 + ((id * 7) % 11) / 100;
    for (const [d, long] of this.deal.pick('beat' + kind, BEATS[kind])) this.shot(`horn-${kind}-${long as 0 | 1}`, o, t + d, g, rate, false, id % n);
  }
  /** A tune worked out once and kept. It is in the key, so nothing about it is moved. */
  private tune(key: string, sec: number, o: AudioNode, t: number, g: number, make: (k: Kit, o: AudioNode, t: number) => void): void { this.k.hit(key, sec, o, t, g, make); }

  impact(o: AudioNode, t: number, s: number, mat: Mat, v = 0): void { // s 0..1.2
    const k = this.k, soft = mat === 'soft', p = [1, 0.86, 1.14, 0.94][v];
    k.tone(o, t, { f: (170 + 40 * s) * p, to: 42, glide: 0.09, g: 0.5 + 0.45 * s, a: 0.001, d: 0.12 + 0.2 * s });
    k.hiss(o, t, { type: 'lowpass', f: (soft ? 1100 : 2600) * p, to: 240, g: 0.3 + 0.45 * s, a: 0.001, d: 0.06 + 0.12 * s });
    k.tone(o, t, { type: 'triangle', f: (430 + 90 * s) * p, to: 190, glide: 0.05, g: 0.28 + 0.3 * s, a: 0.001, d: 0.07 + 0.05 * s }); // the knock a phone can play
    if (soft) { // cloth, a slap, a double bump or a jacket sliding off
      if (v === 0) k.hiss(o, t + 0.02, { f: 900, to: 420, q: 0.9, g: 0.3 + 0.2 * s, a: 0.015, d: 0.12 }); else if (v === 1) k.hiss(o, t, { f: 1900, q: 1.3, g: 0.6, a: 0.001, d: 0.035 });
      else if (v === 2) { k.tone(o, t + 0.09, { f: 140, to: 60, glide: 0.05, g: 0.45, a: 0.002, d: 0.1 }); k.hiss(o, t + 0.09, { f: 600, q: 1, g: 0.35, a: 0.003, d: 0.06 }); } else k.hiss(o, t + 0.05, { f: 1300, to: 2400, q: 1.1, g: 0.26, a: 0.05, d: 0.16 }); return;
    }
    if (v === 1 || v === 3) { const u = t + 0.045 + s * 0.03; k.tone(o, u, { type: 'triangle', f: 300 * p, to: 140, g: 0.3 * s + 0.08, a: 0.001, d: 0.07 }); k.hiss(o, u, { f: 1300 * p, q: 1.3, g: 0.3 * s, a: 0.001, d: 0.04 }); } // it hits twice
    if (v === 2) k.hiss(o, t + 0.03, { f: 2100, to: 800, q: 2, g: 0.34 * s, a: 0.02, d: 0.1 + 0.16 * s }); // and slides off
    if (mat === 'tin') for (const [f, d] of [[287, 0.2], [463, 0.15], [811, 0.09]]) k.tone(o, t, { type: 'triangle', f: f * p * (0.97 + R() * 0.06), g: 0.06 + 0.1 * s, a: 0.001, d: d * (0.6 + s * 0.6) }); // a door panel
    else k.hiss(o, t + 0.008, { f: 780 * p, q: 1.5, g: 0.3 * s + 0.06, a: 0.002, d: 0.06 }); // brick
    if (s > 0.35) for (let i = 0; i < 2 + s * 5; i++) k.hiss(o, t + 0.012 + R() * 0.13 * s, { f: 900 + R() * 3200, q: 5, g: 0.4 * s, a: 0.001, d: 0.02 + R() * 0.03 });
    if (s > 0.5) k.hiss(o, t + 0.02, { type: 'bandpass', f: 720 * p, to: 260, q: 1.6, g: 0.6 * s, a: 0.004, d: 0.18 + 0.1 * s }); // bodywork folding
    k.hiss(o, t, { type: 'highpass', f: 2600, g: 0.42 * s, a: 0.001, d: 0.03 + 0.07 * s }); // the crack on top
    if (s > 0.7 && v % 2 === 0) { k.tone(o, t + 0.01, { type: 'square', f: 311 * p, to: 290 * p, g: 0.08, d: 0.22, lp: 1800 }); k.tone(o, t + 0.01, { type: 'square', f: 467 * p, to: 440 * p, g: 0.06, d: 0.16, lp: 2200 }); }
  }
  /** What an impact frame sounds like once the silence is over: the press coming down. A breath is drawn in while it hangs. */
  blow(o: AudioNode, t: number, hush: number, cause: Blow, v = 0): void {
    const k = this.k, u = t + hush, last = cause === 'final', big = last ? 1.25 : cause === 'crash' || cause === 'special' ? 1 : 0.8, p = [1, 0.88, 1.12][v];
    k.hiss(o, t + 0.012, { type: 'highpass', f: 1800, to: 6500, g: 0.07 * big, a: hush * 0.85, d: 0.02 });
    k.tone(o, u, { f: 165 * p, to: last ? 30 : 40, glide: 0.1, g: 1.05 * big, a: 0.001, d: last ? 0.62 : 0.3 + (v === 1 ? 0.08 : 0) });
    k.tone(o, u, { type: 'triangle', f: 520 * p, to: 170, glide: 0.05, g: 0.55 * big, a: 0.001, d: 0.1 }); // for speakers with no floor
    k.hiss(o, u, { type: 'lowpass', f: 3200 * p, to: 160, g: 0.75 * big, a: 0.001, d: last ? 0.4 : 0.17 }); k.hiss(o, u, { type: 'highpass', f: 3800, g: 0.3, a: 0.001, d: 0.045 });
    if (cause === 'crash' && v) for (let i = 0; i < 5; i++) v === 1 ? k.tone(o, u + 0.05 + i * 0.045 + R() * 0.02, { type: 'triangle', f: 700 + R() * 1500, g: 0.14 - i * 0.02, a: 0.001, d: 0.06 }) : k.hiss(o, u + 0.04 + i * 0.04, { f: 1000 + R() * 1400, q: 2.5, g: 0.34 - i * 0.05, a: 0.001, d: 0.04 });
    if (cause === 'chaser' && v) k.tone(o, u + 0.09, { f: v === 1 ? 120 : 150, to: 50, glide: 0.07, g: 0.5, a: 0.001, d: 0.16 });
    if (cause === 'perfect') for (const [i, n] of [[74, 81, 86], [74, 78, 86], [69, 81, 90]][v].entries()) this.bell(o, u + i * 0.012, n, 0.16, 0.5);
    if (cause === 'special') { this.brass(o, u, [[50, 57, 62, 66], [50, 57, 62, 69], [50, 54, 62, 66]][v], 0.16, 0.13); k.tone(o, u + 0.13, { f: 140, to: 44, glide: 0.08, g: 0.8, a: 0.001, d: 0.24 }); }
    if (cause === 'bust') for (const [i, f] of [1310, 1735, 2290].entries()) { k.tone(o, u, { type: 'triangle', f: f * p, g: 0.13 - i * 0.03, a: 0.001, d: 0.2 }); k.tone(o, u + 0.085 + v * 0.012, { type: 'triangle', f: f * 0.89 * p, g: 0.13 - i * 0.03, a: 0.001, d: 0.32 }); } // two clicks of a cuff
  }
  /** Leaving a kicker: a push of air that opens upward. */
  takeoff(o: AudioNode, t: number, v = 0): void { const k = this.k; k.tone(o, t, { type: 'triangle', f: 150 - v * 18, to: 330 + v * 45, glide: 0.16 - v * 0.03, g: 0.3, a: 0.004, d: 0.18 }); k.hiss(o, t, { f: 420 + v * 260, to: 2600 - v * 350, q: 1.1, g: 0.6, a: 0.03 + v * 0.025, d: 0.3 - v * 0.03 }); if (v === 1) k.hiss(o, t, { f: 1300, q: 2, g: 0.35, a: 0.001, d: 0.03 }); }
  /** Coming down from real height: springs, chassis, then two notes that say it held. s 0..1 */
  touchdown(o: AudioNode, t: number, s: number): void {
    const k = this.k; k.tone(o, t, { f: 130 + 40 * s, to: 38, glide: 0.1, g: 0.6 + 0.4 * s, a: 0.001, d: 0.2 + 0.14 * s }); k.tone(o, t, { type: 'triangle', f: 360, to: 150, glide: 0.05, g: 0.4, a: 0.001, d: 0.09 });
    k.hiss(o, t, { type: 'lowpass', f: 2200, to: 260, g: 0.45 + 0.3 * s, a: 0.001, d: 0.14 }); k.tone(o, t + 0.05, { type: 'sawtooth', f: 210, to: 340, glide: 0.06, g: 0.12, a: 0.005, d: 0.12, lp: 1500, vib: 90, vibRate: 26 });
    this.run(o, t + 0.09, s > 0.5 ? [74, 81, 86] : [74, 81], 0.055, 0.17);
  }
  splash(o: AudioNode, t: number): void {
    const k = this.k; k.tone(o, t, { f: 190, to: 55, glide: 0.12, g: 0.7, a: 0.002, d: 0.2 }); k.hiss(o, t, { f: 1500, to: 420, q: 0.6, g: 1, a: 0.004, d: 0.34 }); k.hiss(o, t + 0.1, { type: 'highpass', f: 2400, to: 4200, g: 0.32, a: 0.06, d: 0.5 });
    for (let i = 0; i < 7; i++) { const f = 260 + Math.random() * 520; k.tone(o, t + 0.16 + i * 0.055 + Math.random() * 0.03, { f, to: f * 1.9, glide: 0.05, g: 0.17 - i * 0.015, a: 0.004, d: 0.06 }); } // bubbles
  }
  wreck(o: AudioNode, t: number, v = 0): void {
    const k = this.k, n = [9, 6, 13, 8, 10][v], gap = [0.05, 0.085, 0.032, 0.06, 0.045][v]; this.impact(o, t, 1.15, v % 2 ? 'hard' : 'tin', v % 4);
    for (let i = 0; i < n; i++) { const u = t + 0.08 + i * gap + R() * 0.04; k.tone(o, u, { type: 'triangle', f: 500 + v * 90 + R() * 1700, g: 0.16 * (1 - i / (n + 2)), a: 0.001, d: 0.07 }); k.hiss(o, u, { f: 1500 + R() * 3000, q: 4, g: 0.24 * (1 - i / (n + 2)), d: 0.03 }); }
    k.hiss(o, t + 0.05, { type: 'lowpass', f: 900, to: 90, g: 0.4, a: 0.03, d: 0.6 });
    if (v === 1 || v === 3) for (let i = 0; i < 5; i++) k.tone(o, t + 0.36 + i * (0.11 - i * 0.012), { type: 'triangle', f: 640 + v * 60, to: 560, g: 0.13 - i * 0.02, a: 0.001, d: 0.06 }); // a hubcap finding its feet
    if (v === 4) k.hiss(o, t + 0.2, { f: 2600, to: 900, q: 1.4, g: 0.3, a: 0.08, d: 0.5 }); // steam
  }
  /** Knocks over a piece of the street. */
  broke(o: AudioNode, t: number, kind: string): void { this.shot(`smash-${STUFF[kind] ?? 'wood'}`, o, t); }
  smash(o: AudioNode, t: number, mat: (typeof SMASH)[number], v: number): void {
    const k = this.k, p = [1, 0.85, 1.17, 0.94][v];
    if (mat === 'wood') { for (let i = 0; i < 4 + v; i++) { const u = t + i * (0.018 + (v % 2) * 0.014) + R() * 0.02; k.tone(o, u, { type: 'triangle', f: (240 + R() * 420) * p, to: 160 * p, g: 0.4 - i * 0.05, a: 0.001, d: 0.05 }); k.hiss(o, u, { f: (1200 + R() * 900) * p, q: 2, g: 0.45 - i * 0.055, a: 0.001, d: 0.025 }); } }
    else if (mat === 'plastic') { k.tone(o, t, { f: 420 * p, to: 150, glide: 0.05, g: 0.5, a: 0.001, d: 0.09 }); for (let i = 0; i < 1 + (v % 3); i++) k.tone(o, t + 0.09 + i * (0.07 - v * 0.008), { f: (520 - i * 60) * p, to: 260, glide: 0.04, g: 0.25 - i * 0.07, a: 0.001, d: 0.06 }); k.hiss(o, t, { f: 1700 * p, q: 1.5, g: 0.3, d: 0.03 }); }
    else if (mat === 'metal') { for (const [f, d] of [[[211, 0.5], [346, 0.38], [587, 0.3], [913, 0.2], [1490, 0.12]], [[156, 0.5], [402, 0.3], [668, 0.2], [1105, 0.16]], [[262, 0.34], [518, 0.4], [1044, 0.26], [1720, 0.1]], [[187, 0.42], [291, 0.42], [745, 0.2], [1310, 0.18]]][v]) k.tone(o, t, { type: 'triangle', f: f * (0.97 + R() * 0.06), g: 0.19, a: 0.001, d }); k.hiss(o, t, { f: 2600 * p, g: 0.35, d: 0.04 }); if (v % 2) k.tone(o, t + 0.12, { type: 'triangle', f: 420 * p, g: 0.12, a: 0.001, d: 0.2 }); }
    else if (mat === 'pot') { for (let i = 0; i < 6 + v * 2; i++) k.tone(o, t + (i ? 0.02 + R() * 0.14 : 0), { f: (1100 + R() * 2400) * p, g: 0.2, a: 0.001, d: 0.045 }); k.tone(o, t, { f: 480 * p, to: 300, g: 0.4, a: 0.001, d: 0.07 }); k.hiss(o, t, { type: 'highpass', f: 2400, g: 0.35, d: 0.08 }); }
    else { k.hiss(o, t, { f: 3200 * p, to: 1400, q: 0.7, g: 0.4, a: 0.01 + v * 0.008, d: 0.18 }); for (let i = 0; i < v * 2; i++) k.hiss(o, t + 0.03 + R() * 0.15, { f: 3800 + R() * 1500, q: 3, g: 0.2, a: 0.002, d: 0.015 }); }
  }
  whoosh(o: AudioNode, t: number, chain: number): void {
    const s = Math.pow(2, Math.min(12, chain - 1) / 12); this.shot('air', o, t, 1, 1 + (s - 1) * 0.5, true);
    this.shot('ping', o, t + 0.05, 1, s, true); if (chain > 2) this.shot('ping', o, t + 0.12, 0.95, s * 1.4983);
  }
  bark(o: AudioNode, t: number, size: number, n = 2): void {
    const k = this.k;
    for (let i = 0; i < n; i++) {
      const u = t + i * (0.17 + Math.random() * 0.05), f = (300 + Math.random() * 70) / size;
      k.tone(o, u, { type: 'sawtooth', f: f * 0.75, to: f * 1.45, glide: 0.035, g: 0.66, a: 0.006, hold: 0.02, d: 0.075, lp: 950 / size, q: 7 });
      k.tone(o, u, { type: 'sawtooth', f: f * 0.75, to: f * 1.45, glide: 0.035, g: 0.32, a: 0.006, hold: 0.015, d: 0.06, lp: 2300 / size, q: 5 });
      k.hiss(o, u, { f: 1400, q: 1.2, g: 0.35, a: 0.004, d: 0.06 });
    }
  }
  /** the player's: silly, two notes, slightly flat, and never quite the same squeeze */
  toot(o: AudioNode, t: number, big: boolean, v = 0): void {
    const k = this.k, hi = big ? 233 : 466, lo = big ? 175 : 349;
    for (const [d, f, l] of [[[0, hi, 0.07], [0.13, lo, 0.13]], [[0, hi, 0.04], [0.09, hi, 0.04], [0.18, lo, 0.14]], [[0, lo, 0.06], [0.12, hi, 0.15]], [[0, hi, 0.05], [0.11, lo, 0.22]]][v]) for (const m of [1, 1.26]) k.tone(o, t + d, { type: 'square', f: f * m, g: big ? 0.19 : 0.1, a: 0.008, hold: l, d: 0.05, lp: big ? 2200 : 3000, q: 2, vib: 14, vibRate: 22 });
  }
  /** Printed once in each octave and tuned as it is played. */
  bell(o: AudioNode, t: number, n: number, g = 0.3, d = 0.6): void {
    const long = d < 0.3 ? 0 : d < 0.8 ? 1 : 2, ref = 74 + Math.round((n - 74) / 12) * 12, r = Math.pow(2, (n - ref) / 12);
    this.k.hit(`bell${ref}:${long}`, RING[long][1], o, t, g, (k, u, w) => { const f = midi(ref) * (k === this.k ? r : 1), l = RING[long][0]; k.tone(u, w, { f, g: 1, a: 0.002, d: l }); k.tone(u, w, { f: f * 2.01, g: 0.35, a: 0.002, d: l * 0.6 }); k.tone(u, w, { f: f * 3.98, g: 0.16, a: 0.001, d: l * 0.22 }); }, r);
  }
  stamp(o: AudioNode, t: number): void { this.shot('stamp', o, t, 1, 1, true); }
  /** chain counts deliveries in a row: the bell and the flourish start a step higher each time */
  delivered(o: AudioNode, t: number, perfect: boolean, chain: number): void {
    const up = Math.min(7, chain), L = LADDER, door = this.deal.next('door', 5);
    // Every door has its own way of saying somebody is there; the notes still climb with the chain.
    if (door === 0) { this.bell(o, t, L[up + 2], 0.24, 0.5); this.bell(o, t + 0.13, L[up], 0.28, 0.9); }
    else if (door === 1) for (const [i, n] of [4, 2, 0].entries()) this.bell(o, t + i * 0.09, L[up + n], 0.22, i === 2 ? 0.9 : 0.4);
    else if (door === 2) { this.shot('knock', o, t, 1, 1, true); this.bell(o, t + 0.24, L[up], 0.28, 0.9); }
    else if (door === 3) { for (let i = 0; i < 4; i++) this.bell(o, t + i * 0.05, L[up + 2], 0.17, 0.2); this.bell(o, t + 0.22, L[up], 0.22, 0.5); }
    else { this.bell(o, t, L[up], 0.24, 0.9); this.bell(o, t + 0.1, L[up + 4], 0.18, 0.5); this.bell(o, t + 0.2, L[up + 2], 0.2, 0.5); }
    if (perfect) { // a flourish: up the ladder by one of four stairs, then the whole band on the top step
      const way = this.deal.pick('stairs', [[0, 2, 4, 6, 7], [0, 4, 2, 6, 7], [2, 0, 4, 4, 7], [0, 1, 2, 4, 7]]);
      way.forEach((i, j) => this.bell(o, t + 0.2 + j * 0.05, L[up + i], 0.2, j === 4 ? 0.5 : 0.2)); this.brass(o, t + 0.47, this.deal.pick('top', [[62, 69, 74, 78], [62, 66, 69, 78], [57, 62, 74, 81]]), 0.3, 0.12); this.bell(o, t + 0.47, 93, 0.2, 1.1);
      this.k.hiss(o, t + 0.47, { type: 'highpass', f: 5000, g: 0.28, d: 0.7 });
    }
    const c = t + 0.3; this.shot('till', o, c, 1, 1, true);
    for (let i = 0; i < up; i++) this.bell(o, c + 0.2 + i * 0.05, L[i + 4] + 12, 0.08, 0.14); // one coin for each one before it
    this.stamp(o, t + 0.47);
  }
  /** Coins out of the till: each tier starts higher and runs longer. */
  bank(o: AudioNode, t: number, tier: number): void {
    const from = [74, 78, 81][tier - 1], k = this.k;
    this.run(o, t, [from, from + (tier === 2 ? 3 : 4), from + (tier === 2 ? 8 : tier === 3 ? 5 : 7), 86 + (tier > 1 ? 4 : 0)].slice(0, 2 + tier), 0.075, 0.24, 'square', 0.12);
    for (let i = 0; i < 2 + tier * 3; i++) { this.bell(o, t + 0.06 + i * 0.055, 98 + (i * 5) % 12, 0.11, 0.14); k.hiss(o, t + 0.06 + i * 0.055, { f: 6500, q: 3, g: 0.12, d: 0.02 }); }
    if (tier === 3) this.brass(o, t + 0.3, [62, 66, 69, 74], 0.28, 0.11);
  }
  /** A shift goal ticked off: pencil, pencil, then the hook's own answer. */
  goal(o: AudioNode, t: number): void {
    for (const d of [0, 0.07]) this.k.hiss(o, t + d, { f: 2900 + d * 9000, q: 1.6, g: 0.34, a: 0.008, d: 0.045 });
    this.run(o, t + 0.15, [74, 78, 81], 0.07, 0.2); this.bell(o, t + 0.29, 86, 0.22, 0.6); this.brass(o, t + 0.29, [66, 69], 0.14, 0.08);
  }
  /** One stamp on the card; each lands a step higher than the last. */
  cardStamp(o: AudioNode, t: number, i: number): void {
    this.k.tone(o, t, { f: 150, to: 62, glide: 0.05, g: 0.5, a: 0.001, d: 0.09 }); this.k.hiss(o, t, { type: 'lowpass', f: 1700, to: 400, g: 0.4, a: 0.001, d: 0.04 });
    this.k.tone(o, t + 0.012, { type: 'triangle', f: midi([74, 75, 78, 79, 81, 82, 85, 86][Math.min(7, i)]), g: 0.22, a: 0.002, d: 0.14 });
  }
  /** Something new to wear: a roll, the hook in full, and paper confetti. */
  prize(o: AudioNode, t: number): void {
    for (let i = 0; i < 7; i++) this.k.hiss(o, t + i * 0.035, { f: 1700, q: 1, g: 0.1 + i * 0.03, a: 0.001, d: 0.03 });
    [[0.27, 74], [0.39, 74], [0.51, 78], [0.59, 81]].forEach(([d, n]) => this.brass(o, t + d, [n, n - (n === 74 ? 5 : n === 78 ? 4 : 3)], 0.04, 0.12));
    this.brass(o, t + 0.79, [62, 69, 74, 78, 86], 0.45, 0.09); this.stamp(o, t + 0.79); this.bell(o, t + 0.79, 98, 0.12, 1.1);
    for (let i = 0; i < 9; i++) this.k.hiss(o, t + 0.86 + i * 0.06, { f: 4200 + Math.random() * 2600, q: 3, g: 0.13 - i * 0.011, a: 0.003, d: 0.04 });
  }
  /** The till counting up: a rush of clicks that slows as the figure settles, then the total comes down. */
  receipt(o: AudioNode, t: number): void {
    for (let i = 0; i < 14; i++) { const u = t + 0.76 * (1 - Math.cbrt(1 - (i + 0.5) / 14)); this.k.hiss(o, u, { f: 2300 + (i % 2) * 500, q: 2.4, g: 0.2, a: 0.002, d: 0.025 }); this.k.tone(o, u, { type: 'triangle', f: midi(LADDER[i]), g: 0.09, a: 0.002, d: 0.05 }); }
    this.stamp(o, t + 0.78); this.bell(o, t + 0.79, 98, 0.12, 0.6); this.bell(o, t + 0.79, 86, 0.14, 0.4);
  }
  /** One heartbeat, with enough knock in it for a laptop speaker. */
  heart(o: AudioNode, t: number, v: number): void { this.shot('heart', o, t, v, 1, true); }
  beat(o: AudioNode, t: number): void {
    for (const [d, g] of [[0, 1], [0.13, 0.7]]) { this.k.tone(o, t + d, { f: 118, to: 52, glide: 0.07, g: 0.75 * g, a: 0.003, d: 0.16 }); this.k.tone(o, t + d, { type: 'triangle', f: 210, to: 105, glide: 0.05, g: 0.35 * g, a: 0.002, d: 0.07 }); }
  }
  tick(o: AudioNode, t: number, v: number, high: boolean): void { this.shot(high ? 'tickHigh' : 'tickLow', o, t, v, 1, true); }
  tock(o: AudioNode, t: number, high: boolean): void {
    this.k.tone(o, t, { type: 'triangle', f: high ? 1760 : 1175, g: 0.44, a: 0.001, d: 0.06 }); this.k.tone(o, t, { f: high ? 880 : 587, g: 0.2, a: 0.001, d: 0.05 }); this.k.hiss(o, t, { f: 3600, q: 2, g: 0.4, a: 0.001, d: 0.014 });
  }
  /** An old enemy is back. Each has a motif short enough to learn. */
  sting(o: AudioNode, t: number, kind: string): void {
    const k = this.k;
    if (kind === 'cop') { this.brass(o, t, [57, 62], 0.09, 0.12); this.brass(o, t + 0.17, [58, 63], 0.09, 0.12); this.brass(o, t + 0.34, [57, 62], 0.09, 0.12); this.brass(o, t + 0.51, [50, 58, 63], 0.32, 0.12); this.stamp(o, t + 0.51); }
    else if (kind === 'uncle') { for (const [i, n] of [[0, 45], [1, 46], [2, 43], [3, 38]]) this.brass(o, t + i * 0.16, [n, n + 12], i === 3 ? 0.42 : 0.07, 0.14); this.stamp(o, t + 0.48); }
    else if (kind === 'rival') { this.run(o, t, [81, 82, 81, 78, 81, 86], 0.075, 0.15, 'square', 0.1); this.brass(o, t + 0.45, [62, 66, 73], 0.25, 0.1); }
    else { k.tone(o, t, { type: 'sawtooth', f: 330, to: 660, glide: 0.28, g: 0.19, a: 0.05, hold: 0.5, d: 0.4, lp: 1500, lpTo: 800, q: 4, vib: 25, vibRate: 5 }); k.tone(o, t + 0.22, { type: 'sawtooth', f: 262, to: 494, glide: 0.3, g: 0.16, a: 0.06, hold: 0.4, d: 0.45, lp: 1300, lpTo: 700, q: 4, vib: 25, vibRate: 4.4 }); this.brass(o, t + 0.1, [38, 45], 0.5, 0.14); }
  }
  /** The multiplier: one peg up the scale for each step, with a ratchet click. */
  notch(o: AudioNode, t: number, i: number): void {
    const n = LADDER[Math.min(LADDER.length - 1, i)];
    this.tune('notch' + n, 0.14, o, t, 1, (k, u, w) => { k.tone(u, w, { type: 'triangle', f: midi(n), g: 0.44, a: 0.002, d: 0.11 }); k.tone(u, w, { type: 'square', f: midi(n + 12), g: 0.06, a: 0.001, d: 0.05, lp: 5000 }); k.hiss(u, w, { f: 3400, q: 3, g: 0.2, a: 0.001, d: 0.012 }); });
  }
  /** The four late-shift calls. Each says who before the words can be read. */
  call(o: AudioNode, t: number, kind: string): void {
    const k = this.k; for (const d of [0, 0.16, 0.32]) this.stamp(o, t + d);
    if (kind === 'uncle') { // two trumpets and a big drum
      [[0.48, 74], [0.6, 78], [0.72, 81], [0.84, 82], [0.96, 81]].forEach(([d, n], i) => this.brass(o, t + d, [n, n - (n === 78 ? 4 : n === 82 ? 3 : 5)], i === 4 ? 0.5 : 0.05, 0.13)); for (let i = 0; i < 6; i++) k.hiss(o, t + 0.96 + i * 0.07, { f: 3300, q: 0.7, g: 0.2, a: 0.001, d: 0.05 });
    } else if (kind === 'cop') { for (let i = 0; i < 4; i++) k.tone(o, t + 0.46 + i * 0.22, { type: 'square', f: midi(i % 2 ? 74 : 81), g: 0.17, a: 0.012, hold: 0.16, d: 0.04, lp: 2300 }); this.brass(o, t + 0.46, [50, 57, 62], 0.7, 0.08); }
    else if (kind === 'dogs') for (const [d, n, g] of [[0.42, 74, 0.24], [0.66, 78, 0.18], [0.86, 81, 0.18]]) k.tone(o, t + d, { type: 'sawtooth', f: midi(n - 7), to: midi(n), glide: 0.22, g, a: 0.06, hold: 0.42, d: 0.4, lp: 1000, lpTo: 1700, q: 4, vib: 24, vibRate: 5 });
    else { this.run(o, t + 0.46, [74, 75, 78], 0.13, 0.26, 'square', 0.08); this.run(o, t + 0.9, [82, 81, 82, 86], 0.075, 0.24, 'square', 0.08); }
  }
  /** Seen off: the chorus's last step with everything on it. Got away: a shrug. */
  callEnd(o: AudioNode, t: number, won: boolean): void {
    if (!won) { this.run(o, t, [78, 75, 74], 0.12, 0.17); this.k.hiss(o, t, { f: 2600, to: 700, q: 1, g: 0.2, a: 0.02, d: 0.35 }); return; }
    this.run(o, t, [74, 78, 81, 86], 0.055, 0.22); this.brass(o, t + 0.24, [62, 66, 69, 74], 0.12, 0.11); this.brass(o, t + 0.46, [63, 67, 70, 75], 0.08, 0.11); this.brass(o, t + 0.62, [62, 69, 74, 78], 0.55, 0.12);
    this.bell(o, t + 0.62, 98, 0.14, 1.1); this.stamp(o, t + 0.62); this.k.hiss(o, t + 0.62, { type: 'highpass', f: 5000, g: 0.3, d: 0.8 });
  }
  /** A new part of the city: a paper label slapped down, and two notes hung over it. */
  place(o: AudioNode, t: number, first: boolean): void {
    this.paper(o, t, first ? 0.8 : 0.45); if (!first) return;
    this.bell(o, t + 0.12, 81, 0.16, 0.5); this.bell(o, t + 0.26, 86, 0.18, 0.8); this.k.tone(o, t + 0.12, { f: 190, to: 95, glide: 0.05, g: 0.3, a: 0.001, d: 0.07 });
  }
  /** A lesson: chalk when it is set, a tick and three notes when it is learned. */
  lesson(o: AudioNode, t: number, done: boolean): void {
    if (!done) { for (let i = 0; i < 4; i++) this.k.hiss(o, t + i * 0.075, { f: 2300 + (i % 2) * 900, q: 1.8, g: 0.2, a: 0.012, d: 0.045 }); this.run(o, t + 0.1, [78, 81], 0.12, 0.17); return; }
    this.k.hiss(o, t, { f: 2400, q: 1.6, g: 0.32, a: 0.006, d: 0.04 }); this.k.hiss(o, t + 0.06, { f: 3500, q: 1.4, g: 0.36, a: 0.02, d: 0.08 }); this.run(o, t + 0.08, [74, 81, 86], 0.08, 0.34); this.bell(o, t + 0.24, 98, 0.1, 0.5);
  }
  /** A sheet being moved: two crackles inside one slide. */
  paper(o: AudioNode, t: number, g = 0.6): void { this.shot('paper', o, t, g, 1, true); }
  /** The best run yet: the chorus's first line, blown at a run. */
  win(o: AudioNode, t: number): void {
    const S = 0.075; for (const [i, n, l] of [[0, 81, 4], [6, 82, 1], [8, 81, 1], [10, 85, 1], [12, 86, 9]]) this.brass(o, t + i * S, [n, n - (n === 82 || n === 85 ? 3 : 5), n - 12], l * S, 0.09);
    for (let i = 0; i < 12; i++) if (i % 3 !== 1) this.k.hiss(o, t + i * S, { f: 3300, q: 0.7, g: 0.14 + i * 0.012, a: 0.001, d: 0.05 });
    this.stamp(o, t); this.stamp(o, t + 12 * S); this.bell(o, t + 12 * S, 98, 0.13, 1.2); this.k.hiss(o, t + 12 * S, { type: 'highpass', f: 5000, g: 0.28, d: 0.9 });
  }
  /** That is that: four muted steps down, the last one sagging. */
  sad(o: AudioNode, t: number): void {
    [[0, 69], [0.24, 67], [0.48, 66], [0.72, 63]].forEach(([d, n], i) => { const last = i === 3; for (const e of [-6, 6]) this.k.tone(o, t + d, { type: 'sawtooth', f: midi(n), to: last ? midi(n - 1) : undefined, glide: 0.7, detune: e, g: 0.17, a: 0.03, hold: last ? 0.5 : 0.1, d: last ? 0.4 : 0.09, lp: 700, lpTo: 1700, q: 4, vib: last ? 40 : 0, vibRate: 6 }); });
  }
  thunder(o: AudioNode, t: number, near: number): void {
    const k = this.k; if (near > 0.6) for (let i = 0; i < 5; i++) k.hiss(o, t + i * 0.05 + Math.random() * 0.04, { f: 900 + Math.random() * 1600, q: 0.8, g: 0.3 * near, a: 0.002, d: 0.06 });
    for (let i = 0; i < 6; i++) k.hiss(o, t + 0.1 + i * 0.34 + Math.random() * 0.2, { type: 'lowpass', f: 480 - i * 40, to: 130, q: 0.9, g: (0.8 - i * 0.1) * (0.5 + near * 0.5), a: 0.08 + i * 0.03, d: 0.8 });
  }
  /** Heat up: a crooked chord leaning home, topped one step higher each level. */
  heatUp(o: AudioNode, t: number, level: number): void {
    const top = [69, 69, 70, 74, 75, 78][Math.min(5, level)];
    this.brass(o, t, [51, 58, 63], 0.06); this.brass(o, t + 0.17, [50, 57, 62, top], 0.24, 0.13); this.k.tone(o, t + 0.17, { f: 140, to: 50, glide: 0.08, g: 0.5, a: 0.001, d: 0.2 });
    if (level >= 4) for (let i = 0; i < level - 2; i++) this.k.hiss(o, t + 0.36 + i * 0.08, { f: 1700, q: 1, g: 0.3, a: 0.001, d: 0.05 });
  }
  run(o: AudioNode, t: number, notes: number[], gap: number, g = 0.24, type: OscillatorType = 'triangle', d = 0.16): void {
    this.tune(`run${notes.join()}:${gap}:${type}:${d}`, gap * (notes.length - 1) + d * 2 + 0.03, o, t, g, (k, u, w) => notes.forEach((n, i) => k.tone(u, w + i * gap, { type, f: midi(n), g: 1, a: 0.004, d: i === notes.length - 1 ? d * 2 : d, lp: 4200 })));
  }
  brass(o: AudioNode, t: number, notes: number[], len: number, g = 0.15): void {
    this.tune(`brass${notes.join()}:${len.toFixed(2)}`, len + 0.18, o, t, g, (k, u, w) => { for (const n of notes) for (const e of [-7, 7]) k.tone(u, w, { type: 'sawtooth', f: midi(n) * 0.98, to: midi(n), glide: 0.05, detune: e, g: 1, a: 0.018, hold: len, d: 0.14, lp: 2600, lpTo: 900, q: 1 }); });
  }
}
