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
  lp?: number; lpTo?: number; q?: number; detune?: number; vib?: number; vibRate?: number;
}
export interface NoiseOpts { type?: BiquadFilterType; f: number; to?: number; q?: number; g: number; a?: number; d: number; hold?: number; rate?: number }

export type Make = (k: Kit, o: AudioNode, t: number) => void;

export class Kit {
  /** a rehearsal: nothing sounds, but every hit asked for gets printed */
  ghost = false;
  readonly noise: AudioBuffer;
  private baked = new Map<string, AudioBuffer | null>(); private queue: { key: string; job: () => void | Promise<void> }[] = []; private busy = false; private live: boolean;
  constructor(readonly ac: Ctx, noise?: AudioBuffer) { this.noise = noise ?? noiseBuffer(ac); this.live = !(ac instanceof OfflineAudioContext); }

  /**
   * A sound used over and over. The first time it is played from its parts; meanwhile an
   * idle moment prints it to a buffer, and from then on it costs a single node.
   */
  hit(key: string, sec: number, out: AudioNode, t: number, g: number, make: Make, rate = 1): void {
    if (this.ghost) { this.print(key, sec, make); return; }
    const b = this.baked.get(key); if (b) { this.play(out, t, b, g, rate); return; }
    const o = this.ac.createGain(); o.gain.value = g; o.connect(out); make(this, o, t);
    if (!this.live) return;
    setTimeout(() => o.disconnect(), Math.max(0, t - this.ac.currentTime + sec) * 1000 + 300);
    this.print(key, sec, make); this.first(key);
  }
  /** What is being played right now is printed before what might be played later. */
  private first(key: string): void { const i = this.queue.findIndex((q) => q.key === key); if (i > 0) this.queue.unshift(...this.queue.splice(i, 1)); }
  /** Prints a sound before anybody needs it. */
  print(key: string, sec: number, make: Make): void {
    if (!this.live || this.baked.has(key) || this.baked.size > 480) return;
    this.baked.set(key, null);
    this.later(async () => {
      const sr = this.ac.sampleRate, oc = new OfflineAudioContext(1, Math.ceil(sr * sec), sr);
      make(new Kit(oc, this.noise), oc.destination, 0);
      this.baked.set(key, await oc.startRendering().catch(() => null));
    }, key);
  }
  /** One job per idle moment; never during a busy frame. */
  later(job: () => void | Promise<void>, key = ''): void { this.queue.push({ key, job }); if (!this.busy) { this.busy = true; this.idle(); } }
  private idle(): void {
    const go = async () => { const j = this.queue.shift(); if (!j) { this.busy = false; return; } try { await j.job(); } catch { /* the sound stays unprinted */ } this.idle(); };
    const w = globalThis as { requestIdleCallback?: (f: () => void, o: { timeout: number }) => void };
    if (w.requestIdleCallback) w.requestIdleCallback(() => void go(), { timeout: 700 }); else setTimeout(() => void go(), 24);
  }
  play(out: AudioNode, t: number, b: AudioBuffer, g: number, rate = 1): void {
    const s = this.ac.createBufferSource(), v = this.ac.createGain(); s.buffer = b; s.playbackRate.value = rate; v.gain.value = g;
    s.connect(v).connect(out); s.start(t); s.onended = () => { s.disconnect(); v.disconnect(); };
  }

  /** Every envelope starts and ends at silence, so nothing clicks. */
  env(g: AudioParam, t: number, level: number, a: number, hold: number, d: number): number {
    const end = t + a + hold + d;
    g.setValueAtTime(0, t); g.linearRampToValueAtTime(level, t + a);
    if (hold > 0) g.setValueAtTime(level, t + a + hold);
    g.exponentialRampToValueAtTime(Math.max(level * 0.0015, 1e-5), end); g.linearRampToValueAtTime(0, end + 0.008);
    return end + 0.012;
  }

  tone(out: AudioNode, t: number, o: ToneOpts): void {
    if (this.ghost) return;
    const osc = this.ac.createOscillator(), g = this.ac.createGain(); osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide ?? o.d));
    if (o.detune) osc.detune.value = o.detune;
    const end = this.env(g.gain, t, o.g, o.a ?? 0.003, o.hold ?? 0, o.d);
    let vib: OscillatorNode | null = null, vg: GainNode | null = null, f: BiquadFilterNode | null = null;
    if (o.vib) { vib = this.ac.createOscillator(); vg = this.ac.createGain(); vib.frequency.value = o.vibRate ?? 6; vg.gain.value = o.vib; vib.connect(vg).connect(osc.detune); vib.start(t); vib.stop(end); }
    if (o.lp) { f = this.ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = o.q ?? 0.7; f.frequency.setValueAtTime(o.lp, t); if (o.lpTo) f.frequency.exponentialRampToValueAtTime(o.lpTo, t + o.d); osc.connect(f).connect(g); } else osc.connect(g);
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
