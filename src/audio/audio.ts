import type { Chaser, GameCtx } from '../types';
import { CFG } from '../game/config';
import { BLOWS, type Blow } from '../game/game';
import { clamp, damp } from '../game/math';
import { across } from '../game/view';
import { PRINT } from '../render/print';
import { Kit, saturator, type Make } from './kit';
import { MenuSound } from './menu';
import { Music, type Special } from './music';
import { Sfx } from './sfx';
import { Voices, type Line, type Who } from './voice';

/** A sound that never stops, only gets louder and quieter. */
interface Loop { g: GainNode; pan: StereoPannerNode }
/** The last node of a running sound. While it is silent it is unplugged, and the browser stops working out everything behind it. */
interface Plug { node: AudioNode; to: AudioNode; in: boolean; off: number }

/** Sounds with dozens of parts, printed early so that the worst moment of a run is not also its worst frame. */
const big = (f: (s: Sfx, o: AudioNode, t: number) => void): Make => (k, o, t) => f(new Sfx(k), o, t);
const BIG: Record<string, [number, Make]> = {
  wreck0: [0.9, big((s, o, t) => s.wreck(o, t))], wreck1: [0.9, big((s, o, t) => s.wreck(o, t))],
  callcop: [1.6, big((s, o, t) => s.call(o, t, 'cop'))], calldogs: [1.9, big((s, o, t) => s.call(o, t, 'dogs'))], calluncle: [1.8, big((s, o, t) => s.call(o, t, 'uncle'))], callrival: [1.6, big((s, o, t) => s.call(o, t, 'rival'))],
  ...Object.fromEntries((['crash', 'chaser', 'perfect', 'special', 'bust', 'final'] as const).map((c) => [`blow${c}`, [1.1, big((s, o, t) => s.blow(o, t, BLOWS[c][0] + BLOWS[c][1], c))] as [number, Make]])),
  won: [1.9, big((s, o, t) => s.callEnd(o, t, true))], win: [2.4, big((s, o, t) => s.win(o, t))], prize: [2.1, big((s, o, t) => s.prize(o, t))],
};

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
  private pans: StereoPannerNode[] = []; private panGain: GainNode[] = []; private panI = 0;
  private engA!: OscillatorNode; private engB!: OscillatorNode; private engLfo!: OscillatorNode; private engAm!: GainNode; private engLp!: BiquadFilterNode; private eng!: GainNode; private exh!: GainNode; private exhF!: BiquadFilterNode;
  private skid!: GainNode; private skidF!: BiquadFilterNode; private sing!: OscillatorNode; private singG!: GainNode; private whine!: OscillatorNode; private whineG!: GainNode; private windG!: GainNode; private chargeO!: OscillatorNode; private chargeG!: GainNode;
  private siren!: Loop; private growl!: Loop; private rev!: Loop; private revO!: OscillatorNode; private train!: Loop;
  private gate = new Map<string, number>();
  private rpm = 0; private load = 0; private wasSpeed = 0; private hot = 0; private heartT = 0; private tickAt = 0; private barkT = 0; private uncleT = 0; private trainLevel = 0; private trainPan = 0;

  private menu: MenuSound | null = null; private idling = false;
  private aloft = false; private asleep = false; private newBest = false; /** the summary's paperwork: 0 nothing seen yet, 1 the portrait is up, 2 the till has rung */ private shown = 2; private voices!: Voices; private ambBus!: GainNode; private voxBus!: GainNode; private voxTo!: BiquadFilterNode;
  private sea!: Loop; private rain!: Loop; private murmur: Loop | null = null; private clack!: Loop;
  private zone = ''; private zoneT = 0; private chain = 0; private talkEnd = 0; private talkRank = 0; private dipTo = 1; private dipEnd = 0; private chatT = 5; private chaiT = 8; private bellT = 14; private bugT = 0; private gullT = 6; private boomT = 5; private trainNear = false; private last = new Map<AudioParam, number>(); private plugs = new Map<AudioParam, Plug>(); private parkT = 0;

  constructor(private ctx: GameCtx) {
    this.wire(); this.ready();
    // Phones only unlock sound from a finished touch, and may take it away again after a call: any later gesture brings it back.
    for (const k of ['pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(k, () => this.unlock(), { capture: true, passive: true });
    // Keyboard confirms blip through the bus; a real click or tap has no event of its own.
    window.addEventListener('click', (e) => { if (e.isTrusted && (e.target as Element | null)?.closest?.('button')) this.blip('ok'); }, { capture: true, passive: true });
  }

  /** Opening the sound card can take a third of a second, so it is done behind the loading screen, and the first tap only has to wake it. */
  private spare: AudioContext | null = null;
  private ready(): AudioContext | null {
    try { const ac = new AudioContext({ latencyHint: 'interactive' }); void ac.suspend().catch(() => {}); this.ac = ac; this.build(ac); return this.spare = ac; } catch { return null; } finally { this.ac = null; }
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
    this.kit = new Kit(ac); this.fx = new Sfx(this.kit);
    const m = masterChain(ac); m.out.connect(ac.destination); this.main = this.gain(1); this.main.connect(m.input); this.hole = this.gain(1); this.hole.connect(this.main);
    this.sfxBus = this.gain(1); this.worldBus = this.gain(1); this.musicBus = this.gain(1); this.duck = this.gain(1);
    this.uiBus = this.gain(1); this.uiBus.connect(this.main); this.endBus = this.gain(1); this.endBus.connect(this.hole);
    this.worldBus.connect(this.sfxBus).connect(this.hole); this.duck.connect(this.musicBus).connect(this.hole);
    this.ambBus = this.gain(1); this.ambBus.connect(this.sfxBus); this.voxBus = this.gain(0.9); this.voxTo = this.filter('highpass', 180); this.voxBus.connect(this.voxTo).connect(this.sfxBus);
    this.music = new Music(ac, this.duck, this.kit); this.voices = new Voices(this.kit, (ch) => this.music.walls(ch), ac instanceof OfflineAudioContext); this.music.start(); this.music.rehearse();
    for (const [k, [sec, make]] of Object.entries(BIG)) this.kit.print(k, sec, make);
    for (let i = 0; i < 14; i++) { const p = ac.createStereoPanner(), g = this.gain(1); g.connect(p).connect(this.worldBus); this.pans.push(p); this.panGain.push(g); }

    const noise = ac.createBufferSource(); noise.buffer = this.kit.noise; noise.loop = true; noise.start();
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
    const flutter = this.osc('sine', 27), fg = this.gain(24); flutter.connect(fg).connect(this.sing.frequency);
    this.chargeO = this.osc('triangle', 440); this.chargeG = this.gain(0); this.chargeO.connect(this.chargeG); this.plug(this.chargeG, this.chargeG, this.worldBus);

    const s = this.osc('square', 760), wail = this.osc('triangle', 0.62), wg = this.gain(270), sl = this.filter('lowpass', 1300, 0.8); wail.connect(wg).connect(s.frequency); s.connect(sl); this.siren = this.loop(sl, this.worldBus);
    const gr = this.osc('sawtooth', 74), gl = this.osc('sine', 23), gm = this.gain(0.5), gd = this.gain(0.5), gf = this.filter('lowpass', 520, 4); gl.connect(gd).connect(gm.gain); gr.connect(gf).connect(gm); this.growl = this.loop(gm, this.worldBus);
    this.revO = this.osc('sawtooth', 62); const rf = this.filter('lowpass', 480, 3); this.revO.connect(rf); this.rev = this.loop(rf, this.worldBus);
    const tf = this.filter('lowpass', 170, 0.8), tm = this.gain(0.6), tl = this.osc('square', 3.4), tg = this.gain(0.35), tgl = this.filter('lowpass', 30); tl.connect(tgl).connect(tg).connect(tm.gain); noise.connect(tf).connect(tm); this.train = this.loop(tm, this.worldBus);
    const seaM = this.gain(0.6), swell = this.osc('sine', 0.13), sg = this.gain(0.4), seaF = this.filter('bandpass', 620, 0.4); swell.connect(sg).connect(seaM.gain); noise.connect(seaF).connect(seaM); this.sea = this.loop(seaM, this.ambBus);
    const drops = this.filter('highpass', 1700, 0.5), roof = this.filter('bandpass', 760, 0.7), rm = this.gain(0.55), rr = this.gain(0.7); noise.connect(drops).connect(rm); noise.connect(roof).connect(rr); const wet = this.gain(1); rm.connect(wet); rr.connect(wet); this.rain = this.loop(wet, this.ambBus);
    const cf = this.filter('bandpass', 1100, 1.6), cm = this.gain(0), co = this.osc('sine', 3.4), cs = ac.createWaveShaper(); cs.curve = Float32Array.from({ length: 65 }, (_, i) => Math.max(0, i / 32 - 1) ** 6); co.connect(cs).connect(cm.gain); noise.connect(cf).connect(cm); this.clack = this.loop(cm, this.worldBus); // wheels over a joint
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

  /** A placed output: panned by where it is on the turned picture, quieter with distance. */
  private at(x: number, z: number, level = 1): GainNode {
    const p = this.ctx.player, dx = x - p.x, d = Math.hypot(dx, z - p.z), i = (this.panI = (this.panI + 1) % this.pans.length), t = this.ac!.currentTime;
    this.pans[i].pan.setValueAtTime(clamp(across(dx, z - p.z) / 26, -0.85, 0.85), t);
    this.panGain[i].gain.setValueAtTime((level * (this.title ? 0.25 : 1)) / (1 + (d / 13) * (d / 13)), t); return this.panGain[i];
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
    const out = o.x === undefined ? this.voxBus : this.near(o.x, o.z!, 1.5), d = this.voices.say(out, u, who, line, (o.g ?? 1) * 0.62, o.rate); if (!d) return;
    this.talkEnd = u + d + (rank > 1 ? 0.6 : 1.4); this.talkRank = rank; if (!o.after) this.dip(0.62, 0.2, d * 0.8);
  }
  private big(key: string, o: AudioNode, t: number): void { this.kit.hit(key, BIG[key][0], o, t, 1, BIG[key][1]); }
  /** Voices carry further than bumps do. */
  private near(x: number, z: number, level: number): GainNode { const d = Math.hypot(x - this.ctx.player.x, z - this.ctx.player.z); return this.at(x, z, level * Math.min(3, 1 + (d / 13) ** 2) / (1 + d / 30)); }

  /** The poster is silent: a crack of the hit gets out, then nothing at all, then the press lands and the street comes back under it. */
  private dropout(cause: Blow, hush: number): void {
    if (!this.ok('blow', 1)) return; const now = this.ac!.currentTime, g = this.hole.gain; this.big('blow' + cause, this.uiBus, now + 0.02);
    g.cancelScheduledValues(now); g.setValueAtTime(1, now); g.setValueAtTime(1, now + 0.02); g.linearRampToValueAtTime(0, now + 0.032); g.setValueAtTime(0, now + 0.02 + hush); g.linearRampToValueAtTime(1, now + 0.05 + hush);
  }

  private blip(kind: 'move' | 'ok' | 'back'): void { if (this.ok('ui', 0.03)) this.fx.run(this.uiBus, this.t, kind === 'ok' ? [74, 81] : kind === 'back' ? [74, 69] : [78], 0.045, kind === 'move' ? 0.2 : 0.18, 'triangle', 0.05); }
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
      if (this.music.stopped && (e.phase === 'summary' || e.phase === 'title')) { this.music.mood = e.phase === 'title' ? 'title' : 'mellow'; this.music.rewind(); }
      if (e.phase === 'paused') this.fx.paper(this.uiBus, this.t, 0.7); this.dipEnd = 0;
      this.sfxBus.gain.setTargetAtTime(e.phase === 'paused' ? 0 : 1, t, 0.03); this.duck.gain.cancelScheduledValues(t); this.duck.gain.setTargetAtTime(e.phase === 'paused' ? 0 : 1, t, 0.04);
    });
    bus.on('runStart', () => { this.menuIdle(false); if (!this.ac) return; this.hush(); this.gate.clear(); this.newBest = false; this.chain = this.talkEnd = 0; this.chatT = 6; this.chaiT = 7; this.music.special = ''; this.music.mood = 'run'; this.music.heat = Math.floor(ctx.run.heat); this.music.night = 0; this.music.rewind(); this.barkT = this.uncleT = this.heartT = this.tickAt = this.hot = 0; });
    bus.on('impact', (e) => {
      if (!this.ok('impact', 0.05)) return; const s = clamp(e.strength / 16, 0.1, 1.2);
      this.fx.impact(this.at(e.x, e.z), this.t, s, e.with === 'cow' || e.with === 'chaser'); if (s > 0.55 && !this.title) this.dip(0.4, 0.12);
    });
    bus.on('scrape', (e) => { if (this.ok('scrape', 0.07)) this.kit.hiss(this.at(e.x, e.z), this.t, { f: 2200 + Math.random() * 1500, q: 4, g: 0.28, a: 0.01, d: 0.09 }); });
    bus.on('playerHurt', () => { if (this.ok('hurt', 0.2)) this.fx.run(this.sfxBus, this.t + 0.05, [67, 63, 58], 0.07, 0.2, 'square'); });
    bus.on('bite', (e) => { if (this.ok('bite', 0.12)) { this.fx.snap(this.at(e.x, e.z), this.t); this.dip(0.6, 0.1); } });
    bus.on('nearMiss', (e) => { if (this.ok('near', 0.08)) { this.fx.whoosh(this.at(e.x, e.z, 1.35), this.t, e.count); if (!this.title) this.dip(0.7, 0.12); if (e.count > 1 || Math.random() < 0.4) this.jeer(); } });
    bus.on('drift', (e) => { if (e.seconds > CFG.score.driftMin && this.ok('drift', 0.1)) this.kit.tone(this.sfxBus, this.t, { type: 'triangle', f: 900, to: 1350, glide: 0.04, g: 0.13, d: 0.06 }); });
    bus.on('driftBoost', (e) => { if (!this.ok('boost', 0.1) || this.title) return; this.kit.hiss(this.sfxBus, this.t, { f: 500, to: 3600, q: 0.9, g: 0.6 + e.tier * 0.18, a: 0.02, d: 0.24 + e.tier * 0.08 }); this.kit.tone(this.sfxBus, this.t, { type: 'sawtooth', f: 90, to: 190 + e.tier * 60, glide: 0.18, g: 0.18 + e.tier * 0.06, a: 0.008, d: 0.24, lp: 1300 }); this.fx.run(this.sfxBus, this.t, e.tier > 1 ? [74, 78, 81, 86] : [74, 81], 0.045, 0.2); });
    bus.on('blow', (e) => this.dropout(e.cause, e.seconds));
    bus.on('bigAir', (e) => { if (this.title || !this.ok('bigair', 0.4)) return; this.fx.touchdown(this.sfxBus, this.t, clamp((e.seconds - 0.6) / 1.2, 0, 1)); this.dip(0.5, 0.16); });
    bus.on('splash', () => { if (!this.title && this.ok('splash', 0.5)) { this.fx.splash(this.sfxBus, this.t); this.dip(0.4, 0.3, 0.3); } });
    bus.on('land', (e) => { if (this.ok('land', 0.1)) this.fx.thud(this.at(e.x, e.z), this.t, clamp(e.strength / 9, 0, 1)); });
    bus.on('propBreak', (e) => { if (this.ok('prop', 0.045)) this.fx.smash(this.at(e.x, e.z, 0.85), this.t, e.kind); });
    bus.on('horn', () => { if (this.ok('horn', 0.2)) this.fx.toot(this.sfxBus, this.t, ctx.run.upgrades.includes('airhorn')); });
    bus.on('redLight', () => { if (this.ok('red', 0.5)) { this.kit.tone(this.sfxBus, this.t, { type: 'square', f: 988, g: 0.09, d: 0.03, hold: 0.02, lp: 3000 }); this.kit.hiss(this.sfxBus, this.t + 0.06, { type: 'highpass', f: 3000, g: 0.3, d: 0.05 }); } });
    bus.on('heat', (e) => { if (this.title || !this.ok('heat', 0.5)) return; if (e.up) this.fx.heatUp(this.sfxBus, this.t, e.level); else this.fx.run(this.sfxBus, this.t, [69, 66, 62], 0.08, 0.12); });
    // A late-shift special brings its own fanfare in the same moment, and then nobody else gets one.
    bus.on('chaserSpawn', (e) => queueMicrotask(() => { if (this.ac && this.ac.currentTime < this.gate.get('special')!) return; const c = e.chaser; if (!this.ok('spawn' + c.kind, 0.6)) return; if (e.announced) { this.fx.sting(this.sfxBus, this.t + (c.kind === 'cop' ? 0.45 : 0.05), c.kind); this.dip(0.45, 0.35); } if (e.announced && c.kind !== 'dogs') this.say(c.kind, 'go', { x: c.x, z: c.z, rank: 2, after: c.kind === 'cop' ? 1.35 : 1 }); if (c.kind === 'cop') this.fx.whistle(this.sfxBus, this.t); else if (c.kind === 'uncle') this.fx.honk(this.at(c.x, c.z, 1.6), this.t, 246, 0.75); else if (c.kind === 'rival' && !e.announced) this.fx.run(this.sfxBus, this.t, [86, 85, 82, 81], 0.06, 0.15, 'square'); }));
    bus.on('chaserWake', (e) => { if (e.chaser.kind === 'dogs' && this.ok('wake', 0.25)) { this.woof(this.at(e.chaser.x, e.chaser.z, 1.3), e.chaser.id, 3); if (!this.title) this.dip(0.55, 0.25); } });
    bus.on('chaserWreck', (e) => { if (!this.ok('wreck', 0.1)) return; const o = this.at(e.x, e.z, 1.15); if (e.chaser.kind === 'dogs') this.fx.yelp(o, this.t); else { this.big('wreck' + (Math.random() * 2 | 0), o, this.t); this.dip(0.3, 0.16); this.fx.run(this.sfxBus, this.t + 0.16, [74, 78, 81], 0.05, 0.16); this.say(e.chaser.kind as Who, 'ouch', { x: e.x, z: e.z, rank: 2, after: 0.3 }); } });
    bus.on('orderNew', () => { if (ctx.run.time > 0.5 && this.ok('order', 0.3)) { this.fx.bell(this.sfxBus, this.t, 81, 0.22, 0.25); this.fx.bell(this.sfxBus, this.t + 0.09, 86, 0.22, 0.25); this.fx.bell(this.sfxBus, this.t + 0.24, 81, 0.18, 0.3); } });
    bus.on('orderPickup', () => { if (this.ok('pickup', 0.3)) { this.fx.stamp(this.sfxBus, this.t); this.fx.run(this.sfxBus, this.t + 0.03, [69, 74, 78], 0.06, 0.3); } });
    bus.on('orderNear', () => { if (this.ok('ordernear', 1)) this.fx.run(this.sfxBus, this.t, [81, 81], 0.1, 0.1); });
    bus.on('orderDamage', (e) => { if (e.amount > 2 && this.ok('damage', 0.18)) { this.kit.hiss(this.sfxBus, this.t, { type: 'lowpass', f: 900, to: 250, q: 5, g: 0.35, a: 0.004, d: 0.12 }); this.kit.tone(this.sfxBus, this.t, { f: 260, to: 130, g: 0.18, d: 0.12 }); } });
    bus.on('orderStolen', () => { if (this.ok('stolen', 0.5)) { this.fx.run(this.sfxBus, this.t, [81, 78, 75, 70], 0.09, 0.22, 'square', 0.12); this.dip(0.45, 0.25); this.chain = 0; this.say('rival', 'go', { rank: 2, after: 0.4 }); } });
    bus.on('orderRecovered', () => { if (this.ok('recover', 0.5)) this.fx.run(this.sfxBus, this.t, [70, 74, 78, 86], 0.07, 0.22); });
    bus.on('orderDone', (e) => {
      if (!this.ok('done', 0.4)) return; const r = e.result;
      if (r.delivered) {
        this.fx.delivered(this.sfxBus, this.t, r.outcome === 'perfect', this.chain++); this.dip(0.45, 0.35, 0.5); let h = 0; for (const c of r.spec?.customer ?? '') h = (h * 31 + c.charCodeAt(0)) % 97;
        const glad = r.stars >= 4 || r.outcome === 'perfect'; this.say(glad ? 'glad' : 'cross', 'win', { rank: 2, after: 0.62, rate: 0.84 + (h / 97) * 0.34, g: glad ? 1 : 0.9 });
      } else { this.chain = 0; this.fx.brass(this.sfxBus, this.t, [58, 61], 0.12); this.fx.brass(this.sfxBus, this.t + 0.24, [54, 57], 0.35); }
    });
    bus.on('bank', (e) => { if (this.ok('bank', 0.4)) this.fx.bank(this.sfxBus, this.t + 0.72, e.tier); });
    bus.on('special', (e) => { // the call, then their own tune until it is settled
      if (!this.ok('special', 1)) return; this.gate.set('popup', this.ac!.currentTime + 0.8); this.big('call' + e.kind, this.sfxBus, this.t); this.dip(0.3, 0.3, 1); this.music.special = ({ uncle: 'convoy', cop: 'squad', dogs: 'dogs', rival: 'fleet' } as const)[e.kind] satisfies Special;
      if (e.kind === 'dogs') this.voices.howl(this.voxBus, this.t + 1.3, 0.4); else this.say(e.kind, 'go', { rank: 3, after: 1.5, g: 1.15 });
    });
    bus.on('specialEnd', (e) => { this.music.special = ''; if (!this.ok('specialEnd', 1)) return; this.gate.set('popup', this.ac!.currentTime + 0.8); if (e.wiped) this.big('won', this.sfxBus, this.t); else this.fx.callEnd(this.sfxBus, this.t, false); this.dip(0.4, 0.3, 0.7); if (e.wiped) for (let i = 0; i < 5; i++) this.voices.say(this.voxBus, this.t + 0.5 + i * 0.05, 'crowd', 'win', 0.13, 0.78 + i * 0.13); });
    bus.on('district', (e) => { this.zone = e.zone; if (!this.title && this.ok('place', 2)) this.fx.place(this.sfxBus, this.t, e.first); });
    bus.on('lesson', (e) => { if (!this.ok('lesson' + +e.done, 0.3)) return; this.fx.lesson(this.sfxBus, this.t, e.done); if (e.done) this.dip(0.6, 0.2, 0.25); });
    bus.on('popup', (e) => { // a small tick beside the words; the big events bring their own sound
      if (this.title || e.tone === 'info' || !this.ok('popup', 0.35)) return;
      if (e.tone === 'good') { this.fx.bell(this.sfxBus, this.t + 0.02, 86, 0.1, 0.12); this.fx.bell(this.sfxBus, this.t + 0.08, 90, 0.1, 0.2); }
      else this.kit.tone(this.sfxBus, this.t + 0.02, { type: 'square', f: 156, to: 110, glide: 0.1, g: 0.13, d: 0.12, lp: 900 });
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
      if (!this.ok('end', 0.5)) return; const t = this.t + 0.12, o = this.endBus, f = this.fx; this.music.drop(); this.newBest = e.isBest;
      if (e.cause === 'wrecked') { this.big('wreck0', o, this.t); f.sad(o, t + 0.5); }
      else if (e.cause === 'busted') { f.whistle(o, t); f.brass(o, t + 0.62, [57, 63], 0.1); f.brass(o, t + 0.8, [56, 62], 0.1); f.brass(o, t + 0.98, [50, 57], 0.5); f.stamp(o, t + 1.3); this.talkEnd = 0; this.voices.say(o, t + 1.45, 'cop', 'win', 0.45); }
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
    set(this.engA.frequency, f, 0.02); set(this.engB.frequency, f * 0.502, 0.02); set(this.engLfo.frequency, f * 0.25, 0.02);
    set(this.engLp.frequency, 340 + this.rpm * 420 + push * 900 + (p.nitro > 0 ? 500 : 0)); set(this.exhF.frequency, 500 + this.rpm * 600); set(this.exh.gain, 0.1 + push * 0.35);
    set(this.eng.gain, amb * (p.alive ? (0.085 + 0.1 * push + (p.boost > 0 || p.nitro > 0 ? 0.05 : 0)) * (1 - 0.3 * ctx.settings.music) : 0), 0.09);
    set(this.whine.frequency, (900 + (CFG.upgrades.nitroTime - p.nitro) * 700) * bend); set(this.whineG.gain, amb * (p.nitro > 0 ? 0.11 : 0), 0.06); 
    const up = !p.grounded && p.y > 0.7; if (up && !this.aloft && live && this.ok('takeoff', 0.4)) this.fx.takeoff(this.sfxBus, this.t); this.aloft = up;
    set(this.windG.gain, amb * (clamp((sp - 9) / 17, 0, 1) * 0.11 + (up ? 0.16 + 0.05 * Math.min(p.y, 3) : 0)), up ? 0.05 : 0.1); // off the ground the engine lets go and the wind has it

    const surf = ctx.map.surface(p.x, p.z), loose = surf === 'dust' || surf === 'sand', slip = p.grounded ? clamp((Math.abs(p.slip) - 2.4) / 8, 0, 1) : 0;
    set(this.skidF.frequency, (loose ? 520 : 1250 + slip * 900) * bend); set(this.skid.gain, amb * (loose ? 0.1 * clamp(sp / 16, 0, 1) + slip * 0.3 : slip * 0.34));
    set(this.sing.frequency, (690 + slip * 330 + p.steer * 25) * bend); set(this.singG.gain, amb * (loose ? 0 : slip * 0.07));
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
    const pan = (l: Loop, c: Chaser | null, g: number) => { set(l.g.gain, c ? g : 0, 0.12); if (c) set(l.pan.pan, clamp(across(c.x - p.x, c.z - p.z) / 26, -0.8, 0.8), 0.08); };
    // Somebody chasing you has something to say about it, now and then.
    this.chatT -= dt; if (this.chatT <= 0) { const c = unc && ud < 26 ? unc : cop && cd < 26 ? cop : null; if (c) { this.chatT = 7 + Math.random() * 5; this.say(c.kind as Who, 'go', { x: c.x, z: c.z, g: 0.85 }); } else this.chatT = 1; }
    this.street(dt, live, p.x, p.z, m.night);
    pan(this.siren, cop, (0.02 + 0.075 * Math.pow(1 - cd / 70, 2)) * (m.special === 'squad' ? 0.25 : 1)); // the band has the siren then
    pan(this.growl, dog, 0.18 * (1 - dd / 14)); pan(this.rev, unc, 0.13 * (1 - ud / 55) * (0.5 + 0.5 * (unc?.alert ?? 0)));
    if (unc) set(this.revO.frequency, (48 + Math.hypot(unc.vx, unc.vz) * 3.4 + unc.alert * 26) * bend, 0.05);
    this.barkT -= dt; if (dog && this.barkT <= 0 && this.ok('bark', 0.3)) { this.barkT = 0.45 + Math.random() * 0.9; this.woof(this.at(dog.x, dog.z), dog.id, 1 + (Math.random() * 2.4 | 0)); }
    this.uncleT -= dt; if (unc && unc.alert > 0.85 && this.uncleT <= 0) { this.uncleT = 2.2; this.fx.honk(this.at(unc.x, unc.z, 1.4), this.t, 246, 0.5); }
    set(this.train.g.gain, live ? this.trainLevel * 0.9 : 0, 0.1); set(this.train.pan.pan, this.trainPan, 0.1); set(this.clack.g.gain, live ? this.trainLevel * 0.7 : 0, 0.1); set(this.clack.pan.pan, this.trainPan, 0.1);
    if (live && this.trainLevel > 0.12 && !this.trainNear) this.fx.trainHorn(this.ambBus, this.t); this.trainNear = this.trainLevel > 0.12;

    if (live) for (const v of ctx.vehicles) if (v.honk > 0 && Math.abs(v.x - p.x) + Math.abs(v.z - p.z) < 55 && this.ok('v' + v.id, 1.4) && this.ok('traffic', 0.16)) {
      const b = v.kind === 'bus' ? 185 : v.kind === 'tempo' ? 262 : v.kind === 'auto' ? 440 : v.kind === 'bike' ? 494 : v.kind === 'cyclist' ? 0 : 349 + (v.id % 3) * 26, o = this.at(v.x, v.z, 0.8);
      if (b) { this.fx.honk(o, this.t, b, 0.09); if (v.id % 2) this.fx.honk(o, this.t + 0.2, b, 0.12); } else { this.fx.bell(o, this.t, 100, 0.25, 0.2); this.fx.bell(o, this.t + 0.12, 100, 0.25, 0.3); }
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
  /** What this corner of the city sounds like when nobody is chasing you. */
  private street(dt: number, live: boolean, x: number, z: number, night: number): void {
    const { set, music: m, ambBus: o } = this, P = PRINT as unknown as Record<string, { value: unknown } | undefined>, wet = live ? clamp(Number((P.uRain ?? P.uWet)?.value ?? 0), 0, 1) : 0;
    if ((this.zoneT -= dt) <= 0) { this.zoneT = 0.3; this.zone = this.ctx.map.zone?.(x, z) ?? ''; m.zone = this.zone; }
    const q = this.zone, day = 1 - night, coast = q === 'beach' ? 1 : q === 'harbour' ? 0.7 : 0, busy = q === 'market' || q === 'fair' ? 1 : q === 'oldtown' ? 0.6 : q === 'maidan' ? 0.4 : q === 'main' || q === 'hub' ? 0.18 : 0;
    set(this.sea.g.gain, live ? coast * 0.34 : 0, 0.7); set(this.rain.g.gain, wet * 0.13, 0.6);
    if (!this.murmur && this.voices.murmur) { const s = this.ac!.createBufferSource(); s.buffer = this.voices.murmur; s.loop = true; s.start(); this.murmur = this.loop(s, o); }
    if (this.murmur) set(this.murmur.g.gain, live ? busy * (0.32 - 0.12 * night) : 0, 0.7);
    if (!live) return;
    if ((this.bugT -= dt) <= 0) { this.bugT = 0.32 + Math.random() * 0.5; if (night > 0.4 && wet < 0.3 && busy < 0.5) this.fx.chirp(o, this.t, 0.045 * (coast ? 0.5 : 1), (Math.random() * 3) | 0); }
    if ((this.gullT -= dt) <= 0) { this.gullT = 9 + Math.random() * 9; if (coast && day > 0.5) this.fx.gull(this.at(x + (Math.random() - 0.5) * 40, z - 14, 0.8), this.t); }
    if ((this.bellT -= dt) <= 0) { this.bellT = 24 + Math.random() * 20; if (q === 'market' || q === 'street' || q === 'oldtown') this.fx.temple(this.at(x + (Math.random() - 0.5) * 50, z - 16, q === 'oldtown' ? 1.1 : 0.6), this.t); }
    if ((this.chaiT -= dt) <= 0) { this.chaiT = 1; if ((busy >= 0.6 || q === 'beach') && !m.special) { this.chaiT = 20 + Math.random() * 14; this.say('chai', 'go', { x: x + (Math.random() < 0.5 ? -9 : 9), z: z - 6, g: 0.8 }); } }
    if (wet > 0.35 && (this.boomT -= dt) <= 0) { this.boomT = 13 + Math.random() * 16; this.fx.thunder(o, this.t, Math.random() * wet); }
  }
}
