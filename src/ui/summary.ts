/** The end of a run: whoever stopped you says so to your face, then the shift is told in beats and the grudge waits beside Ride again. */
import type { ChaserKind, Debrief, Grudge, OrderResult, RunSummary, UpgradeId } from '../types';
import type { Bus } from '../game/bus';
import type { DailyRun } from '../save/store';
import type { Action } from '../game/input';
import type { ShiftProgress } from '../play/progress-run';
import type { Unlock } from '../play/progress';
import { UPGRADE_INFO } from '../play/upgrades';
import { CFG } from '../game/config';
import { clearEvidence, evidence, shoot, turntable } from '../render/photo';
import { TOY_ART, UPGRADE_ART, stars } from './art';
import { sMark } from './brand';
import { goalLine, loyaltyCard, prizeName } from './cards';
import { OUT, SPRING, cells, el, isCalm, isCoarse, offResize, onResize, play, refs } from './dom';
import { digits } from './live';
import { FACE_PLATE, face, type Mood, type Who } from './faces';
import { proof } from './proof';
import { sheetCanvas } from './sheet';
import { CAUSE_STAMP, KIND_WORDS, MODE_WORDS, STAMP_WORDS, TACTIC_WORDS, causeSlip, clock, esc, money, shareCard } from './words';

const btn = (id: string, body: string, cls = ''): string => `<button tabindex="-1" data-k="${id}" class="${cls}">${body}</button>`;
/** The small mark after a line the AI wrote. Empty for the game's own lines and for lines saved on an earlier day. */
const live = (s: 'live' | 'offline', text: string): string => (s === 'live' ? proof.mark(text) : '');
/** A line on its own, so its words can light up where they stand. */
const said = (t: string): string => `<span data-ai>${esc(t)}</span>`;
const THUD = 'cubic-bezier(.5,0,.9,.6)';

/** Call once: takes the crash photo a moment after every run ends. */
export function watchRuns(bus: Bus): void {
  bus.on('runStart', clearEvidence);
  bus.on('runEnd', (s) => { if (s.cause === 'quit') clearEvidence(); else shoot(200); });
}

export function pickerScreen(choices: UpgradeId[]): HTMLElement {
  return el(`<div class="picker screen"><h2>Tip accepted. Take one.</h2><div class="hand">${choices.map((id, i) => {
    const u = UPGRADE_INFO[id], a = UPGRADE_ART[id];
    return `<button tabindex="-1" class="card" data-id="${id}" style="--i:${i - (choices.length - 1) / 2}"><span class="card-in"><span class="plate" style="background-color:${a.plate}">${a.art}<kbd>${i + 1}</kbd></span><b>${u.name}</b><em>${u.type === 'active' ? (isCoarse() ? 'Tap to use' : 'Press E') : 'Always on'}</em><span class="line">${isCoarse() ? u.line.replace('Press E', 'Tap') : u.line}</span></span></button>`;
  }).join('')}</div></div>`);
}

// ---------------------------------------------------------------- who is talking
interface Speaker { who: Who; name: string; line: string; mood: Mood; foot: string; stamp: string; source: 'live' | 'offline'; intro: string }
const COW = ['Nobody hit you. I checked twice.', 'I saw everything. I am telling everyone.', 'I have stood on this road for years. It has never moved.', 'Moo. That is my full statement.'];
const GLOAT: Record<ChaserKind, Mood> = { cop: 'happy', dogs: 'happy', uncle: 'angry', rival: 'happy' };

/** Whoever ended the run. If nobody did, a witness steps forward. */
function speaker(s: RunSummary, d: Debrief): Speaker | null {
  const g = s.by && d.grudges.find((x) => x.kind === s.by);
  if (s.by) return { who: s.by, name: s.byName ?? g?.name ?? KIND_WORDS[s.by], line: g ? g.line : 'I know your scooter now.', mood: GLOAT[s.by], foot: g ? TACTIC_WORDS[g.tactic] : 'Will be back', stamp: 'Will remember this', source: g ? g.source : 'offline', intro: `${CAUSE_STAMP[s.cause]} by` };
  if (s.cause === 'deactivated') return { who: 'sijjy', name: 'Sijjy Support', line: d.dispatch, mood: 'calm', foot: 'Has closed your ticket', stamp: 'Case closed', source: d.source, intro: 'Deactivated by' };
  if (s.cause === 'wrecked') return { who: 'cow', name: 'The cow', line: COW[Math.floor(s.time * 7) % COW.length], mood: 'calm', foot: 'Only witness', stamp: 'Saw everything', source: 'offline', intro: 'Nobody to blame. Ask' };
  return null;
}
const fromGrudge = (g: Grudge): Speaker => ({ who: g.kind, name: g.name, line: g.line, mood: 'angry', foot: TACTIC_WORDS[g.tactic], stamp: '', source: g.source, intro: '' });
/** The face beside the button: the one who got you, or the crossest of the others. */
function waiting(s: RunSummary, d: Debrief): Speaker {
  const by = speaker(s, d);
  if (by && s.by) return { ...by, mood: 'angry' };
  return d.grudges[0] ? fromGrudge(d.grudges[0]) : by ?? { who: 'cow', name: 'The cow', line: 'You are leaving? It was just getting good.', mood: 'calm', foot: 'Will be standing right here', stamp: '', source: 'offline', intro: '' };
}

const plate = (w: Who): string => `--g:${FACE_PLATE[w].ground};--d:${FACE_PLATE[w].dots}`;
const TONE = { cop: '#2f6bff', red: '#e8342f', pink: '#ff2e74', plain: '#ffae1f' } as const;
type Tone = keyof typeof TONE;
function overlay(p: Speaker, tone: Tone): HTMLElement {
  const W = innerWidth, H = innerHeight, tall = H > W, area = tall ? W * 0.86 * H * 0.25 : W * 0.4 * H * 0.46;
  const fs = Math.min(tall ? W * 0.135 : W * 0.08, H * 0.16, Math.sqrt(area / (p.line.length * 0.52)));
  const o = el(`<div class="gotcha" style="${plate(p.who)};--fs:${fs.toFixed(1)}px"><div class="ov-face">${face(p.who, p.mood)}</div>
    <div class="ov-say"><div class="ov-who"><small>${p.intro}</small><b>${esc(p.name)}</b></div><p class="ov-line"><span data-k="ovline">${esc(p.line)}</span></p><div class="ov-stamp"><span>${p.stamp}</span></div></div></div>`);
  o.prepend(sheetCanvas({ slab: TONE[tone], ...FACE_PLATE[p.who] }, ...(tall ? [0.55, 0.47, 0.05] as const : []))); return o;
}

// ---------------------------------------------------------------- the pieces
/** One review is funnier than five: the angriest customer, and the latest of those. */
function pickReview(list: readonly OrderResult[]): OrderResult | null {
  let best: OrderResult | null = null;
  for (const r of list) if (r.review && (!best || r.review.stars <= best.review!.stars)) best = r;
  return best;
}
const reviewCard = (r: OrderResult): string => `<div class="review paper"><div class="paper-in">${stars(r.review!.stars)}${live(r.review!.source, r.review!.text)}<p>${said(r.review!.text)}</p><footer>${esc(r.review!.customer)}</footer></div></div>`;
const oneReview = (s: RunSummary): string => { const r = pickReview(s.results); return r ? reviewCard(r) : '<div class="review paper"><div class="paper-in"><p>No deliveries, so no complaints. Technically a clean record.</p><footer>Quality team</footer></div></div>'; };

function facePlate(s: RunSummary, d: Debrief): string {
  const p = waiting(s, d), rest = d.grudges.filter((g) => g.kind !== p.who).slice(0, 3);
  return `${face(p.who, p.mood)}${rest.length ? `<span class="gr-rest" title="Also looking for you">${rest.map((g) => `<i style="${plate(g.kind)}">${face(g.kind, g.kind === 'uncle' ? 'calm' : 'angry')}</i>`).join('')}</span>` : ''}`;
}
const faceKey = (s: RunSummary, d: Debrief): string => [waiting(s, d).who, ...d.grudges.map((g) => g.kind)].join();
function sayPlate(s: RunSummary, d: Debrief): string {
  const p = waiting(s, d);
  return `<b class="gr-name">${esc(p.name)}</b><div class="gr-say"><p>${said(p.line)}</p><em>${esc(p.foot)}${live(p.source, p.line)}</em></div>`;
}
const titleLine = (d: Debrief): string => `${said(d.headline)}${live(d.source, d.headline)}`;

function prizeBlock(u: Unlock): string {
  return `<div class="won-box"><div class="won-art" data-k="turn">${u.kind === 'pocket' ? `<i style="background:${TOY_ART[u.toy].plate}">${TOY_ART[u.toy].art}</i>` : ''}</div><div><small>You won</small><b>${prizeName(u)}</b><span>${u.kind === 'paint' ? 'Your next ride wears it.' : `${u.line}.`}</span></div></div>`;
}

function fullReceipt(s: RunSummary, d: Debrief, p: ShiftProgress | null): string {
  const rows = s.results.slice(-6), more = s.results.slice(0, -6), up = s.ratingAfter - s.ratingBefore;
  const line = (a: string, b: string, cls = '') => `<div class="ln ${cls}"><span>${a}</span><b>${b}</b></div>`;
  const items = rows.map((r) => `<div class="item">${line(esc(r.spec.dish), r.delivered ? money(r.pay) : STAMP_WORDS[r.outcome].toUpperCase(), r.delivered ? '' : 'bad')}<div class="sub">${stars(r.stars)}<span>${r.delivered ? `tip ${money(r.tip)}${r.multiplier > 1.04 ? `, x${r.multiplier.toFixed(1)}` : ''}` : 'no pay'}</span></div></div>`).join('');
  const paid = s.results.reduce((n, r) => n + r.pay, 0), wrecked = s.stats.wrecks * CFG.score.wreckPay, goalPay = p?.goalPay ?? 0, other = s.earnings - paid - wrecked - goalPay;
  const others = s.results.filter((r) => r.review && r !== pickReview(s.results)).slice(-3);
  return `<div class="receipt"><div class="paper-in"><header>${sMark()}<div><b>Sijjy</b><span>${p?.practice ? 'Daily practice' : MODE_WORDS[s.mode][0]}, ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span></div><span>${clock(s.time)}</span></header>
      ${more.length ? line(`${more.length} earlier orders`, money(more.reduce((n, r) => n + r.pay, 0)), 'item') : ''}${items || '<div class="none">No orders delivered</div>'}
      ${wrecked ? line(`${s.stats.wrecks} ${s.stats.wrecks === 1 ? 'wreck' : 'wrecks'} caused`, money(wrecked)) : ''}${goalPay ? line('Shift goals', money(goalPay)) : ''}${other > 0 ? line('Bonuses', money(other)) : ''}
      <div class="rule"></div>${line('Best multiplier', `x${s.stats.bestMultiplier.toFixed(1)}`)}${line('Close calls', String(s.stats.nearMisses))}${line('Rider rating', `${s.ratingBefore.toFixed(1)} \u2192 ${s.ratingAfter.toFixed(1)}`, up < -0.04 ? 'bad' : '')}
      <div class="total"><small>Rs</small>${money(s.earnings)}</div></div></div>
    <div class="fold-side">${p?.goals.length ? `<div class="paper"><div class="paper-in f-goals"><h3>Shift goals</h3>${p.goals.map(goalLine).join('')}</div></div>` : ''}<div class="paper"><div class="paper-in f-note"><h3>Sijjy Support ${live(d.source, d.dispatch)}</h3><p>${esc(d.dispatch)}</p><p><b>Tip</b> ${esc(d.tip)}</p></div></div>${others.map(reviewCard).join('')}</div>`;
}

const CAPTION: Record<RunSummary['cause'], string> = { busted: 'Exhibit A. The rider says it was like this already.', wrecked: 'Exhibit A. The scooter is somewhere in the middle.', deactivated: 'Exhibit A. Last seen delivering, sort of.', quit: '' };

export interface ShowHost { again(): void; title(): void; rows(rows: HTMLElement[][]): void; bus: Bus; worn(): string; daily(): DailyRun | null }

export class RunShow {
  readonly node: HTMLElement;
  private fin: HTMLElement; private over: HTMLElement | null; private k: Record<string, HTMLElement>;
  private born = performance.now(); private deaf = 0; private wiped = 0; private bell = 0; private counting = false; private told = false;

  constructor(private s: RunSummary, private d: Debrief, private p: ShiftProgress | null, private host: ShowHost) {
    const c = causeSlip(s), won = [...(p?.won ?? [])].reverse(), prize = won.find((u) => u.kind === 'paint') ?? won[0], who = speaker(s, d), got = s.results.filter((r) => r.delivered).length;
    const fresh = p ? (p.after.level > p.before.level ? p.after.stamps : Math.max(0, p.after.stamps - p.before.stamps)) : 0;
    const reason = (p?.reason ?? 'One more run?').replace(/wins (.+)$/, (m, n: string) => (p?.after.next && n === p.after.next.name ? `wins ${prizeName(p.after.next)}` : m));
    const best = s.isBest && s.earnings > 0, back = FACE_PLATE[waiting(s, d).who], tone = c.tone as Tone;
    this.fin = el(`<div class="fin" style="${plate(waiting(s, d).who)};--tone:${TONE[tone]}">
      <div class="en-l">
        <div class="en-cause" data-k="cause"><div class="en-form"><span>${c.form}</span><span>${clock(s.time)}</span></div><h1 style="--n:${Math.max(6, c.title.length)}">${c.title}</h1><p>${esc(c.body)}</p></div>
        <div class="en-total" data-k="total"><em data-k="headline">${titleLine(d)}</em><div class="en-money"><small>Rs</small><b data-k="money">${cells('0')}</b>${best ? '<i class="en-best" data-k="best">New best!</i>' : ''}</div><span>${p?.practice ? 'Daily practice' : MODE_WORDS[s.mode][0]}. ${got} delivered${s.stats.wrecks ? `, ${s.stats.wrecks} ${s.stats.wrecks === 1 ? 'chaser' : 'chasers'} wrecked` : ''}</span></div>
      </div>
      <div class="en-r">
        <div class="en-face" data-k="face">${facePlate(s, d)}</div>
        <figure class="shot" data-k="shot"><div data-k="film"></div><figcaption>${CAPTION[s.cause]}</figcaption></figure>
        <div class="en-say" data-k="say">${sayPlate(s, d)}</div>
        <div class="en-card" data-k="card">${prize ? prizeBlock(prize) : p && s.mode !== 'free' ? `<div class="loyal">${loyaltyCard(p.after, fresh, p.streak > 1 ? `<span>${p.streak} day streak</span>` : '')}</div>` : ''}</div>
        <div class="en-review" data-k="review">${oneReview(s)}</div>
        <div class="en-ai" data-k="ai"></div>
      </div>
      <div class="en-cta" data-k="cta"><p class="en-why">${esc(reason)}</p>${btn('again', `<span>${prize ? 'Put it on' : s.mode === 'daily' ? 'Practice run' : 'Ride again'}</span><kbd>R</kbd>`, 'en-go')}</div>
      <div class="en-bar" data-k="bar">${btn('more', 'Full receipt', 'en-tab')}${btn('copy', 'Copy result', 'en-tab')}${btn('title', 'Title screen', 'en-tab')}</div>
      </div>`);
    this.fin.prepend(sheetCanvas({ slab: TONE[tone], ...back }, undefined, undefined, undefined, !!who));
    this.over = who ? overlay(who, tone) : null;
    this.node = el('<div class="screen endrun"></div>'); this.node.append(this.fin); if (this.over) this.node.append(this.over);
    const k = (this.k = refs(this.fin));
    this.faces = faceKey(s, d); k.say.dataset.was = sayPlate(s, d); k.headline.dataset.was = titleLine(d); k.review.dataset.was = oneReview(s);
    k.again.onclick = () => host.again(); k.title.onclick = () => host.title(); k.more.onclick = () => this.unfold(); k.copy.onclick = () => void this.copy();
    if (prize?.kind === 'paint') k.turn.append(turntable(() => prize.id, host.worn, isCalm()));
    this.fit(); onResize('summary', () => { if (this.node.isConnected) this.fit(); else offResize('summary'); });
    this.node.onpointerdown = () => { if (this.over && performance.now() - this.born > 250) this.reveal(); };
  }

  /** The sheet is laid out as 80 by 45 rem and scaled to the window. Phones scroll at their own size. */
  private fit(): void {
    const W = innerWidth, H = innerHeight, rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    this.node.style.setProperty('--z', W <= 1000 || H <= 500 ? '1' : (Math.min(W / 80, H / 45) / rem).toFixed(4));
  }
  private rows(): void {
    const { again, more, copy, title, ai } = this.k, strip = ai.querySelector<HTMLElement>('.pf-strip');
    this.host.rows([[again], strip ? [more, copy, title, strip] : [more, copy, title]]);
  }

  /** Prints the AI strip in once there is a live line to account for. Offline it stays away. */
  private credit(delay: number): void {
    const { ai } = this.k, had = !!ai.firstElementChild && !(ai.firstElementChild as HTMLElement).hidden, strip = proof.strip();
    if (had && this.lit) { const old = ai.querySelector('.pf-sum'), now = strip.querySelector('.pf-sum'); if (old && now) old.innerHTML = now.innerHTML; return; }
    ai.replaceChildren(strip); if (strip.hidden) return;
    this.rows(); play(strip, [{ transform: 'translateY(110%)' }, { transform: 'none' }], 260, 'cubic-bezier(.1,.9,.2,1)', delay);
    clearTimeout(this.wait); this.wait = window.setTimeout(() => this.light(), delay + 420);
  }
  private faces = ''; private lit = false; private wait = 0;
  /** Threads need the strip and its line in view, so on a phone they wait until it has been scrolled to. */
  private light(): void {
    const { ai, say, review, headline } = this.k, strip = ai.querySelector<HTMLElement>('.pf-strip');
    if (this.lit || !strip || !this.node.isConnected || this.node.dataset.busy) return;
    const go = (): void => { if (this.lit || !this.node.isConnected) return; const l = [...review.querySelectorAll<HTMLElement>('[data-ai]'), ...say.querySelectorAll<HTMLElement>('[data-ai]'), ...headline.querySelectorAll<HTMLElement>('[data-ai]')]; this.lit = proof.flourish(this.node, strip, l) || this.lit; };
    const r = strip.getBoundingClientRect(); if (r.bottom <= innerHeight + 4) { go(); return; }
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { io.disconnect(); setTimeout(go, 250); } }, { threshold: 0.9 }); io.observe(strip);
  }

  /** Call once the node is on the page. */
  play(): void {
    const o = this.over;
    // Any key at all skips ahead, not only the ones that mean something elsewhere.
    const press = (e: KeyboardEvent): void => { if (!this.node.isConnected || (!this.over && !this.counting)) removeEventListener('keydown', press); else if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) this.key('any'); };
    addEventListener('keydown', press);
    this.rows();
    if (!o) { this.reveal(); return; }
    this.fin.style.visibility = 'hidden';
    play(o, [{ transform: 'translateY(-100%)' }, { transform: 'none' }], 170, 'cubic-bezier(.1,.9,.2,1)');
    play(o.querySelector('.ov-face')!, [{ transform: 'translateY(60%) rotate(9deg) scale(.8)' }, { transform: 'none' }], 300, 'cubic-bezier(.2,1.5,.4,1)', 70);
    play(o.querySelector('.ov-who')!, [{ transform: 'translateX(-60%)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200, OUT, 130);
    play(o.querySelector('.ov-line')!, [{ transform: 'scale(1.4) rotate(-7deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 190, THUD, 240);
    play(o.querySelector('.ov-stamp')!, [{ transform: 'rotate(-20deg) scale(2.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200, THUD, 760);
    setTimeout(() => { if (this.over && this.node.isConnected) this.reveal(); }, 1750);
  }

  /** True when the show used the press up, so it does not also push a button. */
  key(a: Action): boolean {
    const now = performance.now();
    if (now < this.deaf) return a !== 'proof' || !!this.over || now < this.wiped;
    if (a === 'restart') return false;
    const fold = this.node.querySelector('.fold');
    if (fold) { if (a === 'back' || a === 'pause' || a === 'confirm') { this.unfold(); this.deaf = now + 30; return true; } return a !== 'any'; }
    if (this.over || this.counting) {
      if (now - this.born < 250) return true; // fingers are still mashing from the crash
      if (this.over) { this.reveal(); this.wiped = now + 30; } else this.finish();
      this.deaf = now + 30; return true;
    }
    return false;
  }

  private reveal(): void {
    const { k, fin, s } = this, o = this.over; this.over = null; fin.style.visibility = '';
    if (evidence) { k.film.append(evidence); k.shot.classList.add('on'); }
    if (o) {
      // Same poster underneath, so only the plates move: the words are pulled off to the left and the face steps back into its place.
      o.style.pointerEvents = 'none';
      const f = o.querySelector('.ov-face')!, a = f.getBoundingClientRect(), r = k.face.getBoundingClientRect(), fits = r.width > 0 && r.bottom <= innerHeight;
      const quick = { duration: isCalm() ? 140 : 260, easing: 'cubic-bezier(.6,0,.5,1)', fill: 'forwards' } as const;
      if (isCalm()) o.animate([{ opacity: 1 }, { opacity: 0 }], quick).onfinish = () => o.remove();
      else {
        o.style.background = 'none';
        o.querySelector('.en-bg')!.animate([{ opacity: 1 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }], quick);
        o.querySelector('.ov-say')!.animate([{ transform: 'none' }, { transform: 'translateX(-115%) rotate(-4deg)' }], { ...quick, duration: 220 });
        (f as HTMLElement).style.transformOrigin = '0 0';
        if (fits) { k.face.style.visibility = 'hidden'; }
        f.animate([{ transform: 'none' }, { transform: fits ? `translate(${(r.left + r.width / 2 - (a.left + a.width / 2) * (r.height / a.height) + a.left * (r.height / a.height) - a.left).toFixed(1)}px, ${(r.bottom - a.height * (r.height / a.height) - a.top).toFixed(1)}px) scale(${(r.height / a.height).toFixed(4)})` : 'translateY(110%)' }], quick).onfinish = () => { k.face.style.visibility = ''; o.remove(); };
      }
    }
    const at = o ? 170 : 0, slam = (e: Element, ms: number, from = 1.3, r = 0) => play(e, [{ transform: `scale(${from}) rotate(${r}deg)`, opacity: 0 }, { transform: 'none', opacity: 1 }], 200, THUD, at + ms);
    slam(k.cause, 0, 1.18); play(k.total, [{ opacity: 0 }, { opacity: 1 }], 100, OUT, at + 330);
    play(k.shot, [{ transform: 'translateY(-3rem) rotate(18deg) scale(1.35)', opacity: 0 }, { transform: 'rotate(4deg)', opacity: 1 }], 220, 'cubic-bezier(.3,1.3,.5,1)', at + 200);
    play(k.say, [{ transform: 'translateX(3rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], 240, SPRING, at + 60);
    play(k.again, [{ transform: 'translateX(-105%)' }, { transform: 'none' }], 260, 'cubic-bezier(.1,.9,.2,1)', at + 90);
    play(k.bar, [{ transform: 'translateY(110%)' }, { transform: 'none' }], 240, 'cubic-bezier(.1,.9,.2,1)', at + 180);
    if (k.best) slam(k.best, 1180, 2.6, -18);
    play(k.card, [{ transform: 'translateY(1.5rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220, SPRING, at + 1080);
    // The first stamp lands 1560 ms after the sheet opens, and the sound lands with it.
    fin.querySelectorAll('.ly-row .fresh').forEach((e, i) => play(e, [{ transform: 'rotate(-30deg) scale(2.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], 160, THUD, 1400 + i * 80));
    this.bell = window.setTimeout(() => this.ring(), 1560);
    play(k.review, [{ transform: 'translateY(2rem) rotate(5deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 280, SPRING, at + 1240);
    this.credit(at + 1500);
    // The till: slow to start, then all at once.
    const t0 = performance.now() + at + 420, ms = isCalm() ? 1 : 760; this.counting = true;
    const tick = (now: number) => {
      if (!this.counting || !fin.isConnected) return;
      const u = Math.max(0, Math.min(1, (now - t0) / ms)); digits(k.money, Math.round(s.earnings * (1 - (1 - u) ** 3)), money);
      if (u < 1) requestAnimationFrame(tick); else { play(k.money, [{ transform: 'scale(1.18) rotate(-2deg)' }, { transform: 'none' }], 240); setTimeout(() => this.finish(false), 900); }
    };
    requestAnimationFrame(tick);
  }

  private finish(jump = true): void {
    if (jump) this.ring();
    if (!this.counting) return;
    this.counting = false; this.k.money.innerHTML = cells(money(this.s.earnings));
    if (jump) for (const a of this.fin.getAnimations({ subtree: true })) { try { a.finish(); } catch { /* endless ones keep going */ } }
  }
  /** Tells the sound that the first loyalty stamp is down. */
  private ring(): void {
    clearTimeout(this.bell);
    if (!this.told && this.node.isConnected) { this.told = true; this.host.bus.emit('tally', { stamps: this.fin.querySelectorAll('.ly-row .fresh').length, prize: !!this.p?.won.length }); }
  }

  /** The AI's words can land at any point: during the portrait, or after. */
  update(d: Debrief): void {
    this.d = d;
    const who = speaker(this.s, d), line = this.over?.querySelector('[data-k=ovline]');
    // Do not swap a line somebody is halfway through reading.
    if (line && who && performance.now() - this.born < 450) line.textContent = who.line;
    const { say, face: f, review, headline } = this.k, put = (e: HTMLElement, html: string): boolean => { if (e.dataset.was === html) return false; e.dataset.was = html; e.innerHTML = html; return true; };
    if (put(say, sayPlate(this.s, d)) && !this.over) play(say.querySelector('.gr-say')!, [{ opacity: 0 }, { opacity: 1 }], 300, OUT);
    const key = faceKey(this.s, d); if (key !== this.faces) { this.faces = key; f.innerHTML = facePlate(this.s, d); } put(headline, titleLine(d));
    if (!this.lit) put(review, oneReview(this.s));
    if (!this.over) this.credit(this.counting ? 700 : 0);
  }

  private unfold(): void {
    const was = this.node.querySelector('.fold');
    if (was) { was.remove(); this.fin.classList.remove('under'); delete this.node.dataset.busy; this.rows(); this.light(); return; }
    const f = el(`<div class="fold"><div class="fold-in">${fullReceipt(this.s, this.d, this.p)}</div>${btn('shut', 'Fold it up', 'big small')}</div>`), shut = refs(f).shut;
    shut.onclick = () => this.unfold(); f.onclick = (e) => { if (e.target === f) this.unfold(); };
    this.node.append(f); this.fin.classList.add('under'); this.node.dataset.busy = '1'; this.host.rows([[shut]]);
    play(f.firstElementChild!, [{ transform: 'translateY(-60%)', opacity: 0 }, { transform: 'none', opacity: 1 }], 320, isCalm() ? 'linear' : 'steps(9, end)');
  }

  /** Text for a chat box, and a poster of the crash for anything that takes a picture. */
  private async copy(): Promise<void> {
    const { s, k } = this, text = shareCard(s, this.p, this.host.daily()), b = k.copy;
    let ok = false, pic = false;
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        const png = poster(s, waiting(s, this.d));
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'image/png': png })]); ok = pic = true;
      }
    } catch { /* fall through to plain text */ }
    if (!ok) ok = (await navigator.clipboard?.writeText(text).then(() => true, () => false)) ?? false;
    if (!ok) { const a = document.createElement('textarea'); a.value = text; document.body.append(a); a.select(); ok = document.execCommand('copy'); a.remove(); }
    b.textContent = ok ? (pic ? 'Copied with poster' : 'Copied') : 'Copy failed';
    setTimeout(() => { b.textContent = 'Copy result'; }, 1800);
  }
}

// ---------------------------------------------------------------- the poster
/** 1080 square: the photo, the face, the money. */
export async function poster(s: RunSummary, p: Speaker): Promise<Blob> {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, S = 1080, ink = '#2a2050', cream = '#fff1d8', pink = '#ff2e74', pl = FACE_PLATE[p.who]; c.width = c.height = S;
  g.fillStyle = pl.ground; g.fillRect(0, 0, S, S); g.fillStyle = pl.dots;
  for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) { const r = 8.5 * (y / 60); g.beginPath(); g.arc(x * 19 + (y % 2) * 9.5, y * 19, r, 0, 7); g.fill(); }
  const img = new Image(); img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(face(p.who, p.mood).replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg" width="804" height="816"'))}`;
  await img.decode(); g.drawImage(img, 462, 326, 634, 643);
  if (evidence) { g.save(); g.translate(330, 640); g.rotate(-0.06); g.fillStyle = ink; g.fillRect(-268, -188, 560, 416); g.fillStyle = '#fdf6ea'; g.fillRect(-280, -200, 560, 416); g.drawImage(evidence, -260, -180, 520, 357); g.restore(); }
  const type = (t: string, x: number, y: number, px: number, max = 960): void => { g.font = `700 ${px}px "Passion One", sans-serif`; const w = g.measureText(t).width; if (w > max) g.font = `700 ${px * max / w}px "Passion One", sans-serif`; g.fillStyle = pink; g.fillText(t, x + 7, y + 8); g.fillStyle = ink; g.fillText(t, x, y); };
  type(s.cause === 'quit' ? 'CLOCKED OUT' : `${CAUSE_STAMP[s.cause].toUpperCase()}${s.byName ? ` BY ${s.byName.toUpperCase()}` : ''}`, 60, 160, 150);
  type(`Rs ${money(s.earnings)}`, 60, 350, 210);
  g.fillStyle = ink; g.fillRect(0, 960, S, 120); g.fillStyle = cream; g.font = '700 62px "Passion One", sans-serif'; g.fillText('OUT FOR DELIVERY', 60, 1042);
  g.font = '600 38px Khand, sans-serif'; g.textAlign = 'right'; g.fillText(`${s.deliveries} delivered, ${clock(s.time)} on the road`, 1020, 1038);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('no picture'))), 'image/png'));
}
