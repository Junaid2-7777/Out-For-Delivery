import { Kit, midi } from './kit';

/** One-shot sounds. Each takes an output node, so position and mixing stay outside. */
export class Sfx {
  constructor(private k: Kit) {}

  impact(o: AudioNode, t: number, s: number, soft: boolean): void { // s 0..1.2
    const k = this.k;
    k.tone(o, t, { f: 170 + 40 * s, to: 42, glide: 0.09, g: 0.5 + 0.45 * s, a: 0.001, d: 0.12 + 0.2 * s });
    k.hiss(o, t, { type: 'lowpass', f: soft ? 1100 : 2600, to: 240, g: 0.3 + 0.45 * s, a: 0.001, d: 0.06 + 0.12 * s });
    if (s > 0.35 && !soft) for (let i = 0; i < 2 + s * 5; i++) k.hiss(o, t + 0.012 + Math.random() * 0.13 * s, { f: 900 + Math.random() * 3200, q: 5, g: 0.4 * s, a: 0.001, d: 0.02 + Math.random() * 0.03 });
    if (s > 0.7) { k.tone(o, t + 0.01, { type: 'square', f: 311, to: 290, g: 0.08, d: 0.22, lp: 1800 }); k.tone(o, t + 0.01, { type: 'square', f: 467, to: 440, g: 0.06, d: 0.16, lp: 2200 }); }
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
    k.hiss(o, t, { f: 500 * s, to: 2300 * s, q: 2.2, g: 0.7, a: 0.07, d: 0.2 });
    k.tone(o, t + 0.05, { type: 'triangle', f: midi(74) * s, g: 0.2, a: 0.004, d: 0.13 }); k.tone(o, t + 0.05, { f: midi(86) * s, g: 0.09, a: 0.003, d: 0.1 });
  }
  bark(o: AudioNode, t: number, size: number, n = 2): void {
    const k = this.k;
    for (let i = 0; i < n; i++) {
      const u = t + i * (0.17 + Math.random() * 0.05), f = (300 + Math.random() * 70) / size;
      k.tone(o, u, { type: 'sawtooth', f: f * 0.75, to: f * 1.45, glide: 0.035, g: 0.55, a: 0.006, hold: 0.02, d: 0.075, lp: 950 / size, q: 7 });
      k.tone(o, u, { type: 'sawtooth', f: f * 0.75, to: f * 1.45, glide: 0.035, g: 0.22, a: 0.006, hold: 0.015, d: 0.06, lp: 2300 / size, q: 5 });
      k.hiss(o, u, { f: 1400, q: 1.2, g: 0.35, a: 0.004, d: 0.06 });
    }
  }
  yelp(o: AudioNode, t: number): void { for (let i = 0; i < 3; i++) this.k.tone(o, t + i * 0.13, { type: 'triangle', f: 880 - i * 90, to: 560 - i * 60, glide: 0.1, g: 0.4 - i * 0.09, a: 0.008, d: 0.1, lp: 3000 }); }
  snap(o: AudioNode, t: number): void { this.k.hiss(o, t, { f: 2100, q: 1.5, g: 0.8, a: 0.001, d: 0.03 }); this.k.hiss(o, t + 0.045, { f: 1300, q: 2, g: 0.6, a: 0.001, d: 0.03 }); this.k.tone(o, t, { f: 230, to: 90, g: 0.5, a: 0.001, d: 0.08 }); }
  /** the player's: silly, two notes, slightly flat */
  toot(o: AudioNode, t: number, big: boolean): void {
    const k = this.k;
    [[0, big ? 233 : 466], [0.13, big ? 175 : 349]].forEach(([d, f], i) => { for (const m of [1, 1.26]) k.tone(o, t + d, { type: 'square', f: f * m, g: big ? 0.3 : 0.2, a: 0.008, hold: i ? 0.13 : 0.07, d: 0.05, lp: big ? 2200 : 3000, q: 2, vib: 14, vibRate: 22 }); });
  }
  honk(o: AudioNode, t: number, f: number, len: number): void { for (const m of [1, 1.19]) this.k.tone(o, t, { type: 'sawtooth', f: f * m, g: 0.22, a: 0.012, hold: len, d: 0.05, lp: 1700, q: 1.5 }); }
  whistle(o: AudioNode, t: number): void { for (const [d, l] of [[0, 0.09], [0.16, 0.34]]) { this.k.tone(o, t + d, { type: 'triangle', f: 2350, g: 0.26, a: 0.012, hold: l, d: 0.05, vib: 130, vibRate: 34 }); this.k.hiss(o, t + d, { f: 2500, q: 6, g: 0.3, a: 0.01, hold: l, d: 0.04 }); } }
  bell(o: AudioNode, t: number, n: number, g = 0.3, d = 0.6): void { const f = midi(n), k = this.k; k.tone(o, t, { f, g, a: 0.002, d }); k.tone(o, t, { f: f * 2.01, g: g * 0.35, a: 0.002, d: d * 0.6 }); k.tone(o, t, { f: f * 3.98, g: g * 0.16, a: 0.001, d: d * 0.22 }); }
  stamp(o: AudioNode, t: number): void { this.k.tone(o, t, { f: 125, to: 48, glide: 0.06, g: 0.8, a: 0.001, d: 0.13 }); this.k.hiss(o, t, { type: 'lowpass', f: 1500, to: 300, g: 0.6, a: 0.001, d: 0.05 }); }
  delivered(o: AudioNode, t: number, perfect: boolean, tier: number): void {
    this.bell(o, t, 78, 0.34, 0.5); this.bell(o, t + 0.13, 74, 0.38, 0.9); // the doorbell
    if (perfect) { this.bell(o, t + 0.3, 81, 0.26, 0.5); this.bell(o, t + 0.39, 86, 0.28, 0.9); }
    const c = t + 0.3; // till: lever, drawer, ring
    this.k.hiss(o, c, { f: 3200, q: 1.4, g: 0.4, d: 0.025 }); this.k.hiss(o, c + 0.07, { f: 1900, q: 1.4, g: 0.45, d: 0.05 });
    this.bell(o, c + 0.1, 98, 0.14, 0.45); this.bell(o, c + 0.1, 103, 0.1, 0.4);
    for (let i = 0; i < tier * 3; i++) this.bell(o, c + 0.2 + i * 0.05, 93 + (i % 3) * 5, 0.09, 0.16);
    this.stamp(o, t + 0.52);
  }
  run(o: AudioNode, t: number, notes: number[], gap: number, g = 0.24, type: OscillatorType = 'triangle', d = 0.16): void { notes.forEach((n, i) => this.k.tone(o, t + i * gap, { type, f: midi(n), g, a: 0.004, d: i === notes.length - 1 ? d * 2 : d, lp: 4200 })); }
  brass(o: AudioNode, t: number, notes: number[], len: number, g = 0.15): void { for (const n of notes) for (const e of [-7, 7]) this.k.tone(o, t, { type: 'sawtooth', f: midi(n) * 0.98, to: midi(n), glide: 0.05, detune: e, g, a: 0.018, hold: len, d: 0.14, lp: 2600, lpTo: 900, q: 1 }); }
  thud(o: AudioNode, t: number, s: number): void { this.k.tone(o, t, { f: 110, to: 46, glide: 0.06, g: 0.35 * s + 0.15, a: 0.001, d: 0.1 }); this.k.hiss(o, t, { f: 700, q: 1, g: 0.25 * s + 0.05, d: 0.04 }); }
}
