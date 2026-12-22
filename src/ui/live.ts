/** Writes made on every frame of a ride. Like the helpers in dom.ts they compare first, but they build no strings and no nodes to find out that nothing changed. */
interface Memo { [k: string]: string | number | boolean }
type Slot = Text | null;
const flags = new WeakMap<Element, Memo>(), lengths = new WeakMap<Element, Memo>(), figures = new WeakMap<Element, { n: number; s: string; at: Slot[] }>();
const memo = (all: WeakMap<Element, Memo>, e: Element): Memo => { let m = all.get(e); if (!m) all.set(e, (m = {})); return m; };

export function flag(e: Element, cls: string, on: boolean): void { const m = memo(flags, e); if (m[cls] === on) return; m[cls] = on; e.classList.toggle(cls, on); }

/** A share of a bar, 0 to 1, in `parts` steps: enough of them that no step is wider than a pixel. */
export function bar(e: HTMLElement | SVGElement, k: string, n: number, parts = 200): void {
  const v = Math.round(n * parts) / parts, m = memo(lengths, e); if (m[k] === v) return;
  m[k] = v; e.style.setProperty(k, String(v));
}

const isDigit = (c: number): boolean => c > 47 && c < 58;
/** Same length, with figures in the same places? */
export function sameShape(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) { const p = a.charCodeAt(i), q = b.charCodeAt(i); if (p !== q && !(isDigit(p) && isDigit(q))) return false; }
  return true;
}
/** One fixed cell per figure, and only the figures that turned are written, so a running number moves nothing around it. */
export function digits(e: Element, n: number, fmt: (n: number) => string): boolean {
  let f = figures.get(e); if (f && f.n === n) return false;
  const s = fmt(n); if (f && f.s === s) { f.n = n; return false; }
  if (f && sameShape(f.s, s)) { for (let i = 0; i < s.length; i++) if (s[i] !== f.s[i]) f.at[i]!.data = s[i]; f.n = n; f.s = s; return true; }
  if (!f) figures.set(e, (f = { n, s, at: [] }));
  f.n = n; f.s = s; f.at.length = 0; e.textContent = '';
  let run = '';
  const flush = (): void => { if (run) e.append(run); run = ''; };
  for (const c of s) {
    if (!isDigit(c.charCodeAt(0))) { run += c; f.at.push(null); continue; }
    flush(); const i = document.createElement('i'), t = document.createTextNode(c); i.className = 'dg'; i.append(t); e.append(i); f.at.push(t);
  }
  flush(); return true;
}

/**
 * Finds the free place on an edge nearest to where a tab wants to be. Boxes on the edge are given as spans of
 * [from, to]; the answer is exact, so a tab held off by a box stands still against it. -1 when there is no room.
 */
export class Berth {
  private from = new Float64Array(64); private to = new Float64Array(64); private n = 0;
  clear(): void { this.n = 0; }
  block(from: number, to: number): void { if (this.n < 64) { this.from[this.n] = from; this.to[this.n++] = to; } }
  private open(v: number): boolean { for (let i = 0; i < this.n; i++) if (v > this.from[i] + 1e-6 && v < this.to[i] - 1e-6) return false; return true; }
  /** `was` is where the tab stands now, NaN if nowhere: it keeps its side of a box unless the other is nearer by `keep`. */
  find(at: number, lo: number, hi: number, was: number, keep: number): number {
    at = Math.max(lo, Math.min(hi, at)); if (this.open(at)) return at;
    let best = -1, cost = Infinity;
    for (let i = 0; i < this.n * 2; i++) {
      const v = i & 1 ? this.to[i >> 1] : this.from[i >> 1]; if (v < lo || v > hi) continue;
      const c = Math.abs(v - at) + (was === was && (was - at) * (v - at) < 0 ? keep : 0);
      if (c < cost && this.open(v)) { cost = c; best = v; }
    }
    return best;
  }
}
