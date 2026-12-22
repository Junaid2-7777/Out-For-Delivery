/** Everything on screen while riding. Reads the run, writes only what changed. */
import * as THREE from 'three';
import type { ActiveOrder, Chaser, ChaserKind, GameCtx, OrderResult, Review, UpgradeId } from '../types';
import type { Store } from '../save/store';
import type { FlowField } from '../world/flow';
import { UPGRADE_INFO } from '../play/upgrades';
import { KIND_COLOUR, KIND_ICON, UPGRADE_ART, bagIcon, flame, scooterIcon, stars } from './art';
import { sMarkSmall } from './brand';
import { Callouts, worth } from './callout';
import './callout.css';
import { OUT, SPRING, type Refs, bump, cssVar, digits, el, flag, isCalm, isCoarse, num, play, refs, text } from './dom';
import { goalDone, goalsCard } from './cards';
import type { Progress } from '../play/progress-run';
import { BUMP_WORDS, HEAT_WORDS, STAMP_WORDS, TRAIT_WORDS, esc, money } from './words';

const v3 = new THREE.Vector3();
const RING = 2 * Math.PI * 27;
const MAX_ARROWS = 7;

interface Slip { root: HTMLElement; k: Refs; order: ActiveOrder; pay: number; tell: number }
interface Arrow { root: HTMLElement; tip: HTMLElement; icon: HTMLElement; kind: ChaserKind | null; on: boolean; x: number; y: number }

export class Hud {
  readonly root: HTMLElement;
  private k: Refs;
  private slip: Slip | null = null;
  private pips: Element[] = [];
  private arrows: Arrow[] = [];
  private shown = 0; private eventT = 0; private whoT = 0; private hurtT = 0; private w = 1; private h = 1; private rem = 16;
  private calls: Callouts; private side = 1; private bx = 0; private by = 0; private mute = 0; private payT = 0; private endT = 0; private word = -1;
  private near: (Chaser | null)[] = new Array(MAX_ARROWS).fill(null); private nearD = new Float32Array(MAX_ARROWS);
  private hpEls: HTMLElement[] = []; private passiveCount = -1; private heldId: UpgradeId | null = null;
  private cause = ''; private goalsWait = false; private kickT = 0; private sx = 0; private sy = 0;
  private boxes: DOMRect[] = []; private boxT = 0;

  constructor(private ctx: GameCtx, private store: Store, private progress: Progress) {
    this.root = el(`<div class="hud" hidden>
      <div class="slips" data-k="slips"></div>
      <div class="heat" data-k="heat"><div class="flames" data-k="flames">${[0, 1, 2, 3, 4].map((i) => `<i>${flame(i)}</i>`).join('')}</div><div class="heat-word" data-k="heatWord"></div><div class="who off" data-k="who"></div></div>
      <div class="cash" data-k="till"><div class="cash-tag" data-k="cash"><small>Rs</small><b data-k="earn">0</b></div><div class="gain" data-k="gain"></div><div class="banked" data-k="banked"></div><div class="tobest" data-k="tobest"></div></div>
      <div class="ride" data-k="ride"><div class="row">${scooterIcon}<div class="hp" data-k="hp"></div></div><div class="row" data-k="bagrow">${bagIcon}<div class="bag"><i data-k="bag"></i></div></div><b class="last-hit">One more hit!</b></div>
      <div class="kit"><div class="passives" data-k="passives"></div><div class="held" data-k="held" hidden>
        <svg class="ring" viewBox="0 0 64 64"><circle cx="32" cy="32" r="27"/><circle data-k="charge" cx="32" cy="32" r="27" stroke-dasharray="${RING}"/></svg><div class="held-art" data-k="heldArt"></div><kbd>E</kbd><span data-k="heldName"></span></div></div>
      <div class="arrows" data-k="arrows"></div>
      <div class="mult" data-k="mult"><div class="mult-disc" data-k="disc"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="27"/><circle data-k="hold" cx="32" cy="32" r="27" stroke-dasharray="${RING}"/></svg><small>Pay</small><b data-k="multN">x1.0</b></div><div class="event" data-k="event"></div><div class="kick" data-k="kick"></div></div>
      <div class="fly" data-k="fly"></div>
      <div class="pull" data-k="pull"><b>PULL AWAY!</b><i><u data-k="bust"></u></i></div>
      <div class="reviews-pop" data-k="reviews"></div>
      <div class="slam" data-k="slam"></div>
    </div>`);
    const k = (this.k = refs(this.root));
    this.pips = [...k.flames.children];
    for (let i = 0; i <= MAX_ARROWS; i++) {
      const a = el(`<div class="arrow${i ? '' : ' target'}"><div class="tip"></div><div class="disc">${i ? '' : bagIcon}</div>${i ? '' : '<b></b>'}</div>`);
      k.arrows.append(a);
      this.arrows.push({ root: a, tip: a.children[0] as HTMLElement, icon: a.children[1] as HTMLElement, kind: null, on: false, x: 0, y: 0 });
    }
    this.calls = new Callouts(ctx, store, () => this.riding, (s) => this.who(s));
    k.heat.append(this.calls.late); k.slam.before(this.calls.stage); k.reviews.before(this.calls.strips);
    this.wire();
  }
  private get riding(): boolean { return this.ctx.run.phase !== 'title' && !this.root.hidden; }

  resize(w: number, h: number, rem: number): void { this.w = w; this.h = h; this.rem = rem; this.boxT = 0; }

  private wire(): void {
    const { bus } = this.ctx, k = this.k;
    const riding = () => this.riding;
    bus.on('orderNew', (e) => { if (riding()) this.newSlip(e.order); });
    bus.on('orderPickup', (e) => { if (this.slip?.order === e.order) { flag(this.slip.root, 'dropping', true); this.tell(this.slip); play(k.bagrow, [{ transform: 'translateY(-3.5rem) scale(1.7) rotate(-14deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 380, SPRING, 80); play(this.slip.k.dest, [{ transform: 'translateX(-1rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], 240, OUT); } });
    bus.on('orderDamage', () => { if (riding()) play(k.bagrow, [{ transform: 'translateX(-.5rem)' }, { transform: 'translateX(.35rem)' }, { transform: 'none' }], 220); });
    bus.on('orderDone', (e) => { if (riding()) this.done(e.result); });
    bus.on('heat', (e) => {
      if (!riding()) return;
      const p = this.pips[Math.max(0, e.level - 1)];
      if (p) play(p, [{ transform: 'scale(1.9) rotate(-12deg)' }, { transform: 'scale(1)' }], 350);
    });
    bus.on('multiplier', (e) => {
      if (!riding()) return;
      this.event(e.delta < 0 ? BUMP_WORDS[e.reason] ?? e.reason : e.reason, e.delta, e.delta >= 0 ? 'good' : 'bad');
      bump(k.disc, e.delta >= 0 ? 1.3 : 0.7);
    });
    bus.on('bank', (e) => { if (riding()) this.bank(e.tier, e.bonus); });
    // The label moves off the wreck it is about.
    bus.on('chaserWreck', (e) => { const p = this.ctx.player; if (Math.hypot(e.x - p.x, e.z - p.z) < 14) this.side = e.x > p.x ? -1 : 1; });
    bus.on('driftBoost', (e) => {
      if (!riding()) return;
      this.kickT = 0.65;
      text(k.kick, e.tier > 1 ? 'Big kick!' : 'Kick!'); flag(k.kick, 'max', e.tier > 1);
      k.kick.animate([{ transform: 'translateX(-1rem) skewX(-14deg) scale(.5)', opacity: 0 }, { transform: `skewX(-14deg) scale(${e.tier > 1 ? 1.25 : 1.05})`, opacity: 1, offset: 0.16 }, { transform: 'skewX(-14deg)', opacity: 1, offset: 0.7 }, { transform: 'translateX(1.6rem) skewX(-24deg)', opacity: 0 }], { duration: 620, easing: 'ease-out' });
    });
    this.progress.onGoal = (g) => { if (riding()) { this.calls.paper(() => goalDone(g), 2.6); bus.emit('uiBlip', { kind: 'ok' }); } };
    bus.on('playerHurt', (e) => {
      if (!riding()) return;
      this.hurtT = 1; const lost = this.hpEls[e.hp];
      if (lost) play(lost, [{ transform: 'scale(1.8) rotate(20deg)' }, { transform: 'none' }], 320);
      play(k.ride, [{ transform: 'translateY(-.7rem) rotate(-3deg)' }, { transform: 'none' }], 300);
    });
    bus.on('bite', () => { this.hurtT = Math.max(this.hurtT, 0.55); });
    bus.on('upgradeUsed', (e) => {
      if (!riding()) return;
      if (e.id === this.heldId) play(k.held, [{ transform: 'scale(.72) rotate(-14deg)' }, { transform: 'scale(1.18)' }, { transform: 'none' }], 340);
      this.event(UPGRADE_INFO[e.id].name + '!', 0, 'good');
    });
    bus.on('upgradePicked', (e) => { if (riding() && this.goalsWait) this.showGoals(); if (riding()) requestAnimationFrame(() => { const t = UPGRADE_INFO[e.id].type === 'active' ? k.held : k.passives.lastElementChild; if (t) play(t, [{ transform: 'scale(2.2) rotate(-16deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 340); }); });
    bus.on('runEnd', (s) => { this.cause = s.cause; });
  }

  /** The run has already begun when this is called, so the first order is read from it. */
  show(): void {
    const { run } = this.ctx, k = this.k;
    k.slips.textContent = ''; k.reviews.textContent = ''; text(k.event, ''); text(k.who, ''); k.gain.textContent = ''; k.slam.textContent = ''; k.banked.textContent = ''; k.fly.textContent = '';
    this.slip = null; this.shown = run.earnings; this.eventT = this.whoT = this.hurtT = this.mute = this.payT = this.endT = 0; this.cause = ''; this.word = -1; this.calls.reset();
    this.passiveCount = -1; this.heldId = null; k.held.hidden = true;
    // A first-time rider has enough to read, so the goals wait for the first drop.
    this.goalsWait = !this.store.data.seenIntro; if (!this.goalsWait) this.showGoals();
    digits(k.earn, run.earnings, money); flag(this.root, 'over', false);
    this.root.hidden = false;
    if (run.order) this.newSlip(run.order);
    play(k.heat, [{ transform: 'translateY(-4rem)' }, { transform: 'none' }], 340, SPRING, 60);
    play(k.ride, [{ transform: 'translateY(6rem)' }, { transform: 'none' }], 340, SPRING, 120);
    play(k.cash, [{ transform: 'translateX(9rem)' }, { transform: 'none' }], 340, SPRING, 90);
  }
  private showGoals(): void { this.goalsWait = false; if (this.progress.goals.length) this.calls.paper(() => goalsCard(this.progress.goals), 3); }

  /** What a banked multiplier buys on top of the cash. */
  private bank(tier: 1 | 2 | 3, bonus: number): void {
    const { k } = this, b = el(`<span class="t${tier}">${['', 'Pay streak bonus', 'Kit refilled', 'Scooter fixed'][tier]} <b>+Rs ${bonus}</b></span>`);
    k.banked.replaceChildren(b);
    b.animate([{ transform: 'translateY(-.8rem) scale(.7)', opacity: 0 }, { transform: 'none', opacity: 1, offset: 0.08 }, { transform: 'none', opacity: 1, offset: 0.9 }, { opacity: 0 }], { duration: 2400, delay: 700, fill: 'both', easing: 'ease-out' }).onfinish = () => b.remove();
    if (tier >= 2 && !k.held.hidden) play(k.held, [{ transform: 'scale(1.35) rotate(10deg)' }, { transform: 'none' }], 360, SPRING, 460);
    if (tier >= 3) play(k.ride, [{ transform: 'scale(1.14) rotate(-3deg)' }, { transform: 'none' }], 360, SPRING, 460);
  }

  /** The sum prints behind the scooter, then flies into the price tag and pays. */
  private sum(r: OrderResult): void {
    const f = this.k.fly, up = Math.cos(this.ctx.player.h) < 0, m = r.multiplier > 1.04;
    f.innerHTML = m ? `Rs ${money(r.pay / r.multiplier)} <em>x${r.multiplier.toFixed(1)}</em> = <b>Rs ${money(r.pay)}</b>` : `<b>Rs ${money(r.pay)}</b>`;
    const x = Math.max(this.rem * 11, Math.min(this.w - this.rem * 11, this.sx)), y = this.sy + this.rem * (up || this.sy < this.rem * 14 ? 5.5 : -7.5);
    const from = `translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translateX(-50%)`, to = `translate(${(this.w - this.rem * (isCoarse() ? 9 : 6)).toFixed(0)}px,${(this.rem * 1.8).toFixed(0)}px) translateX(-50%)`;
    this.payT = isCalm() ? 0 : 0.72;
    if (!isCalm()) f.animate([{ transform: `${from} scale(.4) rotate(-6deg)`, opacity: 0 }, { transform: `${from} scale(1.1)`, opacity: 1, offset: 0.16 }, { transform: `${from} scale(1)`, opacity: 1, offset: 0.58, easing: 'cubic-bezier(.6,0,.8,.6)' }, { transform: `${to} scale(.45)`, opacity: 1 }], { duration: 760 });
  }

  hide(): void { this.root.hidden = true; }

  private newSlip(o: ActiveOrder): void {
    if (this.slip) this.slip.root.remove();
    const s = o.spec;
    const root = el(`<div class="slip paper"><div class="paper-in">
      <div class="slip-top">${sMarkSmall()}<span class="todo"><em class="t-pick">Pick up from</em><em class="t-drop">Deliver to</em><em class="t-thief">Stolen! Ram the thief</em></span><span class="metres"><b data-k="m">0</b> m</span></div>
      <div class="slip-main"><div class="dest" data-k="dest"></div><div class="time" data-k="time"><b data-k="sec">0</b><small data-k="tl">sec</small><em>Clock starts at pickup</em></div></div>
      <div class="told"><div class="note">\u201c${esc(s.note)}\u201d</div><div class="cust">${esc(s.customer)}<span class="what">, ${esc(s.dish)}</span>${s.source === 'live' ? ' <i class="src live">live</i>' : ''}</div></div>
      <div class="foot"><span class="pays" data-k="pays">Pays Rs <b data-k="pay">0</b></span>${s.traits.map((t) => `<span class="trait"><b>${TRAIT_WORDS[t][0]}</b><i>${TRAIT_WORDS[t][1]}</i></span>`).join('')}</div>
    </div></div>`);
    this.k.slips.append(root);
    const s2 = (this.slip = { root, k: refs(root), order: o, pay: worth(o, this.ctx.run), tell: 0 });
    flag(root, 'dropping', o.phase === 'toDrop'); if (o.phase === 'toDrop') this.tell(s2); else this.underSlip(root);
    play(root, [{ transform: 'translateX(-115%) rotate(-7deg)' }, { transform: 'none' }], 350);
  }

  /** The customer's joke gets the whole slip once, with the food in hand. Then it folds down to what a rider needs. */
  private tell(s: Slip): void { s.tell = 3.2; flag(s.root, 'telling', true); this.underSlip(s.root); }

  private done(r: OrderResult): void {
    const s = this.slip;
    this.mute = 0.6; this.eventT = 0; this.calls.hush();
    if (s) {
      this.slip = null; flag(s.root, 'telling', false);
      const good = r.outcome === 'perfect' || r.outcome === 'good';
      const st = el(`<div class="stamp thump ${good ? 'pink' : 'red'}"><span>${STAMP_WORDS[r.outcome]}</span></div>`);
      s.root.append(st); s.root.classList.add('stamped');
      play(st, [{ transform: 'translate(-50%,-50%) rotate(-22deg) scale(2.6)', opacity: 0 }, { transform: 'translate(-50%,-50%) rotate(-9deg) scale(1)', opacity: 1 }], 200, 'cubic-bezier(.5,0,.9,.6)');
      play(s.root, [{ transform: 'none' }, { transform: 'translateY(.4rem) rotate(1deg)' }, { transform: 'none' }], 160, OUT, 190);
      const out = s.root.animate([{ transform: 'none', opacity: 1 }, { transform: isCalm() ? 'none' : 'translateX(-120%) rotate(-9deg)', opacity: isCalm() ? 0 : 1 }], { duration: 280, delay: 1000, easing: 'cubic-bezier(.6,-.3,.8,.5)', fill: 'forwards' });
      out.onfinish = () => s.root.remove();
    }
    if (r.pay > 0) {
      this.sum(r); const g = el(`<span>+Rs ${money(r.pay)}</span>`);
      this.k.gain.replaceChildren(g);
      g.animate([{ transform: 'translateY(1.4rem) scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1, offset: 0.12 }, { transform: 'none', opacity: 1, offset: 0.85 }, { transform: 'translateY(-1.2rem)', opacity: 0 }], { duration: 2200, delay: 720, fill: 'both', easing: 'ease-out' });
    }
    if (!this.store.data.seenIntro) { this.store.data.seenIntro = true; this.store.save(); }
    if (r.review) this.review(r.review);
  }

  /** The review sits just under the slip, however long the note was. */
  private underSlip(slip: HTMLElement | null): void { this.boxT = 0; this.root.style.setProperty('--rt', `${(slip?.offsetHeight ?? 220) + this.rem * 2.6}px`); }

  private review(r: Review): void {
    const c = el(`<div class="review paper"><div class="paper-in">${stars(r.stars)}<p>${esc(r.text)}</p><footer>${esc(r.customer)}${r.source === 'live' ? ' <i class="src live">live</i>' : ''}</footer></div></div>`);
    this.underSlip(this.k.slips.lastElementChild as HTMLElement | null);
    this.k.reviews.replaceChildren(c);
    play(c, [{ transform: 'translate(-110%, 1rem) rotate(-12deg)' }, { transform: 'rotate(-1.500deg)' }], 340, SPRING, 380);
    const out = c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, delay: 4500, fill: 'forwards' });
    out.onfinish = () => c.remove();
  }

  private who(s: string): void { text(this.k.who, s); this.whoT = 2.6; this.boxT = 0; play(this.k.who, [{ transform: 'translateY(-.6rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220, OUT); }

  private event(s: string, delta: number, tone: 'good' | 'bad' | 'info'): void {
    const e = this.k.event;
    text(e, Math.abs(delta) >= 0.05 ? `${s} ${delta > 0 ? '+' : '\u2212'}${Math.abs(delta).toFixed(1)}` : s);
    flag(e, 'bad', tone === 'bad'); this.eventT = 1.5;
    play(e, [{ transform: 'translateX(-.8rem) scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200);
  }

  update(camera: THREE.PerspectiveCamera, route: FlowField, dt: number): void {
    const { ctx, k } = this, r = ctx.run, p = ctx.player, playing = r.phase === 'playing';
    // Heat
    for (let i = 0; i < 5; i++) cssVar(this.pips[i] as HTMLElement, '--f', Math.max(0, Math.min(1, r.heat - i)));
    const lv = Math.min(5, Math.floor(r.heat));
    if (lv !== this.word) { this.word = lv; text(k.heatWord, HEAT_WORDS[lv]); k.heatWord.dataset.lv = String(lv); }
    this.whoT -= dt; flag(k.who, 'off', this.whoT <= 0);
    // Earnings roll up like a meter
    this.payT -= dt; this.mute -= dt; flag(k.arrows, 'dim', this.mute > 0);
    if (this.shown !== r.earnings && this.payT <= 0) {
      const d = r.earnings - this.shown;
      this.shown = Math.abs(d) < 1 ? r.earnings : this.shown + d * Math.min(1, dt * 7);
      if (digits(k.earn, Math.round(this.shown), money) && this.shown === r.earnings) bump(k.cash, 1.12);
    }
    const best = this.store.data.best[this.store.bestKey(r.mode)] ?? 0;
    if (r.mode !== 'free' && best > 0 && r.earnings >= best * 0.85) num(k.tobest, r.earnings > best ? -1 : best - r.earnings, (n) => (n < 0 ? 'New best!' : `Rs ${money(n)} to your best`));
    else num(k.tobest, 0, () => '');
    flag(k.tobest, 'got', r.earnings > best && best > 0);
    // Scooter and bag
    if (this.hpEls.length !== r.maxHp) { k.hp.innerHTML = '<i></i>'.repeat(r.maxHp); this.hpEls = [...k.hp.children] as HTMLElement[]; }
    for (let i = 0; i < this.hpEls.length; i++) flag(this.hpEls[i], 'gone', i >= r.scooterHp);
    flag(k.ride, 'low', r.scooterHp === 1 && playing);
    const carrying = r.order?.phase === 'toDrop';
    flag(k.bagrow, 'none', !carrying); cssVar(k.bag, '--v', carrying ? r.order!.condition / 100 : 0); flag(k.bag, 'low', carrying && r.order!.condition < 45);
    // Kit
    const held = r.active?.id ?? null;
    if (held !== this.heldId) { this.heldId = held; k.held.hidden = !held; if (held) { k.heldArt.innerHTML = UPGRADE_ART[held].art; k.heldArt.style.background = UPGRADE_ART[held].plate; text(k.heldName, UPGRADE_INFO[held].name); } }
    if (r.active) { cssVar(k.charge, '--c', r.active.charge); flag(k.held, 'ready', r.active.charge >= 1); }
    if (r.upgrades.length !== this.passiveCount) { this.passiveCount = r.upgrades.length; k.passives.innerHTML = r.upgrades.map((u) => `<i title="${UPGRADE_INFO[u].name}" style="background:${UPGRADE_ART[u].plate}">${UPGRADE_ART[u].art}</i>`).join(''); }
    // Slip
    const s = this.slip;
    if (s) {
      if (s.tell > 0 && playing && (s.tell -= dt) <= 0) { flag(s.root, 'telling', false); this.underSlip(s.root); }
      const o = s.order, thief = o.stolenBy !== null, t = o.phase === 'toPickup' ? o.pickup : o.drop;
      let who: Chaser | null = null;
      if (thief) for (const c of ctx.chasers) if (c.id === o.stolenBy) who = c;
      text(s.k.dest, who ? who.name : t.name);
      const m = route.metres(p.x, p.z);
      num(s.k.m, who ? Math.round(Math.hypot(who.x - p.x, who.z - p.z)) : m > 1e6 ? Math.round(Math.hypot(t.x - p.x, t.z - p.z)) : Math.round(m / 10) * 10, String);
      const pay = worth(o, r); s.pay = Math.abs(pay - s.pay) < 1 ? pay : s.pay + (pay - s.pay) * Math.min(1, dt * 6);
      digits(s.k.pay, Math.round(s.pay), money); flag(s.k.pays, 'up', r.multiplier > 1.04);
      const left = Math.ceil(o.timeLeft);
      if (digits(s.k.sec, left, (n) => String(Math.abs(n))) && left <= 10 && left > 0 && carrying && !isCalm()) bump(s.k.sec, 1.18);
      text(s.k.tl, left <= 0 ? 'sec late' : 'sec');
      flag(s.k.time, 'soon', carrying && left <= 12); flag(s.k.time, 'shake', carrying && left <= 6); flag(s.k.time, 'late', left <= 0); flag(s.root, 'theft', thief);
    }
    // Damage frame
    this.hurtT = Math.max(0, this.hurtT - dt * 2.2);
    // Beside the scooter
    v3.set(p.x, p.y + 1, p.z).project(camera);
    const sx = (v3.x * 0.5 + 0.5) * this.w, sy = (-v3.y * 0.5 + 0.5) * this.h;
    this.sx = sx; this.sy = sy; this.eventT -= dt;
    const showMult = playing && r.multiplier > 1.04 && this.mute <= 0;
    flag(k.disc, 'off', !showMult); flag(k.event, 'off', this.eventT <= 0 || !playing || this.mute > 0);
    this.kickT -= dt;
    if (showMult || this.eventT > 0 || this.kickT > 0) {
      // Behind the scooter, never on the road ahead. It changes sides only when the ride clearly does.
      const ux = Math.sin(p.h), R = this.rem;
      if (Math.abs(ux) > 0.45) this.side = ux > 0 ? -1 : 1;
      if (sx > this.w - R * 13) this.side = -1; else if (sx < R * 13) this.side = 1;
      const tx = this.side * R * (this.w < 700 ? 2.6 : 3.4), ty = R * (Math.cos(p.h) < -0.4 ? (this.h < 500 ? -0.8 : 1.2) : -3.6), e = Math.sign(this.bx) === this.side ? Math.min(1, dt * 9) : 1;
      this.bx += (tx - this.bx) * e; this.by += (ty - this.by) * e;
      flag(k.mult, 'left', this.side < 0);
      k.mult.style.transform = `translate3d(${(sx + this.bx).toFixed(1)}px,${(sy + this.by).toFixed(1)}px,0)${this.side < 0 ? ' translateX(-100%)' : ''}`;
      flag(k.disc, 'x2', r.multiplier >= 2 && r.multiplier < 3); flag(k.disc, 'x3', r.multiplier >= 3);
      digits(k.multN, Math.round(r.multiplier * 10), (n) => `x${(n / 10).toFixed(1)}`);
      cssVar(k.hold, '--c', r.upgrades.includes('thermal') ? 1 : r.multiplierHold);
    }
    const bust = playing && r.bust > 0.02;
    flag(k.pull, 'on', bust);
    if (bust) { cssVar(k.bust, '--v', r.bust); k.pull.style.transform = `translate3d(${sx.toFixed(1)}px,${(sy + this.rem * 3.6).toFixed(1)}px,0) translateX(-50%)`; }
    if (playing) this.calls.step(dt); this.measure(dt);
    this.pointers(camera, playing, sx, sy, route);
    flag(this.root, 'over', r.phase === 'ending' || r.phase === 'summary');
    // The crash plays clean for a moment before the stamp lands under it.
    if (r.phase === 'ending' && this.cause && !k.slam.firstChild && (this.endT += dt) > 0.45) {
      const w = el(`<div class="stamp huge red"><span>${{ busted: 'Busted', wrecked: 'Wrecked', deactivated: 'Deactivated', quit: 'Clocked out' }[this.cause] ?? ''}</span></div>`);
      k.slam.append(w); play(w, [{ transform: 'rotate(-14deg) scale(3)', opacity: 0 }, { transform: 'rotate(-5deg) scale(1)', opacity: 1 }], 220, 'cubic-bezier(.5,0,.9,.6)');
    }
  }
  /** On the last segment the red edge never quite leaves. */
  get hurt(): number { const r = this.ctx.run; return this.root.hidden ? 0 : Math.max(this.hurtT, r.scooterHp === 1 && r.phase === 'playing' ? 0.3 : 0); }

  /** Everything printed or pressed on the sheet, measured twice a second and whenever the slip folds. */
  private measure(dt: number): void {
    if ((this.boxT -= dt) > 0) return;
    this.boxT = 0.5; this.boxes = [];
    for (const e of this.root.parentElement!.querySelectorAll('.slip, .heat-word, .who:not(.off), .late-chip, .flames, .cash-tag, .ride, .passives, .mini, .nem, .goals, .lesson, .t-drift, .t-brake, .t-horn, .t-pause, .held')) { const b = e.getBoundingClientRect(); if (b.width) this.boxes.push(new DOMRect(b.left, b.top, b.width, b.height)); }
    // The slip is measured where it lies, not where its slide has got to.
    if (this.slip) { const at = this.k.slips.getBoundingClientRect(), r = this.slip.root; this.boxes.push(new DOMRect(at.left, at.top, r.offsetWidth, r.offsetHeight)); }
    // On a tall phone the printed rows and the notch above them are one block.
    if (this.w < 700) this.boxes.push(new DOMRect(0, 0, this.w, this.boxes.reduce((n, b) => (b.top < this.h * 0.2 ? Math.max(n, b.bottom) : n), 0)));
  }
  /** Moves an edge mark out from under the interface by the shortest way that stays on screen. */
  private clear(x: number, y: number): [number, number] {
    const g = this.rem * 2, lo = this.rem * 2.2, B = this.boxes;
    const hit = (u: number, v: number) => B.some((b) => u > b.left - g && u < b.right + g && v > b.top - g && v < b.bottom + g);
    y = Math.min(y, this.h - this.rem * 3.8);
    if (!hit(x, y)) return [x, y];
    let bx = x, by = y, cost = 1e9;
    const tryAt = (u: number, v: number) => { const d = Math.abs(u - x) + Math.abs(v - y); if (d < cost && u >= lo && u <= this.w - lo && v >= lo && v <= this.h - this.rem * 3.8 && !hit(u, v)) { cost = d; bx = u; by = v; } };
    for (const b of B) { tryAt(b.left - g, y); tryAt(b.right + g, y); tryAt(x, b.top - g); tryAt(x, b.bottom + g); }
    return [bx, by];
  }

  private pointers(camera: THREE.PerspectiveCamera, playing: boolean, sx: number, sy: number, route: FlowField): void {
    const { ctx } = this, p = ctx.player, o = ctx.run.order, near = this.near, nd = this.nearD;
    near.fill(null); nd.fill(1e9);
    let thief: Chaser | null = null;
    if (playing) for (const c of ctx.chasers) {
      if (o && o.stolenBy === c.id) thief = c;
      if (c.dead || c.state === 'sleep' || c.state === 'wrecked' || c.state === 'return' || c.parked) continue;
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d > 130) continue;
      // One mark per dog pack, and the closest chasers win the slots.
      let slot = -1;
      if (c.kind === 'dogs') for (let i = 0; i < MAX_ARROWS; i++) if (near[i]?.kind === 'dogs' && near[i]!.packId === c.packId) { slot = i; break; }
      if (slot < 0) { slot = 0; for (let i = 1; i < MAX_ARROWS; i++) if (nd[i] > nd[slot]) slot = i; }
      if (d < nd[slot]) { near[slot] = c; nd[slot] = d; }
    }
    const t = this.arrows[0], tx = thief ? thief.x : o ? (o.phase === 'toPickup' ? o.pickup.x : o.drop.x) : 0, tz = thief ? thief.z : o ? (o.phase === 'toPickup' ? o.pickup.z : o.drop.z) : 0;
    if (playing && o && this.place(t, camera, tx, tz, sx, sy, 1, thief ? 0 : 7.5)) {
      const m = thief ? 1e9 : route.metres(p.x, p.z);
      digits(t.root.children[2], Math.round((m > 1e6 ? Math.hypot(tx - p.x, tz - p.z) : m) / 10) * 10, (n) => `${n} m`);
    } else this.off(t);
    for (let i = 0; i < MAX_ARROWS; i++) {
      const a = this.arrows[i + 1], c = near[i];
      if (!c || !this.place(a, camera, c.x, c.z, sx, sy, 1.25 - Math.min(1, nd[i] / 90) * 0.55)) { this.off(a); continue; }
      if (a.kind !== c.kind) { a.kind = c.kind; a.icon.innerHTML = KIND_ICON[c.kind]; a.root.style.setProperty('--kc', KIND_COLOUR[c.kind]); }
    }
  }
  private off(a: Arrow): void { if (a.on) { a.on = false; a.root.classList.remove('on'); } }

  /** Puts an arrow on the screen edge toward a world point. False when the point is already in view. */
  private place(a: Arrow, camera: THREE.PerspectiveCamera, x: number, z: number, sx: number, sy: number, k: number, tall = 0): boolean {
    v3.set(x, 0.5, z).project(camera);
    let inView = v3.z < 1 && Math.abs(v3.x) < 0.95 && Math.abs(v3.y) < 0.95;
    // The target's pin stands tall, so its head can be in view while its foot is not.
    if (!inView && tall) { v3.set(x, tall, z).project(camera); inView = v3.z < 1 && Math.abs(v3.x) < 0.95 && Math.abs(v3.y) < 0.95; }
    const p = this.ctx.player;
    if (inView) return false;
    const dx = x - p.x, dz = (z - p.z) * 0.84, L = Math.hypot(dx, dz) || 1, ux = dx / L, uy = dz / L, R = this.rem, pad = R * 3;
    const lx = ux > 0 ? (this.w - pad - sx) / ux : ux < 0 ? (pad - sx) / ux : 1e9, ly = uy > 0 ? (this.h - pad - sy) / uy : uy < 0 ? (pad - sy) / uy : 1e9;
    const s = Math.max(0, Math.min(lx, ly));
    let ax = sx + ux * s, ay = sy + uy * s;
    [ax, ay] = this.clear(ax, ay);
    // Marks that would pile up fan out along their edge.
    const flat = ay < R * 9 || ay > this.h - R * 9;
    for (const b of this.arrows) {
      if (b === a) break;
      if (!b.on || Math.abs(b.x - ax) + Math.abs(b.y - ay) > R * 3) continue;
      if (flat) ax = b.x + (ax >= b.x ? R * 3.1 : -R * 3.1); else ay = b.y + (ay >= b.y ? R * 3.1 : -R * 3.1);
    }
    a.x = ax; a.y = ay;
    a.root.style.transform = `translate3d(${ax.toFixed(1)}px,${ay.toFixed(1)}px,0) scale(${k.toFixed(2)})`;
    a.tip.style.transform = `rotate(${Math.atan2(uy, ux).toFixed(2)}rad)`;
    if (!a.on) { a.on = true; a.root.classList.add('on'); }
    return true;
  }
}
