/** Small synthesis toolkit shared by effects and music. Works on live and offline contexts. */
export type Ctx = BaseAudioContext;

export function noiseBuffer(ac: Ctx, seconds = 2): AudioBuffer {
  const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * seconds), ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

/** A small tiled room: a handful of early taps, then a short dark tail. */
export function roomBuffer(ac: Ctx, seconds = 0.9): AudioBuffer {
  const n = Math.ceil(ac.sampleRate * seconds), b = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let lp = 0, dc = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n, x = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * Math.min(1, i / 200);
      lp += (x - lp) * (0.55 - 0.42 * t); dc += (lp - dc) * 0.01; d[i] = (lp - dc) * 0.5;
    }
    for (let k = 0; k < 7; k++) d[Math.floor(ac.sampleRate * (0.007 + k * 0.0083 + c * 0.0021 + k * k * 0.0009))] += (k % 2 ? -0.4 : 0.4) * Math.pow(0.72, k);
  }
  return b;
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

export class Kit {
  readonly noise: AudioBuffer;
  constructor(readonly ac: Ctx) { this.noise = noiseBuffer(ac); }

  /** Every envelope starts and ends at silence, so nothing clicks. */
  env(g: AudioParam, t: number, level: number, a: number, hold: number, d: number): number {
    const end = t + a + hold + d;
    g.setValueAtTime(0, t); g.linearRampToValueAtTime(level, t + a);
    if (hold > 0) g.setValueAtTime(level, t + a + hold);
    g.exponentialRampToValueAtTime(Math.max(level * 0.0015, 1e-5), end); g.linearRampToValueAtTime(0, end + 0.008);
    return end + 0.012;
  }

  tone(out: AudioNode, t: number, o: ToneOpts): void {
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
    const s = this.ac.createBufferSource(), f = this.ac.createBiquadFilter(), g = this.ac.createGain();
    s.buffer = this.noise; s.loop = true; s.playbackRate.value = o.rate ?? 1; f.type = o.type ?? 'bandpass'; f.Q.value = o.q ?? 1;
    f.frequency.setValueAtTime(o.f, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + (o.a ?? 0.002) + (o.hold ?? 0) + o.d);
    const end = this.env(g.gain, t, o.g, o.a ?? 0.002, o.hold ?? 0, o.d);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 1.5); s.stop(end);
    s.onended = () => { s.disconnect(); f.disconnect(); g.disconnect(); };
  }
}

export const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
