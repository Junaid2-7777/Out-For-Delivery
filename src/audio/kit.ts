/** Small synthesis toolkit shared by effects and music. Works on live and offline contexts. */
export type Ctx = BaseAudioContext;

export function noiseBuffer(ac: Ctx, seconds = 2): AudioBuffer {
  const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * seconds), ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

/** A small tiled room: a handful of early taps, then a short dark tail. */
export function roomSamples(sr: number, seconds = 0.9): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const n = Math.ceil(sr * seconds), both = [new Float32Array(n), new Float32Array(n)] as [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];
  both.forEach((d, c) => {
    let lp = 0, dc = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n, x = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * Math.min(1, i / 200);
      lp += (x - lp) * (0.55 - 0.42 * t); dc += (lp - dc) * 0.01; d[i] = (lp - dc) * 0.5;
    }
    for (let k = 0; k < 7; k++) d[Math.floor(sr * (0.007 + k * 0.0083 + c * 0.0021 + k * k * 0.0009))] += (k % 2 ? -0.4 : 0.4) * Math.pow(0.72, k);
  });
  return both;
}

export function saturator(ac: Ctx, drive: number): WaveShaperNode {
  const s = ac.createWaveShaper(), n = 1025, c = new Float32Array(n), k = Math.tanh(drive);
  for (let i = 0; i < n; i++) c[i] = Math.tanh(((i * 2) / (n - 1) - 1) * drive) / k;
  s.curve = c; s.oversample = '2x'; return s;
}

export interface ToneOpts {
  type?: OscillatorType; f: number; /** glide target and time */ to?: number; glide?: number;
  g: number; a?: number; d: number; /** seconds held at full level */ hold?: number;
  lp?: number; lpTo?: number; q?: number; /** what the filter is, if not a lowpass */ ft?: BiquadFilterType; detune?: number; vib?: number; vibRate?: number;
}
export interface NoiseOpts { type?: BiquadFilterType; f: number; to?: number; q?: number; g: number; a?: number; d: number; hold?: number; rate?: number }

export type Make = (k: Kit, o: AudioNode, t: number) => void;

/** A printed sound; `at` is when it was last played, so the least used can make room. */
interface Print { b: AudioBuffer | null; at: number; /** printing failed this many times */ bad: number; /** waiting its turn, or on the press */ due: boolean }
/** Samples of printed tunes kept: about 40 MB, enough for a whole song and the next one. Sounds of the street are never thrown away. */
const SHELF = 10e6;

export class Kit {
  /** a rehearsal: nothing sounds, but every hit asked for gets printed */
  ghost = false;
  /** least milliseconds between two idle jobs: raised in a ride, when only one print is on the press at a time, so that printing the next song never crowds a frame */
  pace = 0;
  readonly noise: AudioBuffer;
  private bend = 1;
  private baked = new Map<string, Print>(); private queue: { key: string; job: () => void | Promise<void> }[] = []; private busy = false; private live: boolean; private shelf = 0; private flight = 0;
  constructor(readonly ac: Ctx, noise?: AudioBuffer) { this.noise = noise ?? noiseBuffer(ac); this.live = !(ac instanceof OfflineAudioContext); }

  /**
   * A sound used over and over. The first time it is played from its parts; meanwhile an
   * idle moment prints it to a buffer, and from then on it costs a single node.
   * A key that starts with # belongs to a song, and its print may be dropped once that song is long gone.
   * After #~ comes a dull one, a bass or a chord behind a filter, printed at half the rate for half the memory.
   * `rate` bends it to a neighbouring note; `cut` lets go of it that many seconds in, so one print serves every length.
   */
  hit(key: string, sec: number, out: AudioNode, t: number, g: number, make: Make, rate = 1, cut = 0): void {
    if (this.ghost) { this.print(key, sec, make); return; }
    const p = this.baked.get(key); if (p?.b) { p.at = t; this.play(out, t, p.b, g, rate, cut); return; }
    const o = this.ac.createGain(); o.gain.value = g; o.connect(out); if (cut) o.gain.setTargetAtTime(0, t + cut, 0.022); this.bend = key[0] === '#' ? rate : 1; make(this, o, t); this.bend = 1; // a street sound bends itself
    if (!this.live) return;
    setTimeout(() => o.disconnect(), Math.max(0, t - this.ac.currentTime + sec) * 1000 + 300);
    this.print(key, sec, make); this.first(key);
  }
  /** What is being played right now is printed before what might be played later. */
  private first(key: string): void { const i = this.queue.findIndex((q) => q.key === key); if (i > 0) this.queue.unshift(...this.queue.splice(i, 1)); }
  /** Prints a sound before anybody needs it. */
  print(key: string, sec: number, make: Make): void {
    if (!this.live) return; const was = this.baked.get(key); if (was) { was.at = Math.max(was.at, this.ac.currentTime); if (was.b || was.due || was.bad > 3) return; }
    else if (this.baked.size > 1200) return;
    const p: Print = was ?? { b: null, at: this.ac.currentTime, bad: 0, due: true }; p.due = true; this.baked.set(key, p); const fail = () => { p.due = false; p.bad++; }; // the next time it is played it may try again
    this.later(() => {
      const sr = this.ac.sampleRate / (key.startsWith('#~') ? 2 : 1); let oc: OfflineAudioContext;
      try { oc = new OfflineAudioContext(1, Math.ceil(sr * sec), sr); make(new Kit(oc, this.noise), oc.destination, 0); } catch { fail(); return; }
      // The rendering itself is another thread's work, so nobody waits for it here.
      this.flight++; void oc.startRendering().catch(() => null).then((b) => { this.flight--; if (!b) { fail(); return; } p.b = b; p.due = false; if (key[0] === '#') { this.shelf += oc.length; this.tidy(); } });
    }, key);
  }
  /** Over the budget, the tunes that have been silent longest go. A note already ringing keeps its own buffer. */
  private tidy(): void {
    while (this.shelf > SHELF) {
      let old = '', at = this.ac.currentTime - 40; for (const [k, p] of this.baked) if (p.b && p.at < at && k[0] === '#') { at = p.at; old = k; }
      if (!old) return; this.shelf -= this.baked.get(old)!.b!.length; this.baked.delete(old);
    }
  }
  /** Prints on the shelf, how many samples of tune they hold, and jobs still waiting. */
  get stock(): [number, number, number] { return [this.baked.size, this.shelf, this.queue.length]; }
  /** Small jobs for idle moments: as many as fit in about a millisecond, never during a busy frame unless they have waited too long. */
  later(job: () => void | Promise<void>, key = ''): void { this.queue.push({ key, job }); if (!this.busy) { this.busy = true; this.idle(); } }
  private idle(): void {
    const go = async () => {
      const t = performance.now(), most = this.pace ? 1 : 6;
      if (this.flight < most) do { const j = this.queue.shift(); if (!j) { this.busy = false; return; } try { const p = j.job(); if (p) await p; } catch { /* the sound stays unprinted */ } } while (this.flight < most && performance.now() - t < 1.2);
      if (this.pace) setTimeout(() => this.idle(), this.pace); else this.idle();
    };
    const w = globalThis as { requestIdleCallback?: (f: () => void, o: { timeout: number }) => void };
    if (w.requestIdleCallback) w.requestIdleCallback(() => void go(), { timeout: 400 }); else setTimeout(() => void go(), 24);
  }
  play(out: AudioNode, t: number, b: AudioBuffer, g: number, rate = 1, cut = 0): void {
    const s = this.ac.createBufferSource(), v = this.ac.createGain(); s.buffer = b; s.playbackRate.value = rate; v.gain.value = g;
    s.connect(v).connect(out); s.start(t); if (cut) { v.gain.setTargetAtTime(0, t + cut, 0.022); s.stop(t + cut + 0.16); } s.onended = () => { s.disconnect(); v.disconnect(); };
  }

  /** Every envelope starts and ends at silence, so nothing clicks. */
  env(g: AudioParam, t: number, level: number, a: number, hold: number, d: number): number {
    const end = t + a + hold + d; if (t > this.ac.currentTime) g.value = 0; // or the sample before t slips through at full
    g.setValueAtTime(0, t); g.linearRampToValueAtTime(level, t + a);
    if (hold > 0) g.setValueAtTime(level, t + a + hold);
    g.exponentialRampToValueAtTime(Math.max(level * 0.0015, 1e-5), end); g.linearRampToValueAtTime(0, end + 0.008);
    return end + 0.012;
  }

  tone(out: AudioNode, t: number, o: ToneOpts): void {
    if (this.ghost) return;
    const osc = this.ac.createOscillator(), g = this.ac.createGain(), m = this.bend; osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.f * m, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to * m, t + (o.glide ?? o.d));
    if (o.detune) osc.detune.value = o.detune;
    const end = this.env(g.gain, t, o.g, o.a ?? 0.003, o.hold ?? 0, o.d);
    let vib: OscillatorNode | null = null, vg: GainNode | null = null, f: BiquadFilterNode | null = null;
    if (o.vib) { vib = this.ac.createOscillator(); vg = this.ac.createGain(); vib.frequency.value = o.vibRate ?? 6; vg.gain.value = o.vib; vib.connect(vg).connect(osc.detune); vib.start(t); vib.stop(end); }
    if (o.lp) { f = this.ac.createBiquadFilter(); f.type = o.ft ?? 'lowpass'; f.Q.value = o.q ?? 0.7; f.frequency.setValueAtTime(o.lp, t); if (o.lpTo) f.frequency.exponentialRampToValueAtTime(o.lpTo, t + o.d); osc.connect(f).connect(g); } else osc.connect(g);
    g.connect(out); osc.start(t); osc.stop(end);
    osc.onended = () => { osc.disconnect(); f?.disconnect(); g.disconnect(); vib?.disconnect(); vg?.disconnect(); };
  }

  hiss(out: AudioNode, t: number, o: NoiseOpts): void {
    if (this.ghost) return;
    const s = this.ac.createBufferSource(), f = this.ac.createBiquadFilter(), g = this.ac.createGain();
    s.buffer = this.noise; s.loop = true; s.playbackRate.value = o.rate ?? 1; f.type = o.type ?? 'bandpass'; f.Q.value = o.q ?? 1;
    f.frequency.setValueAtTime(o.f, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + (o.a ?? 0.002) + (o.hold ?? 0) + o.d);
    const end = this.env(g.gain, t, o.g, o.a ?? 0.002, o.hold ?? 0, o.d);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 1.5); s.stop(end);
    s.onended = () => { s.disconnect(); f.disconnect(); g.disconnect(); };
  }
}

export const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

// ---------------------------------------------------------------- the band's instruments

/** Plays one sound of a song: music.ts gives it the voice limit, Kit.hit does the rest. */
export type Hit = (key: string, sec: number, out: AudioNode, t: number, g: number, make: Make, rate?: number, cut?: number) => void;
/** n is the midi note, v its loudness, len its written length in seconds, from the note before it. */
type Voice = (hit: Hit, o: AudioNode, t: number, n: number, v: number, len: number, from: number) => void;
/** One print serves three neighbouring semitones: r is the printed note, the rest is a bend of six per cent at most. */
const root = (n: number) => Math.round(n / 3) * 3, bent = (n: number, r: number) => (n === r ? 1 : 2 ** ((n - r) / 12));
/** And one of two lengths serves every note: it is let go of when its time is up. */
const SHORT = 0.4, LONG = 1.15;
/** A voice that holds its note: `make` gets the note's frequency and the seconds to hold. */
const held = (id: string, g: number, part: number, tail: number, make: (k: Kit, o: AudioNode, t: number, f: number, hold: number, n: number) => void): Voice =>
  (hit, o, t, n, v, len) => { const want = len * part, h = want > SHORT ? LONG : SHORT, r = root(n); hit(`#${id}${r}${h}`, h + tail, o, t, v * g, (k, u, w) => make(k, u, w, midi(r), h, r), bent(n, r), Math.max(0.05, Math.min(want, h))); };
/** A voice that is struck and left to ring. */
const struck = (id: string, g: number, sec: number, make: (k: Kit, o: AudioNode, t: number, f: number, n: number) => void): Voice =>
  (hit, o, t, n, v) => { const r = root(n); hit(`#${id}${r}`, sec, o, t, v * g, (k, u, w) => make(k, u, w, midi(r), r), bent(n, r)); };

const plucked = (soft: boolean) => (k: Kit, o: AudioNode, t: number, f: number) => {
  const d = soft ? 0.6 : 0.32; k.tone(o, t, { type: 'sawtooth', f: f * 0.965, to: f, glide: 0.028, g: 0.42, a: 0.003, d, lp: soft ? 1800 : 5200, lpTo: 700, q: 2.5, vib: 7, vibRate: 5.6 });
  k.tone(o, t, { type: 'triangle', f, g: 0.4, a: 0.003, d: d * 1.2 }); if (!soft) k.tone(o, t, { type: 'square', f: f * 2, g: 0.09, a: 0.001, d: 0.09, lp: 6000, lpTo: 1500 });
};
/** Everything that can carry a line. The second number is a trim that makes them all about as loud as the pluck. */
export const VOICES = {
  /** the theme's own voice: a bright plucked string with a slide into the note */
  pluck: struck('pl', 1, 0.42, plucked(false)),
  /** the same string under a thumb */
  softpluck: struck('sp', 1, 0.75, plucked(true)),
  /** a long buzzing string, bent up into the note, with its sympathetic strings awake */
  sitar: struck('si', 0.9, 0.95, (k, o, t, f) => {
    k.tone(o, t, { type: 'sawtooth', f: f * 0.944, to: f, glide: 0.06, g: 0.34, a: 0.002, d: 0.7, lp: 900, lpTo: 3400, q: 6 }); k.tone(o, t, { type: 'sawtooth', f: f * 1.003, g: 0.16, a: 0.002, d: 0.3, lp: 6500, lpTo: 1800, q: 2 });
    k.tone(o, t, { type: 'triangle', f, g: 0.36, a: 0.002, d: 0.6 }); k.tone(o, t, { f: f * 1.5, g: 0.05, a: 0.06, d: 0.75 }); k.hiss(o, t, { f: 3600, q: 2, g: 0.12, d: 0.012 });
  }),
  /** a hammered string box: each note is struck twice */
  santoor: struck('sa', 0.95, 0.75, (k, o, t, f) => { for (const [at, g] of [[0, 1], [0.052, 0.5]]) { k.tone(o, t + at, { type: 'triangle', f, g: 0.46 * g, a: 0.001, d: 0.55 }); k.tone(o, t + at, { type: 'sawtooth', f: f * 1.004, g: 0.17 * g, a: 0.001, d: 0.22, lp: 6000, lpTo: 2000 }); k.hiss(o, t + at, { f: 4200, q: 2, g: 0.16 * g, d: 0.01 }); } }),
  /** a typewriter banjo: keys clack, two strings disagree */
  banjo: struck('bj', 1.25, 0.4, (k, o, t, f) => { for (const e of [-9, 9]) k.tone(o, t, { type: 'sawtooth', f, detune: e, g: 0.24, a: 0.001, d: 0.28, lp: 5600, lpTo: 1100, q: 1.4 }); k.tone(o, t, { type: 'square', f: f * 2, g: 0.08, a: 0.001, d: 0.1 }); k.hiss(o, t, { f: 2100, q: 3, g: 0.14, d: 0.014 }); }),
  /** surf and spaghetti: one wet electric guitar with a hand on the tremolo bar */
  twang: struck('tw', 0.95, 0.85, (k, o, t, f) => { for (const [at, g] of [[0, 1], [0.13, 0.22]]) { k.tone(o, t + at, { type: 'sawtooth', f: f * 0.985, to: f, glide: 0.03, g: 0.36 * g, a: 0.002, d: 0.6, lp: 4200, lpTo: 600, q: 4, vib: 20, vibRate: 5 }); k.tone(o, t + at, { type: 'triangle', f, g: 0.36 * g, a: 0.002, d: 0.55, vib: 20, vibRate: 5 }); } k.hiss(o, t, { f: 2900, q: 2, g: 0.16, d: 0.01 }); }),
  pizz: struck('pz', 1.3, 0.2, (k, o, t, f) => { k.tone(o, t, { type: 'triangle', f, g: 0.6, a: 0.002, d: 0.14 }); k.tone(o, t, { type: 'square', f: f / 2, g: 0.2, a: 0.002, d: 0.09, lp: 1700 }); k.hiss(o, t, { f: 2400, q: 1.5, g: 0.16, d: 0.012 }); }),
  /** a cheap keyboard's square wave, for running patterns */
  chip: struck('ch', 1, 0.12, (k, o, t, f) => k.tone(o, t, { type: 'square', f, g: 0.3, d: 0.07, lp: 3200, lpTo: 900, q: 3 })),
  /** two bars of metal and a soft mallet */
  bells: struck('be', 0.85, 1.1, (k, o, t, f) => { for (const [m, a, d] of [[1, 0.4, 0.9], [2.01, 0.2, 0.6], [2.76, 0.14, 0.3], [5.4, 0.07, 0.12]]) k.tone(o, t, { f: f * m, g: a, a: 0.002, d }); }),
  /** somebody whistling with both hands in their pockets; it slides in from the note before */
  whistle: ((hit, o, t, n, v, len, from) => {
    const want = len * 0.85, hold = want > SHORT ? LONG : SHORT, r = root(n), near = r + (from > n ? 1.5 : -1.5);
    hit(`#wh${r}${from > n}${hold}`, hold + 0.2, o, t, v, (k, u, w) => {
      k.tone(u, w, { f: midi(near), to: midi(r), glide: 0.05, g: 0.21, a: 0.025, hold, d: 0.12, vib: hold > 0.25 ? 22 : 6, vibRate: 5.4 });
      k.tone(u, w, { type: 'triangle', f: midi(near + 12), to: midi(r + 12), glide: 0.05, g: 0.06, a: 0.03, hold, d: 0.1 }); k.hiss(u, w, { f: midi(r) * 1.02, q: 9, g: 0.34, a: 0.02, hold: hold * 0.6, d: 0.08 });
    }, bent(n, r), Math.max(0.05, Math.min(want, hold)));
  }) as Voice,
  /** a bamboo flute: more air than note at first, and it slides in from the note before */
  bansuri: ((hit, o, t, n, v, len, from) => {
    const want = len * 0.95, hold = want > SHORT ? LONG : SHORT, r = root(n), near = r + (from > n ? 2 : -2);
    hit(`#ba${r}${from > n}${hold}`, hold + 0.24, o, t, v * 0.62, (k, u, w) => {
      k.tone(u, w, { type: 'triangle', f: midi(near), to: midi(r), glide: 0.08, g: 0.36, a: 0.04, hold, d: 0.16, vib: hold > 0.3 ? 18 : 4, vibRate: 5 }); k.tone(u, w, { f: midi(near + 12), to: midi(r + 12), glide: 0.08, g: 0.07, a: 0.05, hold, d: 0.12 });
      k.hiss(u, w, { f: midi(r) * 2, q: 3, g: 0.2, a: 0.015, hold: hold * 0.7, d: 0.1 }); k.hiss(u, w, { f: 3400, q: 1.2, g: 0.14, a: 0.004, d: 0.05 });
    }, bent(n, r), Math.max(0.05, Math.min(want, hold)));
  }) as Voice,
  /** a tin whistle at a cricket match */
  flute: held('fl', 0.66, 1, 0.26, (k, o, t, f, hold) => { k.tone(o, t, { type: 'triangle', f, g: 0.34, a: 0.02, hold, d: 0.1, vib: 14, vibRate: 6 }); k.hiss(o, t, { f: f * 2, q: 8, g: 0.25, a: 0.01, hold: hold * 0.6, d: 0.05 }); }),
  /** street reed: nasal, breathy, leaning up into each note */
  reed: held('rd', 0.86, 0.72, 0.17, (k, o, t, f, hold) => { for (const e of [-6, 6]) k.tone(o, t, { type: 'sawtooth', f: f * 0.955, to: f, glide: 0.05, detune: e, g: 0.2, a: 0.022, hold, d: 0.09, lp: 2500, lpTo: 1700, q: 2.6, vib: hold > 0.3 ? 16 : 5, vibRate: 5.8 }); k.tone(o, t, { type: 'square', f: f * 0.955, to: f, glide: 0.05, g: 0.1, a: 0.03, hold, d: 0.08, lp: 1300 }); }),
  /** marching brass: a lip slur, a bright middle and a rasp */
  horn: held('hn', 0.82, 0.76, 0.2, (k, o, t, f, hold) => { for (const e of [-8, 8]) k.tone(o, t, { type: 'sawtooth', f: f * 0.97, to: f, glide: 0.035, detune: e, g: 0.2, a: 0.014, hold, d: 0.1, lp: 3400, lpTo: 1500, q: 1.2, vib: hold > 0.3 ? 12 : 0, vibRate: 5.5 }); k.tone(o, t, { type: 'square', f, g: 0.09, a: 0.02, hold, d: 0.08, lp: 1900 }); }),
  /** a trumpet with a plunger over its bell: wah */
  mute: held('mu', 0.86, 0.8, 0.2, (k, o, t, f, hold) => { for (const e of [-5, 6]) k.tone(o, t, { type: 'sawtooth', f: f * 0.975, to: f, glide: 0.04, detune: e, g: 0.5, a: 0.018, hold, d: 0.1, ft: 'bandpass', lp: 850, lpTo: 2100, q: 2.2, vib: hold > 0.25 ? 20 : 4, vibRate: 5.6 }); }),
  /** bellows and brass reeds */
  harmonium: held('hm', 0.74, 0.95, 0.22, (k, o, t, f, hold) => { k.tone(o, t, { type: 'square', f, g: 0.15, a: 0.035, hold, d: 0.12, lp: 1700, vib: 5, vibRate: 4.5 }); k.tone(o, t, { type: 'sawtooth', f, detune: 8, g: 0.17, a: 0.035, hold, d: 0.12, lp: 2600 }); k.tone(o, t, { type: 'sawtooth', f: f * 2, detune: -5, g: 0.06, a: 0.04, hold, d: 0.1, lp: 3200 }); }),
  /** a film studio's string section, all twelve of them in one small room */
  strings: held('st', 0.78, 1, 0.34, (k, o, t, f, hold) => { for (const [m, e] of [[1, -9], [1, 8], [2, 3]]) k.tone(o, t, { type: 'sawtooth', f: f * m, detune: e, g: m > 1 ? 0.07 : 0.19, a: 0.05, hold, d: 0.22, lp: 3000, lpTo: 2200, vib: 11, vibRate: 5.7 }); }),
  /** a seaside organ with a wobble */
  organ: held('or', 0.6, 0.9, 0.14, (k, o, t, f, hold) => { for (const [m, g] of [[1, 0.26], [2, 0.16], [3, 0.09], [4, 0.06]]) k.tone(o, t, { type: m > 1 ? 'sine' : 'triangle', f: f * m, g, a: 0.006, hold, d: 0.06, vib: 14, vibRate: 6.6 }); }),
  /** a home computer's idea of a hero */
  synth: held('sy', 0.68, 0.85, 0.2, (k, o, t, f, hold) => { k.tone(o, t, { type: 'square', f, g: 0.17, a: 0.006, hold, d: 0.12, lp: 4200, lpTo: 1800, q: 2.5, vib: hold > 0.25 ? 14 : 0, vibRate: 6 }); for (const e of [-11, 11]) k.tone(o, t, { type: 'sawtooth', f, detune: e, g: 0.13, a: 0.006, hold, d: 0.12, lp: 3600, lpTo: 1500, q: 2 }); }),
  /** two tones of a police jeep, in key */
  siren: ((hit, o, t, n, v, len, from) => { const h = len; hit(`#sr${n}:${from}:${h.toFixed(2)}`, h + 0.12, o, t, v, (k, u, w) => { for (const e of [-6, 6]) k.tone(u, w, { type: 'square', f: midi(from), to: midi(n), glide: 0.06, detune: e, g: 0.09, a: 0.02, hold: h * 0.85, d: 0.09, lp: 2300, q: 2 }); }); }) as Voice,
  /** a dog with an ear for music */
  howl: held('hw', 1, 1, 0.42, (k, o, t, _f, len, n) => { for (const [e, g] of [[-5, 0.12], [6, 0.1]]) k.tone(o, t, { type: 'sawtooth', f: midi(n - 7), to: midi(n), glide: Math.min(0.24, len * 0.4), detune: e, g, a: 0.06, hold: len * 0.55, d: len * 0.35 + 0.1, lp: 900, lpTo: 1500, q: 5, vib: 26, vibRate: 5 }); }),
} satisfies Record<string, Voice>;
export type VoiceName = keyof typeof VOICES;

/** What a chord is played on. len is the hold in seconds; a short stab gets about a sixteenth. */
type Block = (k: Kit, o: AudioNode, t: number, notes: readonly number[], hold: number) => void;
export const CHORDS = {
  /** the theme's bright stab */
  stab: (k, o, t, c, hold) => c.forEach((n, i) => { for (const e of [-5, 6]) k.tone(o, t + i * 0.004, { type: 'sawtooth', f: midi(n + (i ? 0 : 12)), detune: e, g: 0.2, a: 0.004, hold, d: 0.1 + hold * 0.6, lp: 2400, lpTo: 700, q: 1.3 }); }),
  organ: (k, o, t, c, hold) => { for (const n of c) { k.tone(o, t, { type: 'triangle', f: midi(n), g: 0.2, a: 0.005, hold, d: 0.06, vib: 12, vibRate: 6.6 }); k.tone(o, t, { f: midi(n + 12), g: 0.13, a: 0.005, hold, d: 0.05 }); k.tone(o, t, { f: midi(n + 19), g: 0.06, a: 0.003, hold: hold * 0.5, d: 0.05 }); } },
  harmonium: (k, o, t, c, hold) => { for (const n of c) { k.tone(o, t, { type: 'square', f: midi(n), g: 0.1, a: 0.03, hold, d: 0.1, lp: 1500 }); k.tone(o, t, { type: 'sawtooth', f: midi(n), detune: 7, g: 0.12, a: 0.03, hold, d: 0.1, lp: 2100 }); } },
  /** a strum, low string first */
  guitar: (k, o, t, c, hold) => [c[0] - 12, ...c].forEach((n, i) => { k.tone(o, t + i * 0.011, { type: 'sawtooth', f: midi(n), g: 0.17, a: 0.002, d: 0.12 + hold, lp: 3600, lpTo: 600, q: 1.5 }); k.tone(o, t + i * 0.011, { type: 'triangle', f: midi(n), g: 0.15, a: 0.002, d: 0.1 + hold }); }),
  strings: (k, o, t, c, hold) => { for (const n of c) for (const e of [-8, 8]) k.tone(o, t, { type: 'sawtooth', f: midi(n), detune: e, g: 0.1, a: Math.min(0.09, 0.02 + hold * 0.3), hold, d: 0.16, lp: 2200, vib: 8, vibRate: 5.4 }); },
  /** an electric piano: a soft tine and a bark */
  piano: (k, o, t, c, hold) => { for (const n of c) { k.tone(o, t, { f: midi(n), g: 0.24, a: 0.002, d: 0.25 + hold }); k.tone(o, t, { type: 'triangle', f: midi(n), g: 0.12, a: 0.002, d: 0.16 + hold * 0.5 }); k.tone(o, t, { f: midi(n + 24), g: 0.05, a: 0.001, d: 0.09 }); } },
  horns: (k, o, t, c, hold) => { for (const n of c) for (const e of [-7, 7]) k.tone(o, t, { type: 'sawtooth', f: midi(n) * 0.97, to: midi(n), glide: 0.03, detune: e, g: 0.13, a: 0.012, hold, d: 0.09, lp: 3400, lpTo: 1500, q: 1.2 }); },
  synth: (k, o, t, c, hold) => { for (const n of c) { k.tone(o, t, { type: 'square', f: midi(n), g: 0.1, a: 0.004, hold, d: 0.1 + hold * 0.4, lp: 3000, lpTo: 900, q: 3 }); k.tone(o, t, { type: 'sawtooth', f: midi(n), detune: 10, g: 0.12, a: 0.004, hold, d: 0.1 + hold * 0.4, lp: 2600, lpTo: 800, q: 2 }); } },
} satisfies Record<string, Block>;
export type ChordSound = keyof typeof CHORDS;
/** trims for a short and a held chord, so every sound sits where the stab does */
export const CHORD_TRIM: Record<ChordSound, [number, number]> = { stab: [1, 0.65], organ: [1.35, 0.6], harmonium: [1.3, 0.87], guitar: [1.65, 1.65], strings: [2, 1.25], piano: [1, 1.35], horns: [1.6, 1], synth: [1.35, 0.83] };

/** What the bass line is played on. Each has a growl that small speakers can play. pop is a jump up the octave. */
type Low = (k: Kit, o: AudioNode, t: number, f: number, d: number, pop: boolean) => void;
export const BASSES = {
  growl: (k, o, t, f, d, pop) => { k.tone(o, t, { type: 'triangle', f: f * 1.03, to: f, glide: 0.03, g: 0.72, a: 0.005, hold: d * 0.4, d }); k.tone(o, t, { type: 'sawtooth', f, g: 0.44, a: 0.003, d: d + 0.06, lp: pop ? 2400 : 1700, lpTo: 280, q: 2.5 }); },
  slap: (k, o, t, f, d, pop) => { k.tone(o, t, { type: 'triangle', f, g: 0.62, a: 0.002, hold: d * 0.3, d }); k.tone(o, t, { type: 'sawtooth', f, g: 0.46, a: 0.001, d: d + 0.04, lp: pop ? 5200 : 3000, lpTo: 320, q: 5 }); k.hiss(o, t, { f: pop ? 3400 : 1700, q: 1.4, g: pop ? 0.4 : 0.26, d: 0.014 }); },
  upright: (k, o, t, f, d) => { k.tone(o, t, { type: 'triangle', f: f * 0.98, to: f, glide: 0.04, g: 0.85, a: 0.004, hold: d * 0.2, d: d * 1.2 }); k.tone(o, t, { type: 'sawtooth', f, g: 0.26, a: 0.003, d: d * 0.8, lp: 1100, lpTo: 260, q: 1.5 }); k.hiss(o, t, { f: 900, q: 1, g: 0.2, d: 0.02 }); },
  tuba: (k, o, t, f, d) => { k.tone(o, t, { type: 'triangle', f: f * 0.94, to: f, glide: 0.04, g: 0.6, a: 0.014, hold: d * 0.7, d: 0.08 }); k.tone(o, t, { type: 'sawtooth', f: f * 0.94, to: f, glide: 0.04, g: 0.5, a: 0.018, hold: d * 0.7, d: 0.08, lp: 900, lpTo: 500, q: 2 }); },
  synth: (k, o, t, f, d) => { k.tone(o, t, { type: 'square', f, g: 0.4, a: 0.003, hold: d * 0.4, d, lp: 1900, lpTo: 180, q: 3 }); k.tone(o, t, { type: 'sawtooth', f, detune: 9, g: 0.36, a: 0.003, hold: d * 0.4, d, lp: 1500, lpTo: 200, q: 3 }); },
} satisfies Record<string, Low>;
export type BassSound = keyof typeof BASSES;
/** A bass note bends from its printed neighbour too. */
export const bassPrint = (n: number): [number, number] => { const r = root(n); return [r, bent(n, r)]; };
export const BASS_TRIM: Record<BassSound, number> = { growl: 1, slap: 1.15, upright: 1.15, tuba: 0.72, synth: 0.95 };

/** Drums, bells and hands. T moves the tuned skins into the song's key. */
type Drum = (hit: Hit, o: AudioNode, t: number, v: number, T: number) => void;
const skin = (id: string, sec: number, make: (k: Kit, o: AudioNode, t: number, m: number) => void): Drum => (hit, o, t, v, T) => hit(`#${id}${T}`, sec, o, t, v, (k, u, w) => make(k, u, w, 2 ** (T / 12)));
const wood = (id: string, sec: number, make: (k: Kit, o: AudioNode, t: number) => void): Drum => (hit, o, t, v) => hit(`#${id}`, sec, o, t, v, make);
const tin = (step: number, open: boolean) => (k: Kit, o: AudioNode, t: number, m: number) => { const f = 440 * step * m; k.tone(o, t, { f: f * 1.04, to: f, glide: 0.02, g: 0.26, a: 0.0015, d: open ? 0.16 : 0.05 }); k.tone(o, t, { f: f * 2.003, g: 0.12, a: 0.0015, d: open ? 0.1 : 0.03 }); k.hiss(o, t, { f: 2600, q: 1.2, g: 0.32, d: 0.018 }); };
const pot = (f: number) => (k: Kit, o: AudioNode, t: number) => { k.tone(o, t, { f, g: 0.4, a: 0.0015, d: 0.07 }); k.tone(o, t, { f: f * 2.76, g: 0.16, a: 0.001, d: 0.035 }); k.hiss(o, t, { f: 3800, q: 2, g: 0.2, d: 0.012 }); };
const low = (big: boolean) => (k: Kit, o: AudioNode, t: number, m: number) => {
  if (big) { k.tone(o, t, { type: 'triangle', f: 230, to: 147 * m, glide: 0.04, g: 0.34, a: 0.001, d: 0.11 }); k.hiss(o, t, { f: 1900, q: 0.9, g: 0.38, d: 0.03 }); } // the stick on a two-headed drum
  k.tone(o, t, { f: 104, to: 73.4 * m, glide: 0.08, g: 0.62, a: 0.002, d: 0.22 }); k.tone(o, t, { f: 210, to: 146 * m, glide: 0.05, g: 0.26, d: 0.1 }); k.hiss(o, t, { type: 'lowpass', f: 1100, g: 0.32, d: 0.02 });
};
export const SKINS = {
  kick: wood('kick', 0.22, (k, o, t) => { k.tone(o, t, { f: 150, to: 52, glide: 0.06, g: 0.62, a: 0.001, d: 0.18 }); k.tone(o, t, { type: 'triangle', f: 320, to: 120, glide: 0.03, g: 0.28, a: 0.001, d: 0.05 }); k.hiss(o, t, { f: 2600, q: 1, g: 0.22, d: 0.01 }); }),
  snare: wood('snare', 0.16, (k, o, t) => { k.hiss(o, t, { f: 3300, q: 0.6, g: 0.5, a: 0.001, d: 0.11 }); k.tone(o, t, { type: 'triangle', f: 330, to: 220, glide: 0.03, g: 0.3, a: 0.001, d: 0.07 }); }),
  rim: wood('rim', 0.08, (k, o, t) => { k.tone(o, t, { type: 'triangle', f: 1700, to: 1150, glide: 0.01, g: 0.5, a: 0.001, d: 0.035 }); k.hiss(o, t, { f: 2600, q: 3, g: 0.4, d: 0.014 }); }),
  clap: wood('clap', 0.15, (k, o, t) => { for (let i = 0; i < 3; i++) k.hiss(o, t + i * 0.011, { f: 1500 + i * 120, q: 1.1, g: 0.46 * (i === 2 ? 1 : 0.6), d: i === 2 ? 0.1 : 0.012 }); }),
  snap: wood('snap', 0.12, (k, o, t) => { k.hiss(o, t, { f: 2300, q: 2.6, g: 1.5, a: 0.001, d: 0.035 }); k.tone(o, t, { f: 1500, to: 900, g: 0.3, a: 0.001, d: 0.04 }); }),
  hat: wood('hatC', 0.06, (k, o, t) => k.hiss(o, t, { type: 'highpass', f: 7600, g: 1.1, d: 0.025 })),
  open: wood('hatO', 0.13, (k, o, t) => k.hiss(o, t, { type: 'highpass', f: 7600, g: 0.75, d: 0.075 })),
  ride: wood('ride', 0.4, (k, o, t) => { k.hiss(o, t, { type: 'highpass', f: 8200, g: 0.3, a: 0.001, d: 0.3 }); for (const f of [3170, 4630]) k.tone(o, t, { type: 'square', f, g: 0.045, a: 0.001, d: 0.16 }); }),
  tom: skin('tom', 0.3, (k, o, t, m) => { k.tone(o, t, { f: 210 * m, to: 110 * m, glide: 0.09, g: 0.7, a: 0.001, d: 0.26 }); k.hiss(o, t, { f: 1500, q: 1, g: 0.24, d: 0.02 }); }),
  cow: wood('cow', 0.2, (k, o, t) => { for (const f of [562, 845]) k.tone(o, t, { type: 'square', f, g: 0.34, a: 0.001, d: 0.14, ft: 'bandpass', lp: 1500, q: 1.2 }); }),
  shaker: wood('shaker', 0.08, (k, o, t) => k.hiss(o, t, { f: 5600, q: 1.4, g: 0.7, a: 0.018, d: 0.04 })),
  /** wire brushes: a tap, and the long circle under it */
  brush: wood('brush', 0.14, (k, o, t) => k.hiss(o, t, { f: 4200, q: 0.5, g: 0.6, a: 0.003, d: 0.09 })),
  sweep: wood('sweep', 0.4, (k, o, t) => k.hiss(o, t, { f: 3000, to: 5200, q: 0.8, g: 0.36, a: 0.12, d: 0.22 })),
  /** ankle bells */
  bells: wood('jingle', 0.12, (k, o, t) => { for (const f of [4300, 5170, 6890]) k.tone(o, t, { f, g: 0.16, a: 0.001, d: 0.09 }); k.hiss(o, t, { type: 'highpass', f: 6500, g: 0.3, d: 0.04 }); }),
  /** two sticks of a circle dance */
  sticks: wood('stick', 0.07, (k, o, t) => { k.tone(o, t, { type: 'triangle', f: 2350, g: 0.4, a: 0.001, d: 0.04 }); k.tone(o, t, { f: 3420, g: 0.2, a: 0.001, d: 0.025 }); }),
  /** clay pots, three sizes */
  pot0: wood('pot0', 0.1, pot(587)), pot1: wood('pot1', 0.1, pot(740)), pot2: wood('pot2', 0.1, pot(440)),
  /** the bent bass skin of a dholak, and the same drum with a stick */
  dha: skin('dha', 0.26, low(false)), dhol: skin('dhaB', 0.26, low(true)),
  /** its small head: closed, then ringing */
  tin: skin('tin', 0.08, tin(1, false)), ring: skin('ring', 0.2, tin(1, true)),
  /** a tabla: the singing edge, the dry middle, and the bass hand sliding up */
  na: skin('na', 0.3, (k, o, t, m) => { k.tone(o, t, { f: 587.3 * m, g: 0.34, a: 0.001, d: 0.24 }); k.tone(o, t, { f: 1762 * m, g: 0.12, a: 0.001, d: 0.12 }); k.hiss(o, t, { f: 3000, q: 1.6, g: 0.3, d: 0.012 }); }),
  te: skin('te', 0.08, (k, o, t, m) => { k.tone(o, t, { f: 420 * m, to: 350 * m, g: 0.38, a: 0.001, d: 0.035 }); k.hiss(o, t, { f: 1700, q: 1.3, g: 0.8, d: 0.022 }); }),
  ge: skin('ge', 0.42, (k, o, t, m) => { k.tone(o, t, { f: 82 * m, to: 124 * m, glide: 0.2, g: 0.66, a: 0.002, d: 0.36 }); k.tone(o, t, { f: 190 * m, to: 236 * m, glide: 0.16, g: 0.2, a: 0.001, d: 0.14 }); k.hiss(o, t, { type: 'lowpass', f: 900, g: 0.24, d: 0.018 }); }),
  /** the small head climbing, for fills */
  up1: skin('up1', 0.2, tin(1.0595, true)), up2: skin('up2', 0.2, tin(1.3348, true)), up3: skin('up3', 0.2, tin(1.4983, true)),
} satisfies Record<string, Drum>;
export type Skin = keyof typeof SKINS;
/** Lines of light percussion, which go to their own channel with more of the room on it. */
export const LIGHT: ReadonlySet<Skin> = new Set<Skin>(['hat', 'open', 'ride', 'shaker', 'bells', 'sticks', 'pot0', 'pot1', 'pot2', 'brush', 'sweep', 'cow']);

/**
 * A drum pattern: for each drum, sixteen steps to a bar and as many bars as you like (`|` and spaces are only for the eye).
 * `x` is full, 1 to 9 are tenths, `.` is nothing. `fill` says whose fills it takes: hands or sticks.
 */
export type Beat = { fill?: 'hand' | 'kit' } & Partial<Record<Skin, string>>;
export const BEATS = {
  none: {},
  /** the theme: a dholak and clay pots, light, then with a kit, then flat out */
  folk: { dha: 'x..7..6.9.4....4|x..7..6.9..6..4.', tin: '..5.9.4..3..9.6.|..5.9.4..3.59.64', hat: '..3...3...3...3.', pot0: '5.....6.....6...', pot1: '...8.....7.....4', pot2: '........4....59.' },
  chase: { dha: 'x..7..6.9.4....4|x..7..6.9.4..5.4', tin: '..639.46...5..64|..639.46..35..66', ring: '............x...', clap: '....8.......8...', kick: 'x.......7.......', hat: '1131113111311131', pot1: '5.8..6.47..6.594' },
  boil: { dhol: 'x..6..9.8..6..x3|x..6..9.8.36..x5', tin: '..639.46.3.5..64', ring: '............x...', clap: '....x.......x...', kick: 'x...x...x...x...', snare: '..2...2..2..2.34|..2...2..2..2.2.', hat: '1.4.1.4.1.4.1.4.', pot1: '5.8..6.47..6.594' },
  half: { dha: 'x.....6...8....4|x.....6...8..3..', tin: '..4..3.5..4.5...', ring: '........9.......', clap: '........x.......', hat: '1.3.1.3.1.3.1.3.', pot0: '5.....4.....6...', pot1: '..8.....7.....9.' },
  soft: { hat: '..2...2...2...2.', pot0: '5.....4.......4.', pot1: '........7.......' },
  /** a dholak on its own knee: the film-song groove, four bars long */
  dholak: { dha: 'x..5....x..5..6.|x..5....x..5....|x..5....x..5..6.|x..5..6.x.6.5.6.', tin: '..6...53..6...53|..6...53..6.5.53', ring: '....9.......9...', shaker: '2.4.2.4.2.4.2.4.' },
  /** sixteen beats of tabla over two bars */
  tabla: { ge: 'x.......8.......|x...............', na: '....8.8.....8.8.|....8.8.8.6.8.8.', te: '..4....35.4....3|..4....3..4.4..3', bells: '2...........2...' },
  /** wedding drums, all shoulders */
  chaal: { dhol: 'x..x..x.....x...|x..x..x.....x.6.', ring: '..7.7...7.7...7.|..7.7...7.7.6.76', clap: '....7.......7...', bells: '4.2.4.2.4.2.4.2.' },
  /** a circle dance with sticks */
  garba: { dha: 'x..7..x...7...6.', tin: '..5..5..5..5.5..', sticks: 'x..x..x..x..x.x.', clap: '............6...', bells: '..3...3...3...3.' },
  /** a small jazz kit in a hotel bar */
  brush: { fill: 'kit', brush: '5...8.4.5...8.4.|5...8.4.5...8.44', sweep: '4.......4.......', ride: '6...7.5.6...7.5.', kick: '7.........4.....', rim: '..........3.....|............4...' },
  /** a wet beach and a loud guitar */
  surf: { fill: 'kit', kick: 'x.....x.x.......', snare: '....x.......x...|....x.x.....x...', ride: '7.5.7.5.7.5.7.5.', tom: '..............5.|..........4.5.6.' },
  /** a horse in a hurry */
  gallop: { fill: 'kit', kick: 'x...8...x...8...', snare: '..34x.34..34x.34', rim: '..68..68..68..68', bells: '3...3...3...3...' },
  /** four to the floor with a dholak on top */
  disco: { fill: 'kit', kick: 'x...x...x...x...', clap: '....x.......x...', open: '..5...5...5...5.', hat: '2.12..122.12..12', tin: '......4..5....45' },
  funk: { fill: 'kit', kick: 'x..7......x..4..|x..7......x.....', snare: '....x..2.2..x...|....x..2.2..x..3', hat: '3.2.3.2.3.2.3.23', cow: '................|............4...' },
  /** a film club with bongos and a cowbell */
  cabaret: { te: '6.4..46.4.6..46.', na: '...7......7.7...|...7......7.7.7.', kick: 'x.....7.x.....7.', cow: '5...3.4...5...4.', shaker: '4.2.5.2.4.2.5.2.', rim: '....6.......6...' },
  /** one drop, lots of space */
  dub: { fill: 'kit', kick: '........x.......', rim: '........x.......|........x.....4.', open: '..3...3...3...3.', shaker: '2.1.3.1.2.1.3.1.' },
  march: { fill: 'kit', kick: 'x.......x.......', snare: '6.343.436.343.44|6.343.436.346666', clap: '....5.......5...' },
  /** a machine with a gated snare, for the night */
  neon: { fill: 'kit', kick: 'x...x...x...x...|x...x...x.6.x...', snare: '....x.......x...', hat: '3.2.3.2.3.2.3.2.', open: '..............3.', tom: '................|.............4.6' },
  /** double time */
  rush: { fill: 'kit', kick: 'x.........x.....|x..6......x.....', snare: '....x.......x...|....x..3.3..x...', hat: '3.3.3.3.3.3.3.3.', shaker: '1212121212121212', dha: 'x..5..6...x..5..' },
  /** only hands and ankle bells: for a breakdown */
  hands: { clap: '....7.......7...|....7.......7.7.', bells: '3.2.4.2.3.2.4.2.', snap: '..........4.....' },
  air: { shaker: '3.1.2.1.3.1.2.1.', bells: '4...........3...', pot2: '......3.......3.' },
  /** the late-shift specials */
  parade: { dhol: 'x..6..9.8..6..93', tin: '..5...5...5...56', kick: 'x.......x.......', snare: '6.343.436.343.44', open: '....4.......4...', clap: '....4.......4...' },
  squad: { fill: 'kit', kick: 'x.....x.x.......', snare: '4224422442244666', clap: '....x.......x...', hat: '1.2.1.2.1.2.1.2.' },
  stomp: { dhol: 'x..8....x.8.....', kick: 'x.......x.......', clap: '....x.......x.7.', pot0: '......6.......6.', pot1: '..........6.....' },
  sneak: { tin: '......3.......34', snap: '....5.......5...', kick: '7.......5.......', hat: '..2...2...2...2.', pot0: '3.....3.........', pot1: '..........4.....' },
} satisfies Record<string, Beat>;
export type BeatName = keyof typeof BEATS;
/** The end of a phrase. Eight steps close a section or a four-bar line, four steps turn a corner. The band picks one it did not just play. */
export const FILLS: Record<'hand' | 'kit', readonly Beat[]> = {
  hand: [
    { tin: '............6...', up1: '.............7..', up2: '..............9.', up3: '...............x' }, { dha: '............8..8', tin: '.............6..', ring: '..............9.' }, { te: '............6787', ring: '...............6' }, { dhol: '............x.8.', ring: '.............9.x' },
    { dha: '........x..7..8.', tin: '.........6......', ring: '..........9..9.x' }, { tin: '........6.67....', up1: '............88..', up3: '..............99', dha: '........x...x...' }, { te: '........567.567.', dhol: '........x..8x..x' }, { dhol: '........x.x..x.x', ring: '.........5..7.8.' },
  ],
  kit: [
    { snare: '............6789' }, { tom: '............9.8.', snare: '.............6.8' }, { kick: '............x...', snare: '..............99' }, { snare: '............7..9', open: '..............6.' },
    { snare: '........5.67..89', tom: '............98..' }, { tom: '........8.8.9.9.', snare: '.........4.5.6.8' }, { snare: '........9..9..9.', kick: '........x..x..x.' }, { tom: '........9..9....', snare: '............6789' },
  ],
};
