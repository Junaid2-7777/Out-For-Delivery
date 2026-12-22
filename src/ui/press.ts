/**
 * The menu, painted on the back of the truck. The Tailgate draws the truck and moves it; this fills its panels,
 * walks them by keyboard, pad, mouse and thumb, and says when the light turns green.
 */
import './press.css';
import type { ModeId } from '../types';
import type { Action } from '../game/input';
import { dayKey, type Store } from '../save/store';
import { cardState } from '../play/progress';
import { riddenToday, streakNow } from '../play/progress-run';
import { el, isCalm, play } from './dom';
import { Tailgate } from './tailgate';
import { MODE_WORDS, money } from './words';

export type Tab = 'garage' | 'map' | 'howto' | 'settings';
export interface MenuHost { choose(mode: ModeId): void; open(tab: Tab): void; blip(k: 'move' | 'ok' | 'back'): void; honk(): void }

const MODES: readonly [ModeId, string][] = [['shift', 'Start shift'], ['daily', 'Daily Shift'], ['rush', 'Rush Hour'], ['free', 'Free Ride']];
export const TINT: Record<Tab, string> = { garage: '#8fc4e6', map: '#ffae1f', howto: '#9fd8b8', settings: '#2a2050' };
const TABS: readonly [Tab, string][] = [['garage', 'Garage'], ['map', 'City map'], ['howto', 'How to play'], ['settings', 'Settings']];
export const PULL = 'cubic-bezier(.1,.9,.2,1)', LEAVE = 'cubic-bezier(.6,0,.9,.4)';
/** Painted on the strip until the day's notice arrives. A honk turns to the next one. */
const LINES = ['Horn please', 'Louder please', 'OK, we heard', 'Keep distance, hot dal', 'My boss is also late', 'You go first. No, wait'];
const panel = (cls: string, name: string, note = ''): HTMLElement => el(`<button tabindex="-1" class="${cls}"><b>${name}</b>${note ? `<small>${note}</small>` : ''}</button>`);

export class Menu {
  readonly gate = new Tailgate();
  readonly root = this.gate.root;
  private modes = MODES.map(([, n]) => panel('tg-mode', n, '-')); private tabs = TABS.map(([, n]) => panel('tg-tab', n)); private all = [...this.modes, ...this.tabs];
  private answers = [panel('tg-mode', 'Show me how', 'A nine second tour, then hints as you ride'), panel('tg-mode tm-ride', 'Just ride', 'No hints. How to play has them for later')];
  private words = el('<p role="status"></p>'); private news: HTMLElement | null = null; private full = '';
  private at = 0; private last = 0; private line = 0; private honked = 0;
  /** the truck is pulling away */
  busy = false; loading = true;
  /** a sheet lies over the truck, so the panels hold still */
  under = false;

  constructor(private store: Store, private host: MenuHost) {
    const s = this.gate.slots; s.modes.replaceChildren(...this.modes); s.tabs.replaceChildren(...this.tabs); s.plate.replaceChildren(el('<small></small>'), el('<b></b>')); s.slogan.replaceChildren(this.words);
    this.root.setAttribute('aria-label', 'Out for Delivery');
    this.all.forEach((n, i) => {
      // only a mouse that really moves: the truck may well arrive under a resting one
      n.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY) && i !== this.at && !this.still) { this.pick(i); host.blip('move'); } });
      n.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!this.still) this.pick(i); });
      n.addEventListener('mousedown', (e) => e.preventDefault()); // never take focus: Enter would then fire twice
      n.addEventListener('click', () => { if (this.still) return; this.pick(i); host.blip('ok'); this.go(); });
    });
    this.all.forEach((n, i) => { n.dataset.id = i < 4 ? MODES[i][0] : TABS[i - 4][0]; });
    s.slogan.addEventListener('pointerdown', (e) => { e.preventDefault(); this.honk(); });
    this.all[0].classList.add('on'); this.say(store.data.runs > 0 ? 'Packing your next order' : 'Packing your first order'); this.refresh();
  }
  private get still(): boolean { return this.busy || this.under || this.loading; }
  private say(s: string): void { this.words.textContent = s; }

  /** The live notice hangs on the slogan strip and covers the painted line once it has landed. */
  notice(n: HTMLElement): void {
    this.news = n; this.gate.slots.slogan.append(n);
    new MutationObserver(() => { this.full = n.querySelector('p')?.textContent ?? ''; this.fit(); }).observe(n, { attributes: true, attributeFilter: ['data-id'] });
    this.full = n.querySelector('p')?.textContent ?? ''; this.fit();
  }
  /** One line, a little smaller if it must be. On a phone it may take two. What still will not fit ends at a sentence or a word; the proof sheet has all of it. */
  private fit(): void {
    const p = this.news?.querySelector('p'); if (!p || !this.full || !p.clientWidth) return;
    const lines = innerHeight > innerWidth ? 2 : 1, first = this.full.match(/^.*?[.!?](?= )/)?.[0] ?? '', words = this.full.split(' ');
    const holds = (text: string): boolean => {
      p.textContent = text;
      for (let n = 1; n <= lines; n++) for (const k of [1, 0.9, 0.8, 0.7]) {
        p.classList.toggle('two', n === 2); p.style.fontSize = `max(13px,${k}em)`;
        if (p.scrollWidth <= p.clientWidth + 1 && (n === 1 || p.scrollHeight < parseFloat(getComputedStyle(p).fontSize) * 3)) return true;
      }
      return false;
    };
    if (holds(this.full) || (first && holds(first))) return;
    while (words.length > 2 && !holds(`${words.join(' ').replace(/[,.;:]$/, '')}\u2026`)) words.pop();
  }

  /** One design unit for every sheet that slides over the truck. */
  layout(W: number, H: number): void {
    const u = H > W && W <= 1100 ? Math.min(W / 390, H / 700) : Math.min(W / 1600, H / 900);
    for (const n of [this.root, this.root.parentElement]) n?.style.setProperty('--pu', `${u}px`);
    this.fit(); this.stretch();
  }
  /** The two answers share the whole tailgate under the question. */
  private stretch(): void {
    const { modes, tabs } = this.gate.slots; modes.style.height = '';
    if (!this.root.classList.contains('asking')) return;
    this.root.classList.remove('asking'); const h = modes.offsetHeight + tabs.offsetHeight + (parseFloat(getComputedStyle(modes.parentElement!).rowGap) || 0);
    this.root.classList.add('asking'); modes.style.height = `${h}px`;
  }

  /** Real scores, today's date and the rider's level, read fresh from the save each time the menu opens. */
  refresh(): void {
    const d = this.store.data, best = d.best.shift ?? 0, rush = d.best.rush ?? 0, streak = streakNow(this.store);
    const notes = [
      MODE_WORDS.shift[1],
      riddenToday(this.store) ? `Rs ${money(d.dailyRun!.earnings)} today` : streak ? `${streak} day streak` : new Date(`${dayKey()}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }),
      'Pays double', 'No chasers',
    ];
    MODES.forEach(([id, name], i) => { this.all[i].querySelector('small')!.textContent = notes[i]; this.all[i].setAttribute('aria-label', `${name}. ${MODE_WORDS[id][1]}`); });
    this.all[4].setAttribute('aria-label', `Garage. Level ${cardState(d.lifetime).level}`);
    const onRush = MODES[this.last][0] === 'rush' ? rush > 0 : !best && rush > 0, top = onRush ? rush : best; // no best here yet: show the other one
    this.gate.slots.plate.firstElementChild!.textContent = top ? (onRush ? 'Best rush' : 'Best shift') : d.runs ? 'Rides' : 'Sijjy'; this.gate.slots.plate.lastElementChild!.textContent = top ? `Rs ${money(top)}` : d.runs ? String(d.runs) : 'NEW RIDER';
  }

  // ---------------------------------------------------------------- focus
  pick(i: number): void {
    if (i === this.at || this.busy) return;
    const was = this.last; this.at = i; this.all.forEach((n, j) => n.classList.toggle('on', j === i));
    if (i > 3) return;
    this.last = i; if (i !== was) { this.gate.paint(MODES[i][0]); this.refresh(); }
  }

  action(a: Action): void {
    if (this.still) return;
    if (a === 'confirm') { this.host.blip('ok'); this.go(); return; }
    if (a !== 'up' && a !== 'down' && a !== 'left' && a !== 'right') return;
    const to = this.beside(a); if (to !== this.at) { this.pick(to); this.host.blip('move'); }
  }
  /** The nearest panel that way, wherever this screen has put it. Up and down wrap round the truck. */
  private beside(a: 'up' | 'down' | 'left' | 'right'): number {
    const v = a === 'up' || a === 'down', s = a === 'up' || a === 'left' ? -1 : 1, box = this.all.map((n) => n.getBoundingClientRect()), me = box[this.at];
    let best = this.at, top = Infinity, far = this.at, end = 0;
    box.forEach((b, i) => {
      if (i === this.at) return;
      const on = v ? (s > 0 ? b.top - me.bottom : me.top - b.bottom) : s > 0 ? b.left - me.right : me.left - b.right, off = v ? Math.abs(b.left - me.left) : Math.abs(b.top + b.height / 2 - me.top - me.height / 2);
      if (on > -8 && on * 3 + off < top) { top = on * 3 + off; best = i; }
      const back = v ? (me.top - b.top) * s : 0; if (back > end + 8) { end = back; far = i; }
    });
    return best === this.at && v ? (a === 'down' ? this.last === this.at ? far : 0 : far) : best;
  }
  private go(): void {
    play(this.all[this.at], [{ transform: 'none' }, { transform: 'translate(4px,5px)' }, { transform: 'none' }], 130, 'steps(2)');
    if (this.at > 3) this.host.open(TABS[this.at - 4][0]); else this.host.choose(MODES[this.at][0]);
  }

  /** Honk at the truck and it honks back. */
  honk(): void {
    if (this.still || performance.now() - this.honked < 450) return;
    this.honked = performance.now(); this.gate.honk(); this.host.honk();
    this.line = (this.line + 1) % LINES.length; this.say(LINES[this.line]);
  }

  // ---------------------------------------------------------------- the first shift's one question
  ask(): HTMLElement[] {
    this.under = true; this.root.classList.add('asking'); this.gate.slots.modes.replaceChildren(...this.answers); this.say('First shift?'); this.stretch();
    this.answers.forEach((n, i) => play(n, [{ transform: 'scale(.92)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200, PULL, i * 70));
    return this.answers;
  }
  unask(): void { if (!this.root.classList.contains('asking')) return; this.under = false; this.root.classList.remove('asking'); this.stretch(); this.gate.slots.modes.replaceChildren(...this.modes); this.say(LINES[this.line]); }

  // ---------------------------------------------------------------- arriving and leaving
  /** The city's real progress paints the tailgate and runs the red light down. */
  load(p: number): void { this.gate.progress(p); }
  hurry(line: string): void { this.say(line); play(this.words, [{ transform: 'scale(1.12)' }, { transform: 'none' }], 240); }

  /** The close-up eases back and the panels are live from its first frame. */
  enter(): void { this.loading = false; this.say(LINES[this.line]); this.refresh(); void this.gate.ready(); }
  /** Back at the light after a run. */
  show(): void {
    this.busy = this.under = false; this.root.classList.remove('leaving'); this.unask(); this.refresh();
    if (!this.loading) { this.root.hidden = false; this.gate.show(); if (this.root.classList.contains('load')) this.enter(); this.fit(); } // a run that began from a link never saw the truck arrive
  }
  hide(): void { this.root.hidden = true; this.root.classList.remove('leaving'); this.busy = false; }

  /** Green. The ride is set up at once behind the truck, and the truck gets out of its way. */
  leave(under: () => void): void {
    if (this.busy) return;
    this.busy = true; this.under = false; this.root.classList.add('leaving'); under();
    void this.gate.leave(isCalm() || this.store.data.runs > 0).then(() => { if (this.busy) this.hide(); });
  }
}
