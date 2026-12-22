import type { Kit } from './kit';

/** Sounds of the depot before a shift: the truck ticking over, its horn and the lights that send it off. */
const LOOP = 8, TAIL = 0.5, RATE = 24000;

/** A slow diesel with a lane somewhere behind it, printed once to a seamless loop so that it costs one node to play. */
async function idleBuffer(kit: Kit): Promise<AudioBuffer> {
  const oc = new OfflineAudioContext(1, RATE * (LOOP + TAIL), RATE), noise = oc.createBufferSource(); noise.buffer = kit.noise; noise.loop = true; noise.start();
  const gain = (v: number) => { const g = oc.createGain(); g.gain.value = v; return g; };
  const filter = (type: BiquadFilterType, f: number, q: number) => { const b = oc.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const osc = (type: OscillatorType, f: number) => { const o = oc.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
  // Every pitch is a whole number of turns per loop, so the join is silent.
  const block = gain(0.5), low = filter('lowpass', 330, 1.2); osc('sawtooth', 44).connect(low); osc('triangle', 88.125).connect(low); low.connect(block).connect(oc.destination);
  const knock = gain(0), clatter = filter('bandpass', 950, 1.3); noise.connect(clatter).connect(knock).connect(oc.destination);
  const beat = 1 / 11; for (let t = 0, i = 0; t < LOOP + TAIL; t += beat, i++) { // four cylinders, one of them lazy
    const v = [1, 0.7, 0.9, 0.5][i % 4]; knock.gain.setValueAtTime(0.42 * v, t); knock.gain.setTargetAtTime(0.03, t + 0.004, 0.016); block.gain.setValueAtTime(0.36 + 0.2 * v, t); block.gain.setTargetAtTime(0.3, t + 0.006, 0.03);
  }
  const road = gain(0.12), far = filter('lowpass', 420, 0.5); noise.connect(far).connect(road).connect(oc.destination);
  for (const [t, g] of [[1.2, 0.34], [2.6, 0.12], [4.6, 0.26], [6.2, 0.12]]) road.gain.setTargetAtTime(g, t, 0.5); // two cars go by
  const b = await oc.startRendering(), d = b.getChannelData(0), n = RATE * LOOP, x = RATE * TAIL, out = kit.ac.createBuffer(1, n, RATE), o = out.getChannelData(0);
  o.set(d.subarray(0, n)); for (let i = 0; i < x; i++) { const u = i / x; o[i] = d[i] * u + d[n + i] * (1 - u); }
  return out;
}

export class MenuSound {
  private buf: Promise<AudioBuffer> | null = null; private on = false; private src: AudioBufferSourceNode | null = null; private g: GainNode | null = null;
  constructor(private kit: Kit, private out: AudioNode) {}

  /** The engine fades in under the title tune, and the nodes are let go once it has faded out. */
  idle(on: boolean): void {
    if (on === this.on) return; this.on = on; const ac = this.kit.ac;
    if (!on) { const { src, g } = this; this.src = this.g = null; if (src && g) { g.gain.cancelScheduledValues(ac.currentTime); g.gain.setTargetAtTime(0, ac.currentTime, 0.14); src.stop(ac.currentTime + 1); src.onended = () => { src.disconnect(); g.disconnect(); }; } return; }
    this.buf ??= idleBuffer(this.kit);
    void this.buf.then((b) => {
      if (!this.on || this.src) return; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; g.gain.setTargetAtTime(0.16, ac.currentTime, 0.5);
      s.connect(g).connect(this.out); s.start(); this.src = s; this.g = g;
    }).catch(() => { this.buf = null; });
  }
  /** Two friendly notes on air horns: peep, paaarp. */
  honk(o: AudioNode, t: number): void {
    const k = this.kit; for (const [at, hold, notes] of [[0, 0.09, [311, 392]], [0.2, 0.34, [392, 494]]] as [number, number, number[]][]) {
      for (const f of notes) { k.tone(o, t + at, { type: 'sawtooth', f: f * 0.97, to: f, glide: 0.04, g: 0.17, a: 0.018, hold, d: 0.1, lp: 2300, q: 1.2 }); k.tone(o, t + at, { type: 'square', f: f / 2, g: 0.07, a: 0.018, hold, d: 0.1, lp: 1300 }); }
      k.hiss(o, t + at, { f: 2600, q: 0.8, g: 0.05, a: 0.01, hold, d: 0.08 });
    }
  }
  /** One lamp of the signal: a soft relay click and a wooden note that climbs as n runs down to 1. */
  tick(o: AudioNode, t: number, n: number): void {
    const f = n <= 1 ? 784 : n === 2 ? 659 : 587; this.kit.tone(o, t, { type: 'triangle', f, g: 0.2, a: 0.002, hold: 0.02, d: 0.12 }); this.kit.hiss(o, t, { f: 2400, q: 2, g: 0.12, a: 0.001, d: 0.02 });
  }
  /** Green: a bright chord, the gearbox objects, and the truck pulls away. */
  go(o: AudioNode, t: number): void {
    const k = this.kit; for (const f of [587, 880, 1175]) k.tone(o, t, { type: 'triangle', f, g: 0.13, a: 0.002, hold: 0.06, d: 0.3 });
    for (let i = 0; i < 6; i++) k.hiss(o, t + 0.1 + i * 0.024, { f: 1100 + i * 160, q: 3.5, g: 0.3, a: 0.001, d: 0.02 }); k.tone(o, t + 0.25, { f: 150, to: 60, glide: 0.06, g: 0.45, a: 0.001, d: 0.12 });
    k.tone(o, t + 0.27, { type: 'sawtooth', f: 48, to: 118, glide: 0.75, g: 0.34, a: 0.05, hold: 0.45, d: 0.45, lp: 420, lpTo: 1100, vib: 60, vibRate: 13 }); k.hiss(o, t + 0.27, { f: 420, to: 1300, q: 0.9, g: 0.26, a: 0.08, hold: 0.3, d: 0.5 });
  }
}
