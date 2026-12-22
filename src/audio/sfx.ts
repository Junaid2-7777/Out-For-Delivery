import { Kit, midi } from './kit';

/** The scale going up, for chains that climb: D Eb F# G A Bb C# and round again. */
export const LADDER = [74, 75, 78, 79, 81, 82, 85, 86, 87, 90, 91, 93, 94, 97, 98];

/** One-shot sounds. Each takes an output node, so position and mixing stay outside. */
export class Sfx {
  constructor(private k: Kit) {}

  impact(o: AudioNode, t: number, s: number, soft: boolean): void { // s 0..1.2
    const k = this.k;
    k.tone(o, t, { f: 170 + 40 * s, to: 42, glide: 0.09, g: 0.5 + 0.45 * s, a: 0.001, d: 0.12 + 0.2 * s });
    k.hiss(o, t, { type: 'lowpass', f: soft ? 1100 : 2600, to: 240, g: 0.3 + 0.45 * s, a: 0.001, d: 0.06 + 0.12 * s });
    if (s > 0.35 && !soft) for (let i = 0; i < 2 + s * 5; i++) k.hiss(o, t + 0.012 + Math.random() * 0.13 * s, { f: 900 + Math.random() * 3200, q: 5, g: 0.4 * s, a: 0.001, d: 0.02 + Math.random() * 0.03 });
    k.tone(o, t, { type: 'triangle', f: 430 + 90 * s, to: 190, glide: 0.05, g: 0.28 + 0.3 * s, a: 0.001, d: 0.07 + 0.05 * s }); // the knock a phone can play
    if (s > 0.5) k.hiss(o, t + 0.02, { type: 'bandpass', f: 720, to: 260, q: 1.6, g: 0.6 * s, a: 0.004, d: 0.18 + 0.1 * s }); // bodywork folding
    if (!soft) k.hiss(o, t, { type: 'highpass', f: 2600, g: 0.5 * s, a: 0.001, d: 0.03 + 0.07 * s }); // the crack on top
    if (s > 0.7) { k.tone(o, t + 0.01, { type: 'square', f: 311, to: 290, g: 0.08, d: 0.22, lp: 1800 }); k.tone(o, t + 0.01, { type: 'square', f: 467, to: 440, g: 0.06, d: 0.16, lp: 2200 }); }
  }
  /** What an impact frame sounds like once the silence is over: the press coming down. A breath is drawn in while it hangs. */
  blow(o: AudioNode, t: number, hush: number, cause: 'crash' | 'chaser' | 'perfect' | 'special' | 'bust' | 'final'): void {
    const k = this.k, u = t + hush, last = cause === 'final', big = last ? 1.25 : cause === 'crash' || cause === 'special' ? 1 : 0.8;
    k.hiss(o, t + 0.012, { type: 'highpass', f: 1800, to: 6500, g: 0.07 * big, a: hush * 0.85, d: 0.02 });
    k.tone(o, u, { f: 165, to: last ? 30 : 40, glide: 0.1, g: 1.05 * big, a: 0.001, d: last ? 0.62 : 0.3 });
    k.tone(o, u, { type: 'triangle', f: 520, to: 170, glide: 0.05, g: 0.55 * big, a: 0.001, d: 0.1 }); // for speakers with no floor
    k.hiss(o, u, { type: 'lowpass', f: 3200, to: 160, g: 0.75 * big, a: 0.001, d: last ? 0.4 : 0.17 }); k.hiss(o, u, { type: 'highpass', f: 3800, g: 0.3, a: 0.001, d: 0.045 });
    if (cause === 'perfect') for (const [i, n] of [74, 81, 86].entries()) this.bell(o, u + i * 0.012, n, 0.16, 0.5);
    if (cause === 'special') { this.brass(o, u, [50, 57, 62, 66], 0.16, 0.13); k.tone(o, u + 0.13, { f: 140, to: 44, glide: 0.08, g: 0.8, a: 0.001, d: 0.24 }); }
    if (cause === 'bust') for (const [i, f] of [1310, 1735, 2290].entries()) { k.tone(o, u, { type: 'triangle', f, g: 0.13 - i * 0.03, a: 0.001, d: 0.2 }); k.tone(o, u + 0.085, { type: 'triangle', f: f * 0.89, g: 0.13 - i * 0.03, a: 0.001, d: 0.32 }); } // two clicks of a cuff
  }
  /** Leaving a kicker: a push of air that opens upward. */
  takeoff(o: AudioNode, t: number): void { const k = this.k; k.tone(o, t, { type: 'triangle', f: 150, to: 330, glide: 0.16, g: 0.3, a: 0.004, d: 0.18 }); k.hiss(o, t, { f: 420, to: 2600, q: 1.1, g: 0.6, a: 0.03, d: 0.3 }); }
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
  wreck(o: AudioNode, t: number): void {
    const k = this.k; this.impact(o, t, 1.15, false);
    for (let i = 0; i < 9; i++) { const u = t + 0.08 + i * 0.05 + Math.random() * 0.04; k.tone(o, u, { type: 'triangle', f: 500 + Math.random() * 1700, g: 0.16 * (1 - i / 11), a: 0.001, d: 0.07 }); k.hiss(o, u, { f: 1500 + Math.random() * 3000, q: 4, g: 0.24 * (1 - i / 11), d: 0.03 }); }
    k.hiss(o, t + 0.05, { type: 'lowpass', f: 900, to: 90, g: 0.4, a: 0.03, d: 0.6 });
  }
  smash(o: AudioNode, t: number, kind: string): void {
    const k = this.k;
    const mat = kind === 'pot' ? 'pot' : kind === 'cone' || kind === 'chair' ? 'plastic' : kind === 'drum' || kind === 'barrier' || kind === 'lamp' || kind === 'signal' ? 'metal' : kind === 'bush' ? 'leaf' : 'wood';
    if (mat === 'wood') { for (let i = 0; i < 5; i++) { const u = t + i * 0.022 + Math.random() * 0.02; k.tone(o, u, { type: 'triangle', f: 240 + Math.random() * 420, to: 160, g: 0.4 - i * 0.05, a: 0.001, d: 0.05 }); k.hiss(o, u, { f: 1200 + Math.random() * 900, q: 2, g: 0.45 - i * 0.06, a: 0.001, d: 0.025 }); } }
    else if (mat === 'plastic') { k.tone(o, t, { f: 420, to: 150, glide: 0.05, g: 0.5, a: 0.001, d: 0.09 }); k.tone(o, t + 0.09, { f: 520, to: 260, glide: 0.04, g: 0.25, a: 0.001, d: 0.06 }); k.hiss(o, t, { f: 1700, q: 1.5, g: 0.3, d: 0.03 }); }
    else if (mat === 'metal') { for (const [f, d] of [[211, 0.5], [346, 0.38], [587, 0.3], [913, 0.2], [1490, 0.12]]) k.tone(o, t, { type: 'triangle', f: f * (0.97 + Math.random() * 0.06), g: 0.19, a: 0.001, d }); k.hiss(o, t, { f: 2600, g: 0.35, d: 0.04 }); }
    else if (mat === 'pot') { for (let i = 0; i < 8; i++) k.tone(o, t + (i ? 0.02 + Math.random() * 0.14 : 0), { f: 1100 + Math.random() * 2400, g: 0.2, a: 0.001, d: 0.045 }); k.tone(o, t, { f: 480, to: 300, g: 0.4, a: 0.001, d: 0.07 }); k.hiss(o, t, { type: 'highpass', f: 2400, g: 0.35, d: 0.08 }); }
    else k.hiss(o, t, { f: 3200, to: 1400, q: 0.7, g: 0.4, a: 0.01, d: 0.18 });
  }
  whoosh(o: AudioNode, t: number, chain: number): void {
    const s = Math.pow(2, Math.min(12, chain - 1) / 12), k = this.k;
    k.hiss(o, t, { f: 500 * s, to: 2300 * s, q: 2.2, g: 1.1, a: 0.06, d: 0.24 });
    k.tone(o, t, { type: 'sawtooth', f: 210 * s, to: 120 * s, glide: 0.2, g: 0.2, a: 0.05, d: 0.16, lp: 900 }); // the other hull going by
    k.tone(o, t + 0.05, { type: 'triangle', f: midi(74) * s, g: 0.32, a: 0.004, d: 0.16 }); k.tone(o, t + 0.05, { f: midi(86) * s, g: 0.13, a: 0.003, d: 0.12 });
    if (chain > 2) { k.tone(o, t + 0.12, { type: 'triangle', f: midi(81) * s, g: 0.32, a: 0.004, d: 0.18 }); k.tone(o, t + 0.12, { type: 'triangle', f: midi(93) * s, g: 0.16, a: 0.003, d: 0.14 }); }
    k.hiss(o, t + 0.04, { f: 3000 * s, to: 5200, q: 1.2, g: 0.3, a: 0.03, d: 0.12 }); // the air, above everything the band plays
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
  yelp(o: AudioNode, t: number): void { for (let i = 0; i < 3; i++) this.k.tone(o, t + i * 0.13, { type: 'triangle', f: 880 - i * 90, to: 560 - i * 60, glide: 0.1, g: 0.4 - i * 0.09, a: 0.008, d: 0.1, lp: 3000 }); }
  snap(o: AudioNode, t: number): void { this.k.hiss(o, t, { f: 2100, q: 1.5, g: 1.1, a: 0.001, d: 0.03 }); this.k.hiss(o, t + 0.045, { f: 1300, q: 2, g: 0.85, a: 0.001, d: 0.03 }); this.k.tone(o, t, { f: 230, to: 90, g: 0.5, a: 0.001, d: 0.08 }); }
  /** the player's: silly, two notes, slightly flat */
  toot(o: AudioNode, t: number, big: boolean): void {
    const k = this.k;
    [[0, big ? 233 : 466], [0.13, big ? 175 : 349]].forEach(([d, f], i) => { for (const m of [1, 1.26]) k.tone(o, t + d, { type: 'square', f: f * m, g: big ? 0.19 : 0.1, a: 0.008, hold: i ? 0.13 : 0.07, d: 0.05, lp: big ? 2200 : 3000, q: 2, vib: 14, vibRate: 22 }); });
  }
  honk(o: AudioNode, t: number, f: number, len: number): void { for (const m of [1, 1.19]) this.k.tone(o, t, { type: 'sawtooth', f: f * m, g: 0.22, a: 0.012, hold: len, d: 0.05, lp: 1700, q: 1.5 }); }
  whistle(o: AudioNode, t: number): void { for (const [d, l] of [[0, 0.09], [0.16, 0.34]]) { this.k.tone(o, t + d, { type: 'triangle', f: 2350, g: 0.085, a: 0.012, hold: l, d: 0.05, vib: 130, vibRate: 34 }); this.k.hiss(o, t + d, { f: 2500, q: 6, g: 0.1, a: 0.01, hold: l, d: 0.04 }); } }
  bell(o: AudioNode, t: number, n: number, g = 0.3, d = 0.6): void { const f = midi(n), k = this.k; k.tone(o, t, { f, g, a: 0.002, d }); k.tone(o, t, { f: f * 2.01, g: g * 0.35, a: 0.002, d: d * 0.6 }); k.tone(o, t, { f: f * 3.98, g: g * 0.16, a: 0.001, d: d * 0.22 }); }
  stamp(o: AudioNode, t: number): void { this.k.tone(o, t, { type: 'triangle', f: 380, to: 170, glide: 0.04, g: 0.3, a: 0.001, d: 0.06 }); this.k.tone(o, t, { f: 125, to: 48, glide: 0.06, g: 0.8, a: 0.001, d: 0.13 }); this.k.hiss(o, t, { type: 'lowpass', f: 1500, to: 300, g: 0.6, a: 0.001, d: 0.05 }); }
  /** chain counts deliveries in a row: the bell and the flourish start a step higher each time */
  delivered(o: AudioNode, t: number, perfect: boolean, chain: number): void {
    const up = Math.min(7, chain), L = LADDER;
    this.bell(o, t, L[up + 2], 0.24, 0.5); this.bell(o, t + 0.13, L[up], 0.28, 0.9); // the doorbell
    if (perfect) { // a flourish: up the ladder, then the whole band on the top step
      this.run(o, t + 0.2, [0, 2, 4, 6, 7].map((i) => L[up + i]), 0.05, 0.22); this.brass(o, t + 0.47, [62, 69, 74, 78], 0.3, 0.12); this.bell(o, t + 0.47, 93, 0.2, 1.1);
      this.k.hiss(o, t + 0.47, { type: 'highpass', f: 5000, g: 0.28, d: 0.7 });
    }
    const c = t + 0.3; // till: lever, drawer, ring
    this.k.hiss(o, c, { f: 3200, q: 1.4, g: 0.4, d: 0.025 }); this.k.hiss(o, c + 0.07, { f: 1900, q: 1.4, g: 0.45, d: 0.05 });
    this.bell(o, c + 0.1, 98, 0.14, 0.45); this.bell(o, c + 0.1, 103, 0.1, 0.4);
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
  heart(o: AudioNode, t: number, v: number): void {
    for (const [d, g] of [[0, 1], [0.13, 0.7]]) { this.k.tone(o, t + d, { f: 118, to: 52, glide: 0.07, g: 0.75 * v * g, a: 0.003, d: 0.16 }); this.k.tone(o, t + d, { type: 'triangle', f: 210, to: 105, glide: 0.05, g: 0.35 * v * g, a: 0.002, d: 0.07 }); }
  }
  tick(o: AudioNode, t: number, v: number, high: boolean): void {
    this.k.tone(o, t, { type: 'triangle', f: high ? 1760 : 1175, g: 0.44 * v, a: 0.001, d: 0.06 }); this.k.tone(o, t, { f: high ? 880 : 587, g: 0.2 * v, a: 0.001, d: 0.05 }); this.k.hiss(o, t, { f: 3600, q: 2, g: 0.4 * v, a: 0.001, d: 0.014 });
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
    const n = LADDER[Math.min(LADDER.length - 1, i)], k = this.k;
    k.tone(o, t, { type: 'triangle', f: midi(n), g: 0.44, a: 0.002, d: 0.11 }); k.tone(o, t, { type: 'square', f: midi(n + 12), g: 0.06, a: 0.001, d: 0.05, lp: 5000 }); k.hiss(o, t, { f: 3400, q: 3, g: 0.2, a: 0.001, d: 0.012 });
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
  paper(o: AudioNode, t: number, g = 0.6): void {
    const k = this.k; k.hiss(o, t, { f: 2100, to: 4600, q: 0.8, g: 0.26 * g, a: 0.05, d: 0.12 }); for (let i = 0; i < 5; i++) k.hiss(o, t + 0.02 + i * 0.026 + Math.random() * 0.012, { f: 2600 + Math.random() * 3000, q: 3, g: 0.34 * g, a: 0.001, d: 0.012 });
    k.hiss(o, t + 0.17, { type: 'lowpass', f: 1300, to: 420, g: 0.4 * g, a: 0.002, d: 0.05 });
  }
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
  /** A bronze bell a few streets off, tuned to the band. */
  temple(o: AudioNode, t: number): void { for (const [m, g, d] of [[1, 0.3, 3], [1.19, 0.12, 1.8], [2, 0.2, 1.9], [2.74, 0.12, 1], [4.1, 0.06, 0.4]]) this.k.tone(o, t, { f: midi(69) * m, g, a: 0.004, d }); }
  /** An engine at the head of a train, in fifths with the key. */
  trainHorn(o: AudioNode, t: number): void { for (const [d, l] of [[0, 0.5], [0.72, 1]]) for (const n of [57, 62, 66]) this.k.tone(o, t + d, { type: 'sawtooth', f: midi(n) * 0.985, to: midi(n), glide: 0.1, g: 0.05, a: 0.06, hold: l, d: 0.3, lp: 1500 }); }
  chirp(o: AudioNode, t: number, g: number, i: number): void { this.k.hit(`cricket${i}`, 0.2, o, t, g, (k, u, w) => { for (let j = 0; j < 4; j++) k.tone(u, w + j * 0.034, { f: 3900 + i * 230, g: 0.5, a: 0.006, hold: 0.008, d: 0.012 }); }); }
  gull(o: AudioNode, t: number): void { for (let i = 0; i < 3; i++) this.k.tone(o, t + i * 0.24, { type: 'sawtooth', f: 1050, to: 1500 - i * 90, glide: 0.06, g: 0.12, a: 0.03, hold: 0.05, d: 0.12, lp: 2600, q: 3, vib: 40, vibRate: 11 }); }
  /** Heat up: a crooked chord leaning home, topped one step higher each level. */
  heatUp(o: AudioNode, t: number, level: number): void {
    const top = [69, 69, 70, 74, 75, 78][Math.min(5, level)];
    this.brass(o, t, [51, 58, 63], 0.06); this.brass(o, t + 0.17, [50, 57, 62, top], 0.24, 0.13); this.k.tone(o, t + 0.17, { f: 140, to: 50, glide: 0.08, g: 0.5, a: 0.001, d: 0.2 });
    if (level >= 4) for (let i = 0; i < level - 2; i++) this.k.hiss(o, t + 0.36 + i * 0.08, { f: 1700, q: 1, g: 0.3, a: 0.001, d: 0.05 });
  }
  run(o: AudioNode, t: number, notes: number[], gap: number, g = 0.24, type: OscillatorType = 'triangle', d = 0.16): void { notes.forEach((n, i) => this.k.tone(o, t + i * gap, { type, f: midi(n), g, a: 0.004, d: i === notes.length - 1 ? d * 2 : d, lp: 4200 })); }
  brass(o: AudioNode, t: number, notes: number[], len: number, g = 0.15): void { for (const n of notes) for (const e of [-7, 7]) this.k.tone(o, t, { type: 'sawtooth', f: midi(n) * 0.98, to: midi(n), glide: 0.05, detune: e, g, a: 0.018, hold: len, d: 0.14, lp: 2600, lpTo: 900, q: 1 }); }
  thud(o: AudioNode, t: number, s: number): void { this.k.tone(o, t, { f: 110, to: 46, glide: 0.06, g: 0.35 * s + 0.15, a: 0.001, d: 0.1 }); this.k.hiss(o, t, { f: 700, q: 1, g: 0.25 * s + 0.05, d: 0.04 }); }
}
