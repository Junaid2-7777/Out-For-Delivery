/**
 * The printing press. The start menu is one poster: paper, a slab of ink, a wheel, two slipped plates of lettering and the rider.
 * layout() places every plate on resize; after that each move is a transform. The loader is the same sheet before the ink is on.
 */
import './press.css';
import type { ModeId } from '../types';
import type { Action } from '../game/input';
import { dayKey, type Store } from '../save/store';
import { cardState } from '../play/progress';
import { riddenToday, streakNow } from '../play/progress-run';
import { word } from './art';
import { prizeName } from './cards';
import { el, isCalm, play } from './dom';
import { MODE_WORDS, esc, money } from './words';

export type Tab = 'garage' | 'map' | 'howto' | 'settings';
export interface PressHost { choose(mode: ModeId): void; open(tab: Tab): void; blip(k: 'move' | 'ok' | 'back'): void; jolt(n: number): void; hero(size: number): HTMLCanvasElement | null }

const MODES: readonly [ModeId, string, string][] = [['shift', 'Start shift', '#ffae1f'], ['daily', 'Daily Shift', '#9fd8b8'], ['rush', 'Rush Hour', '#c3a6e0'], ['free', 'Free Ride', '#8fc4e6']];
export const TINT: Record<Tab, string> = { garage: '#8fc4e6', map: '#ffae1f', howto: '#9fd8b8', settings: '#2a2050' };
const TABS: readonly [Tab, string][] = [['garage', 'Garage'], ['map', 'City map'], ['howto', 'How to play'], ['settings', 'Settings']];
export const PULL = 'cubic-bezier(.1,.9,.2,1)', LEAVE = 'cubic-bezier(.6,0,.9,.4)', SLAM = 'cubic-bezier(.2,1.5,.35,1)';
const KERN = { LI: 0, IV: -2, VE: -4, RY: -10 };
/** Two settings of the same letters: one for a wide sheet, one stacked for a phone. */
const WIDE = word('0UT', 0, 0, 1.5, 7).svg + word('FOR', 548, 116, 0.67, 8).svg + word('DELIVERY', 0, 226, 1, 8, KERN).svg + '<path d="M-134 38H-14V56H-134ZM-172 92H-18V110H-172ZM-122 146H-10V164H-122Z"/>';
const TALL = word('0UT', 0, 0, 1.13, 5).svg + word('FOR', 250, 170, 0.4, 9).svg + word('DELIVERY', 8, 238, 0.52, 7, KERN).svg + '<path d="M96 176H236V189H92ZM64 206H232V219H60Z"/>';
/** The O of OUT is a wheel, so the sun behind the rider is the same wheel: a tyre with raked slots cut into it. */
const WHEEL = (() => {
  const at = (r: number, a: number) => `${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`; let slots = '';
  for (let i = 0; i < 24; i++) { const a = (i * Math.PI) / 12; slots += `M${at(47.6, a)}L${at(47.6, a + 0.05)}L${at(43.2, a + 0.14)}L${at(43.2, a + 0.09)}Z`; }
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><path fill-rule="evenodd" fill="currentColor" d="M50 2.6a47.4 47.4 0 1 0 0 94.8a47.4 47.4 0 1 0 0-94.8ZM50 11.5a38.5 38.5 0 1 1 0 77a38.5 38.5 0 1 1 0-77ZM50 14a36 36 0 1 0 0 72a36 36 0 1 0 0-72ZM50 16a34 34 0 1 1 0 68a34 34 0 1 1 0-68Z${slots}"/></svg>`;
})();
const MARK = '<svg viewBox="0 0 26 26" aria-hidden="true"><path d="M0 9H9V0" fill="none" stroke="#2a2050" stroke-width="2.5"/></svg>';

type P = [number, number];
interface Plan { win: P[]; slab: P[]; type: number[]; hero: number[]; wheel: number[]; modes: number[]; info: number }
const pts = (v: P[]): string => v.map((p) => `${p[0].toFixed(1)}px ${p[1].toFixed(1)}px`).join(',');
const hole = (o: P[], i: P[]): string => `polygon(evenodd,${pts([...o, o[0], ...i, i[0]])})`;

export class Press {
  readonly root = el(`<div class="ps is-load" hidden><div class="ps-pl ps-paper"></div><div class="ps-pl ps-slab s0"></div><div class="ps-pl ps-slab s1"></div><canvas class="ps-tooth"></canvas><div class="ps-pl ps-cover"></div>
    <div class="ps-pl ps-wh"><div class="ps-wheel"><i>${WHEEL}</i></div></div>
    <div class="ps-pl ps-pink"><div class="ps-type"></div></div><div class="ps-pl ps-veil"><i></i></div><div class="ps-pl ps-line"><div class="ps-type"></div></div><div class="ps-pl ps-ink" role="img" aria-label="Out for Delivery"><div class="ps-type"></div></div><div class="ps-pl ps-cream"><div class="ps-type"></div></div>
    <div class="ps-pl ps-hero"><div class="ps-rider"><u></u><u></u><u></u><div class="ps-boil"></div></div></div>
    <div class="ps-pl ps-menu"><div class="ps-modes"><div class="ps-info"><b></b><span></span></div>${MODES.map(([id, n]) => `<button tabindex="-1" class="ps-mode" data-id="${id}"><span>${n}</span></button>`).join('')}</div></div>
    <div class="ps-pl ps-foot"><div class="ps-bar">${TABS.map(([id, n]) => `<button tabindex="-1" class="ps-tab" data-id="${id}" style="--bg:${TINT[id]};--fg:${id === 'settings' ? '#fff1d8' : '#2a2050'}"><span>${n}</span><small></small></button>`).join('')}</div><div class="ps-hint"><span><kbd>&uarr;</kbd><kbd>&darr;</kbd>choose</span><span><kbd class="w">Enter</kbd>start</span></div></div>
    <p class="ps-load" role="status"><b>Packing your first order</b><i><u></u></i></p><div class="ps-marks">${MARK.repeat(2)}</div></div>`);
  private q = <T extends Element = HTMLElement>(s: string): T => this.root.querySelector<T>(s)!;
  private all = [...this.root.querySelectorAll<HTMLElement>('.ps-mode,.ps-tab')];
  private modes = this.all.slice(0, 4);
  private info: [string, string][] = [];
  /** focused item, last focused mode, and which slab holds the ink that shows */
  private at = -1; private last = 0; private face = 0; private u = 1; private W = 0; private H = 0; private plan!: Plan; private kind = '';
  private drift = 0; private drawn = 0; private paint = ''; private running: Animation[] = []; private entering = 0; private long = false; private eat = 0;
  busy = false; loading = true;
  /** a sheet or the choice lies over the poster, so the poster holds still */
  under = false;

  constructor(private store: Store, private host: PressHost) {
    this.all.forEach((n, i) => {
      n.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && i !== this.at && !this.under) { this.pick(i); host.blip('move'); } });
      n.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!this.under) this.pick(i); });
      n.addEventListener('mousedown', (e) => e.preventDefault()); // never take focus: Enter would then fire twice
      n.addEventListener('click', () => { if (this.busy || this.under || performance.now() - this.eat < 400) return; this.pick(i); host.blip('ok'); this.go(); });
    });
    if (store.data.runs > 0) this.q('.ps-load b').textContent = 'Packing your next order';
    void document.fonts?.load("700 20px 'Passion One'").then(() => this.root.classList.add('typed'), () => {});
    this.root.addEventListener('pointerdown', () => { if (this.finish() && this.long) this.eat = performance.now(); }, true);
    // Idle: the pink plate walks out of register and is knocked back.
    this.drift = window.setInterval(() => {
      if (this.root.hidden || this.busy || this.under || this.loading || this.entering || isCalm() || document.hidden) return;
      const u = this.u, t = (x: number, y: number, offset: number) => ({ transform: `translate(${x * u}px,${y * u}px)`, offset });
      play(this.q('.ps-pink'), [t(0, 0, 0), t(3, -2, 0.3), t(7, -4, 0.6), t(-2, 1, 0.66), t(0, 0, 1)], 2600, 'steps(14)');
    }, 5200);
  }
  dispose(): void { clearInterval(this.drift); }

  // ---------------------------------------------------------------- placing the plates
  layout(W: number, H: number): void {
    const sb = parseFloat(getComputedStyle(this.q('.ps-foot')).paddingBottom) || 0; this.W = W; this.H = H; H -= sb;
    const port = H > W && W <= 1100, land = !port && H < 500, u = port ? Math.min(W / 390, H / 700) : Math.min(W / 1600, H / 900), X = W / u, Y = H / u;
    this.kind = port ? 'port' : land ? 'land' : 'desk'; this.u = u;
    for (const k of ['port', 'land', 'desk']) this.root.classList.toggle(k, k === this.kind);
    for (const n of [this.root, this.root.parentElement]) n?.style.setProperty('--pu', `${u}px`);
    const low = port && Y < 760, x0 = port ? Math.max(0, (X - 390) / 2) : 0;
    const A: Plan = this.plan = port
      ? { win: [[14, Y - 486], [X - 14, Y - 540], [X - 14, Y - 338], [14, Y - 304]], slab: [[0, Y - 514], [X, Y - 584], [X, Y - 322], [0, Y - 288]], type: low ? [x0 + 22, 16, 340, -4] : [x0 + 8, 34, 356, -4], hero: low ? [x0 + 60, Y - 540, 250] : [x0 + 48, Y - 576, 300], wheel: low ? [x0 + 84, Y - 526, 206] : [x0 + 76, Y - 560, 246], modes: [x0 - 4, Y - 290, -4, 56, 0.5, 45], info: 186 }
      : { win: [[952, 30], [X - 30, 30], [X - 30, Y - 30], [694 - (Y - 900) * 0.28, Y - 30]], slab: [[752, 0], [970, 0], [712 - (Y - 900) * 0.28, Y], [494 - (Y - 900) * 0.28, Y]], type: land ? [96, 10, 640, -5] : [96, 30, 984, -5], hero: land ? [X - 960, Y - 800, 860] : [X - 752, Y - 703, 800], wheel: land ? [X - 870, Y - 712, 640] : [X - 672, Y - 636, 610], modes: land ? [-6, Y - 546, -5, 104, 0.6, 101] : [-6, Y - 396, -5, 122, 0.44, 0], info: 330 };
    const m = (v: P[]): P[] => v.map((p) => [p[0] * u, p[1] * u]), sheet: P[] = [[0, 0], [W, 0], [W, this.H], [0, this.H]], win = m(A.win), slab = m(A.slab), far: P[] = [slab[0], slab[0], slab[0], slab[0]];
    this.q('.ps-paper').style.clipPath = hole(sheet, win); const cx = (win[0][0] + win[2][0]) / 2, cy = this.H / 2; this.q('.ps-cover').style.clipPath = `polygon(${pts(win.map(([x, y]): P => [x + Math.sign(x - cx) * 3, y + Math.sign(y - (port ? win[3][1] - 60 : cy)) * 3]))})`;
    for (const s of this.root.querySelectorAll<HTMLElement>('.ps-slab')) s.style.clipPath = hole(slab, port ? win : far);
    const [tx, ty, tw, turn] = A.type, tall = port && !low, vb = tall ? [390, 320] : [800, 376];
    for (const [c, dx] of [['.ps-line', 0], ['.ps-pink', tall ? 5 : low ? 5 : 11], ['.ps-ink', 0], ['.ps-cream', 0]] as const) {
      const t = this.q(`${c} .ps-type`), k = `${tall}`; if (t.dataset.k !== k) { t.dataset.k = k; t.innerHTML = `<svg viewBox="0 0 ${vb[0]} ${vb[1]}" aria-hidden="true"><g transform="skewX(-9)">${tall ? TALL : WIDE}</g></svg>`; }
      this.put(t, (tx + dx) * u, (ty + dx * 1.1) * u, tw * u, ((tw * vb[1]) / vb[0]) * u, turn);
    }
    this.q('.ps-cream').style.clipPath = `polygon(${pts(win)})`;
    const [hx, hy, hs] = A.hero, [wx, wy, ws] = A.wheel; this.put(this.q('.ps-rider'), hx * u, hy * u, hs * u, hs * u); this.put(this.q('.ps-wheel'), wx * u, wy * u, ws * u, ws * u);
    this.root.style.setProperty('--big', `${A.modes[3] * u}px`);
    this.teeth(port, slab, W, this.H); this.stack(); this.ink();
  }
  private put(n: HTMLElement, x: number, y: number, w: number, h: number, r = 0): void { n.style.width = `${w}px`; n.style.height = `${h}px`; n.style.transform = `translate(${x}px,${y}px)${r ? ` rotate(${r}deg)` : ''}`; }
  /** Halftone teeth where the slab meets the paper. */
  private teeth(port: boolean, a: P[], W: number, H: number): void {
    const c = this.q<HTMLCanvasElement>('.ps-tooth'), dpr = Math.min(2, devicePixelRatio || 1), t = 15 * this.u, wide = port ? 0 : (Math.max(a[0][0], a[3][0]) + t * 10); c.width = wide * dpr; c.height = port ? 0 : H * dpr; c.style.width = `${wide}px`; c.style.height = `${H}px`;
    if (port || !W) return;
    const g = c.getContext('2d')!; g.scale(dpr, dpr); g.fillStyle = '#fff1d8'; g.beginPath();
    for (let j = -1; j < (H / t) * 2 + 1; j++) for (let i = 0; i < 9; i++) { const y = j * t * 0.5, x = a[0][0] + ((a[3][0] - a[0][0]) * y) / H + (i + (((j % 2) + 2) % 2) * 0.5) * t, r = t * 0.56 * (1 - i / 8); g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); }
    g.fill();
  }
  /** The chosen mode at full size, the others stacked round it, the info line beside whichever rows are small. */
  private stack(): void {
    const [x, y, r, big, k, row] = this.plan.modes, u = this.u, sel = this.at >= 0 && this.at < 4 ? this.at : this.last, fs = big * 1.12, ys: number[] = []; let yy = 0;
    this.q('.ps-modes').style.transform = `translate(${x * u}px,${y * u}px) rotate(${r}deg)`;
    this.modes.forEach((n, i) => { const on = i === sel, s = on ? 1 : k, hp = Math.max(fs * s, on ? 0 : row); n.style.setProperty('--s', String(s)); n.style.transform = `translate(${(on ? 0 : (1 - k) * fs * 0.52) * u}px,${(yy + (on ? 0 : (hp - fs * s) / 2)) * u}px) scale(${s})`; ys.push(yy); yy += hp + (on ? 12 : 2); });
    this.q('.ps-info').style.transform = `translate(${this.plan.info * u}px,${(sel < 2 ? ys[sel + 1] + 4 : sel === 2 ? ys[0] + 8 : ys[1] + 8) * u}px)`;
  }

  // ---------------------------------------------------------------- what it says
  /** Real scores, today's city and the next prize, read fresh from the save each time the title opens. */
  refresh(): void {
    const d = this.store.data, best = d.best.shift ?? 0, rush = d.best.rush ?? 0, streak = streakNow(this.store), c = cardState(d.lifetime);
    // The live notice already hangs at the top of a wide sheet; do not print the same words twice.
    const told = this.kind !== 'port' && !!this.root.parentElement?.querySelector('.pf-notice:not([hidden])');
    this.info = [
      [best ? `Best Rs ${money(best)}` : 'New here', MODE_WORDS.shift[1]],
      [riddenToday(this.store) ? `Rs ${money(d.dailyRun!.earnings)}. Now practice` : streak ? `${streak} day streak` : new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), d.daily?.date === dayKey() && !told ? d.daily.headline : MODE_WORDS.daily[1]],
      [rush ? `Best Rs ${money(rush)}` : 'Pays double', MODE_WORDS.rush[1]], ['No chasers', 'Just you and the road'],
      [`Level ${c.level} rider`, c.next ? `Rs ${money(c.short)} more wins ${prizeName(c.next)}` : `Rs ${money(c.short)} to level ${c.level + 1}`],
      ['The whole city', 'Every lane, shop and short cut'], ['Four ways to be caught', 'And how to beat each one'], ['Sound and motion', 'Set it the way you like'],
    ];
    this.modes.forEach((n, i) => { n.setAttribute('aria-label', `${MODES[i][1]}. ${this.info[i].join('. ')}`); });
    this.all[4].lastElementChild!.textContent = `Level ${c.level}`; this.all[5].lastElementChild!.textContent = 'N'; this.say();
  }
  private say(): void { const [a, b] = this.info[Math.max(0, this.at)] ?? ['', '']; this.q('.ps-info b').textContent = a; this.q('.ps-info span').innerHTML = esc(b); }

  /** The rider is drawn again only when the paint or the size changed. */
  ink(force = false): void {
    if (this.loading && !force) return;
    const size = this.plan.hero[2] * this.u * Math.min(2, devicePixelRatio || 1), paint = this.store.data.paint; if (Math.abs(size - this.drawn) < 24 && paint === this.paint) return;
    const c = this.host.hero(size); if (!c) return;
    this.drawn = size; this.paint = paint; this.q('.ps-boil').replaceChildren(c);
  }

  // ---------------------------------------------------------------- focus
  pick(i: number, quiet = false): void {
    if (i === this.at || this.busy) return;
    const was = this.at, wasMode = this.last; this.at = i; this.all.forEach((n, j) => n.classList.toggle('on', j === i));
    if (i < 4) this.last = i;
    this.stack(); this.refresh(); // the notice of the day may have landed since the title opened
    const ink = MODES[this.last][2], fresh = this.last !== wasMode || was < 0;
    this.root.style.setProperty('--spot', ink);
    if (!quiet) play(this.q('.ps-info'), [{ opacity: 0 }, { opacity: 1 }], 160, 'linear', 90);
    if (!fresh) return;
    const nw = this.q(`.s${quiet ? this.face : this.face ^ 1}`); nw.style.background = ink; nw.style.visibility = ''; this.q('.ps-wheel').style.color = ink;
    if (quiet) return;
    this.q(`.s${this.face}`).style.zIndex = '0'; nw.style.zIndex = '1'; this.face ^= 1;
    // Re-register: the new ink is pulled over the old, then every plate jumps and settles.
    const u = this.u, d = (was < i ? 1 : -1) * u, back = { transform: 'none' }, t = (x: number, y: number) => `translate(${x}px,${y}px)`;
    play(nw, [{ transform: 'translate(-14%,60%)' }, back], 260, PULL); play(this.q('.ps-wheel i'), [{ transform: 'scale(.55) rotate(-70deg)' }, back], 340, SLAM);
    play(this.q('.ps-pink'), [{ transform: t(26 * d, -20 * d) }, { transform: t(-9 * d, 6 * d), offset: 0.55 }, back], 300, 'steps(5)');
    for (const s of ['.ps-ink', '.ps-cream']) play(this.q(s), [{ transform: t(-8 * d, 5 * d) }, back], 200, 'steps(3)');
    play(this.q('.ps-hero'), [{ transform: `${t(18 * u, -22 * u)} rotate(1.6deg)` }, back], 320, SLAM);
  }

  action(a: Action): void {
    if (this.busy || this.loading) return;
    const at = this.at; let to = at;
    if (a === 'up') to = at > 3 ? this.last : at > 0 ? at - 1 : 4; else if (a === 'down') to = at > 3 ? 0 : at < 3 ? at + 1 : 4;
    else if (a === 'left') to = at > 4 ? at - 1 : at === 4 ? this.last : at; else if (a === 'right') to = at < 4 ? 4 : Math.min(7, at + 1);
    else if (a === 'confirm') { this.host.blip('ok'); this.go(); return; }
    if (to !== at) { this.pick(to); this.host.blip('move'); }
  }
  private go(): void {
    const n = this.all[this.at], t = n.style.transform;
    if (this.at > 3) { play(n, [{ transform: 'translateY(4px)' }, { transform: 'none' }], 160); this.host.open(TABS[this.at - 4][0]); return; }
    play(n, [{ transform: t }, { transform: `${t} translate(6px,7px)` }, { transform: t }], 120, 'steps(2)'); this.host.choose(MODES[this.at][0]);
  }

  // ---------------------------------------------------------------- arriving and leaving
  /** Loading: the sheet is on the bed with only its key-lines, and the pink plate rolls across as the city arrives. */
  load(p: number): void { this.root.style.setProperty('--load', String(p)); }
  hurry(line: string): void { const p = this.q('.ps-load'); p.firstElementChild!.textContent = line; p.classList.add('got'); play(p, [{ transform: 'scale(1.25) rotate(-6deg)' }, { transform: 'rotate(-2deg)' }], 240, SLAM); }

  show(): void { this.root.hidden = false; this.busy = false; this.under = false; this.root.classList.remove('leaving'); this.clear(); this.refresh(); if (this.at < 0) this.pick(0, true); else this.say(); this.ink(); }
  hide(): void { this.root.hidden = true; this.clear(); this.busy = false; }
  private clear(): void { for (const a of this.running) a.cancel(); this.running = []; this.entering = 0; }
  private run(s: string | Element, k: Keyframe[], ms: number, ease = PULL, delay = 0): Animation { const a = play(typeof s === 'string' ? this.q(s) : s, k, ms, ease, delay); this.running.push(a); return a; }

  /** The pull itself. `first` is the long one, once per browser; `short` is 0.6 s; `back` returns from a run. */
  enter(how: 'first' | 'short' | 'back'): void {
    const was = this.loading; this.loading = false; this.long = how === 'first'; this.root.classList.remove('is-load'); this.ink(); this.clear();
    const { W, H, u } = this, none = { transform: 'none' }, calm = isCalm(), id = ++this.entering, k = how === 'first' ? 1.55 : 0.42;
    if (calm) { this.run(this.root, [{ opacity: 0 }, { opacity: 1 }], 140, 'linear').onfinish = () => { this.entering = 0; }; return; }
    if (how === 'back') {
      this.run('.ps-paper', [{ transform: `translateY(${-H}px)` }, none], 240); this.run(`.s${this.face}`, [{ transform: 'translate(20%,-110%)' }, none], 260, PULL, 30); this.run('.ps-wheel i', [{ transform: 'scale(0) rotate(-120deg)' }, none], 300, SLAM, 60);
      for (const s of ['.ps-pink', '.ps-menu']) this.run(s, [{ transform: `translate(${-W}px,${W * 0.09}px)` }, none], 260, PULL, s === '.ps-menu' ? 80 : 20);
      for (const s of ['.ps-ink', '.ps-cream']) this.run(s, [{ transform: `translate(${W}px,${-W * 0.1}px)` }, none], 260, PULL, 50);
      this.run('.ps-hero', [{ transform: `translate(${W * 0.6}px,${-H * 0.6}px) rotate(12deg)` }, none], 300, 'cubic-bezier(.2,1.2,.4,1)', 40); this.run('.ps-foot', [{ transform: 'translateY(120%)' }, none], 220, PULL, 120).onfinish = () => { this.entering = 0; };
      return;
    }
    this.q(`.s${this.face ^ 1}`).style.visibility = 'hidden';
    // The sheet and the pink plate are already down when the loader made them; the violet plate slams, then the window is pulled open.
    if (was) this.run('.ps-pink', [{ transform: `translate(${14 * u}px,${-10 * u}px)` }, { transform: `translate(${-6 * u}px,${4 * u}px)`, offset: 0.6 }, none], 260 * k, 'steps(4)');
    else this.run('.ps-pink', [{ transform: `translate(${-W * 1.1}px,${W * 0.1}px)` }, none], 260 * k);
    for (const s of ['.ps-ink', '.ps-cream']) this.run(s, [{ transform: 'scale(1.35)', opacity: 0 }, { transform: 'scale(1.3)', opacity: 1, offset: 0.05 }, { transform: 'none', opacity: 1 }], 210 * k, 'cubic-bezier(.5,0,.9,.5)', 180 * k);
    this.run(this.root, [none, { transform: `translateY(${12 * u}px)` }, { transform: `translateY(${-4 * u}px)` }, none], 160, 'steps(4)', 390 * k);
    setTimeout(() => { if (this.entering === id) this.host.jolt(how === 'first' ? 9 : 4); }, 390 * k);
    const c = this.run('.ps-cover', [none, { transform: `translate(${W * 0.12}px,${-H * 1.1}px)` }], 330 * k, 'cubic-bezier(.6,0,.3,1)', 540 * k); c.onfinish = () => this.root.classList.remove('shut'); this.root.classList.add('shut');
    this.run(`.s${this.face}`, [{ transform: 'translate(-22%,112%)' }, none], 280 * k, PULL, 560 * k); this.run('.ps-tooth', [{ opacity: 0 }, { opacity: 1 }], 80, 'linear', 800 * k);
    this.run('.ps-wheel i', [{ transform: 'scale(0) rotate(-160deg)' }, none], 380 * k, SLAM, 700 * k);
    this.run('.ps-hero', [{ transform: `translate(${W * 0.5}px,${-H * 0.75}px) rotate(14deg) scale(.7)` }, none], 380 * k, 'cubic-bezier(.2,1.25,.4,1)', 800 * k);
    setTimeout(() => { if (this.entering === id) this.host.jolt(how === 'first' ? 7 : 0); }, 1020 * k);
    this.modes.forEach((n, i) => { const t = n.style.transform; this.run(n, [{ transform: `translateX(${-W * 0.7}px) ${t}` }, { transform: t }], 260 * k, PULL, (960 + i * 60) * k); });
    this.run('.ps-foot', [{ transform: 'translateY(120%)' }, none], 240 * k, PULL, 1080 * k); this.run('.ps-info', [{ opacity: 0 }, { opacity: 1 }], 120, 'linear', 1260 * k).onfinish = () => { if (this.entering === id) this.entering = 0; };
  }
  get arriving(): boolean { return this.entering > 0; }
  /** Any key or tap: the print is finished, now. True when there was something to finish. */
  finish(): boolean { if (!this.entering || this.busy) return false; for (const a of this.running) a.finish(); this.entering = 0; return true; }

  /** The sheet is printed away: one pull of solid ink covers it, `under` runs behind that ink, then every plate leaves its own way. */
  leave(under: () => void): void {
    if (this.busy) return;
    this.clear(); this.busy = true; this.root.classList.remove('shut');
    const { W, H } = this, none = { transform: 'none' }, gone = () => { if (this.busy) this.hide(); };
    if (isCalm()) { under(); this.root.classList.add('leaving'); this.root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }).onfinish = (e) => { gone(); (e.currentTarget as Animation).cancel(); }; return; }
    const cover = this.q('.ps-cover'); this.root.classList.add('flood');
    const up = cover.animate([{ transform: 'translateY(112%) skewY(-6deg)' }, { transform: 'translateY(0) skewY(-6deg)' }], { duration: 210, delay: 50, easing: PULL, fill: 'both' });
    up.onfinish = () => {
      under(); this.root.classList.add('leaving'); // the ride is set up behind the ink
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const off = (s: string, t: string, delay: number, ms = 280) => this.q(s).animate([none, { transform: t }], { duration: ms, delay, easing: LEAVE, fill: 'both' });
        const a = [up, off('.ps-pink', `translate(${-W * 1.1}px,${W * 0.1}px)`, 0), off('.ps-ink', `translate(${W * 1.1}px,${-W * 0.1}px)`, 30), off('.ps-cream', `translate(${W * 1.1}px,${-W * 0.1}px)`, 30), off('.ps-menu', `translate(${-W}px,${W * 0.09}px)`, 40), off('.ps-foot', 'translateY(120%)', 20, 180),
          off('.ps-hero', `translate(${-W * 0.95}px,${H * 0.8}px) rotate(-9deg)`, 60, 380), off('.ps-wheel i', 'scale(0) rotate(90deg)', 60, 240),
          cover.animate([{ transform: 'translateY(0) skewY(-6deg)' }, { transform: 'translateY(-116%) skewY(-6deg)' }], { duration: 340, delay: 90, easing: 'cubic-bezier(.5,0,.6,.6)', fill: 'both' })];
        a[a.length - 1].onfinish = () => { gone(); this.root.classList.remove('flood', 'leaving'); for (const x of a) x.cancel(); };
      }));
    };
  }
}
