/** Touch riding: drag on the left to steer, three buttons on the right. Writes to input.virtual. */
import type { Input } from '../game/input';
import { el } from './dom';

export function touchControls(input: Input, pause: () => void): HTMLElement {
  const root = el(`<div class="touch" hidden><div class="t-steer"><i></i></div><button class="t-btn t-drift" tabindex="-1">DRIFT</button><button class="t-btn t-horn" tabindex="-1">HORN</button><button class="t-btn t-use" tabindex="-1">USE</button><button class="t-btn t-pause" tabindex="-1" aria-label="Pause">II</button></div>`);
  const zone = root.querySelector<HTMLElement>('.t-steer')!, knob = zone.firstElementChild as HTMLElement, v = input.virtual;
  let id = -1, x0 = 0;
  zone.addEventListener('pointerdown', (e) => { if (id >= 0) return; id = e.pointerId; x0 = e.clientX; zone.setPointerCapture(id); knob.style.left = `${e.clientX}px`; knob.style.top = `${e.clientY}px`; knob.classList.add('on'); });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    const d = e.clientX - x0;
    v.steer = Math.abs(d) < 6 ? 0 : Math.max(-1, Math.min(1, d / 48));
    if (Math.abs(d) > 60) x0 = e.clientX - Math.sign(d) * 60; // the centre follows, so reversing is instant
  });
  const end = (e: PointerEvent) => { if (e.pointerId === id) { id = -1; v.steer = 0; knob.classList.remove('on'); } };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
  for (const [cls, key] of [['.t-drift', 'drift'], ['.t-horn', 'horn'], ['.t-use', 'use']] as const) {
    const b = root.querySelector<HTMLElement>(cls)!;
    const set = (on: boolean) => { v[key] = on; b.classList.toggle('down', on); };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); set(true); });
    b.addEventListener('pointerup', () => set(false)); b.addEventListener('pointercancel', () => set(false));
  }
  root.querySelector('.t-pause')!.addEventListener('click', pause);
  return root;
}
