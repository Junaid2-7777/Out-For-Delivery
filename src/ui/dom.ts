/** Small DOM helpers. All writes go through a compare so unchanged values cost nothing. */
export type Refs = Record<string, HTMLElement>;

export function el(html: string): HTMLElement {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
}
export function refs(root: Element): Refs {
  const out: Refs = {};
  for (const n of root.querySelectorAll<HTMLElement>('[data-k]')) out[n.dataset.k!] = n;
  return out;
}

const last = new WeakMap<Element, Record<string, string | number | boolean>>();
function changed(e: Element, k: string, v: string | number | boolean): boolean {
  let m = last.get(e);
  if (!m) last.set(e, (m = {}));
  if (m[k] === v) return false;
  m[k] = v; return true;
}
export function text(e: Element, s: string): void { if (changed(e, 't', s)) e.textContent = s; }
/** Formats only when the number itself changes. */
export function num(e: Element, n: number, fmt: (n: number) => string): boolean { if (!changed(e, 'n', n)) return false; e.textContent = fmt(n); return true; }
/** Passion One and Khand have no tabular figures, so changing numbers get one fixed cell per digit. */
export const cells = (s: string): string => s.replace(/\d/g, '<i class="dg">$&</i>');
export function digits(e: Element, n: number, fmt: (n: number) => string): boolean { if (!changed(e, 'n', n)) return false; e.innerHTML = cells(fmt(n)); return true; }
export function flag(e: Element, cls: string, on: boolean): void { if (changed(e, `c${cls}`, on)) e.classList.toggle(cls, on); }
export function cssVar(e: HTMLElement | SVGElement, k: string, n: number): void { const v = Math.round(n * 200) / 200; if (changed(e, k, v)) e.style.setProperty(k, String(v)); }
export function css(e: HTMLElement | SVGElement, k: string, v: string): void { if (changed(e, k, v)) e.style.setProperty(k, v); }

let calm = false;
export function setCalm(v: boolean): void { calm = v; }
export const isCalm = (): boolean => calm;
let coarse = false;
export function setCoarse(v: boolean): void { coarse = v; }
/** Riding by thumb: copy and layout follow this, not the screen size. */
export const isCoarse = (): boolean => coarse;
export const SPRING = 'cubic-bezier(.2,1.6,.4,1)', OUT = 'cubic-bezier(.2,.9,.25,1)';

const watching = new Map<string, () => void>();
let listening = false;
/** One resize watcher per name. A later caller takes the place of the last, so screens that come and go leave nothing behind. */
export function onResize(name: string, f: () => void): void {
  watching.set(name, f);
  if (!listening) { listening = true; addEventListener('resize', () => { for (const w of watching.values()) w(); }); }
}
export function offResize(name: string): void { watching.delete(name); }

/** One-shot motion on transform and opacity. Reduced motion keeps only the fade. */
export function play(e: Element, frames: Keyframe[], ms: number, easing = SPRING, delay = 0): Animation {
  const f = calm ? frames.map((k) => ({ opacity: k.opacity ?? 1 })) : frames;
  return e.animate(f, { duration: calm ? Math.min(ms, 160) : ms, easing: calm ? 'linear' : easing, delay, fill: 'backwards' });
}
export const bump = (e: Element, k = 1.25): Animation => play(e, [{ transform: `scale(${k})` }, { transform: 'scale(1)' }], 260);

/** Rows of controls walked with the arrow keys, WASD or the mouse. */
export class Nav {
  rows: HTMLElement[][] = [];
  r = 0; c = 0;
  constructor(private blip: (k: 'move' | 'ok' | 'back') => void) {}
  set(rows: HTMLElement[][], r = 0, c = 0): void {
    this.rows = rows; this.r = r; this.c = c;
    rows.forEach((row, i) => row.forEach((b, j) => {
      b.onpointermove = (e) => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY) && !b.dataset.pf && (this.r !== i || this.c !== j)) { this.r = i; this.c = j; this.paint(); this.blip('move'); } };
      b.onpointerdown = (e) => { e.preventDefault(); if (e.pointerType !== 'mouse') { this.r = i; this.c = j; this.paint(); } };
      b.onmousedown = (e) => e.preventDefault(); // never take focus: Enter would then fire twice
    }));
    this.paint();
  }
  get now(): HTMLElement | undefined { return this.rows[this.r]?.[this.c]; }
  paint(): void { for (const row of this.rows) for (const b of row) b.classList.toggle('on', b === this.now); }
  move(dc: number, dr: number): void {
    if (!this.rows.length) return;
    if (dr) { this.r = (this.r + dr + this.rows.length) % this.rows.length; this.c = Math.min(this.c, this.rows[this.r].length - 1); }
    if (dc) {
      const row = this.rows[this.r];
      if (row.length > 1) this.c = (this.c + dc + row.length) % row.length;
      else return this.move(0, dc);
    }
    this.paint(); this.blip('move');
  }
  confirm(): void { const b = this.now; if (b) { this.blip('ok'); b.click(); } }
}
