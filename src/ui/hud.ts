/** The edge of the sheet: everything on screen while riding. Reads the run, writes only what changed. */
import * as THREE from 'three';
import type { ActiveOrder, Chaser, ChaserKind, GameCtx, OrderResult, Review, UpgradeId } from '../types';
import type { Store } from '../save/store';
import type { FlowField } from '../world/flow';
import { across, downward } from '../game/view';
import { RIDER } from '../render/views';
import { UPGRADE_INFO } from '../play/upgrades';
import { KIND_COLOUR, KIND_ICON, UPGRADE_ART, bagIcon, scooterIcon, stars } from './art';
import { Callouts, SLAM, worth } from './callout';
import './callout.css';
import './hud.css';
import { type Refs, bump, css, el, isCalm, play, refs, text } from './dom';
import { Berth, bar, digits, flag } from './live';
import { goalsCard } from './cards';
import { proof } from './proof';
import type { Progress } from '../play/progress-run';
import { BUMP_WORDS, HIT_WORDS, KIND_SHORT, STAMP_WORDS, TRAIT_WORDS, esc, money } from './words';

const v3 = new THREE.Vector3();
const MAX_TABS = 5, PULL = 'cubic-bezier(.1,.9,.2,1)';
const HEAT_INK = ['#ffae1f', '#ffae1f', '#f08a2c', '#e2603f', '#e8342f'];
/** desk: a monitor. port: taller than wide. land: a phone on its side. */
type Kind = 'desk' | 'port' | 'land';
type Edge = 'l' | 'r' | 't' | 'b';

interface Tab { root: HTMLElement; icon: HTMLElement; kind: ChaserKind | null; edge: Edge | ''; at: number; /** where it was last written, in tenths of a pixel */ x: number; y: number; /** whose tab this is, NaN when nobody's */ who: number }
/** Something printed on the sheet that tabs keep clear of, while it does or does not wear a class. */
interface Print { e: HTMLElement; cls: string; when: boolean }
/** One tab per dog pack, one per any other chaser. */
const whose = (c: Chaser): number => (c.kind === 'dogs' ? -2 - c.packId : c.id);
const metres = (n: number): string => (n < 0 ? '' : `${n} m`), times = (n: number): string => `x${(n / 10).toFixed(1)}`, clock = (n: number): string => (n > 0 ? String(n) : `+${-n}`);

export class Hud {
  readonly root: HTMLElement;
  private k: Refs; private kind: Kind = 'desk'; private p = 1;
  private w = 1; private h = 1;
  private calls: Callouts; private tabs: Tab[] = []; private edges: HTMLCanvasElement;
  private shown = 0; private hurtT = 0; private payT = 0; private endT = 0; private doneT = 0; private pay = 0;
  /** seconds left awake, frozen with the game because they only run down in update */
  private noteT = 0; private rideT = 0; private kitT = 0; private lostT = 0; private lost = ''; private hit = '';
  private fresh = false; private noteAfter: ActiveOrder | null = null; private noteOf: ActiveOrder | null = null; private bested = false;
  private near: (Chaser | null)[] = new Array(MAX_TABS).fill(null); private nearD = new Float32Array(MAX_TABS);
  private steps: HTMLElement[] = []; private hpEls: HTMLElement[] = []; private passiveCount = -1; private heldId: UpgradeId | null = null; private lit = 0;
  private cause = ''; private goalsWait = false; private sx = 0; private sy = 0;
  /** left, top, right, bottom of everything printed, and how many of them */
  private boxes = new Float64Array(4 * 48); private boxN = 0; private boxT = 0; private prints: Print[]; private outer: Print[] = []; private berth = new Berth();
  /** a tab wanted a place, so the boxes have to be fresh */
  private seek = false; private best = 0; private payEl: Element | null = null; private goal: object | null = null;
  /** where the money box was last measured, so paying out forces no layout */
  private cashBox: DOMRect | null = null;

  constructor(private ctx: GameCtx, private store: Store, private progress: Progress) {
    this.root = el(`<div class="hud" hidden><canvas class="hd-edge"></canvas>
      <div class="arrows" data-k="arrows"></div>
      <div class="hd-note" data-k="note"></div>
      <div class="slip gone" data-k="slip"><div class="hd-sec" data-k="cell"><b data-k="sec"></b><i class="hd-bag">${bagIcon}</i><i class="hd-foe" data-k="foe"></i><svg class="hd-tick" viewBox="0 0 40 40" aria-hidden="true"><path class="ok" d="M7 21L17 31L34 10"/><path class="no" d="M9 9L31 31M31 9L9 31"/></svg></div>
        <div class="hd-dst"><small data-k="todo"></small><b data-k="dest"></b><span data-k="m"></span></div><div class="hd-rule"><i data-k="rule"></i></div></div>
      <div class="heat" data-k="heat" role="img" aria-label="Heat">${HEAT_INK.map((c, i) => `<i style="--c:${c};--d:${14 + i * 8}%"><u></u></i>`).join('')}</div>
      <div class="cash" data-k="cash"><small>Rs</small><b data-k="earn">0</b></div>
      <div class="mult" data-k="mult"><svg viewBox="0 0 84 84" aria-hidden="true"><circle class="hd-slip" data-k="off" cx="42" cy="42" r="33"/><circle class="hd-disc" cx="42" cy="42" r="32"/><path class="hd-cross" d="M42 0V12M42 72V84M0 42H12M72 42H84"/><path class="hd-cross two" d="M42 0V12M42 72V84M0 42H12M72 42H84"/><circle class="hd-hold" data-k="hold" cx="42" cy="42" r="28" pathLength="100" stroke-dasharray="100" transform="rotate(-90 42 42)"/></svg><small>Pay</small><b data-k="multN">x1.0</b></div>
      <div class="hd-lost" data-k="lost"></div>
      <div class="ride" data-k="ride">${scooterIcon}<div class="hp" data-k="hp"></div><div class="hd-food" data-k="bagrow">${bagIcon}<div class="bag"><i data-k="bag"></i></div></div></div>
      <div class="passives" data-k="passives"></div>
      <div class="held" data-k="held" hidden><i class="hd-plate"></i><i class="hd-art" data-k="heldArt"></i><i class="hd-cover"><u data-k="charge"></u></i><kbd>E</kbd><span data-k="heldName"></span></div>
      <div class="pull" data-k="pull"><b>Pull away!</b><i><u data-k="bust"></u></i></div>
      <div class="fly" data-k="fly"></div>
      <div class="slam" data-k="slam"></div>
    </div>`);
    const k = (this.k = refs(this.root)); this.edges = this.root.querySelector('.hd-edge')!;
    this.steps = [...k.heat.querySelectorAll<HTMLElement>('u')];
    for (let i = 0; i <= MAX_TABS; i++) {
      const a = el(i ? '<div class="arrow"><i class="tip"></i><i class="hd-ic"></i></div>' : '<div class="arrow target"><i class="tip"></i><i class="hd-ic"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4L34 33L20 26L6 33Z"/></svg></i><b></b></div>');
      k.arrows.append(a); this.tabs.push({ root: a, icon: a.children[1] as HTMLElement, kind: null, edge: '', at: 0, x: NaN, y: NaN, who: NaN });
    }
    this.calls = new Callouts(ctx, store, () => this.riding);
    k.cash.before(this.calls.late, this.calls.notices); k.pull.before(this.calls.strips);
    const on = (e: HTMLElement, cls = '', when = false): Print => ({ e, cls, when });
    this.prints = [on(k.slip, 'gone'), on(k.note, 'up', true), on(k.heat), on(k.cash), on(k.mult, 'up', true), on(k.ride, 'up', true), on(k.lost, 'up', true), on(k.passives, 'up', true), on(k.held), on(this.calls.late)];
    this.wire();
  }
  private get riding(): boolean { return this.ctx.run.phase !== 'title' && !this.root.hidden; }

  resize(w: number, h: number, _rem: number): void {
    const kind: Kind = h > w && w <= 1100 ? 'port' : h < 500 ? 'land' : 'desk';
    this.w = w; this.h = h; this.boxT = 0; this.cashBox = null; this.kind = kind;
    this.p = kind === 'port' ? (w > 700 ? 1.25 : 1) : kind === 'land' ? 0.84 : Math.max(0.8, Math.min(1.3, h / 900));
    this.calls.left = kind === 'land'; this.calls.small = kind !== 'desk';
    this.root.classList.remove('desk', 'port', 'land'); this.root.classList.add(kind);
    this.root.style.setProperty('--p', `${this.p}px`);
    // The map scrap, the lesson and the thumbs are laid on by others, some of them later.
    this.outer = [...(this.root.parentElement?.querySelectorAll<HTMLElement>('.mini, .lesson, .t-drift, .t-brake, .t-horn, .t-pause, .t-rest') ?? [])].map((e) => ({ e, cls: '', when: false }));
    if (this.root.parentElement) { this.root.parentElement.dataset.lay = kind; this.root.parentElement.style.setProperty('--p', `${this.p}px`); }
    // Red dots that swell into the four corners. Printed once, then only its opacity moves.
    const c = this.edges, pitch = kind === 'desk' ? 15 : 11, reach = kind === 'desk' ? 270 : 150; c.width = w; c.height = h;
    const g = c.getContext('2d')!; g.fillStyle = '#e8342f'; g.beginPath();
    for (let j = 0; j * pitch * 0.5 < h + pitch; j++) for (let i = 0; i * pitch < w + pitch; i++) {
      const x = (i + (j % 2) * 0.5) * pitch, y = j * pitch * 0.5, v = Math.min(1, (1 - (Math.min(x, w - x) + Math.min(y, h - y)) / reach) * 1.25);
      if (v > 0.08) { g.moveTo(x + pitch * 0.55 * v, y); g.arc(x, y, pitch * 0.55 * v, 0, 7); }
    }
    g.fill();
  }

  private wire(): void {
    const { bus } = this.ctx, k = this.k, on = () => this.riding;
    bus.on('orderNew', () => { if (on()) this.fresh = true; });
    bus.on('orderPickup', (e) => {
      if (!on()) return;
      const s = e.order.spec; this.wakeRide();
      this.note(`<p>${s.source === 'live' ? '<i class="src live">live</i> ' : ''}${esc(s.dish)} for ${esc(s.customer)}</p>${s.note ? `<q>${esc(s.note)}</q>` : ''}${this.traits(e.order)}`, 3, e.order);
      const q = s.note && k.note.querySelector<HTMLElement>('q'); if (q) proof.typeNote(q, s.note); // a live note types itself on
      play(k.cell, [{ transform: 'scale(1.5) rotate(-8deg)' }, { transform: 'none' }], 260, SLAM);
      play(k.dest, [{ transform: 'translateX(-1rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220);
    });
    // Two kinds of order go wrong right at the door, so their rule comes back there.
    bus.on('orderNear', (e) => {
      const t = e.order.spec.traits; if (!on() || e.order.phase !== 'toDrop') return;
      const s = t.includes('cash') ? 'Stop inside the ring' : t.includes('quiet') ? "Don't honk here" : ''; if (s) this.note(`<p><b class="hd-tag">${TRAIT_WORDS[t.includes('cash') ? 'cash' : 'quiet'][0]}</b> ${s}</p>`, 3, e.order);
    });
    bus.on('orderDamage', () => { if (on()) { this.wakeRide(); play(k.bagrow, [{ transform: 'translateX(-.5rem)' }, { transform: 'translateX(.35rem)' }, { transform: 'none' }], 220); } });
    bus.on('orderDone', (e) => { if (on()) this.done(e.result); });
    bus.on('heat', (e) => {
      if (!on() || !e.up) return;
      const s = this.steps[Math.max(0, e.level - 1)]?.parentElement; if (s) play(s, [{ transform: 'scale(1.7)' }, { transform: 'none' }], 260, SLAM);
      if (this.kind === 'port') play(k.heat, [{ transform: 'translateX(-10px)' }, { transform: 'none' }], 240, SLAM);
    });
    bus.on('multiplier', (e) => {
      if (!on()) return;
      const up = e.delta >= 0, why = up ? e.reason : BUMP_WORDS[e.reason] ?? e.reason;
      if (Math.abs(e.delta) >= 0.05) this.calls.say(`${why} ${up ? '+' : '\u2212'}${Math.abs(e.delta).toFixed(1)}`, 1, up ? 'good' : 'bad');
      play(k.mult, [{ transform: `scale(${up ? 1.22 : 0.8})` }, { transform: 'none' }], 260, SLAM);
    });
    bus.on('bank', (e) => {
      if (!on()) return;
      this.calls.say(`${['', 'Pay streak', 'Kit refilled', 'Scooter fixed'][e.tier]} +Rs ${e.bonus}`, 2, 'good');
      if (e.tier >= 2 && !k.held.hidden) play(k.held, [{ transform: 'scale(1.35) rotate(10deg)' }, { transform: 'none' }], 300, SLAM, 460);
      if (e.tier >= 3) this.wakeRide();
    });
    bus.on('driftBoost', (e) => { if (on()) this.calls.say(e.tier > 1 ? 'Big kick!' : 'Kick!', 1, 'good'); });
    this.progress.onGoal = (g) => { if (on()) { this.calls.say(`Goal done +Rs ${g.pay}`, 2, 'good'); bus.emit('uiBlip', { kind: 'ok' }); } };
    bus.on('impact', (e) => { if (e.strength > 6) this.hit = e.with; });
    bus.on('playerHurt', (e) => {
      if (!on()) return;
      this.hurtT = 1; this.wakeRide(); if (e.hp <= 0) return;
      const why = e.by && (!this.hit || this.hit === 'chaser') ? KIND_SHORT[e.by] : HIT_WORDS[this.hit] ?? (e.by ? KIND_SHORT[e.by] : 'Crash');
      this.lost = e.hp === 1 ? 'One more hit!' : `${why}: ${e.hp} left`; this.lostT = e.hp === 1 ? 1.7 : 1.3;
      const gone = this.hpEls[e.hp]; if (gone) play(gone, [{ transform: 'scale(1.9) rotate(20deg)' }, { transform: 'none' }], 320);
    });
    bus.on('bite', () => { this.hurtT = Math.max(this.hurtT, 0.55); if (on()) this.wakeRide(); });
    bus.on('upgradeUsed', (e) => {
      if (!on()) return;
      if (e.id === this.heldId) play(k.held, [{ transform: 'scale(.72) rotate(-14deg)' }, { transform: 'scale(1.18)' }, { transform: 'none' }], 320);
      this.calls.say(`${UPGRADE_INFO[e.id].name}!`, 1, 'good');
    });
    bus.on('upgradePicked', () => { if (!on()) return; this.kitT = 3; if (this.goalsWait) this.showGoals(true); });
    bus.on('runEnd', (s) => { this.cause = s.cause; });
  }

  /** The run has already begun when this is called, so the first order is read from it. */
  show(): void {
    const { run } = this.ctx, k = this.k;
    k.slam.textContent = k.fly.textContent = ''; k.note.replaceChildren(); this.calls.reset();
    this.shown = run.earnings; this.hurtT = this.payT = this.endT = this.doneT = this.noteT = this.kitT = this.lostT = 0; this.cause = this.lost = this.hit = ''; flag(k.slip, 'won', false); flag(k.slip, 'lostit', false);
    this.best = this.store.data.best[this.store.bestKey(run.mode)] ?? 0; this.payEl = this.goal = null;
    this.rideT = 3; this.noteAfter = this.noteOf = null; this.passiveCount = -1; this.heldId = null; k.held.hidden = true; this.root.parentElement?.classList.remove('kitted'); this.lit = 0;
    this.bested = false; this.fresh = !!run.order; this.pay = run.order ? worth(run.order, run) : 0;
    // A first-time rider has enough to read, so the goals wait for the first upgrade.
    this.goalsWait = !this.store.data.seenIntro; if (!this.goalsWait) this.showGoals();
    digits(k.earn, run.earnings, money); flag(this.root, 'over', false); flag(this.root, 'free', run.mode === 'free');
    this.root.hidden = false;
    play(k.heat, [{ transform: this.kind === 'port' ? 'translateX(140%)' : 'translateY(-140%)' }, { transform: 'none' }], 240, PULL, 60);
    play(k.cash, [{ transform: 'translateY(-140%)' }, { transform: 'none' }], 240, PULL, 120);
    const mini = this.root.querySelector('.mini'); if (mini) play(mini, [{ translate: '70% 70%' }, { translate: '0 0' }], 280, PULL, 200);
  }
  /** Mid-ride on a phone there is no room for the paper, so it only says where to look. */
  private showGoals(riding = false): void {
    this.goalsWait = false; if (!this.progress.goals.length) return;
    if (riding && this.kind !== 'desk') this.calls.say('Shift goals are in Pause', 2); else this.calls.paper(() => goalsCard(this.progress.goals), 3);
  }
  hide(): void { this.root.hidden = true; }
  private wakeRide(): void { this.rideT = 3; }

  private traits(o: ActiveOrder): string { return o.spec.traits.map((t) => `<p><b class="hd-tag">${TRAIT_WORDS[t][0]}</b> ${TRAIT_WORDS[t][1]}</p>`).join(''); }
  /** The one fold-out under the order strip. A newer note takes its place. */
  private note(html: string, hold: number, of: ActiveOrder | null): void { this.k.note.innerHTML = html; this.k.note.querySelector('q + p')?.previousElementSibling!.classList.add('two'); this.payEl = null; this.noteT = hold; this.noteOf = of; this.boxT = Math.min(this.boxT, 0.05); }
  private newNote(o: ActiveOrder): void { this.note(`<p>Pays <b>Rs <span data-k="pay"></span></b></p>${this.traits(o)}`, 2.6, o); this.payEl = this.k.note.querySelector('[data-k=pay]'); digits(this.payEl!, Math.round(this.pay), money); }

  /** The sum prints beside the scooter, then flies into the money box and pays. */
  private sum(r: OrderResult): void {
    const f = this.k.fly, h = this.ctx.player.h, up = downward(Math.sin(h), Math.cos(h)) < 0, m = r.multiplier > 1.04, u = this.p * 16;
    f.innerHTML = m ? `Rs ${money(r.pay / r.multiplier)} <em>x${r.multiplier.toFixed(1)}</em> = <b>Rs ${money(r.pay)}</b>` : `<b>Rs ${money(r.pay)}</b>`;
    const x = Math.max(u * 10, Math.min(this.w - u * 10, this.sx)), y = this.sy + u * (up || this.sy < u * 14 ? 5.5 : -7.5), b = this.cashBox ?? this.k.cash.getBoundingClientRect();
    const from = `translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translateX(-50%)`, to = `translate(${(b.left + b.width / 2).toFixed(0)}px,${(b.top + b.height * 0.2).toFixed(0)}px) translateX(-50%)`;
    this.payT = isCalm() ? 0 : 0.72;
    if (!isCalm()) f.animate([{ transform: `${from} scale(.4) rotate(-6deg)`, opacity: 0 }, { transform: `${from} scale(1.1)`, opacity: 1, offset: 0.16 }, { transform: `${from} scale(1)`, opacity: 1, offset: 0.58, easing: 'cubic-bezier(.6,0,.8,.6)' }, { transform: `${to} scale(.45)`, opacity: 1 }], { duration: 760 });
  }

  private done(r: OrderResult): void {
    const { k } = this, good = r.outcome === 'perfect' || r.outcome === 'good';
    this.calls.hush(); this.doneT = 0.95; this.noteT = 0;
    flag(k.slip, 'won', good); flag(k.slip, 'lostit', !good); text(k.dest, STAMP_WORDS[r.outcome]); digits(k.m, -1, metres); text(k.todo, '');
    play(k.cell, [{ transform: 'scale(1.7) rotate(-12deg)' }, { transform: 'none' }], 260, SLAM);
    if (r.pay > 0) this.sum(r);
    if (!this.store.data.seenIntro) { this.store.data.seenIntro = true; this.store.save(); }
    if (r.review) this.review(r.review);
  }
  private review(r: Review): void { this.note(`<p class="hd-from">${stars(r.stars)}<span>${esc(r.customer)}</span>${r.source === 'live' ? '<i class="src live">live</i>' : ''}</p><q>${esc(r.text)}</q>`, 3.4, null); }

  update(camera: THREE.PerspectiveCamera, route: FlowField, dt: number): void {
    const { ctx, k } = this, r = ctx.run, p = ctx.player, playing = r.phase === 'playing', live = playing || r.phase === 'ending', step = playing ? dt : 0;
    this.measure(dt); // first: nothing has been written yet this frame, so the boxes cost no extra layout
    // Heat
    for (let i = 0; i < 5; i++) bar(this.steps[i], '--f', Math.max(0, Math.min(1, r.heat - i)));
    // Money rolls up like a meter
    this.payT -= dt;
    if (this.shown !== r.earnings && this.payT <= 0) {
      const d = r.earnings - this.shown;
      this.shown = Math.abs(d) < 1 ? r.earnings : this.shown + d * Math.min(1, dt * 7);
      if (digits(k.earn, Math.round(this.shown), money) && this.shown === r.earnings) bump(k.cash, 1.12);
    }
    flag(k.cash, 'long', r.earnings >= 10000);
    if (!this.bested && r.mode !== 'free' && this.best > 0 && r.earnings > this.best) { this.bested = true; this.calls.say('New best!', 2, 'good'); }
    // Pay target
    flag(k.mult, 'up', live && r.multiplier > 1.04);
    if (r.multiplier > 1.04) { digits(k.multN, Math.round(r.multiplier * 10), times); const hold = r.upgrades.includes('thermal') ? 1 : r.multiplierHold; bar(k.off, '--hold', hold, 40); bar(k.hold, '--hold', hold); } // on the two rings alone: a variable on the root restyles the whole sheet
    this.scooter(step, playing); this.kit(step); this.slip(route, step, playing);
    // Damage
    this.hurtT = Math.max(0, this.hurtT - dt * 2.2); const red = Math.min(1, this.hurt * 1.4); flag(this.edges, 'on', red > 0); bar(this.edges, 'opacity', red); this.hit = '';
    v3.set(RIDER.x, RIDER.y + 1, RIDER.z).project(camera);
    const sx = (v3.x * 0.5 + 0.5) * this.w, sy = (-v3.y * 0.5 + 0.5) * this.h; this.sx = sx; this.sy = sy;
    const bust = playing && r.bust > 0.02;
    flag(k.pull, 'on', bust);
    if (bust) { bar(k.bust, '--v', r.bust, 400); css(k.pull, 'transform', `translate3d(${sx.toFixed(1)}px,${(sy + this.p * 56).toFixed(1)}px,0) translateX(-50%)`); }
    if (playing) this.calls.step(dt, bust, this.kind === 'port' && this.noteT > 0);
    this.pointers(camera, playing, sx, sy, route, dt);
    flag(this.root, 'over', r.phase === 'ending' || r.phase === 'summary');
    // The crash plays clean for a moment before the stamp lands under it.
    if (r.phase === 'ending' && this.cause && !k.slam.firstChild && (this.endT += dt) > 0.45) {
      const w = el(`<div class="stamp huge red"><span>${{ busted: 'Busted', wrecked: 'Wrecked', deactivated: 'Deactivated', quit: 'Clocked out' }[this.cause] ?? ''}</span></div>`);
      k.slam.append(w); play(w, [{ transform: 'rotate(-14deg) scale(3)', opacity: 0 }, { transform: 'rotate(-5deg) scale(1)', opacity: 1 }], 220, 'cubic-bezier(.5,0,.9,.6)');
    }
  }
  /** On the last segment the red corners never quite leave. */
  get hurt(): number { const r = this.ctx.run; return this.root.hidden ? 0 : Math.max(this.hurtT, r.scooterHp === 1 && r.phase === 'playing' ? 0.32 : 0); }

  /** Asleep while there is nothing to say: full scooter, whole food. */
  private scooter(dt: number, playing: boolean): void {
    const { k } = this, r = this.ctx.run, o = r.order;
    if (this.hpEls.length !== r.maxHp) { k.hp.innerHTML = '<i></i>'.repeat(r.maxHp); this.hpEls = [...k.hp.children] as HTMLElement[]; }
    for (let i = 0; i < this.hpEls.length; i++) flag(this.hpEls[i], 'gone', i >= r.scooterHp);
    const carrying = o?.phase === 'toDrop', food = carrying ? o.condition / 100 : 0;
    flag(k.bagrow, 'none', !carrying); bar(k.bag, '--v', food); flag(k.bag, 'low', carrying && food < 0.45);
    this.rideT -= dt; this.lostT -= dt; if (this.lostT > 0) text(k.lost, this.lost);
    flag(k.lost, 'up', this.lostT > 0); flag(this.root, 'losing', this.lostT > 0); flag(k.lost, 'last', r.scooterHp === 1); flag(k.ride, 'low', r.scooterHp === 1 && playing);
    flag(k.ride, 'up', this.rideT > 0 || r.scooterHp < r.maxHp || (carrying && food < 0.6)); flag(k.ride, 'wake', this.rideT > 0 && (r.scooterHp < r.maxHp || (carrying && food < 1)));
  }

  private kit(dt: number): void {
    const { k } = this, r = this.ctx.run, held = r.active?.id ?? null;
    if (held !== this.heldId) {
      this.heldId = held; k.held.hidden = !held; this.root.parentElement?.classList.toggle('kitted', !!held); this.lit = 0;
      if (held) { k.heldArt.innerHTML = UPGRADE_ART[held].art; k.held.style.setProperty('--kc', UPGRADE_ART[held].plate); text(k.heldName, UPGRADE_INFO[held].name); play(k.held, [{ transform: 'translateY(110%)' }, { transform: 'none' }], 260, SLAM); }
    }
    if (r.active) {
      bar(k.charge, '--c', 1 - r.active.charge); const ready = r.active.charge >= 1; flag(k.held, 'ready', ready);
      if (ready && !this.lit) play(k.held, [{ transform: 'scale(1.25)' }, { transform: 'none' }], 260, SLAM); this.lit = +ready;
    }
    if (r.upgrades.length !== this.passiveCount) { this.passiveCount = r.upgrades.length; k.passives.innerHTML = r.upgrades.map((u) => `<i role="img" aria-label="${UPGRADE_INFO[u].name}" style="background:${UPGRADE_ART[u].plate}">${UPGRADE_ART[u].art}</i>`).join(''); }
    this.kitT -= dt; flag(k.passives, 'up', this.kitT > 0); flag(k.heldName, 'up', this.kitT > 0);
  }

  private slip(route: FlowField, dt: number, playing: boolean): void {
    const { ctx, k } = this, r = ctx.run, p = ctx.player, o = r.order;
    if (this.doneT > 0) { this.doneT -= dt; if (this.doneT <= 0) { flag(k.slip, 'won', false); flag(k.slip, 'lostit', false); if (o) this.fresh = true; } }
    const busy = this.doneT > 0;
    if (o && this.fresh && !busy) {
      this.fresh = false; this.pay = worth(o, r); if (o.phase === 'toPickup') this.noteAfter = o;
      play(k.slip, [{ transform: 'translateY(-140%)' }, { transform: 'none' }], 240, PULL);
    }
    flag(k.slip, 'gone', !o && !busy);
    this.noteT -= dt;
    if (this.noteAfter && this.noteT <= 0) { if (this.noteAfter === o && o.phase === 'toPickup') this.newNote(o); this.noteAfter = null; }
    if (this.noteOf && this.noteOf !== o) { this.noteOf = null; this.noteT = 0; }
    flag(k.note, 'up', this.noteT > 0 && this.lostT <= 0); flag(k.note, 'aside', !!this.calls.strips.firstElementChild);
    if (!o || busy) return;
    const w = worth(o, r); this.pay = Math.abs(w - this.pay) < 1 ? w : this.pay + (w - this.pay) * Math.min(1, dt * 6);
    if (this.noteT > 0 && this.payEl) digits(this.payEl, Math.round(this.pay), money);
    const drop = o.phase === 'toDrop', t = drop ? o.drop : o.pickup; let thief: Chaser | null = null;
    if (o.stolenBy !== null) for (const c of ctx.chasers) if (c.id === o.stolenBy) thief = c;
    const name = thief ? `Ram ${thief.name || KIND_SHORT[thief.kind]}` : t.name, m = route.metres(p.x, p.z);
    text(k.dest, name); flag(k.slip, 'mid', name.length > 11 && name.length <= 14); flag(k.slip, 'long', name.length > 14);
    text(k.todo, thief ? 'Stolen!' : drop ? (o.timeLeft <= 0 ? 'Late' : '') : 'Pick up');
    digits(k.m, thief ? Math.round(Math.hypot(thief.x - p.x, thief.z - p.z)) : Math.round((m > 1e6 ? Math.hypot(t.x - p.x, t.z - p.z) : m) / 10) * 10, metres);
    if (thief && this.k.foe.dataset.kind !== thief.kind) { k.foe.dataset.kind = thief.kind; k.foe.innerHTML = KIND_ICON[thief.kind]; }
    const left = Math.ceil(o.timeLeft), soon = drop && !thief && left <= 8 && left > 0;
    flag(k.slip, 'drop', drop && !thief); flag(k.slip, 'theft', !!thief); flag(k.slip, 'soon', soon); flag(k.slip, 'late', drop && !thief && left <= 0); flag(k.note, 'low', soon || (drop && !thief && left <= 0));
    if (digits(k.sec, left, clock) && soon && playing && !isCalm()) play(k.sec, [{ transform: 'scale(1.25) rotate(-6deg)' }, { transform: 'rotate(4deg)' }, { transform: 'none' }], 240, SLAM);
    bar(k.rule, '--v', Math.max(0, Math.min(1, o.timeLeft / o.timeLimit)), 600);
  }

  /** Everything printed on the sheet, measured a few times a second while a tab has to find its place among it, and whenever the note unfolds. */
  private measure(dt: number): void {
    if ((this.boxT -= dt) > 0 || !this.seek) return;
    this.boxT = 0.15; this.boxN = 0; this.seek = false;
    if (this.kind !== 'port') this.box(this.w / 2 - this.p * 180, 0, this.w / 2 + this.p * 180, this.p * 62); // the line of news under the heat bars keeps its place
    for (const q of this.prints) if (!q.cls || q.e.classList.contains(q.cls) === q.when) this.look(q.e);
    for (const q of this.outer) this.look(q.e);
    this.look(this.calls.notices.firstElementChild); this.look(this.calls.strips.firstElementChild);
  }
  private look(e: Element | null): void {
    if (!e) return;
    const b = e.getBoundingClientRect(); if (!b.width) return;
    this.box(b.left, b.top, b.right, b.bottom); if (e === this.k.cash) this.cashBox = b;
  }
  private box(l: number, t: number, r: number, b: number): void { const i = this.boxN * 4, a = this.boxes; if (i >= a.length) return; a[i] = l; a[i + 1] = t; a[i + 2] = r; a[i + 3] = b; this.boxN++; }
  /** The free place on an edge nearest to `at`. -1 when the edge is full. */
  private free(e: Edge, at: number, lo: number, hi: number, self: Tab): number {
    const flat = e === 't' || e === 'b', half = this.p * (self === this.tabs[0] ? 34 : 25), deep = this.p * (self === this.tabs[0] && !flat ? 62 : 50), end = flat ? this.h : this.w, first = e === 'l' || e === 't';
    const a0 = first ? 0 : end - deep, a1 = first ? deep : end, q = this.boxes, on = this.berth, u = flat ? 0 : 1, v = 1 - u;
    on.clear();
    for (let i = 0; i < this.boxN * 4; i += 4) if (q[i + v + 2] > a0 && q[i + v] < a1) on.block(q[i + u] - half, q[i + u + 2] + half);
    for (const t of this.tabs) { if (t === self) break; if (t.edge === e) on.block(t.at - half * 2, t.at + half * 2); }
    return on.find(at, lo, hi, self.edge === e ? self.at : NaN, this.p * 36);
  }

  private pointers(camera: THREE.PerspectiveCamera, playing: boolean, sx: number, sy: number, route: FlowField, dt: number): void {
    const { ctx } = this, p = ctx.player, o = ctx.run.order, near = this.near, nd = this.nearD, max = this.kind === 'desk' ? MAX_TABS : 3;
    near.fill(null); nd.fill(1e9);
    let thief: Chaser | null = null;
    if (playing) for (const c of ctx.chasers) {
      if (o && o.stolenBy === c.id) thief = c;
      if (c.dead || c.state === 'sleep' || c.state === 'wrecked' || c.state === 'return' || c.parked) continue;
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d > 130) continue;
      // One mark per dog pack, and the closest chasers win the slots.
      let slot = -1;
      if (c.kind === 'dogs') for (let i = 0; i < max; i++) if (near[i]?.kind === 'dogs' && near[i]!.packId === c.packId) { slot = i; break; }
      if (slot < 0) { slot = 0; for (let i = 1; i < max; i++) if (nd[i] > nd[slot]) slot = i; }
      if (d < nd[slot]) { near[slot] = c; nd[slot] = d; }
    }
    // A chaser still shown keeps the tab it had, so tabs do not trade places when the order changes.
    for (let i = 0; i < max; i++) for (let j = 0; j < max; j++) {
      const c = near[j];
      if (c && whose(c) === this.tabs[i + 1].who) { near[j] = near[i]; near[i] = c; break; }
    }
    const t = this.tabs[0], at = thief ?? (o ? (o.phase === 'toPickup' ? o.pickup : o.drop) : null);
    if (at !== this.goal) { this.goal = at; this.swap(t); } // the next door starts at its own place
    if (playing && at && this.place(t, camera, at.x, at.z, sx, sy, dt, thief ? 0 : 7.5)) {
      css(t.icon, 'transform', `rotate(${Math.atan2(across(at.x - p.x, at.z - p.z), -downward(at.x - p.x, at.z - p.z) * 0.84).toFixed(2)}rad)`);
      const m = thief ? 1e9 : route.metres(p.x, p.z);
      digits(t.root.children[2], Math.round((m > 1e6 ? Math.hypot(at.x - p.x, at.z - p.z) : m) / 10) * 10, metres);
    } else this.off(t);
    for (let i = 0; i < MAX_TABS; i++) {
      const a = this.tabs[i + 1], c = near[i];
      const who = c ? whose(c) : NaN; if (who !== a.who) { a.who = who; this.swap(a); }
      if (!c || !this.place(a, camera, c.x, c.z, sx, sy, dt)) { this.off(a); continue; }
      if (a.kind !== c.kind) { a.kind = c.kind; a.icon.innerHTML = KIND_ICON[c.kind]; a.root.style.setProperty('--kc', KIND_COLOUR[c.kind]); }
    }
  }
  /** Somebody else has this tab now: it opens where they are and never slides over from the last one. */
  private swap(a: Tab): void { if (a.edge) { this.off(a); play(a.root, [{ opacity: 0 }, { opacity: 1 }], 150, 'linear'); } }
  private off(a: Tab): void { if (a.edge) { a.edge = ''; a.root.classList.remove('on'); } }

  /** Lays a tab on the edge of the sheet toward a world point. False when the point is in view or the edge is full. */
  private place(a: Tab, camera: THREE.PerspectiveCamera, x: number, z: number, sx: number, sy: number, dt: number, tall = 0): boolean {
    // A tab already up waits until its point is well inside, so it does not blink at the border.
    const lim = a.edge ? 0.93 : 0.96;
    v3.set(x, 0.5, z).project(camera);
    let inView = v3.z < 1 && Math.abs(v3.x) < lim && Math.abs(v3.y) < lim;
    // The target's pin stands tall, so its head can be in view while its foot is not.
    if (!inView && tall) { v3.set(x, tall, z).project(camera); inView = v3.z < 1 && Math.abs(v3.x) < lim && Math.abs(v3.y) < lim; }
    if (inView) return false;
    this.seek = true; if (this.boxT <= 0) return false; // the sheet is measured at the start of the next frame
    const p = this.ctx.player, dx = across(x - p.x, z - p.z), dy = downward(x - p.x, z - p.z) * 0.84, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, { w, h } = this, port = this.kind === 'port', pad = this.p * 23, side = a.edge === 'l' || a.edge === 'r';
    const lx = ux > 0 ? (w - sx) / ux : ux < 0 ? -sx / ux : 1e9, ly = uy > 0 ? (h - sy) / uy : uy < 0 ? -sy / uy : 1e9, s = Math.max(0, Math.min(lx, ly));
    const ex = sx + ux * s, ey = sy + uy * s;
    let e: Edge = lx <= ly ? (ux > 0 ? 'r' : 'l') : uy > 0 ? 'b' : 't';
    // Pointing into a corner either edge would do, so it stays on the one it has.
    if (a.edge && a.edge !== e) { const far = a.edge === 'r' ? (ux > 0 ? lx : 1e9) : a.edge === 'l' ? (ux < 0 ? lx : 1e9) : a.edge === 'b' ? (uy > 0 ? ly : 1e9) : uy < 0 ? ly : 1e9; if (far < s * 1.12) e = a.edge; }
    // A tall phone has the strip above and the thumbs below, so everything goes to the sides.
    if (port && (e === 't' || e === 'b')) e = Math.abs(ux) < 0.12 && side ? (a.edge as Edge) : ux >= 0 ? 'r' : 'l';
    let v = this.find(e, ex, ey, a);
    // Pushed along the edge past the rider by the slips up there, it would point the wrong way: use the side the target is on.
    if ((e === 't' || e === 'b') && Math.abs(ux) > (side ? 0.24 : 0.3) && (v < 0 || (v - sx) * ux < (side ? pad * 1.5 : 0))) { e = ux > 0 ? 'r' : 'l'; v = this.find(e, ex, ey, a); }
    if (v < 0) return false;
    if (a.edge === e) v = a.at + (v - a.at) * Math.min(1, dt * 14);
    a.at = v;
    const X = Math.round((e === 'l' ? pad : e === 'r' ? w - pad : v) * 10), Y = Math.round((e === 't' ? pad : e === 'b' ? h - pad : v) * 10);
    if (X !== a.x || Y !== a.y) { a.x = X; a.y = Y; a.root.style.transform = `translate3d(${X / 10}px,${Y / 10}px,0)`; }
    if (a.edge !== e) { a.root.classList.remove('l', 'r', 't', 'b'); a.root.classList.add('on', e); a.edge = e; }
    return true;
  }
  private find(e: Edge, ex: number, ey: number, a: Tab): number {
    const { w, h } = this, port = this.kind === 'port', pad = this.p * 23;
    return e === 't' || e === 'b' ? this.free(e, ex, pad * 2, w - pad * 2, a) : this.free(e, ey, port ? 160 * this.p : pad * 3, port ? h - 232 * this.p : h - pad * 2, a);
  }
}
