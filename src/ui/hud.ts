/** Everything on screen while riding. Reads the run, writes only what changed. */
import * as THREE from 'three';
import type { ActiveOrder, Chaser, ChaserKind, GameCtx, OrderResult, Review, UpgradeId } from '../types';
import type { Store } from '../save/store';
import type { FlowField } from '../world/flow';
import { UPGRADE_INFO } from '../play/upgrades';
import { KIND_COLOUR, KIND_ICON, PORTRAIT, UPGRADE_ART, bagIcon, flame, sMark, scooterIcon, stars } from './art';
import { OUT, SPRING, type Refs, bump, cssVar, digits, el, flag, isCalm, num, play, refs, text } from './dom';
import { KIND_WORDS, STAMP_WORDS, TRAIT_WORDS, esc, money } from './words';

const v3 = new THREE.Vector3();
const RING = 2 * Math.PI * 27;
const MAX_ARROWS = 7;

interface Slip { root: HTMLElement; k: Refs; order: ActiveOrder }
interface Arrow { root: HTMLElement; tip: HTMLElement; icon: HTMLElement; kind: ChaserKind | null; on: boolean; x: number; y: number }

export class Hud {
  readonly root: HTMLElement;
  private k: Refs;
  private slip: Slip | null = null;
  private pips: Element[] = [];
  private arrows: Arrow[] = [];
  private shown = 0; private eventT = 0; private whoT = 0; private hurtT = 0; private w = 1; private h = 1; private rem = 16;
  private hint = -1; private hintT = 0; private steerT = 0; private driftT = 0; private aim = { x: 0, z: 0 };
  private near: (Chaser | null)[] = new Array(MAX_ARROWS).fill(null); private nearD = new Float32Array(MAX_ARROWS);
  private hpEls: HTMLElement[] = []; private passiveCount = -1; private heldId: UpgradeId | null = null;
  private cause = '';

  constructor(private ctx: GameCtx, private store: Store, private coarse: boolean) {
    this.root = el(`<div class="hud" hidden>
      <div class="slips" data-k="slips"></div>
      <div class="heat" data-k="heat"><div class="flames" data-k="flames">${[0, 1, 2, 3, 4].map((i) => `<i>${flame(i)}</i>`).join('')}</div><div class="who" data-k="who"></div></div>
      <div class="cash"><div class="cash-tag" data-k="cash"><small>Rs</small><b data-k="earn">0</b></div><div class="gain" data-k="gain"></div><div class="tobest" data-k="tobest"></div></div>
      <div class="ride" data-k="ride"><div class="row">${scooterIcon}<div class="hp" data-k="hp"></div></div><div class="row" data-k="bagrow">${bagIcon}<div class="bag"><i data-k="bag"></i></div></div></div>
      <div class="kit"><div class="passives" data-k="passives"></div><div class="held" data-k="held" hidden>
        <svg class="ring" viewBox="0 0 64 64"><circle cx="32" cy="32" r="27"/><circle data-k="charge" cx="32" cy="32" r="27" stroke-dasharray="${RING}"/></svg><div class="held-art" data-k="heldArt"></div><kbd>E</kbd><span data-k="heldName"></span></div></div>
      <div class="arrows" data-k="arrows"></div>
      <div class="mult" data-k="mult"><div class="mult-disc" data-k="disc"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="27"/><circle data-k="hold" cx="32" cy="32" r="27" stroke-dasharray="${RING}"/></svg><b data-k="multN">x1.0</b></div><div class="event" data-k="event"></div></div>
      <div class="pull" data-k="pull"><b>PULL AWAY!</b><i><u data-k="bust"></u></i></div>
      <div class="hint" data-k="hint"></div>
      <div class="nemesis" data-k="nemesis"></div>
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
    this.wire();
  }

  resize(w: number, h: number, rem: number): void { this.w = w; this.h = h; this.rem = rem; }

  private wire(): void {
    const { bus } = this.ctx, k = this.k;
    const riding = () => this.ctx.run.phase !== 'title' && !this.root.hidden;
    bus.on('orderNew', (e) => { if (riding()) this.newSlip(e.order); });
    bus.on('orderPickup', (e) => { if (this.slip?.order === e.order) { flag(this.slip.root, 'dropping', true); play(this.slip.k.dest, [{ transform: 'translateX(-1rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], 240, OUT); } });
    bus.on('orderDamage', () => { if (riding()) play(k.bagrow, [{ transform: 'translateX(-.5rem)' }, { transform: 'translateX(.35rem)' }, { transform: 'none' }], 220); });
    bus.on('orderDone', (e) => { if (riding()) this.done(e.result); });
    bus.on('heat', (e) => {
      if (!riding()) return;
      const p = this.pips[Math.max(0, e.level - 1)];
      if (p) play(p, [{ transform: 'scale(1.9) rotate(-12deg)' }, { transform: 'scale(1)' }], 350);
      if (e.up && e.level === 5) this.who('Everyone is after you');
    });
    bus.on('chaserSpawn', (e) => {
      if (!riding() || this.ctx.run.phase === 'ending') return;
      if (e.announced) this.nemesis(e.chaser, e.announced);
      else this.who(`${e.chaser.name || KIND_WORDS[e.chaser.kind]} joined`);
    });
    bus.on('chaserWake', (e) => { if (riding() && e.chaser.kind === 'dogs') this.who(`${e.chaser.name} woke up`); });
    bus.on('multiplier', (e) => {
      if (!riding()) return;
      this.event(e.reason, e.delta, e.delta >= 0 ? 'good' : 'bad');
      bump(k.disc, e.delta >= 0 ? 1.3 : 0.7);
    });
    bus.on('bank', (e) => { if (riding()) this.event(['', 'Banked', 'Banked, kit refilled', 'Banked, scooter fixed'][e.tier] + ` +Rs ${e.bonus}`, 0, 'good'); });
    bus.on('popup', (e) => { if (riding()) this.event(e.text, 0, e.tone); });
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
    bus.on('upgradePicked', (e) => { if (riding()) requestAnimationFrame(() => { const t = UPGRADE_INFO[e.id].type === 'active' ? k.held : k.passives.lastElementChild; if (t) play(t, [{ transform: 'scale(2.2) rotate(-16deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 340); }); });
    bus.on('runEnd', (s) => { this.cause = s.cause; });
  }

  /** The run has already begun when this is called, so the first order is read from it. */
  show(): void {
    const { run } = this.ctx, k = this.k;
    k.slips.textContent = ''; k.reviews.textContent = ''; k.nemesis.textContent = ''; k.event.textContent = ''; k.who.textContent = ''; k.gain.textContent = ''; k.slam.textContent = '';
    this.slip = null; this.shown = run.earnings; this.eventT = this.whoT = this.hurtT = 0; this.cause = '';
    this.passiveCount = -1; this.heldId = null; k.held.hidden = true;
    this.hint = this.store.data.seenIntro || run.mode === 'free' ? -1 : 0; this.hintT = this.steerT = this.driftT = 0; this.paintHint();
    digits(k.earn, run.earnings, money); flag(this.root, 'over', false);
    this.root.hidden = false;
    if (run.order) this.newSlip(run.order);
    play(k.heat, [{ transform: 'translateY(-4rem)' }, { transform: 'none' }], 340, SPRING, 60);
    play(k.ride, [{ transform: 'translateY(6rem)' }, { transform: 'none' }], 340, SPRING, 120);
    play(k.cash, [{ transform: 'translateX(9rem)' }, { transform: 'none' }], 340, SPRING, 90);
  }
  hide(): void { this.root.hidden = true; }

  private newSlip(o: ActiveOrder): void {
    if (this.slip) this.slip.root.remove();
    const s = o.spec;
    const root = el(`<div class="slip paper"><div class="paper-in">
      <div class="slip-top">${sMark()}<span class="todo"><em class="t-pick">Pick up from</em><em class="t-drop">Deliver to</em></span><span class="metres"><b data-k="m">0</b> m</span></div>
      <div class="slip-main"><div class="dest" data-k="dest"></div><div class="time" data-k="time"><b data-k="sec">0</b><small data-k="tl">sec</small></div></div>
      <div class="dish">${esc(s.dish)}</div><div class="cust">${esc(s.customer)}</div><div class="note">${esc(s.note)}</div>
      ${s.traits.length ? `<div class="traits">${s.traits.map((t) => `<span class="trait"><b>${TRAIT_WORDS[t][0]}</b>${TRAIT_WORDS[t][1]}</span>`).join('')}</div>` : ''}
    </div></div>`);
    this.k.slips.append(root);
    this.slip = { root, k: refs(root), order: o };
    flag(root, 'dropping', o.phase === 'toDrop');
    play(root, [{ transform: 'translateX(-115%) rotate(-7deg)' }, { transform: 'none' }], 350);
  }

  private done(r: OrderResult): void {
    const s = this.slip;
    if (s) {
      this.slip = null;
      const good = r.outcome === 'perfect' || r.outcome === 'good';
      const st = el(`<div class="stamp thump ${good ? 'pink' : 'red'}"><span>${STAMP_WORDS[r.outcome]}</span></div>`);
      s.root.append(st); s.root.classList.add('stamped');
      play(st, [{ transform: 'translate(-50%,-50%) rotate(-22deg) scale(2.6)', opacity: 0 }, { transform: 'translate(-50%,-50%) rotate(-9deg) scale(1)', opacity: 1 }], 200, 'cubic-bezier(.5,0,.9,.6)');
      play(s.root, [{ transform: 'none' }, { transform: 'translateY(.4rem) rotate(1deg)' }, { transform: 'none' }], 160, OUT, 190);
      const out = s.root.animate([{ transform: 'none', opacity: 1 }, { transform: isCalm() ? 'none' : 'translateX(-120%) rotate(-9deg)', opacity: isCalm() ? 0 : 1 }], { duration: 280, delay: 1000, easing: 'cubic-bezier(.6,-.3,.8,.5)', fill: 'forwards' });
      out.onfinish = () => s.root.remove();
    }
    if (r.pay > 0) {
      const g = el(`<span>+Rs ${money(r.pay)}${r.multiplier > 1.04 ? ` <em>x${r.multiplier.toFixed(1)}</em>` : ''}</span>`);
      this.k.gain.replaceChildren(g);
      g.animate([{ transform: 'translateY(1.4rem) scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1, offset: 0.12 }, { transform: 'none', opacity: 1, offset: 0.85 }, { transform: 'translateY(-1.2rem)', opacity: 0 }], { duration: 2200, fill: 'forwards', easing: 'ease-out' });
    }
    if (!this.store.data.seenIntro) { this.store.data.seenIntro = true; this.store.save(); this.hint = -1; this.paintHint(); }
    if (r.review) this.review(r.review);
  }

  private review(r: Review): void {
    const c = el(`<div class="review paper"><div class="paper-in">${stars(r.stars)}<p>${esc(r.text)}</p><footer>${esc(r.customer)}</footer></div></div>`);
    const slip = this.k.slips.lastElementChild as HTMLElement | null; // sits just under the slip, however long the note was
    this.k.reviews.style.setProperty('--rt', `${(slip?.offsetHeight ?? 220) + this.rem * 2.6}px`);
    this.k.reviews.replaceChildren(c);
    play(c, [{ transform: 'translate(-110%, 1rem) rotate(-12deg)' }, { transform: 'rotate(-1.500deg)' }], 340, SPRING, 380);
    const out = c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, delay: 4500, fill: 'forwards' });
    out.onfinish = () => c.remove();
  }

  private nemesis(c: Chaser, line: string): void {
    const n = el(`<div class="nem"><div class="nem-face" style="--kc:${KIND_COLOUR[c.kind]}">${PORTRAIT[c.kind]}</div><div class="nem-txt"><small>${KIND_WORDS[c.kind]}</small><h3>${esc(c.name)}</h3><p>${esc(line)}</p></div></div>`);
    this.k.nemesis.replaceChildren(n);
    play(n, [{ transform: 'translateX(110%) skewX(-12deg)' }, { transform: 'none' }], 320);
    const out = n.animate([{ transform: 'none', opacity: 1 }, { transform: isCalm() ? 'none' : 'translateX(115%)', opacity: 0 }], { duration: 240, delay: 3200, fill: 'forwards', easing: 'ease-in' });
    out.onfinish = () => n.remove();
  }

  private who(s: string): void { text(this.k.who, s); this.whoT = 2.6; play(this.k.who, [{ transform: 'translateY(-.6rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220, OUT); }

  private event(s: string, delta: number, tone: 'good' | 'bad' | 'info'): void {
    const e = this.k.event;
    text(e, Math.abs(delta) >= 0.05 ? `${s} ${delta > 0 ? '+' : '\u2212'}${Math.abs(delta).toFixed(1)}` : s);
    flag(e, 'bad', tone === 'bad'); this.eventT = 1.5;
    play(e, [{ transform: 'translateX(-.8rem) scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200);
  }

  private paintHint(): void {
    const h = this.k.hint, c = this.coarse;
    const s = this.hint === 0 ? (c ? 'Drag on the left to steer' : '<kbd>A</kbd><kbd>D</kbd> to steer') : this.hint === 1 ? (c ? 'Hold DRIFT to slide' : 'Hold <kbd class="wide">SPACE</kbd> to drift') : this.hint === 2 ? 'Ride through the <mark>pink ring</mark>' : '';
    h.innerHTML = s; h.hidden = !s;
    if (s) play(h, [{ transform: 'translateX(-50%) translateY(2rem)', opacity: 0 }, { transform: 'translateX(-50%)', opacity: 1 }], 300);
  }

  update(camera: THREE.PerspectiveCamera, route: FlowField, dt: number): void {
    const { ctx, k } = this, r = ctx.run, p = ctx.player, playing = r.phase === 'playing';
    // Heat
    for (let i = 0; i < 5; i++) cssVar(this.pips[i] as HTMLElement, '--f', Math.max(0, Math.min(1, r.heat - i)));
    this.whoT -= dt; flag(k.who, 'off', this.whoT <= 0);
    // Earnings roll up like a meter
    if (this.shown !== r.earnings) {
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
    flag(k.ride, 'low', r.scooterHp === 1);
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
      const o = s.order, thief = o.stolenBy !== null, t = o.phase === 'toPickup' ? o.pickup : o.drop;
      text(s.k.dest, thief ? 'Stolen! Ram the thief' : t.name);
      const m = route.metres(p.x, p.z);
      num(s.k.m, m > 1e6 ? Math.round(Math.hypot(t.x - p.x, t.z - p.z)) : Math.round(m / 10) * 10, String);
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
    this.eventT -= dt;
    const showMult = playing && r.multiplier > 1.04;
    flag(k.disc, 'off', !showMult); flag(k.event, 'off', this.eventT <= 0 || !playing);
    if (showMult || this.eventT > 0) {
      k.mult.style.transform = `translate3d(${Math.min(this.w - 260, sx + this.rem * 3.2).toFixed(1)}px,${Math.max(80, sy - this.rem * 5.2).toFixed(1)}px,0)`;
      digits(k.multN, Math.round(r.multiplier * 10), (n) => `x${(n / 10).toFixed(1)}`);
      cssVar(k.hold, '--c', r.upgrades.includes('thermal') ? 1 : r.multiplierHold);
    }
    const bust = playing && r.bust > 0.02;
    flag(k.pull, 'on', bust); flag(k.hint, 'mute', bust);
    if (bust) { cssVar(k.bust, '--v', r.bust); k.pull.style.transform = `translate3d(${sx.toFixed(1)}px,${(sy + this.rem * 3.6).toFixed(1)}px,0) translateX(-50%)`; }
    this.pointers(camera, playing, sx, sy, route);
    if (this.hint >= 0 && playing) this.teach(route, dt);
    flag(this.root, 'over', r.phase === 'ending' || r.phase === 'summary');
    if (r.phase === 'ending' && this.cause && !k.slam.firstChild) {
      const w = el(`<div class="stamp huge red"><span>${{ busted: 'Busted', wrecked: 'Wrecked', deactivated: 'Deactivated', quit: 'Clocked out' }[this.cause] ?? ''}</span></div>`);
      k.slam.append(w); play(w, [{ transform: 'rotate(-14deg) scale(3)', opacity: 0 }, { transform: 'rotate(-5deg) scale(1)', opacity: 1 }], 220, 'cubic-bezier(.5,0,.9,.6)');
    }
  }
  get hurt(): number { return this.root.hidden ? 0 : this.hurtT; }

  private teach(route: FlowField, dt: number): void {
    const p = this.ctx.player, was = this.hint; this.hintT += dt;
    if (Math.abs(p.steer) > 0.3) this.steerT += dt;
    if (p.drifting) this.driftT += dt;
    if (this.hint === 0 && (this.steerT > 0.35 || this.hintT > 8)) this.hint = 1;
    else if (this.hint === 1) {
      // Wait for a corner before asking for a drift.
      let turn = this.hintT > 2.5 && this.steerT > 0.8;
      if (!turn && route.next(p.x, p.z, this.aim, 4)) turn = Math.abs(Math.sin(p.h - Math.atan2(this.aim.x - p.x, this.aim.z - p.z))) > 0.4;
      flag(this.k.hint, 'wait', !turn);
      if (this.driftT > 0.3 || this.hintT > 11) this.hint = 2;
    } else if (this.hint === 2 && this.hintT > 14) this.hint = -1;
    if (was !== this.hint) { this.hintT = 0; flag(this.k.hint, 'wait', false); this.paintHint(); }
  }

  private pointers(camera: THREE.PerspectiveCamera, playing: boolean, sx: number, sy: number, route: FlowField): void {
    const { ctx } = this, p = ctx.player, o = ctx.run.order, near = this.near, nd = this.nearD;
    near.fill(null); nd.fill(1e9);
    let thief: Chaser | null = null;
    if (playing) for (const c of ctx.chasers) {
      if (o && o.stolenBy === c.id) thief = c;
      if (c.dead || c.state === 'sleep' || c.state === 'wrecked' || c.state === 'return') continue;
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d > 130) continue;
      // One mark per dog pack, and the closest chasers win the slots.
      let slot = -1;
      if (c.kind === 'dogs') for (let i = 0; i < MAX_ARROWS; i++) if (near[i]?.kind === 'dogs' && near[i]!.packId === c.packId) { slot = i; break; }
      if (slot < 0) { slot = 0; for (let i = 1; i < MAX_ARROWS; i++) if (nd[i] > nd[slot]) slot = i; }
      if (d < nd[slot]) { near[slot] = c; nd[slot] = d; }
    }
    const t = this.arrows[0], tx = thief ? thief.x : o ? (o.phase === 'toPickup' ? o.pickup.x : o.drop.x) : 0, tz = thief ? thief.z : o ? (o.phase === 'toPickup' ? o.pickup.z : o.drop.z) : 0;
    if (playing && o && this.place(t, camera, tx, tz, sx, sy, 1)) {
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
  private place(a: Arrow, camera: THREE.PerspectiveCamera, x: number, z: number, sx: number, sy: number, k: number): boolean {
    v3.set(x, 0.5, z).project(camera);
    const p = this.ctx.player, inView = v3.z < 1 && Math.abs(v3.x) < 0.93 && Math.abs(v3.y) < 0.9;
    if (inView) return false;
    const dx = x - p.x, dz = (z - p.z) * 0.84, L = Math.hypot(dx, dz) || 1, ux = dx / L, uy = dz / L, R = this.rem, pad = R * 3;
    const lx = ux > 0 ? (this.w - pad - sx) / ux : ux < 0 ? (pad - sx) / ux : 1e9, ly = uy > 0 ? (this.h - pad - sy) / uy : uy < 0 ? (pad - sy) / uy : 1e9;
    const s = Math.max(0, Math.min(lx, ly));
    let ax = sx + ux * s, ay = sy + uy * s;
    // Slide along the edge until clear of the printed corners.
    const top = this.slip ? this.slip.root.offsetHeight + R * 3.4 : 0;
    if (ax < R * 22 && ay < top) { if (ax > R * 11) ax = R * 22; else ay = top; }
    const cy = this.coarse ? R * 11 : R * 8.5;
    if (ax > this.w - R * 13 && ay < cy) { if (ax < this.w - R * 6 && !this.coarse) ax = this.w - R * 13; else ay = cy; }
    if (Math.abs(ax - this.w / 2) < R * 10 && ay < R * 6) ay = R * 8.2;
    if (ax < R * 17 && ay > this.h - R * 8.5) { if (ax > R * 8) ax = R * 17; else ay = this.h - R * 8.5; }
    if (ax > this.w - R * 13 && ay > this.h - R * 9) { if (ax < this.w - R * 6) ax = this.w - R * 13; else ay = this.h - R * 9; }
    if (this.hint >= 0 && Math.abs(ax - this.w / 2) < R * 10 && ay > this.h - R * 7) ay = this.h - R * 7;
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
