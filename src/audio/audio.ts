import type { Chaser, GameCtx, ZoneId } from '../types';
import { CFG } from '../game/config';
import type { Blow } from '../game/game';
import { clamp, damp } from '../game/math';
import { across } from '../game/view';
import { PRINT } from '../render/print';
import { BED, DAY, DRY, NIGHT } from './city';
import { Kit, saturator } from './kit';
import { MenuSound } from './menu';
import { Music, type Special } from './music';
import { Sfx, type TakeName } from './sfx';
import { Voices, type Line, type Who } from './voice';

/** A sound that never stops, only gets louder and quieter. */
interface Loop { g: GainNode; pan: StereoPannerNode }
/** The last node of a running sound. While it is silent it is unplugged, and the browser stops working out everything behind it. */
interface Plug { node: AudioNode; to: AudioNode; in: boolean; off: number }

/** A place on the street that a sound comes from: how far (dull and quiet) and which side. */
interface Spot { g: GainNode; lp: BiquadFilterNode; pan: StereoPannerNode; end: number }
/** what a police siren can do: turns a second, how far it swings, where it sits, and whether it jumps or slides */
const SIRENS = [[0.62, 270, 760, 0], [0.36, 330, 740, 0], [2.4, 210, 800, 0], [1.05, 105, 700, 1], [0.9, 180, 850, 0]] as const;
const R = Math.random;

/** Master chain: soft saturation of peaks, then a limiter, then a safety trim. */
export function masterChain(ac: BaseAudioContext): { input: GainNode; out: GainNode } {
  const input = ac.createGain(), comp = ac.createDynamicsCompressor(), clip = saturator(ac, 1.15), out = ac.createGain();
  comp.threshold.value = -14; comp.ratio.value = 8; comp.knee.value = 8; comp.attack.value = 0.003; comp.release.value = 0.16;
  input.gain.value = 0.86; out.gain.value = 0.86;
  input.connect(comp).connect(clip).connect(out); return { input, out };
}

/** Everything you hear, synthesised with WebAudio. Listens to the bus. */
export class GameAudio {
  private ac: AudioContext | null = null;
  private kit!: Kit; private fx!: Sfx; private music!: Music;
  private main!: GainNode; private uiBus!: GainNode; private endBus!: GainNode; private sfxBus!: GainNode; private worldBus!: GainNode; private musicBus!: GainNode; private duck!: GainNode; /** everything but the thump and the interface: an impact frame shuts it */ private hole!: GainNode;
  private spots: Spot[] = []; private sides: StereoPannerNode[] = [];
  private engA!: OscillatorNode; private engB!: OscillatorNode; private engLfo!: OscillatorNode; private engAm!: GainNode; private engLp!: BiquadFilterNode; private eng!: GainNode; private exh!: GainNode; private exhF!: BiquadFilterNode;
  private skid!: GainNode; private skidF!: BiquadFilterNode; private flutter!: OscillatorNode; private grain = [1250, 690, 1]; private sliding = false; private wasSlip = 0; private sing!: OscillatorNode; private singG!: GainNode; private whine!: OscillatorNode; private whineG!: GainNode; private windG!: GainNode; private chargeO!: OscillatorNode; private chargeG!: GainNode;
  private siren!: Loop; private wail!: OscillatorNode; private wailG!: GainNode; private wailO!: OscillatorNode; private wailT = 0; private rev!: Loop; private revO!: OscillatorNode; private train!: Loop; private joint!: OscillatorNode; private hum!: Loop;
  private gate = new Map<string, number>();
  private rpm = 0; private load = 0; private wasSpeed = 0; private hot = 0; private heartT = 0; private tickAt = 0; private barkT = 0; private growlT = 0; private uncleT = 0; private slowT = 0; private bumpT = 0; private lastGear = 0; private pushed = 0; private engT = 0; private honked = new Float64Array(256); private trainLevel = 0; private trainPan = 0;

  private menu: MenuSound | null = null; private idling = false;
  private aloft = false; private asleep = false; private newBest = false; /** the summary's paperwork: 0 nothing seen yet, 1 the portrait is up, 2 the till has rung */ private shown = 2; private voices!: Voices; private ambBus!: GainNode; private voxBus!: GainNode; private voxTo!: BiquadFilterNode;
  private sea!: Loop; private rain!: Loop; private murmur: Loop | null = null; private bedT = 0; private lifeT = 3; private hornT = 0; private clack!: Loop;
  private zone: ZoneId | '' = ''; private chain = 0; private talkEnd = 0; private talkRank = 0; private dipTo = 1; private dipEnd = 0; private chatT = 5; private chaiT = 8; private boomT = 5; private trainNear = false; private last = new Map<AudioParam, number>(); private plugs = new Map<AudioParam, Plug>(); private parkT = 0;

  constructor(private ctx: GameCtx) {
    this.wire(); this.ready();
    // Phones only unlock sound from a finished touch, and may take it away again after a call: any later gesture brings it back.
    for (const k of ['pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(k, () => this.unlock(), { capture: true, passive: true });
    // Keyboard confirms blip through the bus; a real click or tap has no event of its own.
    window.addEventListener('click', (e) => { if (e.isTrusted && (e.target as Element | null)?.closest?.('button')) this.blip('ok'); }, { capture: true, passive: true });
  }

  /** Opening the sound card can take a third of a second, so it is done behind the loading screen, and the first tap only has to wake it. */
  private spare: AudioContext | null = null;
  private broken = false; // a browser that cannot build the sound once will not manage it on the next tap either
  private ready(): AudioContext | null {
    if (this.broken) return null; let ac: AudioContext | null = null;
    try { ac = new AudioContext({ latencyHint: 'interactive' }); void ac.suspend().catch(() => {}); this.ac = ac; this.build(ac); return this.spare = ac; }
    catch { if (ac) { this.broken = true; void ac.close().catch(() => {}); } return null; } finally { this.ac = null; }
  }

  /** Call from a user gesture. Safe to call repeatedly. */
  unlock(): void {
    if (!this.ac) {
      const ac = this.spare ?? this.ready(); if (!ac) return;
      this.ac = ac; this.spare = null; this.levels(); this.music.start();
    }
    if (!this.asleep && this.ac.state !== 'running') void this.ac.resume().catch(() => {});
  }

  /** A hidden tab makes no sound, whatever the phase. */
  sleep(on: boolean): void { this.asleep = on; if (this.ac) void (on ? this.ac.suspend() : this.ac.resume()).catch(() => {}); }

  /** The delivery truck ticking over under the title tune. Remembered if sound is still locked, and a run always ends it. */
  menuIdle(on: boolean): void { this.idling = on; this.menu?.idle(on); }
  /** The truck answers a tap with two notes. */
  menuHonk(): void { this.cue('menuhonk', 0.35, (m, t) => m.honk(this.uiBus, t)); }
  /** One light of the starting signal; n counts down to 1. */
  signalTick(n: number): void { this.cue('signal' + n, 0.1, (m, t) => m.tick(this.uiBus, t, n)); }
  /** The green light: a chord, a crunch of gears and away. */
  signalGo(): void { this.cue('signalgo', 0.5, (m, t) => m.go(this.uiBus, t)); }
  /** The tap that unlocks sound is often the one that asks for a cue, so it may wait a moment, but never arrives late. */
  private cue(key: string, gap: number, f: (m: MenuSound, t: number) => void): void {
    const ac = this.ac, m = this.menu; if (!ac || !m || this.asleep) return; const play = () => { if (this.ok(key, gap)) f(m, this.t); };
    if (ac.state === 'running') { play(); return; } const at = performance.now(); void ac.resume().then(() => { if (performance.now() - at < 400) play(); }).catch(() => {});
  }

  /** For the integrator: a train crossing the viaduct. level 0..1, pan -1..1. */
  setTrain(level: number, pan: number): void { this.trainLevel = clamp(level, 0, 1); this.trainPan = clamp(pan, -1, 1); }

  private loop(src: AudioNode, dest: AudioNode): Loop {
    const g = this.ac!.createGain(), pan = this.ac!.createStereoPanner(); g.gain.value = 0; src.connect(g).connect(pan); this.plug(g, pan, dest); return { g, pan };
  }
  /** `g` starts at zero, so its sound starts unplugged; set() plugs it in. */
  private plug(g: GainNode, node: AudioNode, to: AudioNode): void { this.plugs.set(g.gain, { node, to, in: false, off: 0 }); }
  private park(t: number): void { for (const [a, p] of this.plugs) if (p.in && p.off < t && this.last.get(a) === 0) { p.node.disconnect(); p.in = false; } }
  private osc(type: OscillatorType, f: number): OscillatorNode { const o = this.ac!.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; }
  private gain(v: number): GainNode { const g = this.ac!.createGain(); g.gain.value = v; return g; }
  private filter(type: BiquadFilterType, f: number, q = 0.7): BiquadFilterNode { const b = this.ac!.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }

  private build(ac: AudioContext): void {
    this.kit = new Kit(ac); this.fx = new Sfx(this.kit); const band = new Kit(ac, this.kit.noise); // the same noise, but each keeps its own prints
    const m = masterChain(ac); m.out.connect(ac.destination); this.main = this.gain(1); this.main.connect(m.input); this.hole = this.gain(1); this.hole.connect(this.main);
    this.sfxBus = this.gain(1); this.worldBus = this.gain(1); this.musicBus = this.gain(1); this.duck = this.gain(1);
    this.uiBus = this.gain(1); this.uiBus.connect(this.main); this.endBus = this.gain(1); this.endBus.connect(this.hole);
    this.worldBus.connect(this.sfxBus).connect(this.hole); this.duck.connect(this.musicBus).connect(this.hole);
    this.ambBus = this.gain(1); this.ambBus.connect(this.sfxBus); this.voxBus = this.gain(0.9); this.voxTo = this.filter('highpass', 180); this.voxBus.connect(this.voxTo).connect(this.sfxBus);
    this.music = new Music(ac, this.duck, band); this.voices = new Voices(this.kit, (ch) => this.music.walls(ch), ac instanceof OfflineAudioContext); this.music.start(); this.music.rehearse();
    this.fx.warm();
    for (let i = 0; i < 12; i++) { const g = this.gain(1), lp = this.filter('lowpass', 16000, 0.5), pan = ac.createStereoPanner(); g.connect(lp).connect(pan).connect(this.worldBus); this.spots.push({ g, lp, pan, end: 0 }); }
    const away = this.filter('lowpass', 5200, 0.5); away.connect(this.ambBus); for (const x of [-0.75, -0.35, 0, 0.35, 0.75]) { const p = ac.createStereoPanner(); p.pan.value = x; p.connect(away); this.sides.push(p); }

    const noise = this.gain(0.72); for (const rate of [1, 0.7321]) { const n = ac.createBufferSource(); n.buffer = this.kit.noise; n.loop = true; n.playbackRate.value = rate; n.connect(noise); n.start(); } // two lengths that never line up, so no hiss is ever heard to come round
    // Two-stroke: a buzzy pair an octave apart, chopped by its own firing, plus exhaust rasp.
    this.eng = this.gain(0); this.engAm = this.gain(0.75); this.engLp = this.filter('lowpass', 600, 0.8);
    this.engA = this.osc('sawtooth', 60); this.engB = this.osc('square', 30); this.engLfo = this.osc('square', 15);
    const ga = this.gain(0.46), gb = this.gain(0.16), lg = this.gain(0.2), dirt = saturator(ac, 1.7), body = this.filter('highpass', 105, 0.6); // no sub: that belongs to the bass
    this.engA.connect(ga).connect(dirt); this.engB.connect(gb).connect(dirt); this.engLfo.connect(lg).connect(this.engAm.gain);
    dirt.connect(this.engLp).connect(this.engAm).connect(body).connect(this.eng); this.plug(this.eng, this.eng, this.worldBus);
    this.exhF = this.filter('bandpass', 900, 1.4); this.exh = this.gain(0.2); noise.connect(this.exhF).connect(this.exh).connect(this.engAm);
    this.whine = this.osc('sawtooth', 700); this.whineG = this.gain(0); this.whine.connect(this.filterTo('bandpass', 1900, 3, this.whineG)); this.plug(this.whineG, this.whineG, this.worldBus);
    this.windG = this.gain(0); noise.connect(this.filterTo('bandpass', 520, 0.6, this.windG)); this.plug(this.windG, this.windG, this.worldBus);

    this.skidF = this.filter('bandpass', 1500, 3.2); this.skid = this.gain(0); noise.connect(this.skidF).connect(this.skid); this.plug(this.skid, this.skid, this.worldBus);
    this.sing = this.osc('triangle', 780); this.singG = this.gain(0); this.sing.connect(this.singG); this.plug(this.singG, this.singG, this.worldBus);
    this.flutter = this.osc('sine', 27); const fg = this.gain(24); this.flutter.connect(fg).connect(this.sing.frequency);
    this.chargeO = this.osc('triangle', 440); this.chargeG = this.gain(0); this.chargeO.connect(this.chargeG); this.plug(this.chargeG, this.chargeG, this.worldBus);

    const s = this.wailO = this.osc('square', 760), sl = this.filter('lowpass', 1300, 0.8); this.wail = this.osc('triangle', 0.62); this.wailG = this.gain(270); this.wail.connect(this.wailG).connect(s.frequency); s.connect(sl); this.siren = this.loop(sl, this.worldBus);
    const far = this.filter('lowpass', 210, 0.6), hm = this.gain(1), hl = this.osc('sine', 0.071), hg = this.gain(0.22); hl.connect(hg).connect(hm.gain); noise.connect(far).connect(hm); this.hum = this.loop(hm, this.ambBus); // everybody else's traffic
    this.revO = this.osc('sawtooth', 62); const rf = this.filter('lowpass', 480, 3); this.revO.connect(rf); this.rev = this.loop(rf, this.worldBus);
    const tf = this.filter('lowpass', 170, 0.8), tm = this.gain(0.6), tl = this.osc('square', 3.4), tg = this.gain(0.35), tgl = this.filter('lowpass', 30); tl.connect(tgl).connect(tg).connect(tm.gain); noise.connect(tf).connect(tm); this.train = this.loop(tm, this.worldBus);
    const seaM = this.gain(0.6), swell = this.osc('sine', 0.13), swell2 = this.osc('sine', 0.081), sg = this.gain(0.22), seaF = this.filter('bandpass', 620, 0.4); swell.connect(sg); swell2.connect(sg); sg.connect(seaM.gain); noise.connect(seaF).connect(seaM); this.sea = this.loop(seaM, this.ambBus);
    const drops = this.filter('highpass', 1700, 0.5), roof = this.filter('bandpass', 760, 0.7), rm = this.gain(0.55), rr = this.gain(0.7); noise.connect(drops).connect(rm); noise.connect(roof).connect(rr); const wet = this.gain(1); rm.connect(wet); rr.connect(wet); this.rain = this.loop(wet, this.ambBus);
    const cf = this.filter('bandpass', 1100, 1.6), cm = this.gain(0), co = this.joint = this.osc('sine', 3.4), cs = ac.createWaveShaper(); cs.curve = Float32Array.from({ length: 65 }, (_, i) => Math.max(0, i / 32 - 1) ** 6); co.connect(cs).connect(cm.gain); noise.connect(cf).connect(cm); this.clack = this.loop(cm, this.worldBus); // wheels over a joint
    this.menu = new MenuSound(this.kit, this.hole); this.menu.idle(this.idling);
    this.levels();
  }
  private filterTo(type: BiquadFilterType, f: number, q: number, to: AudioNode): BiquadFilterNode { const b = this.filter(type, f, q); b.connect(to); return b; }

  private levels(): void {
    if (!this.ac) return; const t = this.ac.currentTime, s = this.ctx.settings;
    this.main.gain.setTargetAtTime(s.volume * s.volume, t, 0.03); this.musicBus.gain.setTargetAtTime(s.music * s.music * 1.05, t, 0.03);
  }

  /** True at most once per `gap` seconds for each key: the voice limit. */
  private ok(key: string, gap: number): boolean {
    if (!this.ac || this.ac.state !== 'running') return false;
    const t = this.ac.currentTime; if (t < (this.gate.get(key) ?? 0)) return false; this.gate.set(key, t + gap); return true;
  }
  private get t(): number { return this.ac!.currentTime + 0.004; }
  private get title(): boolean { return this.ctx.run.phase === 'title'; }

  /** A placed output: panned by where it is on the turned picture, quieter and duller with distance. Takes whichever spot has been quiet longest. */
  private at(x: number, z: number, level = 1, sec = 0.7): GainNode {
    const p = this.ctx.player, dx = x - p.x, d = Math.hypot(dx, z - p.z), t = this.ac!.currentTime; let s = this.spots[0]; for (const q of this.spots) if (q.end < s.end) s = q; s.end = t + sec;
    s.pan.pan.setValueAtTime(clamp(across(dx, z - p.z) / 26, -0.85, 0.85), t); s.lp.frequency.setValueAtTime(Math.max(1500, (15000 * (0.8 + R() * 0.4)) / (1 + (d / 18) ** 2)), t);
    s.g.gain.setValueAtTime((level * (this.title ? 0.25 : 1)) / (1 + (d / 13) * (d / 13)), t); return s.g;
  }
  /** The band and the street step back for a cue. A smaller cue never cuts short a bigger one's room. */
  private dip(to: number, back: number, hold = 0.13): void {
    const t = this.ac!.currentTime; if (this.ctx.run.phase === 'paused' || t < this.dipEnd && to >= this.dipTo) return; this.dipTo = to; this.dipEnd = t + hold;
    for (const g of [this.duck.gain, this.ambBus.gain]) { g.cancelScheduledValues(t); g.setTargetAtTime(to, t, 0.012); g.setTargetAtTime(1, t + hold, back); }
  }
  /** One voice at a time. rank 2 talks over rank 1; anything else waits its turn or stays quiet. */
  private say(who: Who, line: Line, o: { x?: number; z?: number; rank?: number; after?: number; g?: number; rate?: number } = {}): void {
    if (this.title || !this.ac || this.ac.state !== 'running') return; const t = this.ac.currentTime, rank = o.rank ?? 1, u = this.t + (o.after ?? 0);
    if (t < this.talkEnd && rank <= this.talkRank || rank < 2 && !this.ok('say' + who, 4)) return;
    const out = o.x === undefined ? this.voxBus : this.near(o.x, o.z!, 1.5, 1.8), d = this.voices.say(out, u, who, line, (o.g ?? 1) * 0.62, o.rate); if (!d) return;
    this.talkEnd = u + d + (rank > 1 ? 0.6 : 1.4); this.talkRank = rank; if (!o.after) this.dip(0.62, 0.2, d * 0.8);
  }
  private big(key: TakeName, o: AudioNode, t: number): void { this.fx.shot(key, o, t, 1, 1, true); }
  /** Voices carry further than bumps do. */
  private near(x: number, z: number, level: number, sec?: number): GainNode { const d = Math.hypot(x - this.ctx.player.x, z - this.ctx.player.z); return this.at(x, z, level * Math.min(3, 1 + (d / 13) ** 2) / (1 + d / 30), sec); }

  /** The poster is silent: a crack of the hit gets out, then nothing at all, then the press lands and the street comes back under it. */
  private dropout(cause: Blow, hush: number): void {
    if (!this.ok('blow', 1)) return; const now = this.ac!.currentTime, g = this.hole.gain; this.big(`blow-${cause}`, this.uiBus, now + 0.02);
    g.cancelScheduledValues(now); g.setValueAtTime(1, now); g.setValueAtTime(1, now + 0.02); g.linearRampToValueAtTime(0, now + 0.032); g.setValueAtTime(0, now + 0.02 + hush); g.linearRampToValueAtTime(1, now + 0.05 + hush);
  }

  private blip(kind: 'move' | 'ok' | 'back'): void {
    if (!this.ok('ui', 0.03)) return; const f = this.fx, t = this.t; f.shot('click', this.uiBus, t, kind === 'move' ? 0.8 : 1);
    f.run(this.uiBus, t, f.deal.pick('ui' + kind, kind === 'ok' ? [[74, 81], [78, 81], [74, 78], [78, 86]] : kind === 'back' ? [[74, 69], [78, 74], [81, 74], [78, 69]] : [[78], [81], [79], [74], [82]]), 0.045, kind === 'move' ? 0.15 : 0.17, 'triangle', 0.05);
  }
  /** Whatever the last ending was still saying is cut short. */
  private hush(): void { const g = this.endBus; g.gain.setTargetAtTime(0, this.ac!.currentTime, 0.012); setTimeout(() => g.disconnect(), 200); this.endBus = this.gain(1); this.endBus.connect(this.hole); }

  private wire(): void {
    const { ctx } = this, { bus } = ctx;
    bus.on('settings', () => this.levels());
    bus.on('phase', (e) => {
      if (!this.ac) return; const t = this.ac.currentTime;
      this.music.muffle(e.phase === 'picking');
      if (e.phase === 'title') this.hush();
      if (e.phase === 'summary') { // the band comes back softly under the paperwork
        this.shown = 0; this.fx.paper(this.endBus, this.t, 1);
      }
      if (e.phase === 'summary' || e.phase === 'title') this.music.special = ''; // whoever called has gone home
      if (this.music.stopped && (e.phase === 'summary' || e.phase === 'title')) { this.music.mood = e.phase === 'title' ? 'title' : 'mellow'; this.music.rewind(); }
      if (e.phase === 'paused') this.fx.paper(this.uiBus, this.t, 0.7); this.dipEnd = 0;
      this.kit.pace = e.phase === 'playing' ? 60 : 0; this.sfxBus.gain.setTargetAtTime(e.phase === 'paused' ? 0 : 1, t, 0.03); this.duck.gain.cancelScheduledValues(t); this.duck.gain.setTargetAtTime(e.phase === 'paused' ? 0 : 1, t, 0.04);
    });
    bus.on('runStart', () => { this.menuIdle(false); if (!this.ac) return; this.hush(); this.gate.clear(); this.newBest = false; this.chain = this.talkEnd = 0; this.chatT = 6; this.chaiT = 7; this.hornT = this.wailT = this.growlT = this.slowT = this.bumpT = this.pushed = 0; this.honked.fill(0); this.music.special = ''; this.music.mood = 'run'; this.music.heat = Math.floor(ctx.run.heat); this.music.night = 0; this.music.rewind(); this.barkT = this.uncleT = this.heartT = this.tickAt = this.hot = 0; });
    bus.on('impact', (e) => {
      if (!this.ok('impact', 0.05)) return; const s = clamp(e.strength / 16, 0.1, 1.2);
      const tier = s < 0.4 ? 0 : s < 0.8 ? 1 : 2, mat = e.with === 'cow' || e.with === 'chaser' ? 'soft' : e.with === 'vehicle' ? 'tin' : 'hard'; this.bumpT = this.t + 0.4;
      this.fx.shot(`hit-${mat}-${tier}`, this.at(e.x, e.z), this.t, clamp(s / [0.28, 0.58, 1.05][tier], 0.6, 1.15), 1, s > 0.55); if (s > 0.55 && !this.title) this.dip(0.4, 0.12);
    });
    bus.on('scrape', (e) => { if (this.ok('scrape', 0.12 + R() * 0.07)) this.fx.shot('scrape', this.at(e.x, e.z, 1, 0.35), this.t); });
    bus.on('playerHurt', () => { if (this.ok('hurt', 0.2)) this.fx.run(this.sfxBus, this.t + 0.05, this.fx.deal.pick('hurt', [[67, 63, 58], [70, 63, 58], [67, 66, 57]]), 0.07, 0.2, 'square'); });
    bus.on('bite', (e) => { if (this.ok('bite', 0.12)) { this.fx.shot('snap', this.at(e.x, e.z), this.t, 1, 1, true); this.dip(0.6, 0.1); } });
    bus.on('nearMiss', (e) => { if (this.ok('near', 0.08)) { this.fx.whoosh(this.at(e.x, e.z, 1.35), this.t, e.count); if (!this.title) this.dip(0.7, 0.12); if (e.count > 1 || R() < 0.4) this.jeer(); } });
    bus.on('drift', (e) => { if (e.seconds > CFG.score.driftMin && this.ok('drift', 0.1)) this.fx.run(this.sfxBus, this.t, this.fx.deal.pick('drift', [[81, 86], [82, 86], [78, 86], [86, 90]]), 0.035, 0.11, 'triangle', 0.05); });
    bus.on('driftBoost', (e) => {
      if (!this.ok('boost', 0.1) || this.title) return; const v = this.fx.deal.next('boost', 4), o = this.sfxBus, t = this.t, hi = e.tier > 1;
      this.kit.hiss(o, t, { f: 500 + v * 120, to: 3600 - v * 350, q: 0.8 + v * 0.25, g: 0.6 + e.tier * 0.18, a: 0.015 + v * 0.01, d: 0.24 + e.tier * 0.08 }); this.kit.tone(o, t, { type: 'sawtooth', f: 90 + v * 9, to: 190 + e.tier * 60 + v * 14, glide: 0.18, g: 0.18 + e.tier * 0.06, a: 0.008, d: 0.24, lp: 1300 });
      this.fx.run(o, t, (hi ? [[74, 78, 81, 86], [74, 81, 78, 86], [78, 81, 86, 90], [81, 78, 81, 86]] : [[74, 81], [78, 81], [74, 78], [69, 81]])[v], 0.045, 0.2); this.fx.shot('pop', o, t + 0.05, 0.6);
    });
    bus.on('blow', (e) => this.dropout(e.cause, e.seconds));
    bus.on('bigAir', (e) => { if (this.title || !this.ok('bigair', 0.4)) return; this.fx.touchdown(this.sfxBus, this.t, clamp((e.seconds - 0.6) / 1.2, 0, 1)); this.dip(0.5, 0.16); });
    bus.on('splash', () => { if (!this.title && this.ok('splash', 0.5)) { this.fx.splash(this.sfxBus, this.t); this.dip(0.4, 0.3, 0.3); } });
    bus.on('land', (e) => { if (this.ok('land', 0.1)) this.fx.shot('thud', this.at(e.x, e.z), this.t, 0.35 + 0.65 * clamp(e.strength / 9, 0, 1)); });
    bus.on('propBreak', (e) => { if (this.ok('prop', 0.045)) this.fx.broke(this.at(e.x, e.z, 0.85), this.t, e.kind); });
    bus.on('horn', () => { if (this.ok('horn', 0.2)) this.fx.shot(ctx.run.upgrades.includes('airhorn') ? 'bigtoot' : 'toot', this.sfxBus, this.t, 1, 1, true); });
    bus.on('redLight', () => { if (this.ok('red', 0.5)) { this.kit.tone(this.sfxBus, this.t, { type: 'square', f: 988, g: 0.09, d: 0.03, hold: 0.02, lp: 3000 }); this.kit.hiss(this.sfxBus, this.t + 0.06, { type: 'highpass', f: 3000, g: 0.3, d: 0.05 }); } });
    bus.on('heat', (e) => { if (this.title || !this.ok('heat', 0.5)) return; if (e.up) this.fx.heatUp(this.sfxBus, this.t, e.level); else this.fx.run(this.sfxBus, this.t, [69, 66, 62], 0.08, 0.12); });
    // A late-shift special brings its own fanfare in the same moment, and then nobody else gets one.
    bus.on('chaserSpawn', (e) => queueMicrotask(() => { if (this.ac && this.ac.currentTime < this.gate.get('special')!) return; const c = e.chaser; if (!this.ok('spawn' + c.kind, 0.6)) return; if (e.announced) { this.fx.sting(this.sfxBus, this.t + (c.kind === 'cop' ? 0.45 : 0.05), c.kind); this.dip(0.45, 0.35); } if (e.announced && c.kind !== 'dogs') this.say(c.kind, 'go', { x: c.x, z: c.z, rank: 2, after: c.kind === 'cop' ? 1.35 : 1 }); if (c.kind === 'cop') this.fx.shot('whistle', this.sfxBus, this.t, 1, 1, true); else if (c.kind === 'uncle') this.fx.horn('uncle', this.at(c.x, c.z, 1.6, 1.8), this.t, c.id); else if (c.kind === 'rival' && !e.announced) this.fx.run(this.sfxBus, this.t, this.fx.deal.pick('rival', [[86, 85, 82, 81], [81, 82, 81, 78], [86, 82, 86, 81]]), 0.06, 0.15, 'square'); }));
    bus.on('chaserWake', (e) => { if (e.chaser.kind === 'dogs' && this.ok('wake', 0.25)) { this.woof(this.at(e.chaser.x, e.chaser.z, 1.3), e.chaser.id, 3); if (!this.title) this.dip(0.55, 0.25); } });
    bus.on('chaserWreck', (e) => { if (!this.ok('wreck', 0.1)) return; const o = this.at(e.x, e.z, 1.15, 1.1); if (e.chaser.kind === 'dogs') this.fx.shot('yelp', o, this.t, 1, 1, true); else { this.big('wreck', o, this.t); this.dip(0.3, 0.16); this.fx.run(this.sfxBus, this.t + 0.16, this.fx.deal.pick('felled', [[74, 78, 81], [74, 81, 86], [69, 74, 78]]), 0.05, 0.16); this.say(e.chaser.kind as Who, 'ouch', { x: e.x, z: e.z, rank: 2, after: 0.3 }); } });
    // The phone: always the same two notes to know it by, with something different after them.
    bus.on('orderNew', () => { if (ctx.run.time > 0.5 && this.ok('order', 0.3)) for (const [i, n] of [81, 86, ...this.fx.deal.pick('phone', [[81], [90, 86], [], [86, 93], [78, 81]])].entries()) this.fx.bell(this.sfxBus, this.t + i * 0.09 + (i > 1 ? 0.06 : 0), n, 0.2, i > 1 ? 0.3 : 0.25); });
    bus.on('orderPickup', () => { if (this.ok('pickup', 0.3)) { this.fx.stamp(this.sfxBus, this.t); this.fx.shot('bag', this.sfxBus, this.t + 0.02, 1, 1, true); this.fx.run(this.sfxBus, this.t + 0.03, this.fx.deal.pick('pickup', [[69, 74, 78], [69, 78, 81], [74, 69, 78], [66, 69, 78], [69, 74, 74, 81]]), 0.06, 0.28); } });
    bus.on('orderNear', () => { if (this.ok('ordernear', 1)) this.fx.run(this.sfxBus, this.t, this.fx.deal.pick('close', [[81, 81], [78, 81], [81, 86], [81, 81, 86]]), 0.1, 0.1); });
    bus.on('orderDamage', (e) => { if (e.amount > 2 && this.ok('damage', 0.18)) this.fx.shot('spill', this.sfxBus, this.t); });
    bus.on('orderStolen', () => { if (this.ok('stolen', 0.5)) { this.fx.run(this.sfxBus, this.t, [81, 78, 75, 70], 0.09, 0.22, 'square', 0.12); this.dip(0.45, 0.25); this.chain = 0; this.say('rival', 'go', { rank: 2, after: 0.4 }); } });
    bus.on('orderRecovered', () => { if (this.ok('recover', 0.5)) this.fx.run(this.sfxBus, this.t, [70, 74, 78, 86], 0.07, 0.22); });
    bus.on('orderDone', (e) => {
      if (!this.ok('done', 0.4)) return; const r = e.result;
      if (r.delivered) {
        this.music.cue(); this.fx.delivered(this.sfxBus, this.t, r.outcome === 'perfect', this.chain++); this.dip(0.45, 0.35, 0.5); let h = 0; for (const c of r.spec?.customer ?? '') h = (h * 31 + c.charCodeAt(0)) % 97;
        const glad = r.stars >= 4 || r.outcome === 'perfect'; this.say(glad ? 'glad' : 'cross', 'win', { rank: 2, after: 0.62, rate: 0.84 + (h / 97) * 0.34, g: glad ? 1 : 0.9 });
      } else { this.chain = 0; this.fx.brass(this.sfxBus, this.t, [58, 61], 0.12); this.fx.brass(this.sfxBus, this.t + 0.24, [54, 57], 0.35); }
    });
    bus.on('bank', (e) => { if (this.ok('bank', 0.4)) this.fx.bank(this.sfxBus, this.t + 0.72, e.tier); });
    bus.on('special', (e) => { // the call, then their own tune until it is settled
      if (!this.ok('special', 1)) return; this.gate.set('popup', this.ac!.currentTime + 0.8); this.big(`call${e.kind}`, this.sfxBus, this.t); this.dip(0.3, 0.3, 1); this.music.special = ({ uncle: 'convoy', cop: 'squad', dogs: 'dogs', rival: 'fleet' } as const)[e.kind] satisfies Special;
      if (e.kind === 'dogs') this.voices.howl(this.voxBus, this.t + 1.3, 0.4); else this.say(e.kind, 'go', { rank: 3, after: 1.5, g: 1.15 });
    });
    bus.on('specialEnd', (e) => { if (this.music) this.music.special = ''; if (!this.ok('specialEnd', 1)) return; this.gate.set('popup', this.ac!.currentTime + 0.8); if (e.wiped) this.big('won', this.sfxBus, this.t); else this.fx.callEnd(this.sfxBus, this.t, false); this.dip(0.4, 0.3, 0.7); if (e.wiped) for (let i = 0; i < 5; i++) this.voices.say(this.voxBus, this.t + 0.5 + i * 0.05 + R() * 0.03, 'crowd', 'win', 0.13, 0.78 + i * 0.13); });
    bus.on('district', (e) => { this.zone = e.zone; if (!this.title && this.ok('place', 2)) this.fx.place(this.sfxBus, this.t, e.first); });
    bus.on('lesson', (e) => { if (!this.ok('lesson' + +e.done, 0.3)) return; this.fx.lesson(this.sfxBus, this.t, e.done); if (e.done) this.dip(0.6, 0.2, 0.25); });
    bus.on('popup', (e) => { // a small tick beside the words; the big events bring their own sound
      if (this.title || e.tone === 'info' || !this.ok('popup', 0.35)) return;
      if (e.tone === 'good') for (const [i, n] of this.fx.deal.pick('nice', [[86, 90], [81, 86], [90, 93], [86, 81, 86], [93]]).entries()) this.fx.bell(this.sfxBus, this.t + 0.02 + i * 0.06, n, 0.1, 0.2);
      else { const f = 156 * [1, 0.9, 1.12][this.fx.deal.next('oops', 3)]; this.kit.tone(this.sfxBus, this.t + 0.02, { type: 'square', f, to: f * 0.7, glide: 0.1, g: 0.13, d: 0.12, lp: 900 }); }
    });
    bus.on('upgradeOffer', () => { if (this.ok('offer', 0.4)) this.fx.run(this.sfxBus, this.t, [74, 75, 78, 79, 81], 0.045, 0.15); });
    bus.on('upgradePicked', () => { if (this.ok('pick', 0.2)) { this.fx.stamp(this.sfxBus, this.t); this.fx.bell(this.sfxBus, this.t + 0.05, 86, 0.25, 0.5); } });
    bus.on('upgradeUsed', (e) => {
      if (!this.ok('use', 0.15)) return; const t = this.t, o = this.sfxBus, k = this.kit;
      if (e.id === 'nitro') { k.hiss(o, t, { type: 'lowpass', f: 300, to: 4000, g: 0.95, a: 0.02, d: 0.55 }); k.tone(o, t, { type: 'sawtooth', f: 110, to: 440, glide: 0.3, g: 0.34, d: 0.4, lp: 1800 }); this.dip(0.6, 0.2); }
      else if (e.id === 'handbrake') k.tone(o, t, { type: 'triangle', f: 1250, to: 640, g: 0.3, a: 0.01, hold: 0.12, d: 0.15 });
      else { k.hiss(o, t, { f: 900, to: 2200, q: 1.5, g: 0.4, a: 0.03, d: 0.12 }); k.tone(o, t + 0.08, { f: 320, to: 620, glide: 0.06, g: 0.3, d: 0.08 }); }
    });
    bus.on('multiplier', (e) => { if (this.title || !this.ok(e.delta > 0 ? 'mu' : 'md', 0.12)) return; if (e.delta > 0) this.fx.notch(this.sfxBus, this.t + 0.03, clamp(Math.round((e.value - 1) * 3), 0, 14)); else if (e.delta < -0.2) this.fx.run(this.sfxBus, this.t, [66, 61], 0.08, 0.15); });
    bus.on('uiBlip', (e) => {
      // The HUD says ok in the middle of a run only when a shift goal is done.
      if (e.kind === 'ok' && ctx.run.phase === 'playing' && ctx.run.time > 0.5) { if (this.ok('goal', 0.5)) { this.fx.goal(this.sfxBus, this.t); this.dip(0.6, 0.25); } } else this.blip(e.kind);
    });
    // Sent by the summary as its stamps land, 80 ms apart; `prize` when the run won something.
    bus.on('tally', (e) => {
      if (!this.ok('tally', 0.5)) return; const t = this.t, n = Math.min(12, e.stamps);
      for (let i = 0; i < n; i++) this.fx.cardStamp(this.endBus, t + i * 0.08, i);
      if (e.prize) this.big('prize', this.endBus, t + n * 0.08 + (this.newBest ? 1 : 0.3));
    });
    bus.on('runEnd', (e) => {
      const heard = this.ok('end', 0.5); if (heard) this.music.drop(); if (this.music) this.music.special = ''; // after the drop, so the tape stops on their tune
      if (!heard) return; const t = this.t + 0.12, o = this.endBus, f = this.fx; this.newBest = e.isBest;
      if (e.cause === 'wrecked') { this.big('wreck', o, this.t); f.sad(o, t + 0.5); }
      else if (e.cause === 'busted') { f.shot('whistle', o, t, 1, 1, true, 0); f.brass(o, t + 0.62, [57, 63], 0.1); f.brass(o, t + 0.8, [56, 62], 0.1); f.brass(o, t + 0.98, [50, 57], 0.5); f.stamp(o, t + 1.3); this.talkEnd = 0; this.voices.say(o, t + 1.45, 'cop', 'win', 0.45); }
      else if (e.cause === 'deactivated') { f.run(o, t, [86, 82, 78, 75, 70, 66], 0.1, 0.18, 'square', 0.14); f.stamp(o, t + 0.75); f.sad(o, t + 0.85); }
      else f.run(o, t, [74, 69], 0.1, 0.14);
    });
  }

  private woof(o: GainNode, dog: number, n: number): void { if (this.voices.done) this.voices.bark(o, this.t, dog, n, 0.75); else this.fx.bark(o, this.t, 0.85 + (dog % 4) * 0.12, n); }
  /** Whoever was close enough to be offended by that. */
  private jeer(): void { const p = this.ctx.player; for (const c of this.ctx.chasers) if ((c.kind === 'uncle' || c.kind === 'rival') && c.state === 'chase' && Math.hypot(c.x - p.x, c.z - p.z) < 24) { this.say(c.kind, 'near', { x: c.x, z: c.z }); return; } }

  /** Aims a parameter, and leaves the clock alone when it is already there. */
  private set = (a: AudioParam, v: number, k = 0.03): void => {
    const was = this.last.get(a); if (was !== undefined && Math.abs(v - was) <= Math.abs(was) * 0.003) return;
    const t = this.ac!.currentTime, p = this.plugs.get(a); if (p) { if (v > 0 && !p.in) { p.node.connect(p.to); p.in = true; } p.off = t + k * 9 + 0.1; } // nine time constants down it is far under hearing
    this.last.set(a, v); a.setTargetAtTime(v, t, k);
  };

  /** Once per rendered frame. timeScale lets slow motion bend the pitch. */
  update(ctx: GameCtx, dt: number, timeScale: number): void {
    const ac = this.ac; if (!ac || ac.state !== 'running') return;
    const t = ac.currentTime, r = ctx.run, p = ctx.player, set = this.set;
    const m = this.music; m.heat = Math.floor(r.heat); m.night = PRINT.uNight.value; m.mood = r.phase === 'title' ? 'title' : r.phase === 'summary' ? 'mellow' : 'run';
    if (r.phase !== 'paused') m.pump();
    const live = r.phase === 'playing' || r.phase === 'ending' || r.phase === 'picking', amb = live ? 1 : r.phase === 'title' ? 0.16 : 0, bend = 0.55 + 0.45 * clamp(timeScale, 0, 1);

    if (r.phase === 'summary' && this.shown < 2) this.paperwork();

    // Engine: three fake gears, so speed reads as a climbing saw.
    const sp = p.speed, acc = dt > 0 ? (sp - this.wasSpeed) / Math.max(dt * Math.max(timeScale, 0.05), 0.004) : 0; this.wasSpeed = sp;
    this.load += (clamp(acc / 12, -0.4, 1) - this.load) * damp(8, dt);
    const push = Math.max(0, this.load), gear = sp < 6 ? 0 : sp < 12 ? 1 : 2, lo = gear * 6, u = clamp((sp - lo) / (gear === 2 ? 7 : 6), 0, 1.35);
    this.rpm += ((gear ? 0.42 : 0.12) + u * (gear ? 0.58 : 0.8) + (p.drifting ? 0.1 : 0) + (p.boost > 0 ? 0.12 : 0) - this.rpm) * damp(11, dt);
    // Never one held note: it hunts a little, and settles back once you are cruising.
    const f = (80 + this.rpm * 88) * (1 + 0.018 * Math.sin(t * 1.9) + 0.014 * Math.sin(t * 0.73 + 1)) * (1 + 0.06 * this.load) * bend * (p.nitro > 0 ? 1.22 : 1);
    if (gear !== this.lastGear) { if (live && p.alive && p.grounded && this.ok('gear', 0.55)) this.fx.shot('gear', this.sfxBus, this.t, gear > this.lastGear ? 0.42 : 0.3); this.lastGear = gear; }
    // Shut the throttle after pulling hard and the pipe spits; stand on the brakes and they complain.
    if (push > 0.6 && sp > 9) this.pushed = t; else if (this.load < -0.1 && t - this.pushed < 0.5 && live) { this.pushed = 0; if (this.ok('pop', 2.2)) this.fx.shot('pop', this.sfxBus, this.t, 0.4); }
    this.slowT = acc < -15 && p.grounded && !p.drifting && sp > 3 && t > this.bumpT ? this.slowT + dt : 0; if (this.slowT > 0.07 && live && this.ok('squeal', 1.3)) this.fx.shot('squeal', this.sfxBus, this.t, clamp(sp / 14, 0.4, 0.9));
    if ((this.engT -= dt) <= 0) { this.engT = 0.022; // thirty times a second is smoother than the ear
    set(this.engA.frequency, f, 0.025); set(this.engB.frequency, f * 0.502, 0.025); set(this.engLfo.frequency, f * 0.25, 0.025);
    set(this.engLp.frequency, 340 + this.rpm * 420 + push * 900 + (p.nitro > 0 ? 500 : 0)); set(this.exhF.frequency, 500 + this.rpm * 600); set(this.exh.gain, 0.1 + push * 0.35);
    set(this.eng.gain, amb * (p.alive ? (0.085 + 0.1 * push + (p.boost > 0 || p.nitro > 0 ? 0.05 : 0)) * (1 - 0.3 * ctx.settings.music) : 0), 0.09); }
    set(this.whine.frequency, (900 + (CFG.upgrades.nitroTime - p.nitro) * 700) * bend); set(this.whineG.gain, amb * (p.nitro > 0 ? 0.11 : 0), 0.06); 
    const up = !p.grounded && p.y > 0.7; if (up && !this.aloft && live && this.ok('takeoff', 0.4)) this.fx.shot('takeoff', this.sfxBus, this.t); this.aloft = up;
    set(this.windG.gain, amb * (clamp((sp - 9) / 17, 0, 1) * 0.11 + (up ? 0.16 + 0.05 * Math.min(p.y, 3) : 0)), up ? 0.05 : 0.1); // off the ground the engine lets go and the wind has it

    const surf = ctx.map.surface(p.x, p.z), loose = surf === 'dust' || surf === 'sand', slip = p.grounded ? clamp((Math.abs(p.slip) - 2.4) / 8, 0, 1) : 0;
    if (slip > 0.02 !== this.sliding) { this.sliding = slip > 0.02; if (this.sliding) { // no two slides are on the same bit of road
      const g = this.grain; g[0] = 1080 + R() * 420; g[1] = 610 + R() * 190; g[2] = 0.6 + R() * 0.65; set(this.skidF.Q, 2.2 + R() * 2.4, 0.01); set(this.flutter.frequency, 20 + R() * 16, 0.01); } }
    if (slip > 0.3 && !loose && live && p.drifting && this.wasSlip <= 0.3 && this.ok('chirp', 0.6)) this.fx.shot('chirp', this.sfxBus, this.t, 0.75); this.wasSlip = slip;
    set(this.skidF.frequency, (loose ? 520 : this.grain[0] + slip * 900) * bend); set(this.skid.gain, amb * (loose ? 0.1 * clamp(sp / 16, 0, 1) + slip * 0.3 : slip * 0.34));
    if (slip > 0) set(this.sing.frequency, (this.grain[1] + slip * 330 + p.steer * 25) * bend); set(this.singG.gain, amb * (loose ? 0 : slip * 0.07 * this.grain[2]));
    const at = CFG.scooter.boostAt, ch = clamp(p.charge / at[1], 0, 1); set(this.chargeO.frequency, 330 * Math.pow(2, ch * 1.2)); set(this.chargeG.gain, live && p.charge > 0.1 ? 0.03 + 0.04 * ch : 0);
    const hot = p.charge >= at[1] ? 2 : p.charge >= at[0] ? 1 : 0; if (hot > this.hot && live) this.fx.bell(this.sfxBus, this.t, hot > 1 ? 93 : 86, 0.2, 0.16); this.hot = hot;

    // The ring is closing: a heart that quickens, and the band goes under water.
    const bust = r.phase === 'playing' ? clamp(r.bust, 0, 1) : 0; m.squeeze(bust > 0.12 ? bust : 0); this.heartT -= dt;
    if (bust > 0.06 && this.heartT <= 0) { this.heartT = 0.82 - 0.46 * bust; this.fx.heart(this.sfxBus, this.t, 0.45 + 0.55 * bust); }
    // The last ten seconds of an order: once a second, then twice, then it is late.
    const o = r.phase === 'playing' ? r.order : null, left = o ? o.timeLeft : 99, tick = left > 10 ? 0 : left > 4 ? 11 - Math.ceil(left) : left > 0 ? 7 + Math.floor((4 - left) * 2) : 15;
    if (tick > this.tickAt) { if (tick < 15) this.fx.tick(this.sfxBus, this.t, 0.55 + tick * 0.045, tick >= 7 && tick % 2 === 1); else this.fx.run(this.sfxBus, this.t, [70, 63], 0.12, 0.16); }
    this.tickAt = tick;


    let cop: Chaser | null = null, dog: Chaser | null = null, unc: Chaser | null = null, cd = 70, dd = 14, ud = 55;
    if (live && p.alive) for (const c of ctx.chasers) {
      if (c.dead || c.state !== 'chase') continue; const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (c.kind === 'cop' && d < cd) { cd = d; cop = c; } else if (c.kind === 'dogs' && d < dd) { dd = d; dog = c; } else if (c.kind === 'uncle' && d < ud) { ud = d; unc = c; }
    }
    // Somebody chasing you has something to say about it, now and then.
    this.chatT -= dt; if (this.chatT <= 0) { const c = unc && ud < 26 ? unc : cop && cd < 26 ? cop : null; if (c) { this.chatT = 7 + Math.random() * 5; this.say(c.kind as Who, 'go', { x: c.x, z: c.z, g: 0.85 }); } else this.chatT = 1; }
    this.street(dt, live, p.x, p.z, sp, m.night);
    if (cop && t > this.wailT) { const [rate, wide, mid, jump] = this.fx.deal.pick('siren', SIRENS); this.wailT = t + 4.5 + R() * 5; this.wail.type = jump ? 'square' : 'triangle'; set(this.wail.frequency, rate, 0.05); set(this.wailG.gain, wide, 0.05); set(this.wailO.frequency, mid, 0.05); }
    this.follow(this.siren, cop, (0.02 + 0.075 * Math.pow(1 - cd / 70, 2)) * (m.special === 'squad' ? 0.25 : 1)); // the band has the siren then
    this.growlT -= dt; if (dog && this.growlT <= 0) this.growlT = 0.15 + R() * 0.9 + this.voices.growl(this.near(dog.x, dog.z, 1, 1.4), this.t, dog.id, 0.2 + 0.24 * (1 - dd / 14));
    this.follow(this.rev, unc, 0.13 * (1 - ud / 55) * (0.5 + 0.5 * (unc?.alert ?? 0)));
    if (unc) set(this.revO.frequency, (48 + Math.hypot(unc.vx, unc.vz) * 3.4 + unc.alert * 26) * bend, 0.05);
    this.barkT -= dt; if (dog && this.barkT <= 0 && this.ok('bark', 0.3)) { this.barkT = 0.6 + R() * 1.5; this.woof(this.at(dog.x, dog.z), dog.id, 1 + (R() * 2.4 | 0)); }
    this.uncleT -= dt; if (unc && unc.alert > 0.85 && this.uncleT <= 0) { this.uncleT = 2 + R() * 0.8; this.fx.horn('uncle', this.at(unc.x, unc.z, 1.4, 1.8), this.t, unc.id); }
    set(this.train.g.gain, live ? this.trainLevel * 0.9 : 0, 0.1); set(this.train.pan.pan, this.trainPan, 0.1); set(this.clack.g.gain, live ? this.trainLevel * 0.7 : 0, 0.1); set(this.clack.pan.pan, this.trainPan, 0.1);
    if (live && this.trainLevel > 0.12 && !this.trainNear) { this.fx.shot('train', this.ambBus, this.t, 1, 1, true); set(this.joint.frequency, 2.9 + R() * 1.1); } this.trainNear = this.trainLevel > 0.12;

    if (live && t > this.hornT) for (const v of ctx.vehicles) if (v.honk > 0 && t > this.honked[v.id & 255] && Math.abs(v.x - p.x) + Math.abs(v.z - p.z) < 55) {
      this.honked[v.id & 255] = t + 1.6 + R(); this.hornT = t + 0.22 + R() * 0.4; const o = this.at(v.x, v.z, 0.8, 1); // a jam is a conversation, not a siren
      if (v.kind === 'cyclist') this.fx.shot('tring', o, this.t, 0.9, 0.94 + (v.id % 7) / 50); else this.fx.horn(v.kind, o, this.t, v.id); break;
    }
    if (t > this.parkT) { this.parkT = t + 0.5; this.park(t); }
    if (this.gate.size > 120) for (const [k, v] of this.gate) if (v < t - 5) this.gate.delete(k);
  }

  /** Follows the summary on screen: a stamp across the portrait, then the till counting up once the sheet is open. */
  private paperwork(): void {
    const fin = document.querySelector<HTMLElement>('.endrun .fin'); if (!fin) return; const o = this.endBus, t = this.t;
    if (fin.style.visibility === 'hidden') { if (!this.shown) { this.shown = 1; this.fx.stamp(o, t + 0.86); } return; }
    const at = t + 0.42 + (this.shown ? 0.17 : 0); this.shown = 2; this.fx.receipt(o, at); if (this.newBest) this.big('win', o, at + 0.86);
  }

  /** Keeps a running sound on whoever is making it. */
  private follow(l: Loop, c: Chaser | null, g: number): void { const p = this.ctx.player; this.set(l.g.gain, c ? g : 0, 0.12); if (c) this.set(l.pan.pan, clamp(across(c.x - p.x, c.z - p.z) / 26, -0.8, 0.8), 0.08); }
  /** What this corner of the city sounds like when nobody is chasing you: steady layers looked at three times a second, and one small event at a time on top. */
  private street(dt: number, live: boolean, x: number, z: number, sp: number, night: number): void {
    if ((this.bedT -= dt) <= 0) this.bed(live, x, z, night);
    if (!live) return; const wet = PRINT.uWet.value, m = this.music, q = this.zone;
    if ((this.lifeT -= dt) <= 0 && q) {
      const rush = m.special || m.heat >= 4 ? 2 : 1, own = R() < night * 1.3 - 0.15; this.lifeT = (0.9 + R() * 2.1) * rush * (sp > 11 ? 1.5 : 1); this.life(this.fx.deal.pick((own ? 'night' : 'day') + q, (own ? NIGHT : DAY)[q]), wet, sp);
    }
    if ((this.chaiT -= dt) <= 0) { this.chaiT = 1; if ((q === 'market' || q === 'fair' || q === 'oldtown' || q === 'beach') && !m.special) { this.chaiT = 20 + R() * 14; this.say('chai', 'go', { x: x + (R() < 0.5 ? -9 : 9), z: z - 6, g: 0.8, rate: 0.9 + R() * 0.2 }); } }
    if (wet > 0.35 && (this.boomT -= dt) <= 0) { this.boomT = 13 + R() * 16; this.fx.thunder(this.ambBus, this.t, R() * wet); }
  }
  private bed(live: boolean, x: number, z: number, night: number): void {
    const { set } = this, t = this.ac!.currentTime, wet = live ? clamp(PRINT.uWet.value, 0, 1) : 0; this.bedT = 0.3; this.zone = this.ctx.map.zone?.(x, z) ?? ''; this.music.zone = this.zone;
    const b = this.zone ? BED[this.zone] : null, on = live && b ? 1 : 0, ebb = 1 + 0.16 * Math.sin(t * 0.21) + 0.1 * Math.sin(t * 0.083 + 2); // it breathes
    set(this.sea.g.gain, on * (b?.sea ?? 0) * 0.3, 0.7); set(this.rain.g.gain, wet * 0.13 * ebb, 0.6); set(this.hum.g.gain, on * (b?.hum ?? 0) * (0.15 - 0.07 * night) * ebb, 0.8);
    if (!this.murmur && this.voices.murmur) { const mix = this.gain(0.8); for (const l of this.voices.murmur) { const s = this.ac!.createBufferSource(); s.buffer = l; s.loop = true; s.start(); s.connect(mix); } this.murmur = this.loop(mix, this.ambBus); }
    if (this.murmur) set(this.murmur.g.gain, on * (b?.folk ?? 0) * (0.3 - 0.12 * night) * ebb, 0.7);
  }
  /** One thing happens, somewhere off to a side. */
  private life(what: (typeof DAY)[ZoneId][number], wet: number, sp: number): void {
    if (wet > 0.3 && DRY.has(what)) what = wet > 0.6 && R() < 0.4 ? 'frog' : 'drip'; if (what === 'steps' && sp > 7) return; // nobody hears feet over an engine
    const o = this.sides[this.fx.deal.next('side', this.sides.length)], g = 0.3 + R() * 0.3;
    if (what === 'dog') this.voices.bark(o, this.t, (R() * 4) | 0, 1 + ((R() * 3) | 0), 0.05); else if (what === 'horn') this.fx.horn(this.fx.deal.pick('far', ['car', 'auto', 'bus', 'bike', 'tempo', 'car', 'auto'] as const), o, this.t, (R() * 60) | 0, g * 0.22); else this.fx.shot(what, o, this.t, g);
  }
}
