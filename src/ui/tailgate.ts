import type { ModeId } from '../types';
import { el, isCalm, refs } from './dom';
import { CHARM, dots, GLINT, PUFF } from './tailgate-art';
import { face } from './faces';
import './tailgate.css';

export type Signal = 'red' | 'amber' | 'green';
export const COATS: Record<ModeId, string> = { shift: '#ffae1f', daily: '#9fd8b8', rush: '#ff8a6b', free: '#8fc4e6' };
/** The truck already stands in index.html; taken before the interface clears its host. */
const BOOT = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('#boot > .tg');
/** share of the load at which each coat goes on: bands, body and first word, lotuses, panels, plates */
const STAGES = [0.04, 0.2, 0.45, 0.62, 0.8];
const FROM = 45;

/**
 * The back of a goods truck at a red light: loading screen, menu and curtain in one.
 * The menu fills the slots. Classes drawn in tailgate.css:
 *   modes   4 x <button class="tg-mode" data-id="shift"><b>Start shift</b><small>one line</small></button>, first one is the big panel, `.on` is chosen
 *   tabs    4 x <button class="tg-tab"><b>Garage</b></button>
 *   plate   <small>Best</small><b>12,400</b>
 *   slogan  one <p> or a button
 */
export class Tailgate {
  readonly root: HTMLElement;
  readonly slots: { title: HTMLElement; modes: HTMLElement; tabs: HTMLElement; plate: HTMLElement; slogan: HTMLElement };
  private rig: HTMLElement; private truck: HTMLElement; private back: HTMLElement; private lit: Element; private coats: HTMLElement[];
  private aim = 0; private shown = 0; private raf = 0; private was = 0; private full: (() => void) | null = null;
  private mode: ModeId = 'shift'; private turn = 0; private run: Animation[] = [];

  constructor() {
    this.root = BOOT ?? el('<section class="tg"><div class="tg-back"></div><div class="tg-rig"><div class="tg-truck"><div class="tg-box"><div class="tg-coat"><i></i><i></i></div><div class="tg-in"><div class="tg-title" data-k="title"></div><div class="tg-modes" data-k="modes"></div><div class="tg-slogan" data-k="slogan"></div><div class="tg-tabs" data-k="tabs"></div></div></div><div class="tg-bumper"><div class="tg-plate" data-k="plate"></div></div></div></div><div class="tg-sig"><svg class="tg-dots"><path class="lit"/></svg></div></section>');
    const k = refs(this.root), q = (s: string) => this.root.querySelector<HTMLElement>(s)!;
    this.slots = { title: k.title, modes: k.modes, tabs: k.tabs, plate: k.plate, slogan: k.slogan };
    k.modes.replaceChildren(); k.tabs.replaceChildren();
    this.rig = q('.tg-rig'); this.truck = q('.tg-truck'); this.back = q('.tg-back'); this.lit = q('.tg-dots .lit'); this.coats = [...this.root.querySelectorAll<HTMLElement>('.tg-coat i')];
    this.truck.prepend(el(`<i class="tg-dog">${face('dogs', 'happy')}</i>`), el(`<i class="tg-charm">${CHARM}</i>`), el(`<i class="tg-mirror"><em>${face('cop')}</em><u>${GLINT}</u></i>`));
    this.rig.append(el(`<i class="tg-smoke">${`<u>${PUFF}</u>`.repeat(5)}</i>`));
    this.signal('red', FROM);
    setInterval(() => this.idle(), 7000);
  }

  /** Real load progress, 0..1. The brush follows it and never goes back. */
  progress(n: number): void {
    this.aim = Math.max(this.aim, Math.min(1, n));
    if (!this.raf) { this.was = performance.now(); this.raf = requestAnimationFrame(this.step); }
  }
  private step = (now: number): void => {
    const dt = Math.min(0.05, (now - this.was) / 1000); this.was = now;
    // creeps a little past the last report, so a long quiet stretch still looks like work
    const to = this.aim < 1 ? Math.min(0.95, this.aim + 0.08) : 1;
    this.shown = Math.min(to, this.shown + dt * (this.aim >= 1 ? 2.4 : this.shown < this.aim ? 1.1 : 0.05));
    STAGES.forEach((s, i) => { if (this.shown >= s) this.root.classList.add(`s${i + 1}`); });
    if (this.root.classList.contains('load') && !this.root.classList.contains('green')) this.count(Math.round(1 + (FROM - 1) * (1 - this.shown)));
    this.raf = this.shown < 1 ? requestAnimationFrame(this.step) : 0;
    if (this.shown >= 1) { this.full?.(); this.full = null; }
  };
  private count(n: number | string): void { const d = dots(String(n)); if (this.lit.getAttribute('d') !== d) this.lit.setAttribute('d', d); }

  signal(s: Signal, count?: number): void {
    this.root.classList.toggle('amber', s === 'amber'); this.root.classList.toggle('green', s === 'green');
    if (s === 'green') this.count('GO'); else if (count !== undefined) this.count(count);
  }

  /** The close-up eases back until the whole truck stands in the street. */
  async ready(): Promise<void> {
    this.progress(1);
    if (this.shown < 1 && !isCalm()) await new Promise<void>((r) => { this.full = r; setTimeout(r, 700); });
    this.root.classList.add('s1', 's2', 's3', 's4', 's5', 'up');
    this.root.classList.remove('load'); this.signal('red', 1);
    await new Promise((r) => setTimeout(r, isCalm() ? 0 : 950));
  }

  /** Chosen mode: one wide brush stroke of the new colour across the whole body. */
  paint(mode: ModeId): void {
    if (mode === this.mode) return;
    this.mode = mode; this.root.dataset.mode = mode;
    const [a, b] = this.coats, c = COATS[mode];
    b.getAnimations().forEach((x) => x.finish());
    b.style.background = c;
    if (isCalm()) { a.style.background = c; return; }
    b.animate([{ transform: 'translateX(-112%)' }, { transform: 'translateX(4%)' }], { duration: 300, easing: 'cubic-bezier(.4,0,.2,1)' }).onfinish = () => { a.style.background = c; };
  }

  honk(): void {
    const lamps = this.root.querySelectorAll('.tg-lamp');
    lamps.forEach((l) => l.animate([{ opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }], { duration: 420, easing: 'steps(4)' }));
    if (!isCalm()) this.truck.animate([{ transform: 'none' }, { transform: 'translateY(-.7%) rotate(-.5deg)' }, { transform: 'translateY(.3%) rotate(.45deg)' }, { transform: 'translateY(-.3%) rotate(-.2deg)' }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
  }

  /** One small thing at a time, only while the menu is up and looked at. */
  private idle(): void {
    if (this.root.hidden || document.hidden || isCalm() || !this.root.classList.contains('up') || this.root.classList.contains('gone')) return;
    const n = this.turn++ % 3, go = (s: string, f: Keyframe[], ms: number) => this.root.querySelector(s)?.animate(f, { duration: ms, easing: 'cubic-bezier(.3,1.3,.5,1)' });
    if (n === 0) go('.tg-dog', [{ transform: 'translateX(-80%)', opacity: 1 }, { transform: 'none', offset: 0.14 }, { transform: 'rotate(-5deg)', offset: 0.5 }, { transform: 'none', offset: 0.86 }, { transform: 'translateX(-80%)', opacity: 1 }], 2600);
    else if (n === 1) go('.tg-mirror u', [{ transform: 'scale(0) rotate(-40deg)' }, { transform: 'scale(1)', offset: 0.4 }, { transform: 'scale(0) rotate(50deg)' }], 700);
    else go('.tg-charm', [{ transform: 'none' }, { transform: 'rotate(16deg)' }, { transform: 'rotate(-12deg)' }, { transform: 'rotate(6deg)' }, { transform: 'none' }], 1500);
  }

  /** Green: lamps off, smoke, and the truck shrinks up the road. Any key or tap ends it at once. */
  async leave(quick: boolean): Promise<void> {
    const R = this.root; if (R.hidden || R.classList.contains('gone')) return;
    if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; } this.shown = this.aim = 1;
    R.classList.remove('load'); R.classList.add('gone', 'off'); this.signal('green');
    if (!isCalm()) {
      const ms = quick ? 620 : 1050, fill = 'forwards' as const;
      this.run = [
        this.rig.animate([{ transform: 'none' }, { transform: 'translateY(1.2%) scale(1.015)', offset: 0.14, easing: 'cubic-bezier(.5,0,.75,.6)' }, { transform: 'translateY(-34%) scale(.05)' }], { duration: ms, fill }),
        this.rig.animate([{ opacity: 1 }, { opacity: 1, offset: 0.93 }, { opacity: 0 }], { duration: ms, fill }),
        R.querySelector('.tg-sig')!.animate([{ transform: 'none' }, { transform: 'none', offset: 0.45 }, { transform: 'translateY(-160%)' }], { duration: ms, fill, easing: 'ease-in' }),
        ...[...R.querySelectorAll('.tg-smoke u')].map((p, i) => p.animate([{ transform: 'scale(0)', opacity: 1 }, { transform: `translate(${(i - 2) * 46}%, ${-20 - (i % 2) * 34}%) scale(${1.7 + (i % 3) * 0.4})`, opacity: 1, offset: 0.7 }, { transform: `translate(${(i - 2) * 60}%, -60%) scale(0)`, opacity: 1 }], { duration: ms * 0.9, delay: i * 26, fill: 'both', easing: 'cubic-bezier(.2,.8,.4,1)' })),
      ];
      const skip = () => this.run.forEach((a) => a.finish());
      const arm = setTimeout(() => { addEventListener('keydown', skip); addEventListener('pointerdown', skip); }, 60); // not the press that started it
      await Promise.race([Promise.all(this.run.map((a) => a.finished)).catch(() => 0), new Promise((r) => setTimeout(r, ms + 200))]);
      clearTimeout(arm); removeEventListener('keydown', skip); removeEventListener('pointerdown', skip);
      if (!R.classList.contains('gone')) return; // shown again meanwhile
    }
    R.hidden = true; this.run.forEach((a) => a.cancel()); this.run = [];
  }

  /** Back at the light, no intro. */
  show(): void {
    this.run.forEach((a) => a.cancel()); this.run = [];
    this.root.classList.remove('gone', 'off'); this.root.hidden = false;
    if (this.root.classList.contains('load')) return;
    this.root.classList.add('up'); this.signal('red', 1);
  }
}
