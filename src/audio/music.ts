import { Kit, midi, roomBuffer, saturator, type Ctx } from './kit';

/**
 * The street band. Sixteen-step bars at 123 bpm with swing, in D with a flat
 * second and a major third (the bright, slightly crooked colour of Bhairav).
 * Everything is scheduled ahead on the audio clock; layers join on bar lines.
 */
export type Mood = 'title' | 'run' | 'mellow';
const BPM = 123, STEP = 60 / BPM / 4, SWING = 0.17, AHEAD = 0.18;
const R = -1;
// Midi notes. Eight bars: question, answer, question, turn, then the hook lifted and resolved.
const HOOK: number[][] = [
  [74, R, R, 75, R, R, 78, R, 79, R, 78, R, 75, R, 74, R],
  [R, R, 74, R, 78, R, 81, R, R, 79, R, 78, R, R, R, R],
  [74, R, R, 75, R, R, 78, R, 79, R, 78, R, 75, R, 74, R],
  [R, R, 73, R, 74, R, 70, R, 69, R, R, R, 73, R, 74, R],
  [81, R, R, 82, R, R, 81, R, 79, R, 78, R, 79, R, 81, R],
  [R, R, 86, R, R, 85, R, 82, R, 81, R, R, 79, R, 78, R],
  [79, R, R, 78, R, R, 75, R, 78, R, 75, R, 74, R, 73, R],
  [74, R, R, 74, R, 78, R, 81, 86, R, R, R, R, R, R, R],
];
const ROOTS = [38, 38, 38, 33, 43, 38, 39, 38];
const CHORDS = [[62, 66, 69], [62, 66, 69], [62, 66, 69], [61, 64, 69], [62, 67, 70], [62, 66, 69], [63, 67, 70], [62, 66, 69]];
const BASS = [1, 0, 0, 0.55, 0, 0, 0.9, 0, 0, 0, 0.7, 0, 0.8, 0, 0, 0.45], BASS_UP = [0, 0, 0, 12, 0, 0, 0, 0, 0, 0, 7, 0, 0, 0, 0, 12];
const DHA = [1, 0, 0, 0, 0, 0, 0.75, 0, 0.35, 0, 0.9, 0, 0, 0, 0, 0.4]; // low skin
const TIN = [0, 0, 0.55, 0.3, 0.9, 0, 0.35, 0.6, 0, 0.3, 0, 0.5, 0.95, 0, 0.6, 0.35]; // high skin
const POT = [0.5, 0, 0.8, 0, 0, 0.6, 0, 0.4, 0.7, 0, 0, 0.6, 0, 0.5, 0.9, 0.4];

type Layer = 'drums' | 'bass' | 'perc' | 'chords' | 'lead' | 'fire';
const LEVEL: Record<Layer, number> = { drums: 0.74, bass: 0.42, perc: 0.62, chords: 0.52, lead: 0.78, fire: 0.42 };

export class Music {
  readonly out: GainNode;
  /** 0..5 */
  heat = 1; mood: Mood = 'title';
  private lp: BiquadFilterNode; private bus: Record<Layer, GainNode>; private send: GainNode; private kit: Kit;
  private next = 0; private step = 0; private playing = false; private on = {} as Record<Layer, number>;

  constructor(private ac: Ctx, dest: AudioNode, kit?: Kit) {
    this.kit = kit ?? new Kit(ac);
    this.out = ac.createGain(); this.lp = ac.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 18000; this.lp.Q.value = 0.5;
    const mix = ac.createGain(), sat = saturator(ac, 1.4), room = ac.createConvolver(), wet = ac.createGain(), hp = ac.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 32; room.buffer = roomBuffer(ac); wet.gain.value = 0.55; mix.gain.value = 0.62;
    this.send = ac.createGain(); this.send.connect(room).connect(wet).connect(mix);
    mix.connect(sat).connect(hp).connect(this.lp).connect(this.out).connect(dest);
    const wets: Record<Layer, number> = { drums: 0.12, bass: 0, perc: 0.3, chords: 0.35, lead: 0.42, fire: 0.3 };
    this.bus = {} as Record<Layer, GainNode>;
    for (const k of Object.keys(LEVEL) as Layer[]) {
      const g = ac.createGain(), s = ac.createGain(); g.gain.value = 0; s.gain.value = wets[k]; g.connect(mix); g.connect(s).connect(this.send); this.bus[k] = g; this.on[k] = 0;
    }
  }

  start(at = this.ac.currentTime + 0.06): void { this.playing = true; this.next = at; this.step = 0; }
  /** Restart the tune from the hook, for a new run. */
  rewind(): void { this.step = 0; this.next = Math.max(this.next, this.ac.currentTime + 0.08); }
  muffle(on: boolean): void { this.lp.frequency.setTargetAtTime(on ? 620 : 18000, this.ac.currentTime, on ? 0.09 : 0.2); }

  /** Schedules everything due before now + look-ahead. */
  pump(until = this.ac.currentTime + AHEAD): void {
    if (!this.playing) return;
    // After a hidden tab or a stall, skip ahead rather than play the backlog at once.
    const now = this.ac.currentTime;
    if (this.next < now - 0.05) { const n = Math.ceil((now + 0.03 - this.next) / STEP); this.step += n; this.next += n * STEP; }
    while (this.next < until) { this.play(this.step, this.next); this.step++; this.next += STEP; }
  }

  private want(l: Layer): number {
    const h = this.heat, m = this.mood;
    if (m === 'title') return l === 'bass' ? 0.8 : l === 'perc' ? 0.7 : l === 'chords' ? 0.9 : l === 'lead' ? 0.8 : l === 'drums' ? 0.35 : 0;
    if (m === 'mellow') return l === 'chords' ? 1 : l === 'lead' ? 0.6 : l === 'bass' ? 0.7 : l === 'perc' ? 0.45 : 0;
    return l === 'drums' ? 1 : l === 'bass' ? (h >= 1 ? 1 : 0.6) : l === 'perc' ? (h >= 2 ? 1 : 0.35) : l === 'chords' ? (h >= 2 ? 1 : 0) : l === 'lead' ? (h >= 3 ? 1 : 0.5) : h >= 4 ? (h >= 5 ? 1.25 : 0.85) : 0;
  }

  private play(n: number, base: number): void {
    const s = n % 16, bar = Math.floor(n / 16) % 8, phrase = Math.floor(n / 128), k = this.kit;
    if (s === 0) for (const l of Object.keys(LEVEL) as Layer[]) {
      const w = this.want(l); if (w === this.on[l]) continue;
      this.on[l] = w; this.bus[l].gain.setTargetAtTime(w * LEVEL[l], base, 0.05);
    }
    const t = base + (s % 2 ? STEP * SWING : 0) + Math.random() * 0.003, v = 0.88 + Math.random() * 0.2, B = this.bus, live = (l: Layer) => this.on[l] > 0;
    const fill = bar % 4 === 3 && s >= 12, hot = this.mood === 'run' && this.heat >= 3;

    if (live('drums')) {
      const lo = DHA[s] * v; if (lo) this.dha(t, lo);
      const hi = (fill ? 0.7 + 0.1 * (s - 12) : TIN[s]) * v; if (hi) this.tin(t, hi, s % 8 === 4 || fill);
      if (this.mood === 'run' && (s === 4 || s === 12)) this.clap(t, v * 0.8);
      if (hot && s % 4 === 0) k.tone(B.drums, t, { f: 118, to: 46, glide: 0.07, g: 0.62 * v, d: 0.2 });
    }
    if (live('perc')) {
      const p = POT[s] * v; if (p) this.pot(t, p, s % 3);
      k.hiss(B.perc, t, { type: 'highpass', f: 7600, g: (s % 4 === 2 ? 0.3 : 0.12) * v, d: s % 4 === 2 ? 0.06 : 0.025 });
    }
    if (live('bass') && BASS[s]) {
      const f = midi(ROOTS[bar] + (s === 10 && bar === 3 ? 4 : BASS_UP[s])), d = s === 0 ? 0.34 : 0.2, g = BASS[s] * v;
      k.tone(B.bass, t, { type: 'triangle', f: f * 1.03, to: f, glide: 0.03, g: 0.8 * g, a: 0.006, hold: d * 0.4, d });
      k.tone(B.bass, t, { type: 'sawtooth', f, g: 0.26 * g, a: 0.004, d: d + 0.05, lp: 900, lpTo: 160, q: 2 });
    }
    if (live('chords') && (s === 2 || s === 6 || s === 10 || s === 14)) {
      const long = this.mood !== 'run' && s === 2, c = CHORDS[bar];
      for (let i = 0; i < 3; i++) for (const e of [-5, 6]) k.tone(B.chords, t + i * 0.004, { type: 'sawtooth', f: midi(c[i] + (i === 0 ? 12 : 0)), detune: e, g: 0.21 * v * (s === 6 ? 1.1 : 0.85), a: 0.004, hold: long ? 0.16 : 0.02, d: long ? 0.4 : 0.1, lp: 2600, lpTo: 700, q: 1.5 });
    }
    if (live('lead')) {
      const note = HOOK[bar][s];
      // Below heat 3 the band only hints at the tune: the first half of each phrase.
      const hint = this.mood === 'run' && this.heat < 3 && bar % 4 > 1;
      if (note > 0 && !hint) this.pluck(t, note - (this.mood === 'mellow' ? 12 : 0), v * (s % 4 === 0 ? 1 : 0.8), this.mood === 'mellow');
      if (note > 0 && hot && phrase % 2 === 1 && !hint) this.pluck(t + STEP * 3, note + 12, v * 0.22, false);
    }
    if (live('fire')) {
      const c = CHORDS[bar]; k.tone(B.fire, t, { type: 'square', f: midi(c[[0, 1, 2, 1][s % 4]] + 12), g: 0.32 * v * (s % 4 === 0 ? 1 : 0.6), d: 0.07, lp: 3200, lpTo: 900, q: 3 });
      if (this.heat >= 5 && s === 0 && bar % 2 === 0) for (const e of [-9, 9]) k.tone(B.fire, t, { type: 'sawtooth', f: midi(74), to: midi(75), glide: 0.3, detune: e, g: 0.5, a: 0.02, hold: 0.2, d: 0.35, lp: 2400, q: 1 });
    }
  }

  private dha(t: number, v: number): void {
    const o = this.bus.drums, k = this.kit;
    k.tone(o, t, { f: 92, to: 64, glide: 0.09, g: 0.75 * v, a: 0.002, d: 0.3 }); // the bent bass skin
    k.tone(o, t, { f: 168, to: 120, glide: 0.05, g: 0.2 * v, d: 0.08 });
    k.hiss(o, t, { type: 'lowpass', f: 900, g: 0.3 * v, d: 0.02 });
  }
  private tin(t: number, v: number, open: boolean): void {
    const o = this.bus.drums, k = this.kit, f = 392;
    k.tone(o, t, { f: f * 1.04, to: f, glide: 0.02, g: 0.26 * v, a: 0.0015, d: open ? 0.16 : 0.05 });
    k.tone(o, t, { f: f * 1.51, g: 0.12 * v, a: 0.0015, d: open ? 0.1 : 0.03 });
    k.hiss(o, t, { f: 2600, q: 1.2, g: 0.32 * v, d: 0.018 });
  }
  private pot(t: number, v: number, i: number): void {
    const f = [520, 610, 470][i], o = this.bus.perc, k = this.kit;
    k.tone(o, t, { f, g: 0.4 * v, a: 0.0015, d: 0.07 }); k.tone(o, t, { f: f * 2.76, g: 0.16 * v, a: 0.001, d: 0.035 }); k.hiss(o, t, { f: 3800, q: 2, g: 0.2 * v, d: 0.012 });
  }
  private clap(t: number, v: number): void {
    for (let i = 0; i < 3; i++) this.kit.hiss(this.bus.drums, t + i * 0.011, { f: 1500 + i * 120, q: 1.1, g: 0.42 * v * (i === 2 ? 1 : 0.6), d: i === 2 ? 0.1 : 0.012 });
  }
  /** Plucked string: a bright attack closing fast, with a buzzing octave and a slide into the note. */
  private pluck(t: number, n: number, v: number, soft: boolean): void {
    const o = this.bus.lead, k = this.kit, f = midi(n), d = soft ? 0.6 : 0.32;
    k.tone(o, t, { type: 'sawtooth', f: f * 0.965, to: f, glide: 0.028, g: 0.42 * v, a: 0.003, d, lp: soft ? 1800 : 5200, lpTo: 700, q: 2.5, vib: 7, vibRate: 5.6 });
    k.tone(o, t, { type: 'triangle', f, g: 0.4 * v, a: 0.003, d: d * 1.2 });
    if (!soft) k.tone(o, t, { type: 'square', f: f * 2, g: 0.09 * v, a: 0.001, d: 0.09, lp: 6000, lpTo: 1500 });
  }
}
