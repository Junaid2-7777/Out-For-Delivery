import { CALL, CALL_LEN, PART, REPLY, REPLY_LEN, SONGS, VOICING, bassAt, chordAt, droneAt, under, type SongId } from './score';
import { Kit, midi, roomSamples, saturator, type Ctx } from './kit';

/**
 * The street band. The soundtrack is a set of sections (score.ts), each with its own
 * speed, drums and lead: a whistler on the title, a pluck when it is calm, the full
 * band in a chase, brass and a gallop at heat five, a drone and half time at night,
 * and one tune for each late-shift special. A section only gives way on a bar line,
 * after half a bar of fill, and the next one lands on a crash. Each part of the city
 * adds its own instrument on top. Everything is scheduled ahead on the audio clock,
 * a couple of steps per frame, and repeated notes are played from printed buffers.
 */
export type Mood = 'title' | 'run' | 'mellow';
export type Special = '' | 'convoy' | 'squad' | 'dogs' | 'fleet';
const AHEAD = 0.22;
const B = (x: string) => x.split('').map((c) => (c === '.' ? 0 : c === 'x' ? 1 : +c / 10)); // sixteen steps, loudness in tenths
interface Beat { lo: number[]; hi: number[]; clap: number[]; kick: number[]; snare: number[]; hat: number[]; pot: number[] }
const NO = B('................');
const beat = (b: Partial<Record<keyof Beat, string>>): Beat => { const q = (k: keyof Beat) => (b[k] ? B(b[k]) : NO); return { lo: q('lo'), hi: q('hi'), clap: q('clap'), kick: q('kick'), snare: q('snare'), hat: q('hat'), pot: q('pot') }; };
const HALF = beat({ lo: 'x.....6...8....4', hi: '..4..3.59..4.5..', clap: '........x.......', hat: '1.3.1.3.1.3.1.3.', pot: '5.8...4.7...6.9.' });
const BEATS: Record<SongId, Beat> = {
  title: HALF, night: { ...HALF, kick: B('x.........7.....') },
  mellow: beat({ hat: '..2...2...2...2.', pot: '5.....4.7.....4.' }),
  calm: beat({ lo: 'x..7..6.9.4....4', hi: '..5.9.4..3..9.6.', hat: '..3...3...3...3.', pot: '5.8..6.47..6.594' }),
  chase: beat({ lo: 'x..7..6.9.4....4', hi: '..639.460..5x.64', clap: '....8.......8...', kick: 'x.......7.......', hat: '1131113111311131', pot: '5.8..6.47..6.594' }),
  boil: beat({ lo: 'x..6..9.8..6..x3', hi: '..639.46.3.5x.64', clap: '....x.......x...', kick: 'x...x...x...x...', snare: '..2...2..2..2.34', hat: '1.4.1.4.1.4.1.4.', pot: '5.8..6.47..6.594' }),
  convoy: beat({ lo: 'x..6..9.8..6..93', hi: '..5...5...5...56', kick: 'x.......x.......', snare: '6.343.436.343.44', hat: '....4.......4...', clap: '....4.......4...' }),
  squad: beat({ kick: 'x.....x.x.......', snare: '4224422442244666', clap: '....x.......x...', hat: '1.2.1.2.1.2.1.2.' }),
  dogs: beat({ lo: 'x..8....x.8.....', kick: 'x.......x.......', clap: '....x.......x.7.', pot: '......6...6...6.' }),
  fleet: beat({ hi: '......3.......34', clap: '....5.......5...', kick: '7.......5.......', hat: '..2...2...2...2.', pot: '3.....3...4.....' }),
};

type Layer = 'drums' | 'bass' | 'perc' | 'chords' | 'lead' | 'reed' | 'fire' | 'drone' | 'colour' | 'brass';
const LEVEL: Record<Layer, number> = { drums: 0.6, bass: 0.44, perc: 0.62, chords: 0.5, lead: 0.92, reed: 0.62, fire: 0.36, drone: 0.3, colour: 0.5, brass: 0.5 };
const WET: Record<Layer, number> = { drums: 0.12, bass: 0, perc: 0.3, chords: 0.35, lead: 0.42, reed: 0.5, fire: 0.3, drone: 0.4, colour: 0.6, brass: 0.4 };
/** who plays, and how loud, in each section */
const BAND: Record<SongId, Partial<Record<Layer, number>>> = {
  title: { drums: 0.45, bass: 0.85, perc: 0.6, chords: 0.8, lead: 1, reed: 0.8, drone: 0.7 },
  mellow: { bass: 0.7, perc: 0.4, chords: 1, lead: 0.6, reed: 0.35, drone: 1 },
  calm: { drums: 0.72, bass: 0.85, perc: 0.5, chords: 0.55, lead: 1.1, reed: 0.55, colour: 1 },
  chase: { drums: 1, bass: 1, perc: 0.9, chords: 1, lead: 1, reed: 1, colour: 0.8, brass: 0.6 },
  boil: { drums: 1, bass: 1.05, perc: 0.8, chords: 0.9, lead: 1, reed: 1, fire: 1, colour: 0.4, brass: 1 },
  night: { drums: 0.85, bass: 1, perc: 0.8, chords: 0.8, lead: 0.9, reed: 1, drone: 1, colour: 1 },
  convoy: { drums: 1.05, bass: 0.9, perc: 0.7, chords: 0.6, reed: 1, brass: 1.2 },
  squad: { drums: 1, bass: 1.1, perc: 0.7, lead: 0.9, brass: 1, fire: 0.6 },
  dogs: { drums: 1.1, bass: 1.1, perc: 0.9, chords: 0.6, lead: 0.95, reed: 0.95 },
  fleet: { drums: 0.8, bass: 1, perc: 0.9, lead: 1.35, reed: 0.9, chords: 0.9 },
};

const TUNE = [1, 1.0595, 1.3348, 1.4142], POTS = [587, 740, 440];
const LAYERS = Object.keys(LEVEL) as Layer[], ARP = [0, 1, 2, 1];

export class Music {
  readonly out: GainNode;
  /** 0..5 */
  heat = 1; mood: Mood = 'title'; special: Special = '';
  /** 0 evening .. 1 night */
  night = 0;
  /** which part of the city, for the extra instrument */
  zone = '';
  /** the section now playing, and the bar of the table it is on */
  song: SongId = 'title'; bar = 0;
  private pos = 0; private held = 0; private turn = false; private crash = true; private place = '';
  private muffled = false; private squeezed = 0;
  private lp: BiquadFilterNode; private mix: GainNode; private tape: DelayNode; private vent: GainNode; private bus = {} as Record<Layer, GainNode>; private send: GainNode; private room: ConvolverNode; private kit: Kit;
  private next = 0; private step = 0; private playing = false; private fresh = true; private on = {} as Record<Layer, number>;
  private get dur(): number { return 60 / SONGS[this.song].bpm / 4; }

  constructor(private ac: Ctx, dest: AudioNode, kit?: Kit) {
    this.kit = kit ?? new Kit(ac);
    this.out = ac.createGain(); this.lp = ac.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 18000; this.lp.Q.value = 0.5;
    this.tape = ac.createDelay(0.5); this.tape.delayTime.value = 0; this.vent = ac.createGain();
    const mix = this.mix = ac.createGain(), sat = saturator(ac, 1.4), room = this.room = ac.createConvolver(), wet = ac.createGain(), hp = ac.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 32; wet.gain.value = 0.55; mix.gain.value = 0.62;
    this.send = ac.createGain(); this.send.connect(room).connect(wet).connect(mix);
    // Printed bright: less boom under the engine, more air above it.
    const low = ac.createBiquadFilter(), air = ac.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 130; low.gain.value = -3.5; air.type = 'highshelf'; air.frequency.value = 2200; air.gain.value = 5;
    mix.connect(low).connect(air).connect(sat).connect(hp).connect(this.tape).connect(this.vent).connect(this.lp).connect(this.out).connect(dest);
    this.seat();
  }

  /** The walls arrive a moment after the band, worked out on another thread. */
  walls(ch = roomSamples(this.ac.sampleRate)): void { const b = this.ac.createBuffer(2, ch[0].length, this.ac.sampleRate); ch.forEach((d, i) => b.copyToChannel(d, i)); this.room.buffer = b; }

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

  start(at = this.ac.currentTime + 0.06): void { this.playing = true; this.next = at; this.step = this.pos = this.held = 0; this.turn = false; this.crash = true; this.song = this.wanted(); this.place = this.zone; }
  get stopped(): boolean { return !this.playing; }
  /** From the top of the hook, at once: nothing of the last run hangs over. */
  rewind(): void {
    const t = this.ac.currentTime, d = this.tape.delayTime, v = this.vent.gain;
    this.seat(); d.cancelScheduledValues(t); v.cancelScheduledValues(t); v.setTargetAtTime(0, t, 0.003);
    d.setValueAtTime(0, t + 0.02); v.setTargetAtTime(1, t + 0.025, 0.002);
    this.start(t + 0.04);
  }
  /** The run is over: someone leans on the tape. Pitch and level sag to nothing, then silence until rewind. */
  drop(): void {
    if (!this.playing) return;
    const t = this.ac.currentTime, d = this.tape.delayTime, v = this.vent.gain, T = 0.9;
    this.pump(t + T * 0.55, 99); this.playing = false; // enough tune left on the reel to hear it slow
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

  /** Schedules what is due before now + look-ahead, a few steps at most unless it is about to be late. */
  pump(until = this.ac.currentTime + AHEAD, most = 2): void {
    if (!this.playing) return;
    // After a hidden tab or a stall, skip ahead rather than play the backlog at once.
    const now = this.ac.currentTime;
    if (this.next < now - 0.05) while (this.next < now + 0.03) { this.next += this.dur; this.walk(); }
    while (this.next < until && (most-- > 0 || this.next < now + 0.07)) { this.play(this.next); this.next += this.dur; this.walk(); }
  }

  /** Runs through the main sections in silence, four bars per idle moment, so their notes are printed before they are needed. */
  rehearse(): void {
    for (const [song, heat] of [['calm', 1], ['chase', 4], ['boil', 5], ['night', 1]] as const) for (let at = 0; at < SONGS[song].form.length; at += 4) this.kit.later(() => {
      const { heat: h, mood, step, pos, bar, crash, fresh, turn, on } = this, was = this.song; this.kit.ghost = true; this.on = { ...on }; this.mood = 'run'; this.heat = heat; this.song = song; this.turn = false;
      try { for (this.pos = at; this.pos < at + 4; this.pos++) for (this.step = 0; this.step < 16; this.step++) this.play(0); } finally { this.kit.ghost = false; Object.assign(this, { heat: h, mood, step, pos, bar, crash, fresh, turn, on, song: was }); }
    });
  }

  private wanted(): SongId {
    if (this.mood !== 'run') return this.mood;
    if (this.special) return this.special;
    return this.heat >= 5 ? 'boil' : this.night > 0.5 && this.heat < 4 ? 'night' : this.heat >= 2 ? 'chase' : 'calm';
  }
  /** One step on. On the half bar decide whether to leave; on the bar line, leave. */
  private walk(): void {
    this.step++;
    const w = this.wanted(), hurry = w === 'boil' || w === this.special || this.song === 'title' || this.song === 'mellow' || this.mood !== 'run';
    if (this.step === 8) this.turn = w !== this.song && (hurry || this.held >= 3 && this.pos % 2 === 1);
    if (this.step < 16) return;
    this.step = 0; this.pos++; this.held++; this.place = this.zone;
    if (this.turn) { this.turn = false; if (w !== this.song) { this.song = w; this.pos = this.held = 0; this.crash = true; } }
    this.pos %= SONGS[this.song].form.length;
  }

  private play(base: number): void {
    const s = this.step, id = this.song, song = SONGS[id], form = song.form, bar = this.bar = form[this.pos], STEP = this.dur, k = this.kit, O = this.bus, run = this.mood === 'run', hot = run && this.heat >= 3, turn = this.turn;
    if (s === 0) for (const l of LAYERS) {
      let w = BAND[id][l] ?? 0; if (l === 'drone' && id === 'chase' && this.night > 0.5) w = 0.8; if (l === 'fire' && id === 'chase' && this.heat >= 4) w = 0.7; if (l === 'perc' && id === 'chase' && this.heat < 3) w = 0.6;
      if (w === this.on[l]) continue;
      this.on[l] = w; if (k.ghost) continue; if (this.fresh) O[l].gain.setValueAtTime(w * LEVEL[l], base); else O[l].gain.setTargetAtTime(w * LEVEL[l], base, 0.03);
    }
    this.fresh = false;
    const half = id === 'title' || id === 'night' || id === 'mellow', chorus = bar >= PART.chorus && bar < PART.convoy, stop = bar === 15 && !half, fill = !turn && this.pos % 4 === 3 && s >= 12 && run && !this.special;
    const t = base + (s % 2 ? STEP * song.swing : 0) + Math.random() * 0.002, v = 0.88 + Math.random() * 0.18, chord = VOICING[chordAt(bar, s)], b = BEATS[id];

    if (s === 0 && (this.crash || run && (this.pos === 0 || this.pos % 8 === 0))) { k.hit('crash', 1.2, O.drums, t, this.crash ? 0.5 : 0.32, (q, o, u) => { q.hiss(o, u, { type: 'highpass', f: 4200, to: 6500, g: 1, a: 0.002, d: 1 }); q.hiss(o, u, { f: 2900, q: 3, g: 0.5, a: 0.002, d: 0.3 }); }); if (this.crash && run) this.kick(t, 1.2); this.crash = false; }
    if (turn && s >= 8) { // the way out: a climbing roll and a rush of air, with the bass holding its breath
      this.snare(t, 0.35 + 0.08 * (s - 8)); if (s >= 12) { this.snare(t + STEP / 2, 0.3 + 0.08 * (s - 12)); this.tin(t, 0.7, true, s - 12); }
      if (s === 8) k.hiss(O.drums, t, { f: 700, to: 7000, q: 1.2, g: 0.34, a: STEP * 7, d: STEP });
    }
    if (this.on.drums) {
      const big = id === 'boil' || id === 'convoy' || id === 'dogs' || id === 'chase' && this.heat >= 4, lo = (stop ? (s === 0 || s === 3 || s === 6 || s === 8 ? 1 : 0) : b.lo[s]) * v;
      if (lo) this.dha(t, lo, big);
      const hi = (turn && s >= 8 ? 0 : fill ? 0.6 + 0.13 * (s - 12) : stop ? 0 : b.hi[s]) * v; if (hi) this.tin(t, hi, s % 8 === 4 || fill, fill ? s - 12 : 0);
      if (fill && hot) this.tin(t + STEP / 2, hi * 0.6, false, s - 12);
      if (!stop) { if (b.clap[s] && !(id === 'chase' && this.heat < 2)) (id === 'fleet' ? this.snap : this.clap).call(this, t, b.clap[s] * v); if (b.kick[s] && (hot || id !== 'chase')) this.kick(t, b.kick[s] * v); if (b.snare[s] && !turn) this.snare(t, b.snare[s] * v); }
    }
    if (this.on.perc && !stop) {
      const p = b.pot[s] * v; if (p) this.pot(t, p, s % 3);
      const h = b.hat[s] * v; if (h) k.hit(h > 0.2 ? 'hatO' : 'hatC', 0.11, O.perc, t, h * 1.1, (q, o, u) => q.hiss(o, u, { type: 'highpass', f: 7600, g: 1, d: h > 0.2 ? 0.07 : 0.025 }));
    }
    const bn = this.on.bass && !(turn && s >= 10) ? bassAt(bar, s, half, form[(this.pos + 1) % form.length]) : 0;
    if (bn) {
      const f = midi(bn), pop = s === 6 || s === 12, short = id === 'squad' || id === 'fleet', d = half && s === 0 ? 0.55 : pop || short ? 0.11 : s === 0 || s === 8 ? 0.26 : 0.17, g = (s === 0 ? 1 : pop ? 0.72 : s === 15 ? 0.55 : 0.85) * v;
      k.hit(`bass${bn}:${d}:${+pop}`, d * 1.4 + 0.1, O.bass, t, g, (q, o, u) => {
        q.tone(o, u, { type: 'triangle', f: f * 1.03, to: f, glide: 0.03, g: 0.72, a: 0.005, hold: d * 0.4, d });
        q.tone(o, u, { type: 'sawtooth', f, g: 0.44, a: 0.003, d: d + 0.06, lp: pop ? 2400 : 1700, lpTo: 280, q: 2.5 }); // the growl that small speakers can play
      });
    }
    if (this.on.chords && !stop && !turn && s % 4 === 2 && (!half || s === 2 || s === 10)) {
      const long = half && s % 8 === 2, c = chordAt(bar, s);
      k.hit(`stab${c}${+long}`, long ? 0.62 : 0.17, O.chords, t, v * (s === 6 ? 1.1 : 0.85), (q, o, u) => { for (let i = 0; i < 3; i++) for (let e = -5; e < 7; e += 11) q.tone(o, u + i * 0.004, { type: 'sawtooth', f: midi(chord[i] + (i === 0 ? 12 : 0)), detune: e, g: 0.2, a: 0.004, hold: long ? 0.16 : 0.02, d: long ? 0.4 : 0.1, lp: 2400, lpTo: 700, q: 1.3 }); });
    }
    const call = CALL[bar][s], len = call ? CALL_LEN[bar][s] * STEP : 0;
    if (call && this.on.lead) {
      const g = v * (s % 4 === 0 ? 1 : 0.84), prev = this.before(bar, s);
      if (id === 'title') { this.whistle(t, call, prev, g, len); if (this.pos >= 8) this.pluck(t, call - 12, g * 0.5, true); }
      else if (id === 'squad') this.siren(t, call, prev, g, len);
      else if (id === 'dogs') this.howl(t, call, g, len);
      else if (id === 'fleet') this.pizz(t, call, g);
      else {
        const soft = id === 'mellow';
        this.pluck(t, call - (soft ? 12 : 0), g, soft || id === 'night');
        if (chorus && len > 0.4) this.whistle(t, call, prev, g * (soft ? 0.5 : id === 'boil' ? 0.8 : 0.55), len); // a pluck cannot hold the long notes
        if (hot && (this.heat >= 4 || bar % 4 < 2)) this.pluck(t + 0.006, under(call, chordAt(bar, s)), g * 0.5, false); // the hook gains a second voice
        if (hot && !half) this.pluck(t + STEP * 3, call, g * 0.16, true); // dotted echo
      }
    }
    if (this.on.brass && run) {
      if (id === 'convoy' && call) { const l = len * 0.72; this.horn(t, call, g3(s) * v, l); this.horn(t + 0.008, under(call, chordAt(bar, s)), 0.6 * v, l); if (s % 8 === 0) this.horn(t, chord[0] - 12, 0.7 * v, STEP * 2.4); }
      else if (id === 'squad') { const n = REPLY[bar][s]; if (n) { this.horn(t, n, v, STEP * 0.8); this.horn(t, n + 12, 0.5 * v, STEP * 0.8); } }
      else if (chorus && call && (id === 'boil' || this.heat >= 3)) { this.horn(t, call - 12, 0.85 * v, len * 0.75); if (id === 'boil') this.horn(t, under(call, chordAt(bar, s)) - 12, 0.6 * v, len * 0.75); }
    }
    const rep = this.on.reed && id !== 'squad' ? REPLY[bar][s] : 0; if (rep) this.reed(t, rep, v, REPLY_LEN[bar][s] * STEP);
    const dr = this.on.drone ? droneAt(bar, s) : 0;
    if (dr) k.hit(`drone${dr}`, 1.6, O.drone, t, v, (q, o, u) => { for (let e = -3; e < 4; e += 6) q.tone(o, u, { type: 'sawtooth', f: midi(dr), detune: e, g: 0.3, a: 0.012, d: 1.5, lp: 500, lpTo: 2100, q: 5 }); }); // the buzz opens as the string dies
    if (this.on.fire && !stop) {
      const n = chord[ARP[s % 4]] + 12; k.hit(`arp${n}`, 0.12, O.fire, t, v * (s % 4 === 0 ? 1 : 0.6), (q, o, u) => q.tone(o, u, { type: 'square', f: midi(n), g: 0.3, d: 0.07, lp: 3200, lpTo: 900, q: 3 }));
      if (id === 'boil' && s === 0 && this.pos % 8 === 0) for (let e = -9; e < 10; e += 18) k.tone(O.fire, t, { type: 'sawtooth', f: midi(74), to: midi(75), glide: 0.3, detune: e, g: 0.42, a: 0.02, hold: 0.2, d: 0.35, lp: 2400, q: 1 });
    }
    if (this.on.colour && !stop && !turn) this.colour(t, s, chord, v, STEP);
  }
  /** the note sung before this one, for a slide into it */
  private before(bar: number, s: number): number { for (let i = s - 1; i >= 0; i--) if (CALL[bar][i]) return CALL[bar][i]; return CALL[bar][s] - 2; }

  /** One extra instrument for each part of the city. */
  private colour(t: number, s: number, c: readonly number[], v: number, STEP: number): void {
    const k = this.kit, o = this.bus.colour, bar = this.pos;
    switch (this.place) {
      case 'market': // ankle bells, and a brass pot struck for custom
        if (s % 2 === 0 || s === 7 || s === 15) k.hit('jingle', 0.12, o, t, (s % 4 === 2 ? 0.8 : 0.4) * v, (q, u, w) => { for (const f of [4300, 5170, 6890]) q.tone(u, w, { f, g: 0.16, a: 0.001, d: 0.09 }); q.hiss(u, w, { type: 'highpass', f: 6500, g: 0.3, d: 0.04 }); });
        if (s === 3 || s === 11 && bar % 2) this.chime(o, t, 86, 0.5 * v); break;
      case 'beach': { // slack steel strings and a shaker of sand
        const n = [0, 2, 1, 2, 0, 1][(s >> 1) % 6]; if (s % 2 === 0 && s !== 8) k.hit(`steel${c[n]}`, 0.6, o, t, 0.75 * v, (q, u, w) => { q.tone(u, w, { type: 'triangle', f: midi(c[n] + 12) * 0.97, to: midi(c[n] + 12), glide: 0.07, g: 0.42, a: 0.003, d: 0.5, vib: 12, vibRate: 5 }); q.tone(u, w, { f: midi(c[n] + 24), g: 0.12, a: 0.001, d: 0.2 }); });
        k.hit('shaker', 0.08, o, t, (s % 4 === 2 ? 0.55 : 0.22) * v, (q, u, w) => q.hiss(u, w, { f: 5600, q: 1.4, g: 0.7, a: 0.018, d: 0.04 })); break;
      }
      case 'colony': // somebody practising the harmonium with the window open
        if (s % 8 === 0) k.hit(`harm${c.join()}:${STEP.toFixed(3)}`, STEP * 8 + 0.2, o, t, 0.8 * v, (q, u, w) => { for (const n of c) { q.tone(u, w, { type: 'square', f: midi(n), g: 0.1, a: 0.06, hold: STEP * 6, d: 0.12, lp: 1500, vib: 5, vibRate: 4.5 }); q.tone(u, w, { type: 'sawtooth', f: midi(n), detune: 7, g: 0.09, a: 0.06, hold: STEP * 6, d: 0.12, lp: 1900 }); } }); break;
      case 'maidan': // the stand claps along and a tin whistle answers
        if (s === 0 || s === 3 || s === 6 || s === 10 || s === 12) this.clap(t, 0.4 * v, o);
        if (bar % 4 === 3 && (s === 8 || s === 10 || s === 12)) this.flute(o, t, [81, 82, 86][(s - 8) >> 1], 0.7 * v, STEP * 1.6); break;
      case 'harbour': // a ship's horn on the root, chains on the quay
        if (s === 0 && bar % 4 === 0) k.hit(`ship${c[0]}`, 1.6, o, t, 1, (q, u, w) => { for (const m of [0, 7]) q.tone(u, w, { type: 'sawtooth', f: midi(50 + m), g: 0.26, a: 0.12, hold: 0.8, d: 0.5, lp: 900 }); });
        if (s === 5 || s === 7 || s === 13) k.hit('chain', 0.2, o, t, 0.6 * v, (q, u, w) => { for (const f of [1370, 2210, 3480]) q.tone(u, w, { type: 'triangle', f, g: 0.2, a: 0.001, d: 0.12 }); q.hiss(u, w, { f: 3100, q: 2, g: 0.3, d: 0.03 }); }); break;
      case 'oldtown': // a hammered string box, and a bell in a courtyard
        if (s % 8 < 6) { const n = c[[0, 0, 1, 1, 2, 2][s % 8]] + 12; k.hit(`hammer${n}`, 0.4, o, t, (s % 2 ? 0.4 : 0.75) * v, (q, u, w) => { q.tone(u, w, { type: 'triangle', f: midi(n), g: 0.34, a: 0.001, d: 0.3 }); q.tone(u, w, { type: 'sawtooth', f: midi(n) * 1.003, g: 0.13, a: 0.001, d: 0.14, lp: 5200 }); }); }
        if (s === 0 && bar % 4 === 2) this.chime(o, t, 81, 0.8); break;
      case 'techpark': case 'hub': { // lift music from a glass lobby
        const n = c[[0, 2, 1, 2, 0, 1, 2, 1][s % 8]] + 24; if (s % 4 !== 3) k.hit(`blip${n}`, 0.12, o, t, (s % 4 ? 0.5 : 0.8) * v, (q, u, w) => { q.tone(u, w, { type: 'square', f: midi(n), g: 0.16, a: 0.001, d: 0.06, lp: 4200 }); q.tone(u, w, { f: midi(n), g: 0.2, a: 0.001, d: 0.08 }); }); break;
      }
      case 'fair': // a merry-go-round organ, oom-pah-pah against four
        if (s % 3 === 0 && s < 15) for (const n of s === 0 ? [c[0]] : [c[1] + 12, c[2] + 12]) this.flute(o, t, n, 0.6 * v, STEP * 1.3); break;
    }
  }
  private chime(o: AudioNode, t: number, n: number, g: number): void { this.kit.hit(`chime${n}`, 1.3, o, t, g, (q, u, w) => { for (const [m, a, d] of [[1, 0.4, 1.1], [2.01, 0.2, 0.7], [2.76, 0.16, 0.4], [5.4, 0.08, 0.15]]) q.tone(u, w, { f: midi(n) * m, g: a, a: 0.002, d }); }); }
  private flute(o: AudioNode, t: number, n: number, g: number, len: number): void { this.kit.hit(`flute${n}:${len.toFixed(2)}`, len + 0.2, o, t, g, (q, u, w) => { q.tone(u, w, { type: 'triangle', f: midi(n), g: 0.34, a: 0.02, hold: len, d: 0.1, vib: 14, vibRate: 6 }); q.hiss(u, w, { f: midi(n) * 2, q: 8, g: 0.25, a: 0.01, hold: len * 0.6, d: 0.05 }); }); }

  private dha(t: number, v: number, big = false): void {
    this.kit.hit(big ? 'dhaB' : 'dha', 0.26, this.bus.drums, t, v, (k, o, u) => {
      if (big) { k.tone(o, u, { type: 'triangle', f: 230, to: 147, glide: 0.04, g: 0.34, a: 0.001, d: 0.11 }); k.hiss(o, u, { f: 1900, q: 0.9, g: 0.38, d: 0.03 }); } // the stick on a two-headed drum
      k.tone(o, u, { f: 104, to: 73.4, glide: 0.08, g: 0.62, a: 0.002, d: 0.22 }); // the bent bass skin
      k.tone(o, u, { f: 210, to: 146, glide: 0.05, g: 0.26, d: 0.1 });
      k.hiss(o, u, { type: 'lowpass', f: 1100, g: 0.32, d: 0.02 });
    });
  }
  private tin(t: number, v: number, open: boolean, up = 0): void { // tuned to the key note; fills climb
    const f = 440 * TUNE[up];
    this.kit.hit(`tin${up}${+open}`, 0.2, this.bus.drums, t, v, (k, o, u) => {
      k.tone(o, u, { f: f * 1.04, to: f, glide: 0.02, g: 0.26, a: 0.0015, d: open ? 0.16 : 0.05 });
      k.tone(o, u, { f: f * 2.003, g: 0.12, a: 0.0015, d: open ? 0.1 : 0.03 });
      k.hiss(o, u, { f: 2600, q: 1.2, g: 0.32, d: 0.018 });
    });
  }
  private pot(t: number, v: number, i: number): void {
    const f = POTS[i]; this.kit.hit(`pot${i}`, 0.1, this.bus.perc, t, v, (k, o, u) => { k.tone(o, u, { f, g: 0.4, a: 0.0015, d: 0.07 }); k.tone(o, u, { f: f * 2.76, g: 0.16, a: 0.001, d: 0.035 }); k.hiss(o, u, { f: 3800, q: 2, g: 0.2, d: 0.012 }); });
  }
  private kick(t: number, v: number): void { this.kit.hit('kick', 0.22, this.bus.drums, t, v, (k, o, u) => { k.tone(o, u, { f: 150, to: 52, glide: 0.06, g: 0.62, a: 0.001, d: 0.18 }); k.tone(o, u, { type: 'triangle', f: 320, to: 120, glide: 0.03, g: 0.28, a: 0.001, d: 0.05 }); k.hiss(o, u, { f: 2600, q: 1, g: 0.22, d: 0.01 }); }); }
  private snare(t: number, v: number): void { this.kit.hit('snare', 0.16, this.bus.drums, t, v, (k, o, u) => { k.hiss(o, u, { f: 3300, q: 0.6, g: 0.5, a: 0.001, d: 0.11 }); k.tone(o, u, { type: 'triangle', f: 330, to: 220, glide: 0.03, g: 0.3, a: 0.001, d: 0.07 }); }); }
  private clap(t: number, v: number, out: AudioNode = this.bus.drums): void {
    this.kit.hit('clap', 0.15, out, t, v, (k, o, u) => { for (let i = 0; i < 3; i++) k.hiss(o, u + i * 0.011, { f: 1500 + i * 120, q: 1.1, g: 0.46 * (i === 2 ? 1 : 0.6), d: i === 2 ? 0.1 : 0.012 }); });
  }
  private snap(t: number, v: number): void { this.kit.hit('snap', 0.12, this.bus.drums, t, v * 1.5, (k, o, u) => { k.hiss(o, u, { f: 2300, q: 2.6, g: 1, a: 0.001, d: 0.035 }); k.tone(o, u, { f: 1500, to: 900, g: 0.2, a: 0.001, d: 0.04 }); }); }
  /** Plucked string: a bright attack closing fast, with a buzzing octave and a slide into the note. */
  private pluck(t: number, n: number, v: number, soft: boolean): void {
    const f = midi(n), d = soft ? 0.6 : 0.32;
    this.kit.hit(`pl${n}${+soft}`, d * 1.2 + 0.03, this.bus.lead, t, v, (k, o, u) => {
      k.tone(o, u, { type: 'sawtooth', f: f * 0.965, to: f, glide: 0.028, g: 0.42, a: 0.003, d, lp: soft ? 1800 : 5200, lpTo: 700, q: 2.5, vib: 7, vibRate: 5.6 });
      k.tone(o, u, { type: 'triangle', f, g: 0.4, a: 0.003, d: d * 1.2 });
      if (!soft) k.tone(o, u, { type: 'square', f: f * 2, g: 0.09, a: 0.001, d: 0.09, lp: 6000, lpTo: 1500 });
    });
  }
  private pizz(t: number, n: number, v: number): void {
    this.kit.hit(`pz${n}`, 0.2, this.bus.lead, t, v, (k, o, u) => { k.tone(o, u, { type: 'triangle', f: midi(n), g: 0.6, a: 0.002, d: 0.14 }); k.tone(o, u, { type: 'square', f: midi(n - 12), g: 0.2, a: 0.002, d: 0.09, lp: 1700 }); k.hiss(o, u, { f: 2400, q: 1.5, g: 0.16, d: 0.012 }); });
  }
  /** Somebody whistling with both hands in their pockets. */
  private whistle(t: number, n: number, from: number, v: number, len: number): void {
    const hold = Math.max(0.03, len * 0.8 - 0.08), near = Math.abs(from - n) < 6 ? from : n - 1;
    this.kit.hit(`wh${n}:${near}:${len.toFixed(2)}`, hold + 0.2, this.bus.lead, t, v, (k, o, u) => {
      k.tone(o, u, { f: midi(near), to: midi(n), glide: 0.05, g: 0.21, a: 0.025, hold, d: 0.12, vib: hold > 0.25 ? 22 : 6, vibRate: 5.4 });
      k.tone(o, u, { type: 'triangle', f: midi(near + 12), to: midi(n + 12), glide: 0.05, g: 0.06, a: 0.03, hold, d: 0.1 });
      k.hiss(o, u, { f: midi(n) * 1.02, q: 9, g: 0.34, a: 0.02, hold: hold * 0.6, d: 0.08 });
    });
  }
  /** Marching brass: a lip slur, a bright middle and a rasp. */
  private horn(t: number, n: number, v: number, len: number): void {
    const hold = Math.max(0.02, len - 0.06);
    this.kit.hit(`hn${n}:${hold.toFixed(2)}`, hold + 0.18, this.bus.brass, t, v, (k, o, u) => {
      for (const e of [-8, 8]) k.tone(o, u, { type: 'sawtooth', f: midi(n) * 0.97, to: midi(n), glide: 0.035, detune: e, g: 0.2, a: 0.014, hold, d: 0.1, lp: 3400, lpTo: 1500, q: 1.2, vib: hold > 0.3 ? 12 : 0, vibRate: 5.5 });
      k.tone(o, u, { type: 'square', f: midi(n), g: 0.09, a: 0.02, hold, d: 0.08, lp: 1900 });
    });
  }
  private siren(t: number, n: number, from: number, v: number, len: number): void {
    this.kit.hit(`sr${n}:${from}`, len + 0.1, this.bus.lead, t, v, (k, o, u) => { for (const e of [-6, 6]) k.tone(o, u, { type: 'square', f: midi(from), to: midi(n), glide: 0.06, detune: e, g: 0.09, a: 0.02, hold: len * 0.85, d: 0.09, lp: 2300, q: 2 }); });
  }
  private howl(t: number, n: number, v: number, len: number): void {
    this.kit.hit(`hw${n}:${len.toFixed(2)}`, len + 0.35, this.bus.lead, t, v, (k, o, u) => { for (const [e, g] of [[-5, 0.12], [6, 0.1]]) k.tone(o, u, { type: 'sawtooth', f: midi(n - 7), to: midi(n), glide: Math.min(0.24, len * 0.4), detune: e, g, a: 0.06, hold: len * 0.55, d: len * 0.35 + 0.1, lp: 900, lpTo: 1500, q: 5, vib: 26, vibRate: 5 }); });
  }
  /** Street reed: nasal, breathy, leaning up into each note and wavering once it holds. */
  private reed(t: number, n: number, v: number, len: number): void {
    const f = midi(n), hold = Math.max(0.03, len * 0.72 - 0.06), low = n < 68 ? 1.25 : 1;
    this.kit.hit(`rd${n}:${hold.toFixed(2)}`, hold + 0.16, this.bus.reed, t, v * low, (k, o, u) => {
      for (let e = -6; e < 7; e += 12) k.tone(o, u, { type: 'sawtooth', f: f * 0.955, to: f, glide: 0.05, detune: e, g: 0.2, a: 0.022, hold, d: 0.09, lp: 2500, lpTo: 1700, q: 2.6, vib: hold > 0.3 ? 16 : 5, vibRate: 5.8 });
      k.tone(o, u, { type: 'square', f: f * 0.955, to: f, glide: 0.05, g: 0.1, a: 0.03, hold, d: 0.08, lp: 1300 });
    });
  }
}
const g3 = (s: number) => (s % 4 === 0 ? 1 : 0.82);
