import { offResize, onResize } from './dom';

/** The poster under the end of a run and the garage: warm paper, a raked slab of ink with a halftone tooth, and a printed ground. */
export interface Inks { slab: string; ground: string; dots: string }

/** Drawn once per size on one canvas, so nothing is repainted while it is on screen. Edges are shares of the width: paper ends at a (top) and b (foot). */
export function paintSheet(c: HTMLCanvasElement, ink: Inks, a = 0.565, b = 0.425, band = 0.075): void {
  const W = innerWidth, H = innerHeight, k = Math.min(1.5, devicePixelRatio || 1), g = c.getContext('2d')!, tall = H > W;
  c.width = Math.round(W * k); c.height = Math.round(H * k); g.setTransform(k, 0, 0, k, 0, 0);
  const u = Math.max(0.55, Math.min(W / 1600, H / 900)), pt = 15 * u;
  g.fillStyle = ink.ground; g.fillRect(0, 0, W, H);
  // The ground's own dots swell towards the far corner.
  g.fillStyle = ink.dots; g.beginPath();
  for (let y = 0, j = 0; y < H + pt; y += pt * 0.75, j++) for (let x = (j % 2) * pt * 0.75; x < W + pt; x += pt * 1.5) {
    const far = tall ? y / H : (x / W + y / H) / 2, r = pt * 0.62 * Math.max(0, far - 0.42) * 1.5;
    if (r > 0.6) { g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); }
  }
  g.fill();
  const quad = (fill: string, p: number[]): void => { g.fillStyle = fill; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.fill(); };
  // On a tall sheet the same rake runs across the page instead of down it.
  if (tall) { quad(ink.slab, [0, 0, W, 0, W, H * (b + band), 0, H * (a + band)]); quad('#fff1d8', [0, 0, W, 0, W, H * b, 0, H * a]); }
  else { quad(ink.slab, [0, 0, W * (a + band), 0, W * (b + band), H, 0, H]); quad('#fff1d8', [0, 0, W * a, 0, W * b, H, 0, H]); }
  g.fillStyle = ink.slab; g.beginPath();
  const L = tall ? W : H, S = tall ? H : W;
  for (let j = -1; j * pt * 0.5 < L + pt; j++) for (let i = 0; i < 9; i++) {
    const t = j * pt * 0.5, e = S * (a + (b - a) * (t / L)) - (i + (j % 2 ? 0.5 : 0)) * pt, r = pt * 0.56 * Math.max(0, 1 - (i + (j % 2 ? 0.5 : 0)) / 8), x = tall ? t : e, y = tall ? e : t;
    if (r > 0.3) { g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); }
  }
  g.fill();
}

/** The paint, plus a repaint whenever the window changes size. `later` is for a sheet that starts out covered: it prints within 200 ms, off the frame that brings it in. Lets go of the window once it has left the page. */
export function sheetCanvas(ink: Inks, a?: number, b?: number, band?: number, later = false): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.className = 'en-bg'; const print = (): void => paintSheet(c, ink, a, b, band);
  if (later && 'requestIdleCallback' in window) requestIdleCallback(print, { timeout: 200 }); else print();
  onResize('sheet', () => { if (c.isConnected) print(); else offResize('sheet'); }); // one sheet is up at a time
  return c;
}
