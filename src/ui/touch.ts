/** Touch riding: drag anywhere on the left half to steer, printed badges under the right thumb. Writes to input.virtual. */
import type { Input } from '../game/input';
import type { GameCtx } from '../types';
import { el, flag } from './dom';

/** Pixels of thumb: full lock, the still centre, and full lock while drifting. Then how much faster the centre closes in when the thumb turns back. */
const FULL = 56, DEAD = 6, SHARP = 38, BACK = 1.2;

/** A stick whose centre trails the thumb, and closes in when the thumb turns back, so a reversal never waits. Gentle near the middle; a held drift makes the same thumb count for more. */
export class Stick {
  steer = 0; at = 0;
  private x0 = 0; private x = 0; private sharp = false;
  start(x: number): void { this.x0 = this.x = x; this.steer = this.at = 0; }
  move(x: number): number {
    const dx = x - this.x, d0 = this.x - this.x0; this.x = x;
    if (dx * d0 < 0) this.x0 += Math.sign(dx) * -Math.min(Math.abs(dx) * BACK, Math.abs(d0));
    let d = x - this.x0;
    if (Math.abs(d) > FULL) { d = Math.sign(d) * FULL; this.x0 = x - d; }
    this.at = d;
    return this.read();
  }
  /** The drift button went down or up under a thumb that may be standing still. */
  drift(on: boolean): number { this.sharp = on; return this.read(); }
  private read(): number {
    const k = Math.min(1, Math.max(0, Math.abs(this.at) - DEAD) / ((this.sharp ? SHARP : FULL) - DEAD));
    return (this.steer = Math.sign(this.at) * k ** (this.sharp ? 0.85 : 1.4) || 0);
  }
  end(): void { this.steer = this.at = 0; }
}

const icon = (body: string): string => `<svg viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
const DRIFT = icon('<path d="M12 56C12 30 24 19 46 19"/><path d="M36 7L49 19L36 31"/><path d="M27 57C27 50 29 45 33 42M41 38L48 37" stroke-width="5"/>');
const BRAKE = icon('<circle cx="32" cy="32" r="16"/><path d="M8 14C2 25 2 39 8 50M56 14C62 25 62 39 56 50"/><path d="M27 27H37V37H27Z" fill="currentColor" stroke-width="3"/>');
const HORN = icon('<path d="M22 25L42 13V49L22 37Z" fill="currentColor"/><circle cx="14" cy="31" r="7" fill="currentColor" stroke-width="4"/><path d="M51 23C54 28 54 34 51 39M58 17C63 26 63 36 58 45" stroke-width="4.500"/>');
const PAUSE = icon('<path d="M22 16V48M42 16V48" stroke-width="10"/>');

export interface TouchPad { root: HTMLElement; show(on: boolean): void; update(ctx: GameCtx): void }

export function touchControls(input: Input, pause: () => void): TouchPad {
  const root = el(`<div class="touch" hidden><div class="t-steer"><i class="t-base"></i><i class="t-nub"></i><svg class="t-rest" viewBox="0 0 128 64" aria-hidden="true"><path d="M22 14L6 32L22 50M106 14L122 32L106 50" fill="none" stroke="#2a2050" stroke-width="13" stroke-linecap="square"/><path d="M22 14L6 32L22 50M106 14L122 32L106 50" fill="none" stroke="#fff1d8" stroke-width="6" stroke-linecap="square"/><circle cx="64" cy="32" r="25" fill="#fdf6ea" stroke="#2a2050" stroke-width="4"/><path d="M64 18V46M50 32H78" stroke="#2a2050" stroke-width="3"/></svg></div>
    <button class="t-btn t-drift" tabindex="-1" aria-label="Drift">${DRIFT}<span>Drift</span></button><button class="t-btn t-brake" tabindex="-1" aria-label="Brake">${BRAKE}<span>Brake</span></button>
    <button class="t-btn t-horn" tabindex="-1" aria-label="Horn">${HORN}</button><button class="t-use" tabindex="-1" aria-label="Use upgrade" hidden></button><button class="t-btn t-pause" tabindex="-1" aria-label="Pause">${PAUSE}</button></div>`);
  const q = (s: string) => root.querySelector<HTMLElement>(s)!, zone = q('.t-steer'), base = q('.t-base'), nub = q('.t-nub'), v = input.virtual, stick = new Stick();
  let id = -1, bx = 0, by = 0;
  const draw = (x: number) => { bx = x - stick.at; base.style.transform = `translate3d(${bx}px,${by}px,0)`; nub.style.transform = `translate3d(${x}px,${by}px,0) rotate(${(stick.steer * 24).toFixed(1)}deg)`; };
  zone.addEventListener('pointerdown', (e) => { e.preventDefault(); if (id >= 0) return; id = e.pointerId; by = e.clientY; stick.start(e.clientX); zone.setPointerCapture(id); draw(e.clientX); zone.classList.add('on'); });
  zone.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; v.steer = stick.move(e.clientX); draw(e.clientX); });
  const letGo = () => { id = -1; stick.end(); v.steer = 0; zone.classList.remove('on'); };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) zone.addEventListener(t, (e) => { if (e.pointerId === id) letGo(); });
  const offs: (() => void)[] = [letGo];
  for (const [cls, key] of [['.t-drift', 'drift'], ['.t-brake', 'brake'], ['.t-horn', 'horn'], ['.t-use', 'use']] as const) {
    const b = q(cls), set = (on: boolean) => { v[key] = on; if (key === 'drift') v.steer = stick.drift(on); b.classList.toggle('down', on); };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); set(true); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) b.addEventListener(t, () => set(false));
    offs.push(() => set(false));
  }
  q('.t-pause').addEventListener('click', pause);
  const use = q('.t-use'), brake = q('.t-brake'), rest = q('.t-rest');
  return {
    root,
    show(on) { if (root.hidden === on) { root.hidden = !on; if (!on) for (const f of offs) f(); } },
    update(ctx) {
      if (root.hidden) return;
      const r = ctx.run, o = r.order, p = ctx.player;
      flag(root, 'first', r.first); flag(rest, 'idle', r.time > 5);
      flag(use, 'got', !!r.active); if (use.hidden === !!r.active) use.hidden = !r.active;
      // A cash order wants a full stop, so the brake asks to be pressed.
      flag(brake, 'call', !!o && o.phase === 'toDrop' && o.spec.traits.includes('cash') && Math.hypot(o.drop.x - p.x, o.drop.z - p.z) < 26);
    },
  };
}
