import { BASSES, BASS_TRIM, bassPrint, CHORDS, CHORD_TRIM, Kit, SKINS, VOICES, midi, roomSamples, saturator, type Ctx, type Hit, type Make, type VoiceName } from './kit';
import { FILL, Picker, again, arrangement, bassAt, book, bpmOf, droneAt, pc, swingOf, under, type Book, type Entry, type Take } from './score';
import type { Layer, Level, Song } from './songs/song';
import { PLAYLIST } from './songs';
import { SPECIALS } from './songs/specials';

/**
 * The street band and its songbook. A song (songs/) is sections and bands; each heat level walks its own
 * long arrangement of them, so a section comes back with other players, another take of the tune and other
 * fills. Every ride opens with a different song from the last one. A song gives way after a minute and a
 * half to two and a half: at the end of a section, or sooner after ninety seconds when something happens
 * (a delivery, the heat, a new district, nightfall), and always at the end of a phrase, behind half a bar
 * of roll. A late-shift special brings its own tune at once. Each part of the city adds an instrument.
 * Everything is scheduled ahead on the audio clock, a couple of steps per frame, from printed buffers; the
 * next song is printed in idle moments long before it is due.
 */
export type Mood = 'title' | 'run' | 'mellow';
export type Special = '' | keyof typeof SPECIALS;
const AHEAD = 0.22;
/** seconds of a song: it may leave after the first, plans to between the first and the second, and must before the last */
const STAY = [90, 122, 138] as const;
const LEVEL: Record<Layer, number> = { drums: 0.6, bass: 0.44, perc: 0.62, chords: 0.5, lead: 0.92, second: 0.7, under: 0.46, arp: 0.32, drone: 0.3, colour: 0.5 };
const WET: Record<Layer, number> = { drums: 0.12, bass: 0, perc: 0.3, chords: 0.35, lead: 0.42, second: 0.5, under: 0.4, arp: 0.3, drone: 0.4, colour: 0.6 };
const LAYERS = Object.keys(LEVEL) as Layer[];
/** how hard the whole band leans in at each level, and how much of the city's own instrument is let through */
const PUSH: Record<Level, Partial<Record<Layer, number>>> = {
  calm: { drums: 0.78, bass: 0.9, perc: 0.75, colour: 1 }, chase: { colour: 0.8 }, boil: { bass: 1.05, colour: 0.4 }, night: { drums: 0.85, perc: 0.8, colour: 1 },
  title: { drums: 0.75, bass: 0.85, perc: 0.7, chords: 0.8, colour: 0 }, mellow: { drums: 0.6, bass: 0.7, perc: 0.55, lead: 0.8, second: 0.7, colour: 0 },
};
/** which layers a player leaves free when he has nothing to play */
const PLAYS: Record<Layer, (e: Entry) => unknown> = { drums: (e) => e.player.band.drums, perc: (e) => e.player.band.drums, bass: (e) => e.player.bass, chords: (e) => e.player.comp, lead: (e) => e.player.band.lead, second: (e) => e.player.band.second, under: (e) => e.player.band.under ?? e.player.band.double, arp: (e) => e.player.arp, drone: (e) => e.player.band.drone, colour: () => true };
/** where the band is in a song */
interface Spot { book: Book; level: Level; list: Entry[]; at: number; e: Entry; bar: number; lead: Take[] | null; take: Take | null; second: Take | null }

export class Music {
  readonly out: GainNode;
  /** 0..5 */
  heat = 1; mood: Mood = 'title'; special: Special = '';
  /** 0 evening .. 1 night */
  night = 0;
  /** which part of the city, for the extra instrument */
  zone = '';
  private spot: Spot; private step = 0; private turn = false; private crash = true; private place = '';
  /** seconds of this song so far, when it plans to leave, and until when a moment in the ride counts as a good one to go */
  private age = 0; private due = 100; private chance = -1; private leaving = false; private dark = false; private bars = 0;
  /** what plays after this song, and what the next ride opens with */
  private then: Song; private opener: Song; private recent: Song[] = []; private warm = false; private pinned: Level | null = null;
  private marks = new Map<string, number>(); /** the section each special plays next time it comes */ private tour = new Map<string, number>(); private dice = new Picker(); private lick: Take | null = null; private fill: (typeof FILL)['hand'][number] | null = null;
  private muffled = false; private squeezed = 0;
  private lp: BiquadFilterNode; private mix: GainNode; private tape: DelayNode; private vent: GainNode; private bus = {} as Record<Layer, GainNode>; private send: GainNode; private room: ConvolverNode; private kit: Kit;
  private next = 0; private playing = false; private fresh = true; private on = {} as Record<Layer, number>;
  /** when each voice ends: no more than this many at once */
  private ends = new Float64Array(44); private dur = 0.13;

  constructor(private ac: Ctx, dest: AudioNode, kit?: Kit) {
    this.kit = kit ?? new Kit(ac);
    this.out = ac.createGain(); this.lp = ac.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 18000; this.lp.Q.value = 0.5;
    this.tape = ac.createDelay(0.5); this.tape.delayTime.value = 0; this.vent = ac.createGain();
    const mix = this.mix = ac.createGain(), sat = saturator(ac, 1.4), room = this.room = ac.createConvolver(), wet = ac.createGain(), hp = ac.createBiquadFilter(), trim = ac.createGain();
    hp.type = 'highpass'; hp.frequency.value = 32; wet.gain.value = 0.55; mix.gain.value = 0.74; trim.gain.value = 0.7; // nothing after the soft clipper but the trim, so the band never peaks over -1.2
    this.send = ac.createGain(); this.send.connect(room).connect(wet).connect(mix);
    // Printed bright: less boom under the engine, more air above it.
    const low = ac.createBiquadFilter(), air = ac.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 130; low.gain.value = -3.5; air.type = 'highshelf'; air.frequency.value = 2200; air.gain.value = 5;
    mix.connect(low).connect(air).connect(hp).connect(sat).connect(trim).connect(this.tape).connect(this.vent).connect(this.lp).connect(this.out).connect(dest);
    // The theme opens the title. The first ride may open with anything, and the title's song is not it if there is a choice.
    this.recent = [PLAYLIST[0]]; this.opener = this.choose(); this.then = this.choose(PLAYLIST[0], this.opener); this.spot = this.enter(book(PLAYLIST[0]), 'title', 0);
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
    this.fresh = true; this.ends.fill(0);
  }

  start(at = this.ac.currentTime + 0.06): void {
    this.playing = true; this.next = at; this.step = this.bars = this.age = 0; this.turn = this.leaving = false; this.chance = -1; this.crash = true; this.place = this.zone; this.dark = this.night > 0.5;
    this.due = STAY[0] + Math.random() * (STAY[1] - STAY[0]); this.spot = this.special ? this.enter(book(SPECIALS[this.special]), 'calm', 0) : this.enter(this.spot.book, this.level(), 0); if (!this.special) this.marks.set(this.spot.book.name + this.spot.level, 0); this.bar();
  }
  get stopped(): boolean { return !this.playing; }
  /** the song and section now playing, for tools */
  get now(): string { return `${this.spot.book.name} ${this.spot.level} ${this.spot.e.name} ${this.spot.bar}`; }
  /** From the top of a song, at once: nothing of the last run hangs over. A ride never opens with the song the last one did. */
  rewind(): void {
    const t = this.ac.currentTime, d = this.tape.delayTime, v = this.vent.gain, run = this.mood === 'run';
    this.seat(); d.cancelScheduledValues(t); v.cancelScheduledValues(t); v.setTargetAtTime(0, t, 0.003);
    d.setValueAtTime(0, t + 0.02); v.setTargetAtTime(1, t + 0.025, 0.002);
    this.marks.clear(); this.tour.clear(); if (this.pinned === null) { const s = run ? this.opener : this.then; if (run) this.opener = this.choose(s); this.sit(s); }
    this.warm = false; this.start(t + 0.04); this.kit.pace = run ? 60 : 0; if (!run) this.rehearse();
  }
  /** Something good to change songs on: a delivery, say. It only counts once the song has had its time. */
  cue(): void { this.chance = this.age + 9; }
  /** For tools: this song, at this level, and no other. */
  cast(name: string, level: Level): void { const s = [...PLAYLIST, ...Object.values(SPECIALS)].find((x) => x.name === name); if (!s) throw new Error(`no song "${name}"`); this.pinned = level; this.spot = this.enter(book(s), level, 0); }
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
    // After a long pause whole bars go by unplayed, so the song carries on where it was.
    if (this.next < now - 1.5) { const bar = this.dur * 16; this.next += Math.floor((now - this.next) / bar) * bar; }
    if (this.next < now - 0.05) while (this.next < now + 0.03) { this.next += this.dur; this.walk(); }
    while (this.next < until && (most-- > 0 || this.next < now + 0.07)) { this.play(this.next); this.next += this.dur; this.walk(); }
  }

  // ---------------------------------------------------------------- what plays next

  /** A song that has not been heard lately. With few songs to choose from, the ones named first are avoided first. */
  private choose(...avoid: Song[]): Song {
    let pool = PLAYLIST; for (const a of [...avoid, ...this.recent.slice(-Math.ceil(PLAYLIST.length / 2)).reverse()]) { const p = pool.filter((s) => s !== a); if (p.length) pool = p; }
    return pool[Math.floor(Math.random() * pool.length)];
  }
  /** Puts a song on the stand and picks the one after it. */
  private sit(s: Song): void { this.recent.push(s); if (this.recent.length > 12) this.recent.shift(); this.spot = this.enter(book(s), this.level(), 0); this.then = this.choose(s, this.opener); }
  private level(): Level { return this.pinned ?? (this.mood !== 'run' ? this.mood : this.heat >= 5 ? 'boil' : this.night > 0.5 && this.heat < 3 ? 'night' : this.heat >= 2 ? 'chase' : 'calm'); }

  /** Prints what may be heard soon, a couple of bars per idle moment, so no note has to be built while riding. */
  rehearse(): void {
    const o = book(this.opener); this.study(o, 'calm'); if (this.mood !== 'run') this.study(this.spot.book, this.spot.level); this.study(o, 'chase');
  }
  /** Early in a song: print the hotter versions of it, then the song after it, then what R would start. */
  private prepare(): void {
    this.warm = true; const b = book(this.then), l = this.level(); if (this.mood !== 'run') { this.study(b, l); return; }
    this.study(this.spot.book, 'chase'); this.study(this.spot.book, 'boil'); this.study(b, l); this.study(b, l === 'chase' ? 'boil' : 'chase'); this.study(book(this.opener), 'calm');
  }
  private study(b: Book, level: Level): void {
    const list = arrangement(b, level); list.forEach((e, at) => { for (let from = 0; from < e.part.bars; from += 2) this.kit.later(() => {
      const { spot, step, dur, turn, crash, fill, lick, on, place, fresh } = this; this.kit.ghost = true; this.on = { ...on }; for (const l of LAYERS) this.on[l] = 1; this.turn = this.crash = false; this.fill = this.lick = null; this.dur = 15 / bpmOf(b, level);
      try { for (const take of e.part.lead.flat().slice(0, e.part.lead.length * 4)) { this.spot = { book: b, level, list, at, e, bar: from, lead: null, take, second: e.part.second[0] ?? null }; for (; this.spot.bar < from + 2; this.spot.bar++) for (this.step = 0; this.step < 16; this.step++) this.play(0); } }
      finally { this.kit.ghost = false; Object.assign(this, { spot, step, dur, turn, crash, fill, lick, on, place, fresh }); }
    }); });
  }

  private enter(b: Book, level: Level, at: number): Spot {
    const list = arrangement(b, level), e = list[at], v = e.part.lead.length, key = `${b.name}.${e.part.name}`, first = !this.dice.used(key); // the first time, the tune as written
    const pick = v ? first ? 0 : this.dice.pick(key, v) : -1; if (first) this.dice.note(key, 0);
    return { book: b, level, list, at, e, bar: 0, lead: v ? e.part.lead[pick] : null, take: v ? e.part.lead[pick][0] : null, second: e.part.second.length ? e.part.second[this.dice.pick(key + '/2', e.part.second.length)] : null };
  }
  /** The next section of this song at this level. At the end of the order it goes round again, past the intro. */
  private onward(): void { const { book: b, level, list, at } = this.spot, i = at + 1 < list.length ? at + 1 : again(list); this.spot = this.enter(b, level, i); this.marks.set(b.name + level, i); }
  private outside(): boolean { return this.spot.book.song === (SPECIALS as Record<string, Song>)[this.spot.book.name]; }

  /** One step on. At half a bar decide whether to leave; on the bar line, leave. */
  private walk(): void {
    this.step++; this.age += this.outside() ? this.dur / 2 : this.dur; // a visitor's tune wears the song under it out too, at half the rate
    if (this.step === 8) this.turn = this.goes();
    if (this.step < 16) return;
    this.step = 0; this.bars++; this.spot.bar++;
    if (this.zone !== this.place) { this.place = this.zone; this.cue(); } if (this.night > 0.5 !== this.dark) { this.dark = !this.dark; this.cue(); }
    if (this.turn) { this.turn = false; this.depart(); }
    else if (this.spot.bar >= this.spot.e.part.bars) {
      const { book: b, level } = this.spot;
      if (!this.outside() && this.pinned === null && this.age >= this.due && b.out && !this.leaving) { this.leaving = true; this.spot = { ...this.enter(b, level, 0), e: b.out, take: b.out.part.lead[0]?.[0] ?? null, lead: b.out.part.lead[0] ?? null, second: b.out.part.second[0] ?? null }; }
      else this.onward();
    }
    if (!this.warm && this.age > 14 && !this.outside()) this.prepare();
    this.bar();
  }
  /** Whether to leave at the end of this bar. A phrase is four bars; only a special may break one, on a bar line. */
  private goes(): boolean {
    const { bar, level, e } = this.spot, out = this.outside(), end = bar + 1 === e.part.bars, four = end || bar % 4 === 3, want = this.level(); if (this.pinned !== null) return false;
    if (this.special ? this.spot.book.name !== this.special : out) return true; if (out) return false;
    if ((want === 'title' || want === 'mellow') !== (level === 'title' || level === 'mellow')) return true;
    if (this.leaving) return end;
    if (want !== level && (want === 'boil' && this.age < STAY[0] ? end || bar % 2 === 1 : four && this.bars >= 3)) return true;
    return end && this.age >= this.due && !this.spot.book.out || four && (this.age >= STAY[2] || this.age >= STAY[0] && this.age < this.chance);
  }
  private home: Book | null = null;
  private depart(): void {
    this.crash = true; this.bars = 0; const want = this.level();
    const back = this.outside(); if (back) { const { book: b, at, list } = this.spot; this.tour.set(b.name, at + 1 < list.length ? at + 1 : again(list)); }
    if (this.special) { if (!back) this.home = this.spot.book; this.spot = this.enter(book(SPECIALS[this.special]), 'calm', this.tour.get(this.special) ?? 0); return; }
    const b = back ? this.home ?? this.spot.book : this.spot.book;
    if (this.leaving || this.age >= STAY[0]) { this.marks.clear(); this.sit(this.then); this.marks.set(this.spot.book.name + want, 0); this.age = 0; this.leaving = this.warm = false; this.chance = -1; this.due = STAY[0] + Math.random() * (STAY[1] - STAY[0]); return; }
    const m = this.marks.get(b.name + want); this.spot = this.enter(b, want, 0); if (m !== undefined) { this.spot.at = m; this.onward(); } else this.marks.set(b.name + want, 0); // a level picks up where it left off
  }
  /** At each bar line: the speed, which take of the tune, which fill, and whether somebody answers a hole. */
  private bar(): void {
    const s = this.spot, { bar, e, book: b } = s, last = bar + 1 === e.part.bars; this.dur = 15 / bpmOf(b, s.level);
    if (s.lead && bar && bar % 2 === 0) s.take = s.lead[this.dice.pick('take', s.lead.length)];
    this.fill = null; this.lick = null; if (e.part.stops[bar]) return;
    if (e.player.band.drums && this.mood === 'run' || last) { const kind = e.player.beat.hand ? 'hand' : 'kit', big = last || bar % 8 === 3; if (bar % 4 === 3 || last || bar % 4 === 1 && Math.random() < 0.4) this.fill = FILL[kind][this.dice.pick(kind + big, 4) + (big ? 4 : 0)]; }
    if (b.licks.length && e.part.hole[bar] && e.player.band.second && Math.random() < 0.7) { // somebody fills the hole, if he knows something that fits
      const c = e.part.harmony[bar * 2 + 1], fit = b.licks.filter((l) => c.v.some((v) => pc(v) === pc(l.n.find(Boolean)!))); if (fit.length) this.lick = fit[this.dice.pick('lick' + c.name, fit.length)];
    }
  }

  // ---------------------------------------------------------------- playing it

  /** Every note passes here: past the limit, only the tune and the beat get in. */
  private hit: Hit = (key, sec, out, t, g, make, rate, cut) => {
    if (!this.kit.ghost) { const { ends, bus } = this; let i = 0; while (i < ends.length && ends[i] > t) i++; if (i < ends.length) ends[i] = t + (cut || sec); else if (out !== bus.lead && out !== bus.drums && out !== bus.bass) return; }
    this.kit.hit(key, sec, out, t, g, make, rate, cut);
  };
  private sing(v: VoiceName, l: Layer, t: number, n: number, g: number, len: number, from: number): void { VOICES[v](this.hit, this.bus[l], t, n, g, len, from); }

  private play(base: number): void {
    const s = this.step, { book: b, level, e, bar, take, second } = this.spot, { part, player, up } = e, { band, beat } = player, STEP = this.dur, k = this.kit, O = this.bus, on = this.on, turn = this.turn, tune = b.tune + up, i = bar * 16 + s;
    if (s === 0 && !k.ghost) for (const l of LAYERS) {
      let w = PLAYS[l](e) ? (band.mix?.[l] ?? 1) * (PUSH[level][l] ?? 1) : 0; if (level === 'chase' && this.mood === 'run' && !this.pinned) { if (this.heat < 3 && (l === 'under' || l === 'perc')) w *= 0.65; if (this.heat < 4 && l === 'arp') w *= 0.7; } if (l === 'colour' && this.outside()) w = 0;
      if (w === on[l]) continue;
      on[l] = w; if (this.fresh) O[l].gain.setValueAtTime(w * LEVEL[l], base); else O[l].gain.setTargetAtTime(w * LEVEL[l], base, 0.03);
    }
    if (!k.ghost) this.fresh = false;
    const t = base + (s % 2 ? STEP * swingOf(b, level) : 0) + (k.ghost ? 0 : Math.random() * 0.002), v = 0.88 + Math.random() * 0.18, half = bar * 2 + (s >= 8 ? 1 : 0), chord = part.harmony[half], stop = part.stops[bar], hold = turn && s >= 10;

    if (s === 0 && (this.crash || bar === 0 && this.mood === 'run')) { this.hit('#crash', 1.2, O.drums, t, this.crash ? 0.5 : 0.3, (q, o, u) => { q.hiss(o, u, { type: 'highpass', f: 4200, to: 6500, g: 1, a: 0.002, d: 1 }); q.hiss(o, u, { f: 2900, q: 3, g: 0.5, a: 0.002, d: 0.3 }); }); if (this.crash && this.mood === 'run') SKINS.kick(this.hit, O.drums, t, 1.1, 0); this.crash = false; }
    if (turn && s >= 8) { // the way out: a climbing roll and a rush of air, with the bass holding its breath
      const g = level === 'calm' || level === 'night' ? 0.7 : 1; SKINS.snare(this.hit, O.drums, t, g * (0.35 + 0.08 * (s - 8)), 0); if (s >= 12) { SKINS.snare(this.hit, O.drums, t + STEP / 2, g * (0.3 + 0.08 * (s - 12)), 0); SKINS[(['ring', 'up1', 'up2', 'up3'] as const)[s - 12]](this.hit, O.drums, t, 0.7 * g, tune); }
      if (s === 8) k.hiss(O.drums, t, { f: 700, to: 7000, q: 1.2, g: 0.34 * g, a: STEP * 7, d: STEP });
    }
    if (on.drums) {
      if (stop) { const w = stop[s] * v; if (w) { SKINS[beat.hand ? 'dhol' : 'kick'](this.hit, O.drums, t, w, tune); SKINS[beat.hand ? 'ring' : 'snare'](this.hit, O.drums, t, w * 0.6, tune); } }
      else {
        const f = turn ? null : this.fill, now = f?.steps[s], busy = turn && s >= 8 || f && (now!.length > 0 || s >= 12);
        for (const [skin, g, light] of beat.steps[(bar % beat.bars) * 16 + s]) if (light || !busy || skin === 'kick') SKINS[skin](this.hit, light ? O.perc : O.drums, t, g * v, tune);
        if (now) for (const [skin, g] of now) SKINS[skin](this.hit, O.drums, t, g * v, tune);
      }
    }
    if (on.bass && player.bass && !hold) {
      const after = part.harmony[half + 1] ?? part.harmony[0], n = stop ? stop[s] ? chord.root : 0 : bassAt(b, player.bass, bar, s, chord, after);
      if (n) {
        let gap = 1; const L = player.bass.length; while (gap < 6 && player.bass[(i + gap) % L] === '.') gap++;
        const pop = !stop && n === chord.root + 12, d = pop ? 0.11 : gap > 4 ? 0.5 : gap > 1 ? 0.24 : 0.15, sound = band.bass![1], [m, bend] = bassPrint(n + up), g = (s === 0 ? 1 : pop ? 0.72 : s === 15 ? 0.55 : 0.85) * v;
        this.hit(`#~${sound}${m}:${d}`, d * 1.45 + 0.14, O.bass, t, g * BASS_TRIM[sound], (q, o, u) => BASSES[sound](q, o, u, midi(m), d, pop), bend);
      }
    }
    if (on.chords && player.comp && !stop && !(turn && s >= 8)) {
      const c = player.comp, L = c.length, x = c[i % L];
      if (x !== '.') {
        let gap = 1; if (x === 'L') while (gap < 16 && c[(i + gap) % L] === '.' && (s + gap) % 8 !== 0) gap++;
        const sound = band.chords![1], long = x === 'L', hold = long ? 0.9 : 0.02, notes = up ? chord.v.map((n) => n + up) : chord.v;
        this.hit(`#~${sound}${chord.key}${up}${long}`, hold * 1.6 + 0.24, O.chords, t, v * (x === 'o' ? 0.55 : 0.88) * CHORD_TRIM[sound][long ? 1 : 0], (q, o, u) => CHORDS[sound](q, o, u, notes, hold), 1, long ? gap * STEP * 0.85 : 0);
      }
    }
    const n = take?.n[i] ?? 0;
    if (n && on.lead && band.lead) {
      const m = n + up, len = Math.min(take!.len[i], 14) * STEP, g = v * (s % 4 === 0 ? 1 : 0.84); let from = m - 2; for (let j = i - 1; j >= 0; j--) if (take!.n[j]) { from = take!.n[j] + up; break; }
      this.sing(band.lead, 'lead', t, m, g, len, from);
      if (band.double) this.sing(band.double[0], band.double[1] ? 'under' : 'lead', t, m + band.double[1], g * (band.double[1] ? 0.85 : 0.55), len, from + band.double[1]);
      if (band.under) this.sing(band.under, 'under', t + 0.006, under(n, chord) + up, g * 0.7, len, from);
      if (band.echo) this.sing(band.lead, 'lead', t + STEP * 3, m, g * 0.17, Math.min(len, STEP * 2), from);
    }
    if (on.second && band.second) {
      const l = this.lick && s >= 8 ? this.lick : null, src = l ?? second, j = l ? s : i, m = src?.n[j] ?? 0; if (m) this.sing(band.second, 'second', t, m + up, v * (m < 68 ? 1.2 : 1), Math.min(src!.len[j], 10) * STEP, m + up - 2);
    }
    const dr = on.drone ? droneAt(b, chord, s) : 0;
    if (dr) this.hit(`#~drone${dr + up}`, 1.6, O.drone, t, v, (q, o, u) => { for (const x of [-3, 3]) q.tone(o, u, { type: 'sawtooth', f: midi(dr + up), detune: x, g: 0.3, a: 0.012, d: 1.5, lp: 500, lpTo: 2100, q: 5 }); }); // the buzz opens as the string dies
    if (on.arp && player.arp && !stop && !turn) { const x = player.arp[i % player.arp.length]; if (x !== '.' && x !== ' ') { const c = chord.v, d = +x; this.sing(band.arp![1], 'arp', t, c[d % c.length] + 12 * (1 + Math.floor(d / c.length)) + up, v * (s % 4 === 0 ? 1 : 0.6), STEP, 0); } }
    if (on.colour && !stop && !turn && !k.ghost) this.colour(t, s, up ? chord.v.map((x) => x + up) : chord.v, v, STEP, 74 + tune, b.sixth + up);
  }

  /** One extra instrument for each part of the city, in the song's own chords. `key` is the tonic, `six` the sixth of the scale. */
  private colour(t: number, s: number, c: readonly number[], v: number, STEP: number, key: number, six: number): void {
    const o = this.bus.colour, bar = this.spot.bar, hit = this.hit;
    switch (this.place) {
      case 'market': // ankle bells, and a brass pot struck for custom
        if (s % 2 === 0 || s === 7 || s === 15) SKINS.bells(hit, o, t, (s % 4 === 2 ? 0.8 : 0.4) * v, 0);
        if (s === 3 || s === 11 && bar % 2) VOICES.bells(hit, o, t, key + 12, 0.5 * v, 1, 0); break;
      case 'beach': { // slack steel strings and a shaker of sand
        const n = c[[0, 2, 1, 2, 0, 1][(s >> 1) % 6]]; if (s % 2 === 0 && s !== 8) hit(`#steel${n}`, 0.6, o, t, 0.75 * v, STEEL(n));
        SKINS.shaker(hit, o, t, (s % 4 === 2 ? 0.55 : 0.22) * v, 0); break;
      }
      case 'colony': // somebody practising the harmonium with the window open
        if (s % 8 === 0) for (const n of c) VOICES.harmonium(hit, o, t, n, 0.8 * v, STEP * 7, 0); break;
      case 'maidan': // the stand claps along and a tin whistle answers
        if (s === 0 || s === 3 || s === 6 || s === 10 || s === 12) SKINS.clap(hit, o, t, 0.4 * v, 0);
        if (bar % 4 === 3 && (s === 8 || s === 10 || s === 12)) VOICES.flute(hit, o, t, [key + 7, six, key + 12][(s - 8) >> 1], v, STEP * 1.6, 0); break;
      case 'harbour': // a ship's horn on the root, chains on the quay
        if (s === 0 && bar % 4 === 0) hit(`#ship${key}`, 1.6, o, t, 1, SHIP(key - 24));
        if (s === 5 || s === 7 || s === 13) hit('#chain', 0.2, o, t, 0.6 * v, CHAIN); break;
      case 'oldtown': // a hammered string box, and a bell in a courtyard
        if (s % 8 < 6) VOICES.santoor(hit, o, t, c[(s % 8) >> 1] + 12, (s % 2 ? 0.28 : 0.5) * v, STEP, 0);
        if (s === 0 && bar % 4 === 2) VOICES.bells(hit, o, t, key + 7, 0.8, 1, 0); break;
      case 'techpark': case 'hub': // lift music from a glass lobby
        if (s % 4 !== 3) VOICES.chip(hit, o, t, c[[0, 2, 1, 2, 0, 1, 2, 1][s % 8]] + 24, (s % 4 ? 0.4 : 0.6) * v, STEP, 0); break;
      case 'fair': // a merry-go-round organ, oom-pah-pah against four
        if (s % 3 === 0 && s < 15) for (const n of s === 0 ? [c[0]] : [c[1] + 12, c[2] + 12]) VOICES.flute(hit, o, t, n, 0.9 * v, STEP * 1.3, 0); break;
    }
  }
}
const STEEL = (n: number): Make => (q, u, w) => { q.tone(u, w, { type: 'triangle', f: midi(n + 12) * 0.97, to: midi(n + 12), glide: 0.07, g: 0.42, a: 0.003, d: 0.5, vib: 12, vibRate: 5 }); q.tone(u, w, { f: midi(n + 24), g: 0.12, a: 0.001, d: 0.2 }); };
const SHIP = (n: number): Make => (q, u, w) => { for (const m of [0, 7]) q.tone(u, w, { type: 'sawtooth', f: midi(n + m), g: 0.26, a: 0.12, hold: 0.8, d: 0.5, lp: 900 }); };
const CHAIN: Make = (q, u, w) => { for (const f of [1370, 2210, 3480]) q.tone(u, w, { type: 'triangle', f, g: 0.2, a: 0.001, d: 0.12 }); q.hiss(u, w, { f: 3100, q: 2, g: 0.3, d: 0.03 }); };
