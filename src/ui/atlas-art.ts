/**
 * The printed city: everything on the atlas sheet that never moves, and the plain plate the minimap reads.
 * Drawn from WorldMap data in metres. Hand-placed drawings live in LANDMARKS, DISTRICTS and ROAD_NAMES.
 */
import { HALF_H, HALF_W, TILE, type WorldMap } from '../world/map';

export const C = {
  ink: '#2a2050', cream: '#fff1d8', paper: '#fdf6ea', pink: '#ff2e74', sea: '#1fa3a3', seaDeep: '#178b91', seaLight: '#7fd6c8', sand: '#f0cf98', field: '#b9dcb0', leaf: '#2f9b72', leafDark: '#1f7a63',
  road: '#fff1d8', main: '#f9cf6a', market: '#ffd9a0', colony: '#f8dccb', plaza: '#dccbe8', dust: '#e9b983', block: '#dcbfc0', terracotta: '#e2603f', marigold: '#ffae1f', mustard: '#f2c14e', mint: '#9fd8b8',
  peach: '#ffb98f', sky: '#8fc4e6', lilac: '#c3a6e0', dog: '#9a5326', violet: '#6b5a94', red: '#e8342f',
};
export type G2 = CanvasRenderingContext2D;
type Pt = [number, number];

/** Where the paper sits in the world, in metres, and where its furniture goes. */
export interface Sheet { x: number; z: number; w: number; h: number; wide: boolean; title: { x: number; z: number; w: number }; legend: { x: number; z: number; w: number }; rose: { x: number; z: number; r: number } }

export function layoutSheet(map: WorldMap, aspect: number): Sheet {
  const m = 13, cx0 = -HALF_W, cz0 = -HALF_H, cw = map.cols * TILE, ch = map.rows * TILE, a = Math.max(0.46, Math.min(2.1, aspect)), wide = a > 1.05;
  if (wide) {
    // The spare width goes to the side with more sea, so the title floats on water.
    const h = ch + m * 2, w = Math.max(cw + m * 2 + 60, h * a), pane = w - cw - m * 2, x = cx0 - m - pane, z = cz0 - m, tw = Math.min(pane * 0.86, h * 0.62), tx = x + m + (pane - tw) * 0.42;
    return { x, z, w, h, wide, title: { x: tx, z: z + h * 0.075, w: tw }, legend: { x: tx + tw * 0.03, z: z + h * 0.655, w: tw * 0.6 }, rose: { x: tx + tw * 0.84, z: z + h * 0.79, r: tw * 0.17 } };
  }
  const w = cw + m * 2, h = Math.max(ch + m * 2 + w * 0.62, w / a), spare = h - ch - m * 2, x = cx0 - m, top = Math.max(w * 0.36, spare * 0.48), z = cz0 - m - top, foot = cz0 + ch;
  return { x, z, w, h, wide, title: { x: x + w * 0.2, z: z + m * 1.4, w: w * 0.6 }, legend: { x: x + m * 1.8, z: foot + m * 0.7, w: Math.min(w * 0.5, (spare - top) * 1.15) }, rose: { x: x + w * 0.8, z: foot + (spare - top) * 0.5 + 2, r: Math.min(w * 0.13, (spare - top) * 0.38) } };
}

// ---------------------------------------------------------------- names and drawings, keyed by world position

export const ROAD_NAMES: Record<string, string> = { beach: 'Beach Road', avenue: 'The Avenue', college: 'College Road', east: 'East Road', north: 'North Street', temple: 'Temple Street', mg: 'MG Road', station: 'Station Road', depot: 'Depot Road', club: 'Club Road', south: 'South Street' };
/** What each kind of ground is printed in. A tile that is not here gets the paving ink and a screen of dots. */
const GROUND: Record<string, string> = { '=': C.main, m: C.market, c: C.colony, p: C.plaza, g: C.dust, o: '#f0c7a0', n: '#d9ae9c', q: '#cdbdd2', j: '#cf9468', l: '#a8d99a', x: '#dba673', f: '#fbc49a', w: C.sea, k: C.sea, a: '#fbc49a' };
export const roadName = (id: string): string => ROAD_NAMES[id] ?? id.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) + (/road|street|lane|marg/i.test(id) ? '' : ' Road');

/** Big lettering. `s` is the cap size in metres, `bend` the rise of the arc, `rot` the tilt. Off-map entries are skipped. */
export interface District { name: string; x: number; z: number; s: number; plate: string; bend?: number; rot?: number; /** skipped on a map with fewer rows */ rows?: number }
export const DISTRICTS: District[] = [
  { name: 'BADA BAZAAR', x: -60, z: -116, s: 13, plate: C.marigold, bend: 5 },
  { name: 'THE COLONY', x: 44, z: -57, s: 12, plate: C.sky, bend: 4 },
  { name: 'THE MAIDAN', x: -58, z: 14, s: 13, plate: C.mint, bend: 5 },
  { name: 'STATION SIDE', x: 72, z: 26, s: 10.5, plate: C.peach, bend: 3 },
  { name: 'OLD DEPOT', x: 56, z: 118, s: 11, plate: C.mustard, bend: 3 },
  { name: 'CLUB LINES', x: -66, z: 96, s: 9.5, plate: C.lilac, bend: 3 },
  { name: 'OLD TOWN', x: 200, z: -113, s: 15, plate: C.peach, bend: 5 },
  { name: 'TECH PARK', x: 200, z: 22, s: 14, plate: C.sky, bend: 4 },
  { name: 'THE MELA', x: 200, z: 208, s: 15, plate: C.marigold, bend: 5 },
  { name: 'FISHER LANES', x: -62, z: 146, s: 10, plate: C.mint, bend: 3, rows: 34 },
  { name: 'MILL LINES', x: 52, z: 180, s: 10, plate: C.lilac, bend: 3 },
  { name: 'THE HARBOUR', x: -82, z: 270, s: 12, plate: C.mustard, bend: 2 },
];

/** Drawn at (x, z) after the houses north of it. `clear` keeps ordinary houses out of that radius. `on` names the tile it needs under it. */
export interface Landmark { x: number; z: number; clear?: number; on?: string; draw: (p: Pen) => void }
export const LANDMARKS: Landmark[] = [
  { x: -139.6, z: 88, on: '~s', draw: (p) => lighthouse(p) },
  { x: -58, z: 42, on: 'g', draw: (p) => cricket(p) },
  { x: -99, z: 66, on: 'g', draw: (p) => tree(p, 0, 0, 7, C.leafDark) },
  { x: -60, z: -90, on: '#', clear: 13, draw: (p) => temple(p) },
  { x: 100, z: 55, on: '#', clear: 14, draw: (p) => station(p) },
  { x: 34, z: 45, on: 'p', draw: (p) => fountain(p) },
  { x: 50, z: -100, on: 'p', draw: (p) => garden(p) },
  { x: 15, z: 92, on: '#', clear: 11, draw: (p) => store(p) },
  { x: 100, z: -108, on: '#', clear: 13, draw: (p) => towers(p) },
  { x: -105, z: -60, on: '#', clear: 8, draw: (p) => kettle(p) },
  { x: 100, z: 97, on: '#', clear: 9, draw: (p) => waterTower(p) },
  { x: 200, z: -75, on: 'k', draw: (p) => tank(p) },
  { x: 200, z: 230, on: 'a', draw: (p) => wheel(p) },
  { x: 160, z: 220, on: 'a', draw: (p) => bigTop(p, C.terracotta) },
  { x: 240, z: 220, on: 'a', draw: (p) => bigTop(p, C.leaf) },
  { x: 160, z: 100, on: '#', clear: 9, draw: (p) => crane(p) },
  { x: 240, z: 90, on: '#', clear: 16, draw: (p) => towers(p) },
  { x: -96, z: 222, on: '~', draw: (p) => dhow(p, 0, 4, 1, C.mustard) },
  { x: -54, z: 224, on: '~', draw: (p) => skiff(p, 0, 0, 1.3, C.terracotta) },
  { x: -98, z: 246, on: '~', draw: (p) => skiff(p, 0, 0, 1.2, C.sky) },
  { x: 24, z: 212, on: '#', clear: 9, draw: (p) => mill(p) },
];

const named = (map: WorldMap): District[] => DISTRICTS.filter((d) => map.rows >= (d.rows ?? 0) && inside(map, map.col(d.x), map.row(d.z)));
/** Where the printed lettering lies, as [x0, z0, x1, z1] in metres, and a clear spot for each pack's tag. */
export function lettered(map: WorldMap): { boxes: number[][]; packs: { name: string; x: number; z: number }[] } {
  const boxes = named(map).map((d) => { const w = d.name.length * d.s * 0.31; return [d.x - w, d.z - d.s - (d.bend ?? 0), d.x + w, d.z + d.s * 0.3]; });
  const packs = map.dogs.map((d) => { const w = d.name.length * 1.15 + 7, at = [[0, 0.5], [0, 0.72], [0, -0.45], [0, 0], [0, 0.95], [0.4, -0.75]].map(([a, b]) => [d.x + a * d.r, d.z + b * d.r]), q = at.find(([x, z]) => boxes.every((o) => x + w < o[0] || x - w > o[2] || z + 5 < o[1] || z - 5 > o[3])) ?? at[0]; boxes.push([q[0] - w, q[1] - 5, q[0] + w, q[1] + 5]); return { name: d.name, x: q[0], z: q[1] }; });
  return { boxes, packs };
}

// ---------------------------------------------------------------- pen

const rnd = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = (a: number, b: number): number => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** Two plates: colour lands slightly off, the key-line lands true. */
export class Pen {
  private made = new Map<string, CanvasPattern>();
  constructor(readonly g: G2, readonly k: number, private slip = 0.4) {}
  /** a halftone screen as a repeating pattern, on one lattice for the whole sheet */
  dots(colour: string, cover: number, pitch = 2.3): CanvasPattern {
    const id = `${colour} ${cover} ${pitch}`, had = this.made.get(id); if (had) return had;
    const n = Math.max(4, Math.round(pitch * this.k)), t = document.createElement('canvas'); t.width = t.height = n;
    const q = t.getContext('2d', { willReadFrequently: true })!; q.fillStyle = colour; // kept off the graphics card: the sheet is not on it either, and every fill would wait for a copy
    q.beginPath();
    for (const [x, y] of [[0, 0], [n, 0], [0, n], [n, n], [n / 2, n / 2]]) { q.moveTo(x, y); q.arc(x, y, n * cover * 0.5, 0, 7); }
    q.fill();
    const p = this.g.createPattern(t, 'repeat')!; p.setTransform(new DOMMatrix().scale(1 / this.k)); this.made.set(id, p); return p;
  }
  /** fill off register, line true */
  shape(d: string | Path2D, fill: string | CanvasPattern | null, line = 0.55, ink = C.ink): void {
    const g = this.g, p = typeof d === 'string' ? new Path2D(d) : d;
    if (fill) { g.save(); g.translate(this.slip, this.slip * 0.8); g.fillStyle = fill; g.fill(p); g.restore(); }
    if (line) { g.strokeStyle = ink; g.lineWidth = line; g.lineJoin = g.lineCap = 'round'; g.stroke(p); }
  }
  at(x: number, z: number, fn: () => void, rot = 0, s = 1): void { const g = this.g; g.save(); g.translate(x, z); if (rot) g.rotate(rot); if (s !== 1) g.scale(s, s); fn(); g.restore(); }
}

/** Letters set one by one on an arc, each a little out of true, with a slipped colour plate and a paper halo. */
export function lettering(g: G2, s: string, x: number, z: number, size: number, o: { plate?: string; bend?: number; rot?: number; ink?: string; halo?: string; gap?: number; fit?: number } = {}): void {
  g.save(); g.translate(x, z); if (o.rot) g.rotate(o.rot);
  g.font = `700 ${size}px "Passion One", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  const gap = (o.gap ?? 0.06) * size, ws = [...s].map((c) => g.measureText(c).width + gap), w = ws.reduce((a, b) => a + b, 0) - gap;
  if (o.fit && w > o.fit) g.scale(o.fit / w, o.fit / w);
  const bend = o.bend ?? 0, run = (fn: (c: string) => void) => {
    let at = -w / 2;
    [...s].forEach((c, i) => { const cx = at + (ws[i] - gap) / 2, u = (cx / w) * 2, j = hash(i + s.length, size) - 0.5; g.save(); g.translate(cx, -bend * (1 - u * u) + j * size * 0.05); g.rotate((bend * 4 * u) / w + j * 0.07); fn(c); g.restore(); at += ws[i]; });
  };
  if (o.halo !== '') run((c) => { g.strokeStyle = o.halo ?? C.cream; g.lineWidth = size * 0.36; g.strokeText(c, 0, 0); });
  if (o.plate) run((c) => { g.fillStyle = g.strokeStyle = o.plate!; g.lineWidth = size * 0.1; g.strokeText(c, size * 0.075, size * 0.085); g.fillText(c, size * 0.075, size * 0.085); });
  run((c) => { g.fillStyle = o.ink ?? C.ink; g.fillText(c, 0, 0); });
  g.restore();
}

// ---------------------------------------------------------------- outlines

type Pred = (c: number, r: number) => boolean;
/** Closed outlines of every group of tiles that passes, in metres, softened into hand-cut curves. */
function outline(pred: Pred, c0: number, r0: number, c1: number, r1: number, soft: number, wob: number): Path2D {
  const next = new Map<string, Pt[]>(), key = (c: number, r: number) => `${c},${r}`, add = (a: Pt, b: Pt) => { const k = key(...a), l = next.get(k); if (l) l.push(b); else next.set(k, [b]); };
  for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) {
    if (!pred(c, r)) continue;
    const inn = (cc: number, rr: number) => cc >= c0 && rr >= r0 && cc < c1 && rr < r1 && pred(cc, rr);
    if (!inn(c, r - 1)) add([c, r], [c + 1, r]);
    if (!inn(c + 1, r)) add([c + 1, r], [c + 1, r + 1]);
    if (!inn(c, r + 1)) add([c + 1, r + 1], [c, r + 1]);
    if (!inn(c - 1, r)) add([c, r + 1], [c, r]);
  }
  const p = new Path2D();
  for (const [k0, list] of next) while (list.length) {
    let loop: Pt[] = [k0.split(',').map(Number) as Pt], at = list.pop()!;
    for (let n = 0; n < 20000 && key(...at) !== k0; n++) { loop.push(at); const l = next.get(key(...at)); if (!l?.length) break; at = l.pop()!; }
    loop = loop.map(([c, r]) => [c * TILE - HALF_W + (hash(c, r) - 0.5) * wob, r * TILE - HALF_H + (hash(r, c + 9) - 0.5) * wob]);
    if (!soft) { loop.forEach(([x, z], i) => (i ? p.lineTo(x, z) : p.moveTo(x, z))); p.closePath(); continue; }
    const n = loop.length, mid = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    for (let i = 0; i < n; i++) { const a = loop[(i + n - 1) % n], b = loop[i], c = loop[(i + 1) % n], q = mid(b, a, soft), e = mid(b, c, soft); if (i) p.lineTo(...q); else p.moveTo(...q); p.quadraticCurveTo(b[0], b[1], e[0], e[1]); }
    p.closePath();
  }
  return p;
}

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
/** The tile at any place on the sheet: past the edge of the map the last tile carries on. */
const beyond = (map: WorldMap, c: number, r: number): string => map.char(clamp(c, 0, map.cols - 1), clamp(r, 0, map.rows - 1));
const inside = (map: WorldMap, c: number, r: number): boolean => c >= 0 && r >= 0 && c < map.cols && r < map.rows;
/** Built ground touches something you can ride on; the rest of the solid ground is countryside. */
function built(map: WorldMap, c: number, r: number): boolean {
  if (!inside(map, c, r) || !map.solid(c, r) || !'#v'.includes(map.char(c, r))) return false;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (inside(map, c + a, r + b) && !map.solid(c + a, r + b) && map.char(c + a, r + b) !== 's') return true;
  for (let a = -2; a <= 2; a++) if ((inside(map, c + a, r) && !map.solid(c + a, r)) || (inside(map, c, r + a) && !map.solid(c, r + a))) return map.char(c, r) !== '#' || (c > 0 && r > 0 && c < map.cols - 1 && r < map.rows - 1);
  return false;
}

// ---------------------------------------------------------------- the sheet

/** Paints the whole sheet in small steps, so it can be spread over idle time. `g` must already be scaled to metres. */
export function* paintSheet(g: G2, k: number, map: WorldMap, sh: Sheet): Generator<void> {
  const p = new Pen(g, k), R = rnd(map.cols * 100 + map.rows), T = TILE;
  const c0 = Math.floor((sh.x + HALF_W) / T) - 1, r0 = Math.floor((sh.z + HALF_H) / T) - 1, c1 = c0 + Math.ceil(sh.w / T) + 3, r1 = r0 + Math.ceil(sh.h / T) + 3;
  const X = (c: number) => c * T - HALF_W, Z = (r: number) => r * T - HALF_H, area = (pred: Pred, soft = 0.3, wob = 0) => outline(pred, c0, r0, c1, r1, soft, wob);
  const ch = (c: number, r: number) => (inside(map, c, r) ? map.char(c, r) : ''), marks = LANDMARKS.filter((l) => { const c = map.col(l.x), r = map.row(l.z); return inside(map, c, r) && (!l.on || l.on.includes(map.char(c, r))); });

  // land beyond the streets: fields, bunds and hills
  g.fillStyle = C.field; g.fillRect(sh.x, sh.z, sh.w, sh.h);
  g.fillStyle = p.dots(C.leaf, 0.26, 3.4); g.fillRect(sh.x, sh.z, sh.w, sh.h);
  yield;
  const wild: Pred = (c, r) => beyond(map, c, r) !== '~' && beyond(map, c, r) !== 's' && !built(map, c, r) && (!inside(map, c, r) || map.char(c, r) === '#');
  for (let r = r0; r < r1; r += 2) for (let c = c0; c < c1; c += 3) {
    if (![0, 1, 2].every((a) => wild(c + a, r) && wild(c + a, r + 1))) continue;
    const v = hash(c, r), x = X(c) + (hash(r, c) - 0.5) * 11, z = Z(r) + (hash(c + 5, r) - 0.5) * 8; if (v > 0.86) continue;
    if (v < 0.34) p.at(x + 13, z + 13, () => { p.shape('M-13 6Q-7 -9 0 -9Q8 -9 13 6Z', C.mint); p.shape('M-3 6Q4 -5 9 -4Q15 -3 19 6Z', C.leaf); g.fillStyle = p.dots(C.leafDark, 0.6, 1.8); g.fill(new Path2D('M3 6Q8 -4 10 -4Q15 -3 19 6Z')); });
    else if (v < 0.62) p.at(x + 14, z + 9, () => { for (let i = 0; i < 5; i++) { g.strokeStyle = i % 2 ? C.leaf : C.mustard; g.lineWidth = 1.3; g.beginPath(); g.moveTo(-11, i * 2.6 - 5); g.quadraticCurveTo(0, i * 2.6 - 8, 11, i * 2.6 - 5); g.stroke(); } }, (v - 0.6) * 1.5);
    else { palm(p, x + 8, z + 14, 6); palm(p, x + 15, z + 17, 7.5); }
    yield;
  }

  // the sea, with the printed tide lines old charts have
  const sea = outline((c, r) => beyond(map, c, r) === '~', c0 - 9, r0 - 9, c1 + 9, r1 + 9, 0.42, 5);
  g.save(); g.fillStyle = C.sea; g.fill(sea); g.clip(sea);
  g.fillStyle = p.dots(C.seaDeep, 0.8, 3); g.fillRect(sh.x, sh.z, sh.w, sh.h);
  yield;
  g.lineJoin = 'round';
  for (const [w, c] of [[74, C.sea], [58, p.dots(C.seaLight, 0.34, 3)], [40, p.dots(C.seaLight, 0.62, 3)], [24, C.seaLight], [15, C.sea], [12, C.seaLight], [6, C.cream]] as [number, string | CanvasPattern][]) { g.strokeStyle = c; g.lineWidth = w; g.stroke(sea); yield; }
  const water = (x: number, z: number, d: number): boolean => [[0, 0], [d, 0], [-d, 0], [0, d], [0, -d]].every(([a, b]) => beyond(map, map.col(x + a), map.row(z + b)) === '~');
  const keep = [{ x: sh.title.x, z: sh.title.z, w: sh.title.w, h: sh.title.w * 0.72 }, { x: sh.legend.x, z: sh.legend.z, w: sh.legend.w, h: sh.legend.w * 0.8 }, { x: sh.rose.x - sh.rose.r * 1.3, z: sh.rose.z - sh.rose.r * 1.4, w: sh.rose.r * 2.6, h: sh.rose.r * 2.8 }];
  const free = (x: number, z: number, d: number) => keep.every((q) => x < q.x - d || x > q.x + q.w + d || z < q.z - d || z > q.z + q.h + d);
  for (let i = 0; i < (sh.w * sh.h) / 420; i++) { const x = sh.x + R() * sh.w, z = sh.z + R() * sh.h; if (!water(x, z, 26)) continue; g.strokeStyle = i % 3 ? C.seaLight : C.cream; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x - 3.4, z); g.quadraticCurveTo(x - 1.7, z - 2, x, z); g.quadraticCurveTo(x + 1.7, z - 2, x + 3.4, z); g.stroke(); }
  g.restore(); g.strokeStyle = C.ink; g.lineWidth = 0.7; g.stroke(sea);
  yield;
  // boats, a whale and whatever else fits on open water
  const afloat: Pt[] = [], hulls = [C.sky, C.mustard, C.terracotta, C.mint], fleet = ['ferry', 'whale', 'dhow', 'skiff', 'dhow', 'skiff', 'dhow', 'fish', 'skiff', 'dhow', 'fish', 'skiff', 'dhow', 'skiff'];
  for (const [n, kind] of fleet.entries()) for (let i = 0; i < 70; i++) {
    const d = kind === 'ferry' ? 23 : kind === 'whale' ? 17 : 9, x = sh.x + d + 9 + R() * (sh.w - d * 2 - 18), z = sh.z + 40 + R() * (sh.h - 62);
    if (!water(x, z, d) || !water(x, z - 16, 8) || !free(x, z - d * 0.4, d * 0.75) || afloat.some(([a, b]) => Math.hypot(a - x, b - z) < 24 + d * 0.8)) continue;
    afloat.push([x, z]);
    if (kind === 'ferry') ferry(p, x, z); else if (kind === 'whale') whale(p, x, z); else if (kind === 'fish') fish(p, x, z); else if (kind === 'dhow') dhow(p, x, z, 1 + R() * 0.3, hulls[n % 4]); else skiff(p, x, z, 1.1, hulls[n % 4]);
    yield; break;
  }

  // sand
  const sand = area((c, r) => beyond(map, c, r) === 's', 0.35, 2.5);
  p.shape(sand, C.sand, 0.5); g.save(); g.clip(sand); g.fillStyle = p.dots(C.terracotta, 0.2, 2.2); g.fill(sand); g.restore();
  yield;

  // streets: one cut-out of open ground, tinted by what kind of ground it is
  const open: Pred = (c, r) => inside(map, c, r) && !'#~vs'.includes(ch(c, r)), town = area((c, r) => built(map, c, r) || open(c, r), 0.25, 1.5);
  p.shape(town, C.block, 0.9);
  g.save(); g.clip(town); g.fillStyle = p.dots(C.violet, 0.24, 2.3); g.fill(town); g.restore();
  yield;
  const roads = area((c, r) => open(c, r) || ch(c, r) === 'v', 0.18);
  g.strokeStyle = C.ink; g.lineWidth = 1.3; g.stroke(roads); g.fillStyle = C.road; g.fill(roads);
  yield;
  g.save(); g.clip(roads);
  const tint = GROUND, wet = area((c, r) => 'wk'.includes(ch(c, r)) && ch(c, r) !== '', 0.2);
  const kinds = new Set<string>(); for (let r = 0; r < map.rows; r++) for (let c = 0; c < map.cols; c++) if (open(c, r)) kinds.add(map.char(c, r));
  for (const t of kinds) { if (t === '.' || t === 'u') continue; const a = area((c, r) => ch(c, r) === t || (t === '=' && ch(c, r) === 'u' && (ch(c - 1, r) === '=' || ch(c + 1, r) === '=')), 0.12); g.fillStyle = tint[t] ?? C.plaza; g.fill(a); if (!tint[t]) { g.fillStyle = p.dots(C.violet, 0.3, 2.6); g.fill(a); } yield; }
  g.fillStyle = C.sea; g.fill(wet); g.fillStyle = p.dots(C.seaLight, 0.5, 2.4); g.fill(wet); g.strokeStyle = C.ink; g.lineWidth = 0.7; g.stroke(wet);
  // the maidan wears thin in the middle and stays green at its edge
  const grass = area((c, r) => ch(c, r) === 'g', 0.3);
  g.save(); g.clip(grass); g.lineJoin = 'round'; for (const [w, c] of [[22, p.dots(C.leaf, 0.45, 2.6)], [11, p.dots(C.leaf, 0.8, 2.6)], [3.4, C.leaf]] as [number, string | CanvasPattern][]) { g.strokeStyle = c; g.lineWidth = w; g.stroke(grass); } g.restore();
  // centre lines
  for (const rd of map.roads) { const Xx = rd.axis === 'x'; g.strokeStyle = rd.main ? C.cream : C.mustard; g.lineWidth = rd.main ? 1.2 : 0.55; g.setLineDash(rd.main ? [6, 4] : [2.6, 2.6]); g.lineCap = 'butt'; g.beginPath(); if (Xx) { g.moveTo(rd.from, rd.at); g.lineTo(rd.to, rd.at); } else { g.moveTo(rd.at, rd.from); g.lineTo(rd.at, rd.to); } g.stroke(); }
  g.setLineDash([]);
  // signal junction: zebra stripes on all four sides
  for (const s of (map as { signals?: readonly WorldMap['signal'][] }).signals ?? [map.signal]) { const h = s.half; g.fillStyle = C.paper; for (let i = -h + 1.4; i < h; i += 3) for (const e of [-1, 1]) { g.fillRect(s.x + i, s.z + e * (h + 2) - 1.8, 1.5, 3.6); g.fillRect(s.x + e * (h + 2) - 1.8, s.z + i, 3.6, 1.5); } }
  g.restore();
  yield;

  // houses: gather lots first, so every shadow goes down under every wall
  interface Lot { x: number; z: number; w: number; d: number; h: number; v: number; zone: string }
  const lots: Lot[] = [], used = new Set<number>(), house: Pred = (c, r) => built(map, c, r) && ch(c, r) !== 'v' && !used.has(r * map.cols + c);
  const near = (c: number, r: number): string => { let out = '.'; for (const [a, b] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const q = ch(c + a, r + b); if ('mcg'.includes(q) && q) return q; if (q === '=') out = '='; } return out; };
  for (let r = 0; r < map.rows; r++) for (let c = 0; c < map.cols; c++) {
    if (!house(c, r)) continue;
    const v = hash(c * 3.1, r * 1.7), w = v > 0.45 && house(c + 1, r) ? 2 : 1, d = (v * 7) % 1 > 0.55 && house(c, r + 1) && (w === 1 || house(c + 1, r + 1)) ? 2 : 1;
    for (let a = 0; a < w; a++) for (let b = 0; b < d; b++) used.add((r + b) * map.cols + c + a);
    const solid = (cc: number, rr: number) => inside(map, cc, rr) && map.solid(cc, rr), l = solid(c - 1, r) ? 0.5 : 1.7, rt = solid(c + w, r) ? 0.5 : 1.7, n = solid(c, r - 1) ? 0.3 : 1.5, s = solid(c, r + d) ? 0.3 : 1.6, x = X(c) + l, z = Z(r) + n, W = w * T - l - rt, D = d * T - n - s;
    if (marks.some((m) => m.clear && Math.hypot(m.x - x - W / 2, m.z - z - D / 2) < m.clear)) continue;
    const h = (2.6 + v * 2.4) * (near(c, r) === '=' ? 1.25 : 1);
    if (w === 1 && d === 1 && v < 0.2 && W > 6) { lots.push({ x, z, w: W / 2 - 0.2, d: D, h, v, zone: near(c, r) }, { x: x + W / 2 + 0.2, z: z + 1, w: W / 2 - 0.2, d: D - 1, h: h * 0.7, v: (v * 5) % 1, zone: near(c, r) }); } else lots.push({ x, z, w: W, d: D, h, v, zone: near(c, r) });
  }
  g.beginPath(); for (const l of lots) { const s = l.h * 1.15; g.moveTo(l.x, l.z + l.d); g.lineTo(l.x + s, l.z + l.d + s * 0.62); g.lineTo(l.x + l.w + s, l.z + l.d + s * 0.62); g.lineTo(l.x + l.w + s, l.z + s * 0.62); g.lineTo(l.x + l.w, l.z); g.closePath(); }
  g.fillStyle = p.dots('#54468a', 0.8, 1.5); g.fill();
  yield;
  // market umbrellas and colony trees stand among the houses, so they sort with them
  const items: { z: number; f: () => void }[] = lots.map((l) => ({ z: l.z + l.d, f: () => houseArt(p, l) }));
  for (let r = 0; r < map.rows; r++) for (let c = 0; c < map.cols; c++) {
    const t = ch(c, r), v = hash(c + 0.3, r + 0.7);
    if (t === 'm') for (const [a, b, i] of [[2, 3, 0], [8, 8, 1]]) if (hash(c * 2 + i, r) > 0.25) items.push({ z: Z(r) + b, f: () => umbrella(p, X(c) + a, Z(r) + b, [C.terracotta, C.marigold, C.leaf, C.sky][Math.floor(v * 40 + i) % 4]) });
    if (t === 'c' && v > 0.62) items.push({ z: Z(r) + 9, f: () => tree(p, X(c) + (v > 0.8 ? 1.2 : 8.8), Z(r) + 8, 2.4, C.leaf) });
    if (t === 's' && v > 0.45) items.push({ z: Z(r) + 6, f: () => palm(p, X(c) + 3 + v * 4, Z(r) + 7, 6 + v * 2) });
    if (t === 'g' && ch(c, r + 1) !== 'g' && v > 0.5) items.push({ z: Z(r) + 9, f: () => tree(p, X(c) + 5, Z(r) + 7.4, 2.8, C.leaf) });
  }
  for (const m of marks) items.push({ z: m.z + (m.clear ?? 0) * 0.7, f: () => p.at(m.x, m.z, () => m.draw(p)) });
  items.sort((a, b) => a.z - b.z);
  for (let i = 0; i < items.length; i++) { items[i].f(); if (i % 5 === 4) yield; }
  yield* viaduct(p, map);

  // what the dogs think of all this
  for (const d of map.dogs) { paws(p, map, d.x, d.z, d.r); yield; }
  const tags = lettered(map);
  for (const d of named(map)) { lettering(g, d.name, d.x, d.z, d.s, { plate: d.plate, bend: d.bend, rot: d.rot }); yield; }
  for (const t of tags.packs) { packStamp(p, t.name, t.x, t.z); yield; }

  // furniture
  title(p, sh); yield; rose(p, sh.rose.x, sh.rose.z, sh.rose.r); yield; legend(p, sh); yield;
  yield* margin(p, sh);
}

function houseArt(p: Pen, l: { x: number; z: number; w: number; d: number; h: number; v: number; zone: string }): void {
  const g = p.g, { x, z, w, d, h, v } = l, y = z - h, i = Math.floor(v * 997), tiled = l.zone === 'm' ? v < 0.3 : l.zone === '=' ? false : v < 0.62 && v > 0.2;
  const wall = [C.peach, C.mint, C.sky, C.mustard, C.lilac, C.paper][i % 6], roof = tiled ? C.terracotta : ['#f3d6bd', '#e9cbd0', '#d8cbe6', '#f6e2bd'][i % 4];
  p.shape(`M${x} ${y + d}h${w}v${h}h${-w}Z`, wall); // front wall
  g.fillStyle = C.ink; const n = Math.max(1, Math.floor(w / 2.6)); for (let k = 0; k < n; k++) for (let f = 0; f < (h > 3.8 ? 2 : 1); f++) g.fillRect(x + (k + 0.5) * (w / n) - 0.5, y + d + 0.9 + f * 1.9, 1, 1.1);
  if (l.zone === 'm') { const m = Math.max(2, Math.round(w / 1.5)); for (let k = 0; k < m; k++) { g.fillStyle = k % 2 ? C.cream : [C.terracotta, C.marigold, C.leaf][i % 3]; g.fillRect(x + (k * w) / m, z + d - 1.3, w / m, 1.9); } g.strokeStyle = C.ink; g.lineWidth = 0.35; g.strokeRect(x, z + d - 1.3, w, 1.9); }
  p.shape(`M${x} ${y}h${w}v${d}h${-w}Z`, roof);
  if (tiled) {
    if (w >= d) { const m = y + d * 0.42; g.fillStyle = p.dots('#a83a2c', 0.62, 1.2); g.fillRect(x, m, w, y + d - m); g.beginPath(); g.moveTo(x, m); g.lineTo(x + w, m); for (let k = 1.8; k < w; k += 1.8) { g.moveTo(x + k, y); g.lineTo(x + k, y + d); } }
    else { const m = x + w * 0.5; g.fillStyle = p.dots('#a83a2c', 0.62, 1.2); g.fillRect(m, y, w * 0.5, d); g.beginPath(); g.moveTo(m, y); g.lineTo(m, y + d); for (let k = 1.8; k < d; k += 1.8) { g.moveTo(x, y + k); g.lineTo(x + w, y + k); } }
    g.strokeStyle = C.ink; g.lineWidth = 0.28; g.stroke();
  } else {
    g.strokeStyle = C.ink; g.lineWidth = 0.25; g.strokeRect(x + 0.9, y + 0.9, w - 1.8, d - 1.8);
    if (w > 5 && d > 5) {
      const tx = x + 1.8 + v * (w - 6), tz = y + 2.4 + ((v * 7) % 1) * (d - 6);
      if (i % 3 === 0) { p.shape(`M${tx} ${tz + 1}v1.7a1.6 .8 0 0 0 3.2 0v-1.7`, C.ink, 0.3); p.shape(`M${tx} ${tz + 1}a1.6 .8 0 1 0 3.2 0a1.6 .8 0 1 0 -3.2 0`, C.violet, 0.3); }
      else if (i % 3 === 1) for (let k = 0; k < 4; k++) { g.fillStyle = [C.red, C.sky, C.marigold, C.leaf][k]; g.fillRect(tx + k * 1.15, tz + 1, 0.95, 1.6); }
      else { g.fillStyle = C.leaf; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(tx + (k % 3) * 1.4, tz + 1 + Math.floor(k / 3) * 1.5, 0.6, 0, 7); g.fill(); } }
    }
  }
}

// ---------------------------------------------------------------- small drawings, all with their feet at the point

function palm(p: Pen, x: number, z: number, h: number): void {
  p.at(x, z, () => { const g = p.g; g.fillStyle = p.dots('#54468a', 0.8, 1.5); g.beginPath(); g.ellipse(h * 0.45, h * 0.22, h * 0.42, h * 0.16, 0.45, 0, 7); g.fill();
    g.strokeStyle = C.ink; g.lineWidth = 1.25; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(0.3, -h * 0.5, h * 0.14, -h * 0.85); g.stroke(); g.strokeStyle = '#c98a5e'; g.lineWidth = 0.6; g.stroke();
    let d = ''; for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 + x, l = h * 0.46, X = Math.cos(a) * l, Y = Math.sin(a) * l * 0.62, ox = -Math.sin(a) * h * 0.1, oy = Math.cos(a) * h * 0.1; d += `M0 0Q${X * 0.5 + ox} ${Y * 0.5 - h * 0.14 + oy} ${X} ${Y + h * 0.05}Q${X * 0.45 - ox} ${Y * 0.4 - oy} 0 0Z`; }
    g.translate(h * 0.14, -h * 0.85); p.shape(d, C.leaf, 0.35); });
}
function tree(p: Pen, x: number, z: number, r: number, c: string): void {
  p.at(x, z, () => { const g = p.g; g.fillStyle = p.dots('#54468a', 0.8, 1.5); g.beginPath(); g.ellipse(r * 0.6, r * 0.25, r * 1.05, r * 0.55, 0.3, 0, 7); g.fill(); p.shape(`M${-r * 0.12} 0V${-r * 0.7}H${r * 0.12}V0Z`, '#a9684a', 0.4);
    let d = ''; const n = 8; for (let i = 0; i <= n; i++) { const a = (i / n) * 6.283, X = Math.cos(a) * r, Y = Math.sin(a) * r * 0.8 - r * 1.15; d += i ? `A${r * 0.42} ${r * 0.4} 0 0 1 ${X} ${Y}` : `M${X} ${Y}`; } p.shape(d + 'Z', c, Math.min(0.6, r * 0.14));
    g.fillStyle = p.dots(C.leafDark === c ? C.ink : C.leafDark, 0.6, 1.3); g.beginPath(); g.ellipse(r * 0.25, -r * 0.8, r * 0.75, r * 0.5, 0, 0, 7); g.fill(); });
}
function umbrella(p: Pen, x: number, z: number, c: string): void {
  p.at(x, z, () => { const g = p.g, r = 2.3; g.fillStyle = p.dots('#54468a', 0.8, 1.5); g.beginPath(); g.ellipse(1.4, 0.9, r, r * 0.7, 0, 0, 7); g.fill(); g.translate(0, -1.4);
    g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = C.cream; g.fill(); g.fillStyle = c; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, i * 1.571, i * 1.571 + 0.785); g.fill(); } g.strokeStyle = C.ink; g.lineWidth = 0.4; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); });
}
function wake(p: Pen, w: number): void { const g = p.g; g.strokeStyle = C.cream; g.lineWidth = 0.7; g.lineCap = 'round'; g.beginPath(); g.moveTo(-w, 1.2); g.quadraticCurveTo(-w * 0.5, 3, 0, 1.6); g.quadraticCurveTo(w * 0.5, 3, w, 1.2); g.moveTo(-w * 0.6, 3.6); g.quadraticCurveTo(0, 5, w * 0.7, 3.6); g.stroke(); }
function skiff(p: Pen, x: number, z: number, s: number, c: string): void { p.at(x, z, () => { wake(p, 7); p.shape('M-6 -2.4H5L8 -4.4L5.4 1.4H-4.6Z', c); p.shape('M-4.2 -2.4V-5.4H0V-2.4', C.cream, 0.45); p.shape('M2 -2.6V-9L6 -4.2', null, 0.4); }, 0, s); }
function dhow(p: Pen, x: number, z: number, s: number, c: string): void { p.at(x, z, () => { wake(p, 9); p.shape('M1 -4L-1.6 -17Q8 -14 10 -4.4Z', C.cream); p.g.fillStyle = p.dots(C.marigold, 0.7, 1.6); p.g.fill(new Path2D('M3 -4.2L1 -13Q8 -11 10 -4.4Z')); p.shape('M0 -3.4L-2 -18.5', null, 0.8); p.shape('M-9 -4.6Q0 -2 11 -5.4L8 1.4H-6.4Z', c); p.shape('M-7.6 -1.6Q0 .4 9 -2.4', null, 0.4); }, 0, s); }
function ferry(p: Pen, x: number, z: number): void {
  p.at(x, z, () => { const g = p.g; wake(p, 23); p.shape('M-14 -8H12V-13H-14Z', C.cream); p.shape('M-10 -13H5V-17.500H-10Z', C.paper); p.shape('M-6 -17.500L-5.400 -25H-1.400L-1 -17.500Z', C.terracotta); g.fillStyle = C.ink; g.fillRect(-5.4, -25, 4, 1.8);
    p.shape('M-20 -8H22L17 2H-16Z', C.terracotta); g.fillStyle = C.cream; g.fill(new Path2D('M-19.2 -6.400H21L20.200 -4.700H-18.400Z')); g.fillStyle = C.ink; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(-12 + i * 3.6, -10.5, 0.8, 0, 7); g.fill(); } for (let i = 0; i < 4; i++) g.fillRect(-8 + i * 3.2, -16, 1.6, 1.4);
    for (const [a, b, r] of [[-1, -28, 2], [3, -31, 2.7], [8.5, -33, 3.4]]) { g.beginPath(); g.arc(a, b, r, 0, 7); g.fillStyle = C.cream; g.fill(); g.strokeStyle = C.ink; g.lineWidth = 0.4; g.stroke(); } });
}
function whale(p: Pen, x: number, z: number): void {
  p.at(x, z, () => { const g = p.g; p.shape('M-11 0Q-12 -9 -2 -9.500Q8 -9.500 11 -2.500Q13 -7 11.500 -10Q15 -9.500 16 -7.500Q18 -10 21 -9.500Q18.500 -5 15 -1.500L13 0Z', '#5c6fb5'); g.fillStyle = p.dots(C.ink, 0.6, 1.5); g.fill(new Path2D('M-4 0Q4 -6 11 -2.500L13 0Z')); p.shape('M-10.8 -2Q-6 -1 -2 0H-11Z', C.cream, 0.35); g.fillStyle = C.ink; g.beginPath(); g.arc(-6.6, -4, 0.75, 0, 7); g.fill();
    p.shape('M-4 -10.500Q-4 -15 -7 -16M-4 -10.500Q-4 -16 -4 -17M-4 -10.500Q-4 -15 -1 -16', null, 0.8, C.cream); wake(p, 14); }, 0, 0.95);
}
function fish(p: Pen, x: number, z: number): void { p.at(x, z, () => { p.shape('M-6 -1Q-1 -8 5 -3L9 -6L8.400 1L5 -1.500Q0 2 -6 -1Z', C.mustard); p.g.fillStyle = C.ink; p.g.beginPath(); p.g.arc(-3.2, -2.3, 0.6, 0, 7); p.g.fill(); p.shape('M-1 -4.600Q.6 -2.800 -1 -.8', null, 0.45); wake(p, 7); }, -0.25); }
function lighthouse(p: Pen): void {
  const g = p.g; for (const [c, l] of [[0.34, 1], [0.5, 0.72], [0.66, 0.42]]) { g.fillStyle = p.dots(C.mustard, c, 2); g.fill(new Path2D(`M0 -27L${-48 * l} ${-27 - 9 * l}Q${-52 * l} -27 ${-48 * l} ${-27 + 9 * l}ZM0 -27L${32 * l} ${-27 - 6 * l}Q${35 * l} -27 ${32 * l} ${-27 + 6 * l}Z`)); }
  p.shape('M-9 3Q-9 -3 -4 -3Q2 -6 6 -2Q11 -1 10 3Q0 7 -9 3Z', C.violet); p.shape('M-3.800 0L-2.400 -23H2.400L3.800 0Z', C.cream); g.save(); g.clip(new Path2D('M-3.800 0L-2.400 -23H2.400L3.800 0Z')); g.fillStyle = C.terracotta; for (const y of [-21, -13.5, -6]) g.fillRect(-5, y, 10, 3.8); g.restore();
  p.shape('M-3.800 0L-2.400 -23H2.400L3.800 0Z', null); p.shape('M-3.400 -23H3.400V-24.400H-3.400Z', C.ink); p.shape('M-1.900 -24.400V-28.500H1.900V-24.400', C.marigold); p.shape('M-2.800 -28.500H2.800L0 -32Z', C.terracotta);
}
function cricket(p: Pen): void {
  const g = p.g; g.beginPath(); g.ellipse(0, 0, 28, 23, 0, 0, 7); g.fillStyle = '#8fc98f'; g.fill(); g.fillStyle = p.dots(C.leaf, 0.42, 2.4); g.fill(); g.strokeStyle = C.cream; g.lineWidth = 1; g.setLineDash([2.4, 1.6]); g.stroke(); g.setLineDash([]);
  p.shape('M-2.600 -9.500H2.600V9.500H-2.600Z', C.sand, 0.5); g.strokeStyle = C.paper; g.lineWidth = 0.5; g.beginPath(); for (const e of [-1, 1]) { g.moveTo(-2.4, e * 7); g.lineTo(2.4, e * 7); } g.stroke(); g.strokeStyle = C.ink; g.lineWidth = 0.4; g.beginPath(); for (const e of [-1, 1]) for (const o of [-0.8, 0, 0.8]) { g.moveTo(o, e * 8.4); g.lineTo(o, e * 8.4 - 2.4); } g.stroke();
  [[0.4, 5.6, C.sky], [-1.6, -5.5, C.marigold], [-15, -6, C.marigold], [14, -9, C.marigold], [17, 8, C.marigold], [-12, 12, C.marigold], [7, 1, C.marigold], [2, 15, C.marigold]].forEach(([x, y, c], i) => p.at(x as number, y as number, () => { g.fillStyle = p.dots('#54468a', 0.8, 1.2); g.beginPath(); g.ellipse(1.5, 0.3, 1.8, 0.7, 0, 0, 7); g.fill(); p.shape('M-.9 0L-1.100 -2.800H1.100L.9 0Z', c as string, 0.35); g.beginPath(); g.arc(0, -3.7, 0.95, 0, 7); g.fillStyle = i ? C.ink : C.terracotta; g.fill(); if (!i) p.shape('M1 -2.400L3.600 -.600', null, 0.9); }));
}
function temple(p: Pen): void {
  const g = p.g; g.fillStyle = p.dots('#54468a', 0.8, 1.5); g.fill(new Path2D('M-14 9L22 14L17 1L10 -4Z')); p.shape('M-15 8V-2H15V8Z', C.peach); p.shape('M-15 -2H15V-4H-15Z', C.terracotta);
  const hues = [C.mustard, C.mint, C.sky, C.peach, C.mustard]; let w = 9.5, y = 8; for (let i = 0; i < 5; i++) { const h = i ? 5.2 - i * 0.35 : 9; p.shape(`M${-w} ${y}L${-w + 1} ${y - h}H${w - 1}L${w} ${y}Z`, hues[i]); g.fillStyle = C.ink; if (i) for (let k = -2; k <= 2; k++) { g.beginPath(); g.arc((k * w) / 3.1, y - h * 0.42, 0.75, Math.PI, 0); g.rect((k * w) / 3.1 - 0.75, y - h * 0.42, 1.5, 1.1); g.fill(); } y -= h; p.shape(`M${-w + 0.2} ${y}H${w - 0.2}V${y - 0.9}H${-w + 0.2}Z`, C.cream, 0.4); y -= 0.9; w -= 1.5; }
  p.shape(`M${-w - 0.4} ${y}Q${-w - 0.4} ${y - 4.500} 0 ${y - 4.500}Q${w + 0.4} ${y - 4.500} ${w + 0.4} ${y}Z`, C.terracotta); for (const o of [-2, 0, 2]) p.shape(`M${o} ${y - 4}V${y - 6.500}`, null, 0.8, C.marigold); p.shape('M-2.600 8V3Q-2.600 .4 0 .4Q2.600 .4 2.600 3V8Z', C.ink, 0.3); p.shape(`M0 ${y - 6}V${y - 11}L5 ${y - 9.400}L0 ${y - 8}`, C.marigold, 0.45);
}
function station(p: Pen): void {
  const g = p.g; g.fillStyle = p.dots('#54468a', 0.8, 1.5); g.fill(new Path2D('M-13 14L20 18V-6L13 -10Z')); p.shape('M-13 14V5H13V14Z', C.peach); for (let i = 0; i < 6; i++) p.shape(`M${-11.500 + i * 4} 14V9.600a1.300 1.300 0 0 1 2.600 0V14Z`, i % 3 === 1 ? C.mustard : C.ink, 0.3);
  p.shape('M-13 5V-10H13V5Z', C.cream); g.fillStyle = C.sea; for (let i = 0; i < 5; i++) g.fillRect(-13 + i * 5.2, -10, 2.6, 15); p.shape('M-13 5V-10H13V5Z', null); p.shape('M-11 5V-15H-4V5Z', C.peach); p.shape('M-12 -15H-3L-7.500 -21Z', C.terracotta); g.beginPath(); g.arc(-7.5, -10.6, 2.3, 0, 7); g.fillStyle = C.paper; g.fill(); g.strokeStyle = C.ink; g.lineWidth = 0.5; g.stroke(); p.shape('M-7.500 -12V-10.600H-6.400', null, 0.5);
  p.shape('M-1.500 -4H12V1.500H-1.500Z', C.mustard); g.fillStyle = C.ink; g.font = '700 3.1px "Passion One"'; g.textAlign = 'center'; g.fillText('SIJJY JN', 5.3, 0);
}
function tank(p: Pen): void { const g = p.g; for (const [w, h, c] of [[20, 15, C.sand], [18, 13, C.cream], [16, 11, C.sand], [14, 9, C.sea]] as const) p.shape(`M${-w} ${-h}H${w}V${h}H${-w}Z`, c, 0.45); g.fillStyle = p.dots(C.seaLight, 0.6, 2); g.fillRect(-14, -9, 28, 9); for (const [x, y] of [[-9, 4], [8, -4], [10, 5]]) p.shape(`M${x} ${y}a2 1.300 0 1 0 .1 0Z`, C.leaf, 0.3); p.shape('M-4 3V-3H4V3Z', C.cream); p.shape('M-5.500 -3H5.500L2.500 -7Q0 -11 -2.500 -7Z', C.terracotta); p.shape('M-1.200 3V-.500H1.200V3Z', C.ink, 0); }
function wheel(p: Pen): void { const g = p.g; g.fillStyle = p.dots('#54468a', 0.8, 1.5); g.beginPath(); g.ellipse(9, 9, 18, 5, 0.15, 0, 7); g.fill(); p.shape('M0 -12L-8 9M0 -12L8 9', null, 1.6); for (const q of [15, 12.5]) { g.beginPath(); g.arc(0, -12, q, 0, 7); g.strokeStyle = C.ink; g.lineWidth = 1.9; g.stroke(); g.strokeStyle = C.marigold; g.lineWidth = 0.9; g.stroke(); } for (let i = 0; i < 12; i++) { const a = i * 0.5236; g.strokeStyle = C.ink; g.lineWidth = 0.4; g.beginPath(); g.moveTo(0, -12); g.lineTo(Math.cos(a) * 15, -12 + Math.sin(a) * 15); g.stroke(); p.at(Math.cos(a) * 15, -12 + Math.sin(a) * 15, () => p.shape('M-2 0H2L1.500 3H-1.500ZM-2 0Q0 -3 2 0', [C.terracotta, C.sky, C.mint, C.cream][i % 4], 0.4)); } g.beginPath(); g.arc(0, -12, 2.2, 0, 7); g.fillStyle = C.terracotta; g.fill(); g.lineWidth = 0.5; g.stroke(); }
function bigTop(p: Pen, c: string): void { const g = p.g; g.fillStyle = p.dots('#54468a', 0.8, 1.5); g.fill(new Path2D('M-9 8L18 12L15 0L9 -3Z')); p.shape('M-9 8V-1H9V8Z', C.cream); g.fillStyle = c; for (const x of [-9, -3.4, 2.2, 6.8]) g.fillRect(x, -1, 2.2, 9); p.shape('M-9 8V-1H9V8Z', null); p.shape('M-11 -1L0 -12L11 -1Z', C.cream); g.fillStyle = c; g.fill(new Path2D('M-11 -1L0 -12L-6 -1ZM-2 -1L0 -12L2 -1ZM6 -1L0 -12L11 -1Z')); p.shape('M-11 -1L0 -12L11 -1Z', null); p.shape('M0 -12V-17L5 -15.400L0 -14', C.marigold, 0.5); p.shape('M-2 8V3L0 1L2 3V8Z', C.ink, 0.3); }
function crane(p: Pen): void { p.shape('M-7 8V-2H7V8Z', C.sand); p.shape('M-7 3H7M-2.500 -2V8M2.500 -2V8M-5 -2V-5M0 -2V-6M5 -2V-5', null, 0.6); p.shape('M-3 2V-24H0V2M-3 -24L0 -19L-3 -14L0 -9L-3 -4L0 1M-9 -24H17M0 -24L-1.500 -29L-9 -24M-1.500 -29L17 -24', null, 0.9); p.shape('M-10 -24H-6V-20H-10Z', C.marigold); p.shape('M13 -24V-13', null, 0.5); p.shape('M11 -13H15V-10H11Z', C.terracotta); }
function mill(p: Pen): void { const g = p.g; g.fillStyle = p.dots('#54468a', 0.8, 1.5); g.fill(new Path2D('M-9 8L16 12L14 0L8 -4Z')); p.shape('M-9 8V-2L-5 -6V-2L0 -6V-2L5 -6V-2H9V8Z', C.terracotta); g.fillStyle = C.ink; for (let i = 0; i < 5; i++) g.fillRect(-7.6 + i * 3.4, 1.5, 1.7, 3); p.shape('M5 -2L5.600 -24H8.400L9 -2Z', C.peach); g.fillStyle = C.cream; g.fillRect(5.8, -21, 2.5, 2.4); for (const [a, b, q] of [[9, -28, 2], [13, -31, 2.7], [18.5, -32, 3.2]]) { g.beginPath(); g.arc(a, b, q, 0, 7); g.fillStyle = C.cream; g.fill(); g.strokeStyle = C.ink; g.lineWidth = 0.4; g.stroke(); } }
function fountain(p: Pen): void { const g = p.g; for (const [r, c] of [[6, C.cream], [4.6, C.sea], [2, C.cream]] as const) { g.beginPath(); g.ellipse(0, 0, r, r * 0.8, 0, 0, 7); g.fillStyle = c; g.fill(); g.strokeStyle = C.ink; g.lineWidth = 0.5; g.stroke(); } p.shape('M0 -1V-6M0 -6Q-3 -9 -4 -3M0 -6Q3 -9 4 -3M0 -6Q-1.500 -9 -2 -4M0 -6Q1.500 -9 2 -4', null, 0.6, C.sky); }
function garden(p: Pen): void { const g = p.g; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fillStyle = C.leaf; g.fill(); g.strokeStyle = C.ink; g.lineWidth = 0.6; g.stroke(); g.strokeStyle = C.plaza; g.lineWidth = 1.8; g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.moveTo(0, -9); g.lineTo(0, 9); g.stroke(); tree(p, 0, 1, 4.4, C.terracotta); }
function store(p: Pen): void {
  const g = p.g; g.fillStyle = p.dots('#54468a', 0.8, 1.5); g.fill(new Path2D('M-9 10L18 15V-6L9 -10Z')); p.shape('M-9 10V3H9V10Z', C.cream); g.fillStyle = C.ink; for (const x of [-7, -2.4, 2.2]) g.fillRect(x, 5.4, 3.6, 3.2); p.shape('M-9 3V-11H9V3Z', '#ffd3df'); const n = 8; for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? C.cream : C.pink; g.fillRect(-9.5 + (i * 19) / n, 2.4, 19 / n, 2.6); } g.strokeStyle = C.ink; g.lineWidth = 0.4; g.strokeRect(-9.5, 2.4, 19, 2.6);
  p.shape('M-5.500 -13.500Q-5.500 -16.500 -2.500 -16.500H2.500Q5.500 -16.500 5.500 -13.500V-8.500Q5.500 -5.500 2.500 -5.500H-2.500Q-5.500 -5.500 -5.500 -8.500Z', C.pink); p.shape('M2.800 -13.600Q0 -15.200 -2 -13.600Q-3.400 -11.600 0 -11Q3.400 -10.200 2 -8.300Q0 -6.800 -2.800 -8.400', null, 1.7, C.cream);
}
function towers(p: Pen): void { const g = p.g; for (const [x, z, h, c] of [[-7, 2, 22, C.sky], [6, 3, 28, C.peach], [0, 11, 17, C.mint]] as const) p.at(x, z, () => { g.fillStyle = p.dots('#54468a', 0.8, 1.5); g.fill(new Path2D('M-4.500 0L10 6H18L4.500 -5Z')); p.shape(`M-4.500 0V${-h}H4.500V0Z`, c); g.fillStyle = C.ink; for (let y = 2; y < h - 1; y += 2.7) for (const a of [-3, -0.6, 1.8]) g.fillRect(a, -h + y, 1.3, 1.2); p.shape(`M-4.500 ${-h}V${-h - 5}H4.500V${-h}Z`, C.cream); p.shape(`M-1 ${-h - 2}V${-h - 5}H2.500V${-h - 2}Z`, C.violet, 0.35); }); }
function kettle(p: Pen): void { const g = p.g; p.shape('M-4 6V-3H4V6Z', C.mustard); p.shape('M-5.500 -3H5.500L4 -6H-4Z', C.leaf); p.at(0, -7, () => { p.shape('M-5 0Q-7 -8 0 -8.500Q7 -8 5 0Z', '#cfc4d6'); p.shape('M5 -2.500Q8 -4 8.500 -8L10 -7.600Q9.500 -1 4.800 .0', '#cfc4d6'); p.shape('M-4 -7.500Q-3 -14 3 -12.500Q5 -11 4 -7.500', null, 1); p.shape('M-1 -8.500a1 1 0 0 1 2 0Z', C.ink); g.fillStyle = p.dots(C.ink, 0.6, 1.2); g.fill(new Path2D('M0 0Q5 -3 4 -7.500Q6.500 -5 5 0Z')); p.shape('M9 -10Q7 -13 9.500 -15.500T9.500 -20M12.500 -11Q10.500 -14 13 -16.500', null, 0.8, C.cream); }); }
function waterTower(p: Pen): void { const g = p.g; g.fillStyle = p.dots('#54468a', 0.8, 1.5); g.fill(new Path2D('M-5 7L14 13L18 7L4 5Z')); p.shape('M-5 7L-3.500 -8M5 7L3.500 -8M0 7V-8M-4.500 1H4.500M-4 -4H4', null, 1); p.shape('M-7 -8V-15Q0 -20 7 -15V-8Q0 -4 -7 -8Z', C.sky); g.fillStyle = p.dots(C.ink, 0.5, 1.4); g.fill(new Path2D('M1 -5.500V-17Q5 -17 7 -15V-8Q4 -6 1 -5.500Z')); p.shape('M-7 -11Q0 -7.500 7 -11', null, 0.7, C.cream); }

/** Railway tiles, whichever way they run, joined across underpasses, with one train caught mid-city. */
function* viaduct(p: Pen, map: WorldMap): Generator<void> {
  const g = p.g, rail = (c: number, r: number) => { const t = c < 0 || r < 0 || c >= map.cols || r >= map.rows ? '' : map.char(c, r); return t === 'v' || t === 'u'; };
  for (let c = 0; c < map.cols; c++) for (let r = 0; r < map.rows; r++) {
    if (!rail(c, r) || rail(c, r - 1)) continue;
    let e = r; while (rail(c, e + 1)) e++;
    if (e - r < 3) continue;
    const x = c * TILE - HALF_W + 5, z0 = r === 1 ? -HALF_H : r * TILE - HALF_H, z1 = (e >= map.rows - 4 ? map.rows : e + 1) * TILE - HALF_H;
    g.fillStyle = p.dots('#54468a', 0.8, 1.5); g.fillRect(x + 3, z0 + 3, 7, z1 - z0 - 3); p.shape(`M${x - 4} ${z0}V${z1}H${x + 4}V${z0}Z`, '#cfc4d6', 0.7); yield;
    g.strokeStyle = C.violet; g.lineWidth = 0.9; g.beginPath(); for (let z = z0 + 1; z < z1; z += 2.1) { g.moveTo(x - 2.7, z); g.lineTo(x + 2.7, z); } g.stroke(); g.strokeStyle = C.ink; g.lineWidth = 0.5; g.beginPath(); for (const o of [-1.6, 1.6]) { g.moveTo(x + o, z0); g.lineTo(x + o, z1); } g.stroke();
    // arches where a road goes under
    for (let q = r; q <= e; q++) if (map.char(c, q) === 'u') { const z = q * TILE - HALF_H; g.strokeStyle = C.ink; g.lineWidth = 1.3; g.beginPath(); for (const o of [-4, 4]) { g.moveTo(x + o, z + 0.6); g.lineTo(x + o, z + 9.4); } g.stroke(); }
    const n = 5, L = 17, t0 = z0 + (z1 - z0) * 0.3; for (let i = 0; i < n; i++) { const z = t0 + i * (L + 1); g.fillStyle = p.dots('#54468a', 0.8, 1.5); g.fillRect(x + 3, z + 2, 4, L); p.shape(`M${x - 3.1} ${z}h6.200v${L}h-6.200Z`, i ? C.sky : C.terracotta, 0.6); g.fillStyle = i ? C.cream : C.mustard; g.fillRect(x - 0.9, z + 1.4, 1.8, L - 2.8); if (i) { g.fillStyle = C.ink; for (let k = 2.5; k < L - 2; k += 3) { g.fillRect(x - 2.7, z + k, 0.7, 1.6); g.fillRect(x + 2, z + k, 0.7, 1.6); } } } yield;
  }
}

export const PAW = 'M0 .9C1.300 .9 1.700 2 1.500 2.700C1.200 3.500 .5 3.200 0 3.200C-.5 3.200 -1.200 3.500 -1.500 2.700C-1.700 2 -1.300 .9 0 .9ZM-2.100 -.300a.7 1 0 1 0 .1 0ZM-.8 -1.700a.7 1 0 1 0 .1 0ZM.8 -1.700a.7 1 0 1 0 .1 0ZM2.100 -.300a.7 1 0 1 0 .1 0Z';
function paws(p: Pen, map: WorldMap, x: number, z: number, r: number): void {
  const g = p.g, paw = new Path2D(PAW); g.fillStyle = C.dog;
  // a trail that wanders round the edge of the patch, left foot, right foot
  const n = Math.round(r * 0.62); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, d = r * (0.74 + 0.16 * Math.sin(a * 5)) + (i % 2 ? 1.8 : -1.8), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (map.solid(map.col(px), map.row(pz)) || map.char(map.col(px), map.row(pz)) === 's') continue; p.at(px, pz, () => { g.fill(paw); }, a + Math.PI, 1.05); }
}
function packStamp(p: Pen, name: string, x: number, z: number): void {
  const g = p.g, s = 4.9; p.at(x, z, () => { g.font = `600 ${s}px Khand, sans-serif`; g.textAlign = 'left'; const w = g.measureText(name).width + 13, q = new Path2D(); q.roundRect(-w / 2, -4.4, w, 8.4, 1.6); g.fillStyle = C.cream; g.fill(q); g.strokeStyle = C.dog; g.lineWidth = 0.9; g.stroke(q); g.fillStyle = C.dog; g.fillText(name, -w / 2 + 9.6, 1.6); p.at(-w / 2 + 5, -0.5, () => g.fill(new Path2D(PAW)), -0.2, 1.1); }, -0.05);
}

// ---------------------------------------------------------------- sheet furniture

function title(p: Pen, sh: Sheet): void {
  const g = p.g, { x, z, w } = sh.title, u = w / 100; // drawn on a 100 wide block
  p.at(x, z, () => {
    const card = new Path2D('M4 9Q50 2 96 9L98 55Q50 62 2 55Z'); g.save(); g.translate(2.6, 3); g.fillStyle = p.dots(C.ink, 0.8, 1.7 * u); g.fill(card); g.restore(); g.save(); g.translate(-0.9, 1.1); g.fillStyle = C.terracotta; g.fill(card); g.restore();
    g.fillStyle = C.paper; g.fill(card); g.strokeStyle = C.ink; g.lineWidth = 0.7; g.stroke(card); g.lineWidth = 0.35; g.stroke(new Path2D('M6 11.200Q50 4.400 94 11.200L95.800 53.200Q50 60 4.200 53.200Z'));
    g.fillStyle = C.ink; g.textAlign = 'center'; g.font = '700 5.200px Khand, sans-serif'; g.fillText("THE RIDER'S OWN MAP OF", 50, 15.4);
    lettering(g, 'SIJJY CITY', 50, 36.4, 22, { plate: C.marigold, bend: 2.6, halo: '', gap: 0.03, fit: 84 });
    g.fillStyle = C.ink; g.font = '400 4.900px Kalam, cursive'; g.fillText('with every shortcut and every dog', 50, 44);
    const L = 100 / u; g.strokeStyle = C.ink; g.lineWidth = 0.5; const s0 = 50 - L / 2; for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? C.paper : C.ink; g.fillRect(s0 + (i * L) / 4, 46.7, L / 4, 1.5); g.strokeRect(s0 + (i * L) / 4, 46.7, L / 4, 1.5); }
    g.fillStyle = C.ink; g.font = '600 3.700px Khand, sans-serif'; g.fillText('100 metres, or six seconds if chased', 50, 52);
  }, -0.025, u);
}

function rose(p: Pen, x: number, z: number, r: number): void {
  p.at(x, z, () => { const g = p.g; g.beginPath(); g.arc(0.06, 0.07, 0.72, 0, 7); g.fillStyle = p.dots(C.ink, 0.7, 0.035 * r); g.fill(); g.beginPath(); g.arc(0, 0, 0.72, 0, 7); g.fillStyle = C.paper; g.fill(); g.strokeStyle = C.ink; g.lineWidth = 0.025; g.stroke(); g.beginPath(); g.arc(0, 0, 0.63, 0, 7); g.lineWidth = 0.012; g.stroke();
    for (let i = 0; i < 32; i++) { const a = (i / 32) * 6.283; g.beginPath(); g.moveTo(Math.cos(a) * 0.63, Math.sin(a) * 0.63); g.lineTo(Math.cos(a) * 0.72, Math.sin(a) * 0.72); g.stroke(); }
    for (const [n, o, l, c] of [[4, 0.785, 0.55, C.marigold], [4, 0, 1, C.terracotta]] as const) for (let i = 0; i < n; i++) { const a = o + i * 1.5708, P = (t: number, d: number) => `${Math.cos(t) * d} ${Math.sin(t) * d}`; g.lineJoin = 'round'; g.lineWidth = 0.02; for (const e of [-1, 1]) { const q = new Path2D(`M0 0L${P(a, l)}L${P(a + e * 0.785, 0.2)}Z`); g.fillStyle = e > 0 ? c : C.cream; g.fill(q); g.strokeStyle = C.ink; g.stroke(q); } }
    g.scale(0.01, 0.01); lettering(g, 'N', 0, -108, 42, { plate: C.marigold }); }, 0, r);
}

export const LEGEND: [string, string][] = [['you', 'You, for now'], ['up', 'Pick up here'], ['drop', 'Drop off here'], ['done', 'Delivered this run'], ['paw', 'Dogs. Let them lie']];
function legend(p: Pen, sh: Sheet): void {
  const g = p.g, { x, z, w } = sh.legend, u = w / 60;
  p.at(x, z, () => {
    const q = new Path2D('M0 2L59 0L60 44L42 45L38 43.600L20 45L1 44Z'); g.save(); g.translate(1.6, 1.8); g.fillStyle = p.dots(C.ink, 0.8, 1.7 * u); g.fill(q); g.restore(); g.fillStyle = C.paper; g.fill(q); g.strokeStyle = C.ink; g.lineWidth = 0.5; g.stroke(q);
    LEGEND.forEach(([k, s], i) => { const y = 6.6 + i * 7.9; p.at(7.5, y + 0.4, () => mark(g, k, 3)); g.textAlign = 'left'; g.fillStyle = C.ink; g.font = '600 5.200px Khand, sans-serif'; g.fillText(s, 15, y + 2.1); });
  }, 0.02, u);
}

/** One key mark, centred, about 2r tall. Shared by the legend and the live layer. */
const cut = new Map<string, Path2D>(); // each outline is parsed once
export function mark(g: G2, kind: string, r: number): void {
  g.save(); g.scale(r, r); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = C.ink; g.lineWidth = 0.22;
  const line = (d: string, fill: string | null, w = 0.22, c = C.ink) => { let q = cut.get(d); if (!q) cut.set(d, (q = new Path2D(d))); if (fill) { g.fillStyle = fill; g.fill(q); } if (w) { g.lineWidth = w; g.strokeStyle = c; g.stroke(q); } };
  if (kind === 'you') { line('M0 -1.150L.95 .95L0 .5L-.95 .95Z', C.pink, 0.55, C.cream); line('M0 -1.150L.95 .95L0 .5L-.95 .95Z', C.pink, 0.2); }
  else if (kind === 'up') { line('M-.95 -.300H.95L.75 1H-.75Z', C.marigold); line('M-.5 -.300V-.600a.5 .5 0 0 1 1 0V-.300', null, 0.26); line('M-.42 .22H.42', null, 0.2, C.cream); }
  else if (kind === 'drop') { line('M-.9 -.150L0 -1L.9 -.150V.95H-.9Z', C.mint); line('M-.25 .95V.25H.25V.95', C.ink, 0); }
  else if (kind === 'done') { g.rotate(-0.2); g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fillStyle = C.paper; g.fill(); g.strokeStyle = C.pink; g.lineWidth = 0.24; g.stroke(); line('M-.45 .02L-.1 .4L.5 -.400', null, 0.32, C.pink); }
  else { g.scale(0.34, 0.34); g.fillStyle = C.dog; g.fill(new Path2D(PAW)); }
  g.restore();
}

/** The white of the sheet, a neat double rule, plate marks, and folds where the ink has worn through. */
function* margin(p: Pen, sh: Sheet): Generator<void> {
  const g = p.g, m = 6.5, { x, z, w, h } = sh, R = rnd(77);
  g.fillStyle = C.paper; g.beginPath(); g.rect(x, z, w, h); g.rect(x + m, z + m, w - m * 2, h - m * 2); g.fill('evenodd');
  g.strokeStyle = C.ink; g.lineWidth = 1; g.strokeRect(x + m, z + m, w - m * 2, h - m * 2); g.lineWidth = 0.35; g.strokeRect(x + m - 1.5, z + m - 1.5, w - m * 2 + 3, h - m * 2 + 3);
  [C.pink, C.marigold, C.sea, C.terracotta, C.leaf, C.ink].forEach((c, i) => { g.fillStyle = c; g.fillRect(x + w / 2 - 15 + i * 5, z + h - 4.2, 4.2, 2.8); });
  for (const [a, b] of [[3.2, 3.2], [w - 3.2, 3.2], [3.2, h - 3.2], [w - 3.2, h - 3.2]]) p.at(x + a, z + b, () => { g.strokeStyle = C.ink; g.lineWidth = 0.3; g.beginPath(); g.arc(0, 0, 1.3, 0, 7); g.moveTo(-2.4, 0); g.lineTo(2.4, 0); g.moveTo(0, -2.4); g.lineTo(0, 2.4); g.stroke(); });
  yield;
  const worn = (x0: number, z0: number, x1: number, z1: number) => { const L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L;
    g.strokeStyle = '#2a205026'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(x0 + dz, z0 + dx); g.lineTo(x1 + dz, z1 + dx); g.stroke(); g.fillStyle = C.paper; g.beginPath(); for (let t = 0; t < L; t += 0.8) { if (R() < 0.35) continue; const o = (R() - 0.5) * 0.9, s = 0.2 + R() * R() * 0.8; g.rect(x0 + dx * t + dz * o, z0 + dz * t + dx * o, s + dx * 0.7, s + dz * 0.7); } g.fill(); };
  for (let i = 1; i < FOLDS; i++) { worn(x + (w * i) / FOLDS, z, x + (w * i) / FOLDS, z + h); yield; }
  worn(x, z + h / 2, x + w, z + h / 2); yield;
  for (let i = 1; i < FOLDS; i++) p.at(x + (w * i) / FOLDS, z + h / 2, () => { g.fillStyle = C.paper; g.fill(new Path2D('M0 -3Q.4 -.4 3 0Q.4 .4 0 3Q-.4 .4 -3 0Q-.4 -.4 0 -3Z')); }); // worn corners
  g.fillStyle = '#fdf6ea90'; g.beginPath(); for (let i = 0; i < (w * h) / 70; i++) { const s = 0.15 + R() * 0.35; g.rect(x + R() * w, z + R() * h, s, s); } g.fill();
}
export const FOLDS = 4;

// ---------------------------------------------------------------- minimap plate

export const MINI_PAD = 110;
/** A few flat shapes only: it is read at a glance at 18 m/s. */
export function* paintMini(g: G2, map: WorldMap): Generator<void> {
  const P = MINI_PAD / TILE, c0 = -P, r0 = -P, c1 = map.cols + P, r1 = map.rows + P, area = (f: Pred, soft = 0) => outline(f, c0, r0, c1, r1, soft, 0), pen = new Pen(g, g.getTransform().a, 0), ch = (c: number, r: number) => (inside(map, c, r) ? map.char(c, r) : ' ');
  g.fillStyle = '#c9aeb9'; g.fillRect(-HALF_W - MINI_PAD, -HALF_H - MINI_PAD, map.cols * TILE + MINI_PAD * 2, map.rows * TILE + MINI_PAD * 2);
  const sea = area((c, r) => beyond(map, c, r) === '~', 0.4); g.fillStyle = C.sea; g.fill(sea); g.save(); g.clip(sea); g.strokeStyle = C.seaLight; g.lineWidth = 7; g.stroke(sea); g.restore(); yield;
  g.fillStyle = C.sand; g.fill(area((c, r) => beyond(map, c, r) === 's', 0.3)); yield;
  const open = area((c, r) => inside(map, c, r) && !'#~vs'.includes(ch(c, r)), 0.15); g.strokeStyle = C.ink; g.lineWidth = 2.4; g.lineJoin = 'round'; g.stroke(open); g.fillStyle = C.paper; g.fill(open); yield;
  g.fillStyle = C.main; g.fill(area((c, r) => ch(c, r) === '=')); g.fillStyle = '#a9d3a0'; g.fill(area((c, r) => 'gl'.includes(ch(c, r)), 0.2)); g.fillStyle = C.plaza; g.fill(area((c, r) => !'.=glmcunwk#~vs '.includes(ch(c, r)))); g.fillStyle = C.sea; g.fill(area((c, r) => 'wk'.includes(ch(c, r)), 0.2)); yield;
  g.fillStyle = '#7d6a9c'; g.fill(area((c, r) => ch(c, r) === 'v' || ch(c, r) === 'u')); yield;
  g.fillStyle = pen.dots(C.dog, 0.42, 4); for (const d of map.dogs) { g.beginPath(); g.arc(d.x, d.z, d.r, 0, 7); g.fill(); }
}
