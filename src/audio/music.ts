import { BARS, CALL, REPLY, REPLY_LEN, VOICING, bassAt, chordAt, droneAt, under } from './score';
import { Kit, midi, roomBuffer, saturator, type Ctx } from './kit';

/**
 * The street band: hand drums, a walking bass, offbeat organ, a plucked lead and
 * a reed that answers it. Sixteen-step bars at 123 bpm with swing; the notes are
 * in score.ts. Everything is scheduled ahead on the audio clock. Layers join on
 * bar lines as heat climbs: a second voice under the hook, then a big wedding
 * drum. Nightfall drops the band into half time over a drone. A run that ends
 * stops the tape; the next one starts on a clean downbeat.
 */
export type Mood = 'title' | 'run' | 'mellow';
const BPM = 123, STEP = 60 / BPM / 4, SWING = 0.17, AHEAD = 0.18;
const DHA = [1, 0, 0, 0.7, 0, 0, 0.55, 0, 0.9, 0, 0.35, 0, 0, 0, 0, 0.4], DHA_HALF = [1, 0, 0, 0, 0, 0, 0.6, 0, 0, 0, 0.8, 0, 0, 0, 0, 0.35]; // low skin, with the bass
const TIN = [0, 0, 0.55, 0.3, 0.9, 0, 0.35, 0.6, 0, 0.3, 0, 0.5, 0.95, 0, 0.6, 0.35], TIN_HALF = [0, 0, 0.4, 0, 0, 0.3, 0, 0.45, 0.9, 0, 0, 0.35, 0, 0.5, 0, 0]; // high skin
const CHAAL = [1, 0, 0, 0.55, 0, 0, 0.9, 0, 0.75, 0, 0, 0.55, 0, 0, 0.95, 0.3]; // the big drum's gallop, once the city is boiling
const POT = [0.5, 0, 0.8, 0, 0, 0.6, 0, 0.4, 0.7, 0, 0, 0.6, 0, 0.5, 0.9, 0.4];

type Layer = 'drums' | 'bass' | 'perc' | 'chords' | 'lead' | 'reed' | 'fire' | 'drone';
const LEVEL: Record<Layer, number> = { drums: 0.6, bass: 0.44, perc: 0.62, chords: 0.5, lead: 0.92, reed: 0.62, fire: 0.36, drone: 0.3 };

const WET: Record<Layer, number> = { drums: 0.12, bass: 0, perc: 0.3, chords: 0.35, lead: 0.42, reed: 0.5, fire: 0.3, drone: 0.4 };

const TUNE = [1, 1.0595, 1.3348, 1.4142], POTS = [587, 740, 440];
const LAYERS = Object.keys(LEVEL) as Layer[], ARP = [0, 1, 2, 1];

export class Music {
  readonly out: GainNode;
  /** 0..5 */
  heat = 1; mood: Mood = 'title';
  /** 0 evening .. 1 night */
  night = 0;
  private half = false; private muffled = false; private squeezed = 0; private duskBar = -1;
  private lp: BiquadFilterNode; private mix: GainNode; private tape: DelayNode; private vent: GainNode; private bus = {} as Record<Layer, GainNode>; private send: GainNode; private kit: Kit;
  private next = 0; private step = 0; private playing = false; private fresh = true; private on = {} as Record<Layer, number>;

  constructor(private ac: Ctx, dest: AudioNode, kit?: Kit) {
    this.kit = kit ?? new Kit(ac);
    this.out = ac.createGain(); this.lp = ac.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 18000; this.lp.Q.value = 0.5;
    this.tape = ac.createDelay(0.5); this.tape.delayTime.value = 0; this.vent = ac.createGain();
    const mix = this.mix = ac.createGain(), sat = saturator(ac, 1.4), room = ac.createConvolver(), wet = ac.createGain(), hp = ac.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 32; room.buffer = roomBuffer(ac); wet.gain.value = 0.55; mix.gain.value = 0.62;
    this.send = ac.createGain(); this.send.connect(room).connect(wet).connect(mix);
    // Printed bright: less boom under the engine, more air above it.
    const low = ac.createBiquadFilter(), air = ac.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 130; low.gain.value = -3.5; air.type = 'highshelf'; air.frequency.value = 2200; air.gain.value = 5;
    mix.connect(low).connect(air).connect(sat).connect(hp).connect(this.tape).connect(this.vent).connect(this.lp).connect(this.out).connect(dest);
    this.seat();
  }

  /** Fresh channels for the whole band. Notes already on the clock stay with the old ones, which close. */
  private seat(): void {
    const { ac } = this, t = ac.currentTime, old = Object.values(this.bus);
    for (const g of old) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.004); }
    if (old.length) setTimeout(() => { for (const g of old) g.disconnect(); }, 400);
    for (const k of LAYERS) {
      const g = ac.createGain(), s = ac.createGain(); g.gain.value = 0; s.gain.value = WET[k]; g.connect(this.mix); g.connect(s).connect(this.send); this.bus[k] = g; this.on[k] = 0;
    }
    this.fresh = true;
  }

  start(at = this.ac.currentTime + 0.06): void { this.playing = true; this.next = at; this.step = 0; }
  get stopped(): boolean { return !this.playing; }
  /** From the top of the hook, at once: nothing of the last run hangs over. */
  rewind(): void {
    const t = this.ac.currentTime, d = this.tape.delayTime, v = this.vent.gain;
    this.seat(); d.cancelScheduledValues(t); v.cancelScheduledValues(t); v.setTargetAtTime(0, t, 0.003);
    d.setValueAtTime(0, t + 0.02); v.setTargetAtTime(1, t + 0.025, 0.002);
    this.half = false; this.duskBar = -1; this.start(t + 0.04);
  }
  /** The run is over: someone leans on the tape. Pitch and level sag to nothing, then silence until rewind. */
  drop(): void {
    if (!this.playing) return;
    const t = this.ac.currentTime, d = this.tape.delayTime, v = this.vent.gain, T = 0.9;
    this.pump(t + T * 0.55); this.playing = false; // enough tune left on the reel to hear it slow
    d.cancelScheduledValues(t); d.setValueAtTime(0, t);
    for (let i = 1; i <= 12; i++) d.linearRampToValueAtTime((T / 2) * (i / 12) ** 2, t + (T * i) / 12); // a delay growing at rate r plays at speed 1 - r
    v.cancelScheduledValues(t); v.setValueAtTime(1, t); v.setValueAtTime(1, t + T * 0.45); v.linearRampToValueAtTime(0, t + T * 0.97);
  }
  muffle(on: boolean): void { this.muffled = on; this.squeezed = 0; this.lp.frequency.setTargetAtTime(on ? 620 : 18000, this.ac.currentTime, on ? 0.09 : 0.2); }
  /** 0..1: the walls close in as the cop's ring fills. */
  squeeze(v: number): void {
    if (this.muffled || Math.abs(v - this.squeezed) < 0.04 && (v > 0 || this.squeezed === 0)) return;
    this.squeezed = v; this.lp.frequency.setTargetAtTime(18000 * Math.pow(0.055, v), this.ac.currentTime, 0.1);
  }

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
    if (m === 'title') return { drums: 0.45, bass: 0.85, perc: 0.7, chords: 0.9, lead: 0.85, reed: 0.8, fire: 0, drone: 0.8 }[l];
    if (m === 'mellow') return { drums: 0, bass: 0.7, perc: 0.4, chords: 1, lead: 0.6, reed: 0.35, fire: 0, drone: 1 }[l];
    switch (l) {
      case 'drums': return 1;
      case 'bass': return 1;
      case 'lead': return h >= 3 ? 1 : 0.8;
      case 'reed': return h >= 3 ? 1 : 0.55;
      case 'perc': return h >= 2 ? 1 : 0.35;
      case 'chords': return h >= 2 ? 1 : 0;
      case 'drone': return this.night > 0.5 ? 1 : 0;
      default: return h >= 5 ? 1.25 : h >= 4 ? 0.85 : 0;
    }
  }

  private play(n: number, base: number): void {
    const s = n % 16, abs = Math.floor(n / 16), bar = abs % BARS, k = this.kit, B = this.bus, run = this.mood === 'run', heat = this.heat;
    if (s === 0) for (const l of LAYERS) {
      const w = this.want(l); if (w === this.on[l]) continue;
      this.on[l] = w; if (this.fresh) B[l].gain.setValueAtTime(w * LEVEL[l], base); else B[l].gain.setTargetAtTime(w * LEVEL[l], base, 0.05);
    }
    this.fresh = false;
    if (s === 0 && bar % 4 === 0) {
      // Night: once round in half time, then half time only frames the hotter sections.
      if (!run || this.night < 0.5) this.duskBar = -1; else if (this.duskBar < 0) this.duskBar = abs;
      this.half = this.duskBar >= 0 && (abs - this.duskBar < BARS || heat < 4 || bar === 0 || bar === 8);
    }
    const half = this.half || !run, end = bar % 4 === 3, stop = bar === 15 && !half, fill = end && s >= 12 && run, hot = run && heat >= 3;
    const t = base + (s % 2 ? STEP * SWING : 0) + Math.random() * 0.003, v = 0.88 + Math.random() * 0.2, chord = VOICING[chordAt(bar, s)];

    if (this.on.drums) {
      const lo = (stop ? (s === 0 || s === 3 || s === 6 || s === 8 ? 1 : 0) : half ? DHA_HALF[s] : heat >= 4 && run ? CHAAL[s] : DHA[s]) * v; if (lo) this.dha(t, lo, heat >= 4 && run);
      const hi = (fill ? 0.6 + 0.13 * (s - 12) : stop ? 0 : half ? TIN_HALF[s] : TIN[s]) * v; if (hi) this.tin(t, hi, s % 8 === 4 || fill, fill ? s - 12 : 0);
      if (fill && hot) this.tin(t + STEP / 2, hi * 0.6, false, s - 12);
      if (run && !stop && (half ? s === 8 : s === 4 || s === 12)) this.clap(t, v * (half ? 1 : 0.8));
      if (hot && !stop && (half ? s === 0 || s === 10 : s % 4 === 0)) k.tone(B.drums, t, { f: 128, to: 52, glide: 0.06, g: 0.62 * v, d: 0.17 });
      if (run && s === 0 && (bar === 0 || bar === 8)) k.hiss(B.drums, t, { type: 'highpass', f: 4200, to: 6500, g: 0.32, a: 0.002, d: 0.9 }); // crash into a new section
    }
    if (this.on.perc && !stop) {
      const p = half && s % 2 ? 0 : POT[s] * v; if (p) this.pot(t, p, s % 3);
      const hat = half ? (s % 4 === 2 ? 0.26 : s % 2 ? 0 : 0.1) : s % 4 === 2 ? 0.34 : 0.14;
      if (hat) k.hiss(B.perc, t, { type: 'highpass', f: 7600, g: hat * v, d: s % 4 === 2 ? 0.07 : 0.025 });
    }
    const bn = this.on.bass ? bassAt(bar, s, half) : 0;
    if (bn) {
      const f = midi(bn), pop = s === 6 || s === 12, d = half && s === 0 ? 0.55 : pop ? 0.11 : s === 0 || s === 8 ? 0.26 : 0.17, g = (s === 0 ? 1 : pop ? 0.72 : s === 15 ? 0.55 : 0.85) * v;
      k.tone(B.bass, t, { type: 'triangle', f: f * 1.03, to: f, glide: 0.03, g: 0.72 * g, a: 0.005, hold: d * 0.4, d });
      k.tone(B.bass, t, { type: 'sawtooth', f, g: 0.4 * g, a: 0.003, d: d + 0.06, lp: pop ? 2200 : 1500, lpTo: 260, q: 2.5 }); // the growl that small speakers can play
    }
    if (this.on.chords && !stop && s % 4 === 2 && (!half || s === 2 || s === 10 || heat >= 4)) {
      const long = half && s % 8 === 2;
      for (let i = 0; i < 3; i++) for (let e = -5; e < 7; e += 11) k.tone(B.chords, t + i * 0.004, { type: 'sawtooth', f: midi(chord[i] + (i === 0 ? 12 : 0)), detune: e, g: 0.2 * v * (s === 6 ? 1.1 : 0.85), a: 0.004, hold: long ? 0.16 : 0.02, d: long ? 0.4 : 0.1, lp: 2400, lpTo: 700, q: 1.3 });
    }
    // Every second time round the pluck sits out the first four bars, so the hook is missed and then returns.
    const rest = run && heat < 4 && Math.floor(abs / BARS) % 2 === 1 && bar < 4, soft = this.mood === 'mellow', call = this.on.lead && !rest ? CALL[bar][s] : 0;
    if (call) {
      const g = v * (s % 4 === 0 ? 1 : 0.84);
      this.pluck(t, call - (soft ? 12 : 0), g, soft || (half && run && heat < 4));
      if (hot && (heat >= 4 || bar % 4 < 2)) this.pluck(t + 0.006, under(call, chordAt(bar, s)), g * 0.5, false); // the hook gains a second voice
      if (hot && !half) this.pluck(t + STEP * 3, call, g * 0.16, true); // dotted echo
    }
    const rep = this.on.reed ? REPLY[bar][s] : 0; if (rep) this.reed(t, rep, v, REPLY_LEN[bar][s] * STEP);
    const dr = this.on.drone ? droneAt(bar, s) : 0;
    if (dr) for (let e = -3; e < 4; e += 6) k.tone(B.drone, t, { type: 'sawtooth', f: midi(dr), detune: e, g: 0.3 * v, a: 0.012, d: 1.5, lp: 500, lpTo: 2100, q: 5 }); // the buzz opens as the string dies
    if (this.on.fire) {
      if (!stop) k.tone(B.fire, t, { type: 'square', f: midi(chord[ARP[s % 4]] + 12), g: 0.3 * v * (s % 4 === 0 ? 1 : 0.6), d: 0.07, lp: 3200, lpTo: 900, q: 3 });
      if (heat >= 5 && s === 0 && bar % 4 === 0) for (let e = -9; e < 10; e += 18) k.tone(B.fire, t, { type: 'sawtooth', f: midi(74), to: midi(75), glide: 0.3, detune: e, g: 0.42, a: 0.02, hold: 0.2, d: 0.35, lp: 2400, q: 1 });
    }
  }

  private dha(t: number, v: number, big = false): void {
    const o = this.bus.drums, k = this.kit;
    if (big) { k.tone(o, t, { type: 'triangle', f: 230, to: 147, glide: 0.04, g: 0.3 * v, a: 0.001, d: 0.11 }); k.hiss(o, t, { f: 1900, q: 0.9, g: 0.34 * v, d: 0.03 }); } // the stick on a two-headed drum
    k.tone(o, t, { f: 104, to: 73.4, glide: 0.08, g: 0.62 * v, a: 0.002, d: 0.22 }); // the bent bass skin
    k.tone(o, t, { f: 168, to: 120, glide: 0.05, g: 0.2 * v, d: 0.08 });
    k.hiss(o, t, { type: 'lowpass', f: 900, g: 0.3 * v, d: 0.02 });
  }
  private tin(t: number, v: number, open: boolean, up = 0): void { // tuned to the key note; fills climb
    const o = this.bus.drums, k = this.kit, f = 440 * TUNE[up];
    k.tone(o, t, { f: f * 1.04, to: f, glide: 0.02, g: 0.26 * v, a: 0.0015, d: open ? 0.16 : 0.05 });
    k.tone(o, t, { f: f * 2.003, g: 0.12 * v, a: 0.0015, d: open ? 0.1 : 0.03 });
    k.hiss(o, t, { f: 2600, q: 1.2, g: 0.32 * v, d: 0.018 });
  }
  private pot(t: number, v: number, i: number): void {
    const f = POTS[i], o = this.bus.perc, k = this.kit;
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
  /** Street reed: nasal, breathy, leaning up into each note and wavering once it holds. */
  private reed(t: number, n: number, v: number, len: number): void {
    const o = this.bus.reed, k = this.kit, f = midi(n), hold = Math.max(0.03, len * 0.72 - 0.06), low = n < 68 ? 1.25 : 1;
    for (let e = -6; e < 7; e += 12) k.tone(o, t, { type: 'sawtooth', f: f * 0.955, to: f, glide: 0.05, detune: e, g: 0.2 * v * low, a: 0.022, hold, d: 0.09, lp: 2500, lpTo: 1700, q: 2.6, vib: hold > 0.3 ? 16 : 5, vibRate: 5.8 });
    k.tone(o, t, { type: 'square', f: f * 0.955, to: f, glide: 0.05, g: 0.1 * v * low, a: 0.03, hold, d: 0.08, lp: 1300 });
  }
}
