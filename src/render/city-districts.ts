import * as THREE from 'three';
import { COLOURS as C } from '../game/config';
import type { Rng } from '../game/rng';
import { KERB, TILE, colX, rowZ, type WorldMap } from '../world/map';
import { tree } from './city-buildings';
import { Geo, cityRng, ink, type Ink, type Layers, type SignAtlas, type V } from './city-geo';
import { printMaterial } from './print';

/**
 * The four districts south and east of the old centre: Jhinga Bandar (the fishing harbour),
 * Chandan Pol (the old town and its stepped tank), Baadal Park (glass offices and a building site)
 * and Chakkar Maidan (the fair). Everything is poured into the shared chunks; only the rides are meshes.
 */
const CREAM = ink(C.cream), INK = ink(0x4a3c74), DARK = ink(C.ink, 1, C.asphaltDark, 0.25), STONE = ink(0xd9bfae), WOOD = ink(0xa8683e), PLANK = ink(0xc98d5e), LIT = ink(0xffcf6b), RUST = ink(C.terracotta, 0.92);
const FLAG = 0xf0b58e, FLAG_B = 0xe7a07a, QUAY = 0xcbbccb, LAWN = ink(C.foliage, 1, C.mint, 0.62), LAWN_B = ink(C.foliage, 1, C.mint, 0.76), EARTH = ink(0xd79a72), DIRT = ink(0xefc08a);
const BASE: Record<string, Ink> = { o: ink(FLAG), n: ink(FLAG_B), q: ink(QUAY), j: WOOD, l: LAWN, x: EARTH, f: DIRT, a: DIRT };
/** Ground ink of a district tile, or null when the old centre paints it. Undefined ground (water, the tank) gets nothing. */
export const districtInk = (ch: string): Ink | null => BASE[ch] ?? null;
export const isWater = (ch: string): boolean => ch === '~' || ch === 'w';
/** The sunken tank in the old town: outer edge of its top step. */
export const TANK = { x0: colX(33) - 5, z0: rowZ(6) - 5, x1: colX(36) + 5, z1: rowZ(8) + 5, steps: 7, tread: 1.35, drop: 0.72 };
export const WHEEL = { x: colX(34) + 5, z: rowZ(37) + 5, y: 10.6, r: 8.6 };
export const CAROUSEL = { x: colX(38) + 5, z: rowZ(36) + 5 };
const TENT = { x: colX(30) + 5, z: rowZ(36) + 5 };
/** Office blocks: column, row, tiles wide, tiles deep, height, glass. */
const OFFICES: readonly (readonly [number, number, number, number, number, number])[] = [
  [29, 16, 2, 2, 9.4, C.sky], [32, 16, 2, 2, 7.6, C.seaLight], [29, 19, 2, 2, 7, C.lilac], [32, 19, 2, 2, 10.4, C.sky],
  [36, 16, 2, 2, 8.4, C.lilac], [40, 16, 2, 2, 10, C.seaLight], [36, 21, 2, 1, 6.6, C.sky], [40, 21, 2, 1, 6, C.lilac], [37, 23, 4, 2, 11, C.seaLight], [37, 26, 4, 1, 6.4, C.sky],
];
const SITE = { c: 30, r: 24 };
/** Mill sheds along the railway: column, row, tiles wide, tiles deep. */
const SHEDS: readonly (readonly [number, number, number, number])[] = [[16, 35, 3, 2], [20, 35, 3, 2], [16, 38, 1, 2], [18, 38, 4, 2], [24, 35, 1, 2], [26, 35, 1, 2], [4, 35, 2, 1]];

/** Blocks drawn here rather than by the house builder. */
export function reserved(c: number, r: number): boolean {
  const hit = (l: readonly (readonly number[])[]) => l.some(([x, z, w, h]) => c >= x && c < x + w && r >= z && r < z + h);
  return hit(OFFICES) || hit(SHEDS) || hit([[SITE.c, SITE.r, 2, 2]]);
}

// ------------------------------------------------------------------ ground

/** Paints one district tile. Returns false for tiles the old centre knows how to paint. */
export function districtTile(map: WorldMap, g: Geo, rng: Rng, ch: string, c: number, r: number, x0: number, z0: number): boolean {
  const x1 = x0 + TILE, z1 = z0 + TILE, y = 0.012;
  switch (ch) {
    case 'o': case 'n': { // big worn flagstones, laid on the skew row by row
      const a = ink(FLAG, 0.93), b = ink(FLAG, 1.06), d = ink(0xd99a86);
      for (let j = 0; j < 5; j++) { let x = x0; const off = (j % 2) * 0.9; x -= off; while (x < x1) { const w = 1.9 + ((x * 7.3 + z0 + j * 3.1) % 1 + 1) % 1 * 1.5, t = rng.next(), lo = Math.max(x0, x), hi = Math.min(x1, x + w); if (hi - lo > 0.3 && t < 0.62) g.flat(lo + 0.07, z0 + j * 2 + 0.07, hi - 0.07, z0 + j * 2 + 1.93, y, t < 0.26 ? a : t < 0.5 ? b : d); x += w; } }
      return true;
    }
    case 'q': {
      const j = ink(QUAY, 0.86), oil = ink(QUAY, 0.8);
      for (const k of [0, 5]) { g.flat(x0 + k, z0, x0 + k + 0.1, z1, y, j); g.flat(x0, z0 + k, x1, z0 + k + 0.1, y, j); }
      if (rng.chance(0.55)) g.flat(x0 + (rng.chance(0.5) ? 0.1 : 5), z0 + (rng.chance(0.5) ? 0.1 : 5), x0 + 5 + (rng.chance(0.5) ? 0 : 5), z0 + 10, y * 0.6, ink(QUAY, 1.05));
      if (rng.chance(0.5)) g.blob(rng.range(x0 + 2, x1 - 2), rng.range(z0 + 2, z1 - 2), rng.range(0.8, 2.2), rng.range(0.6, 1.4), 0.018, rng.chance(0.4) ? ink(C.sea, 1, QUAY, 0.62) : oil, rng, 11, 0.3);
      return true;
    }
    case 'j': {
      const along = isWater(map.char(c, r - 1)) && isWater(map.char(c, r + 1)); // planks lie across the way you ride
      for (let i = 0; i < 12; i++) { const k = (i * 10) / 12, t = rng.next(), col = ink(0xc98d5e, 0.9 + t * 0.24); along ? g.flat(x0 + k + 0.05, z0 - 0.95, x0 + k + 0.78, z1 + 0.95, 0.06, col) : g.flat(x0 - 0.95, z0 + k + 0.05, x1 + 0.95, z0 + k + 0.78, 0.06, col); }
      return true;
    }
    case 'l': {
      for (let i = 0; i < 4; i++) if (i % 2) g.flat(x0 + i * 2.5, z0, x0 + i * 2.5 + 2.5, z1, y, LAWN_B);
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = map.char(c + dc, r + dr); if (n !== '.' && n !== '=') continue; const e = 0.3; dc ? g.flat(dc > 0 ? x1 - e : x0, z0, dc > 0 ? x1 : x0 + e, z1, 0.03, CREAM) : g.flat(x0, dr > 0 ? z1 - e : z0, x1, dr > 0 ? z1 : z0 + e, 0.03, CREAM); }
      if (rng.chance(0.3)) for (let i = 0; i < 5; i++) g.disc(rng.range(x0 + 1, x1 - 1), rng.range(z0 + 1, z1 - 1), 0.17, 0.025, ink(rng.pick([C.mustard, C.offwhite, C.lilac])), 5);
      return true;
    }
    case 'x': {
      for (let i = 0; i < 3; i++) { const rx = rng.range(1.2, 3.4), rz = rng.range(0.8, 2); g.blob(rng.range(x0 + rx, x1 - rx), rng.range(z0 + rz, z1 - rz), rx, rz, y + i * 0.002, ink(0xd79a72, i % 2 ? 1.08 : 0.88), rng, 12, 0.34); }
      for (const o of [3, 4.7]) for (let i = 0; i < 8; i++) if (rng.chance(0.8)) g.flat(x0 + i * 1.25, z0 + o, x0 + i * 1.25 + 0.7, z0 + o + 0.42, 0.02, ink(0xb87a5c));
      return true;
    }
    case 'f': case 'a': {
      for (let i = 0; i < 2; i++) { const rx = rng.range(1, 3), rz = rng.range(0.7, 1.8); g.blob(rng.range(x0 + rx, x1 - rx), rng.range(z0 + rz, z1 - rz), rx, rz, y + i * 0.002, ink(0xefc08a, i ? 1.05 : 0.93), rng, 12, 0.34); }
      const bits = [C.terracotta, C.sky, C.marigold, C.mint, C.lilac, C.offwhite];
      for (let i = 0; i < 7; i++) { const x = rng.range(x0 + 0.5, x1 - 0.5), z = rng.range(z0 + 0.5, z1 - 0.5), a = rng.range(0, 3); g.tri([x, 0.025, z], [x + Math.cos(a) * 0.36, 0.025, z + Math.sin(a) * 0.36], [x + Math.sin(a) * 0.2, 0.025, z - 0.24], ink(rng.pick(bits))); }
      return true;
    }
    default: return false;
  }
}

/** Quay walls: coping, a dark face dropping to the water, foam at its foot, bollards and old tyres. */
function quays(map: WorldMap, L: Layers): void {
  const G = L.ground, rng = cityRng(50), face = ink(0x5a4a80), wet = ink(C.sea, 0.72), foam = ink(C.paint, 1, C.seaLight, 0.3);
  for (let r = 14; r < map.rows; r++) for (let c = 2; c < map.cols; c++) {
    const ch = map.char(c, r), site = ch === 'q' || ch === 'j' || ch === 'l'; if (!site) continue;
    const top = ch === 'q' ? ink(QUAY, 1.08) : ch === 'j' ? null : ink(0xe8d6c6), x = colX(c), z = rowZ(r);
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!isWater(map.char(c + dc, r + dr))) continue;
      const yaw = Math.atan2(dc, dr); G.at(x, 0, z, yaw); // local +Z points over the water
      const e = 5 + KERB - 0.04, end = (k: number, far: number) => (isWater(map.char(c + k * dr, r - k * dc)) ? far : 5), l = -end(-1, e), m = end(1, e), lf = -end(-1, e + 0.75), mf = end(1, e + 0.75); // turn outer corners, stop at inner ones
      if (top) G.flat(l, 4.9, m, e, 0.07, top);
      G.flat(lf, e, mf, e + 0.75, 0.034, dr > 0 ? face : ink(0x4a3c74)); G.flat(lf, e + 0.75, mf, e + 1.15, 0.03, wet);
      for (let u = l; u < m - 0.6; u += 1.1) if (rng.chance(0.72)) G.flat(u, e + 1.1 + rng.range(-0.05, 0.12), Math.min(m, u + rng.range(0.4, 0.95)), e + 1.3 + rng.range(0, 0.1), 0.036, foam);
      const s = L.d(x, z).at(x, 0, z, yaw);
      if (ch === 'q') { for (const u of [-2.6, 2.6]) { s.cyl(u, 0.07, e - 0.4, 0.2, 0.26, 0.5, 7, DARK, ink(C.mustard)); s.disc(u + 1.5, e + 0.28, 0.46, 0.08, DARK, 9); s.disc(u + 1.5, e + 0.28, 0.2, 0.09, face, 7); } }
      else if (ch === 'j') for (const u of [-4.2, 0, 4.2]) { s.cyl(u, 0, e - 0.1, 0.22, 0.22, 0.85, 6, WOOD, ink(0xe9c79a)); }
      s.at(0, 0, 0);
    }
  }
  G.at(0, 0, 0);
}

export function ramps(map: WorldMap, L: Layers): void {
  const lo = ink(C.mustard), hi = ink(C.mustard, 1, C.paint, 0.4), side = ink(0xb5793f), arrow = ink(C.terracotta);
  for (const k of map.ramps) {
    const s = L.s(k.x, k.z).at(k.x, 0.02, k.z, k.h), lit = L.g(k.x, k.z).at(k.x, 0.02, k.z, k.h) /* reads at night */, w = k.width / 2, n = 8, Y = (t: number) => k.rise * (1 + t / k.len);
    for (let i = 0; i < n; i++) { const a = -k.len + (i * k.len) / n, b = a + k.len / n; s.quad([-w, Y(b), b], [w, Y(b), b], [w, Y(a), a], [-w, Y(a), a], i === n - 1 ? DARK : i % 2 ? lo : hi); }
    for (const e of [-1, 1]) e > 0 ? s.tri([w, 0, -k.len], [w, k.rise, 0], [w, 0, 0], side) : s.tri([-w, 0, -k.len], [-w, 0, 0], [-w, k.rise, 0], side);
    s.quad([-w, 0, k.back], [w, 0, k.back], [w, k.rise, 0], [-w, k.rise, 0], side);
    lit.quad([-w, Y(0) + 0.03, 0], [w, Y(0) + 0.03, 0], [w, Y(-0.4) + 0.03, -0.4], [-w, Y(-0.4) + 0.03, -0.4], LIT); // the lip and both edges glow, so the whole wedge shows after dark
    for (const e of [-w, w - 0.22]) lit.quad([e, Y(-0.4) + 0.03, -0.4], [e + 0.22, Y(-0.4) + 0.03, -0.4], [e + 0.22, 0.03, -k.len], [e, 0.03, -k.len], LIT);
    for (const o of [-4.2, -2.3]) { const y = (t: number) => Y(t) + 0.03; for (const e of [-1, 1]) { const q: V[] = [[0, y(o + 1.3), o + 1.3], [e * 1.6, y(o), o], [e * 1.6, y(o - 0.75), o - 0.75], [0, y(o + 0.55), o + 0.55]]; e > 0 ? lit.quad(q[0], q[1], q[2], q[3], arrow) : lit.quad(q[3], q[2], q[1], q[0], arrow); } }
    s.at(0, 0, 0); lit.at(0, 0, 0);
    const f = L.l(k.x, k.z).at(k.x, 0, k.z, k.h).sway(1, 2.6, 0.12); // a flag each side, so a kicker reads from a block away
    for (const e of [-1, 1]) { L.s(k.x, k.z).at(k.x, 0, k.z, k.h).cyl(e * (w + 0.25), 0, 0, 0.07, 0.05, 3, 5, CREAM, null); f.tri([e * (w + 0.25), 3, 0], [e * (w + 0.25), 2, 0], [e * (w + 1.5), 2.5, -0.3], ink(e > 0 ? C.terracotta : C.marigold)); }
    f.at(0, 0, 0); L.s(k.x, k.z);
  }
}

// ------------------------------------------------------------------ shared pieces

/** Painted gateway over a road. The board leans back toward the camera. */
export function gate(L: Layers, atlas: SignAtlas, x: number, z: number, name: string, post: number, bg: number, fg: number, drop: number, half = 5.72): void {
  const s = L.s(x, z), g = L.g(x, z), p = ink(post), t = ink(C.terracotta), w = Math.min(half - 0.6, 5.2);
  for (const e of [-half, half]) { s.cbox(x + e, 0, z, 0.7, 5.4, 0.7, p); s.cbox(x + e, 1.6, z, 0.78, 0.5, 0.78, CREAM); s.cbox(x + e, 3.4, z, 0.78, 0.5, 0.78, CREAM); s.at(x + e, 5.4, z, Math.PI / 4); s.cyl(0, 0, 0, 0.65, 0.02, 1.1, 4, t, null); s.at(0, 0, 0); }
  s.box(x - half, 5, z - 0.2, x + half, 5.3, z + 0.35, t); s.quad([x - w, 5.2, z + 0.3], [x + w, 5.2, z + 0.3], [x + w, 7.3, z - 0.9], [x - w, 7.3, z - 0.9], INK); s.quad([x + w, 5.2, z + 0.28], [x - w, 5.2, z + 0.28], [x - w, 7.3, z - 0.92], [x + w, 7.3, z - 0.92], INK);
  g.quad([x - w + 0.15, 5.3, z + 0.33], [x + w - 0.15, 5.3, z + 0.33], [x + w - 0.15, 7.2, z - 0.75], [x - w + 0.15, 7.2, z - 0.75], ink(0xffffff), atlas.sign(name, bg, fg, drop));
  for (let u = -half + 0.9; u < half - 0.5; u += 1.2) g.cbox(x + u, 4.72, z + 0.2, 0.26, 0.26, 0.26, ink(0xffe2a0));
}

/** A string of bulbs, or of paper flags, slung between two points. */
function string(L: Layers, a: V, b: V, sag: number, bulbs: boolean, seed = 0): void {
  const s = L.s(a[0], a[2]), l = L.l(a[0], a[2]), g = L.g(a[0], a[2]), d = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(4, Math.round(d / (bulbs ? 1.5 : 1.1))), hues = [C.marigold, C.mint, C.terracotta, C.sky, C.offwhite, C.lilac];
  s.wire(a, b, sag, 0.065, INK, 8);
  for (let i = 1; i < n; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, y = a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t);
    if (bulbs) g.cbox(x, y - 0.2, z, 0.24, 0.24, 0.24, ink(i % 3 ? 0xffe2a0 : 0xffb84a)); else { const ex = ((b[0] - a[0]) / d) * 0.42, ez = ((b[2] - a[2]) / d) * 0.42; l.sway(y, y - 0.6, 0.13); l.tri([x - ex, y, z - ez], [x + ex, y, z + ez], [x + 0.2, y - 0.7, z + 0.25], ink(hues[(i + seed) % 6])); } }
}

/** Little striped stall: a counter, a lit back wall and an awning seen from above. */
function stall(map: WorldMap, L: Layers, x: number, z: number, yaw: number, hue: number, solid = true): void {
  const s = L.s(x, z).at(x, 0, z, yaw), g = L.g(x, z).at(x, 0, z, yaw), a = ink(hue), n = 6;
  s.box(-1.7, 0, -1.1, 1.7, 1, 1, ink(hue, 0.85), CREAM); for (const u of [-1.6, 1.6]) for (const v of [-1.1, 1.1]) s.cbox(u, 1, v, 0.1, 1.8, 0.1, INK);
  g.quad([-1.5, 1.05, -0.9], [1.5, 1.05, -0.9], [1.5, 2.5, -1], [-1.5, 2.5, -1], LIT);
  for (let i = 0; i < n; i++) { const u = -2 + (i * 4) / n, k = i % 2 ? CREAM : a; s.quad([u, 2.55, 1.6], [u + 4 / n, 2.55, 1.6], [u + 4 / n, 3.35, 0], [u, 3.35, 0], k); s.quad([u + 4 / n, 2.55, -1.6], [u, 2.55, -1.6], [u, 3.35, 0], [u + 4 / n, 3.35, 0], k); s.wall(u, 2.25, u + 4 / n, 2.55, 1.6, k); }
  s.at(0, 0, 0); g.at(0, 0, 0);
  const c = Math.abs(Math.cos(yaw)) > 0.5; if (solid) map.extras.push(c ? { x0: x - 1.8, z0: z - 1.2, x1: x + 1.8, z1: z + 1.2 } : { x0: x - 1.2, z0: z - 1.8, x1: x + 1.2, z1: z + 1.8 });
}

/** Long shed with a saw-tooth roof: glass to the north, sheet to the south. */
function shed(map: WorldMap, L: Layers, c: number, r: number, w: number, d: number, hue: number, mark: boolean): void {
  const a = map.boxes[r * map.cols + c]!, b = map.boxes[(r + d - 1) * map.cols + c + w - 1]!, x0 = a.x0, z0 = a.z0, x1 = b.x1 - (map.solid(c + w, r) ? 0.3 : 0), z1 = b.z1, h = 4.6, s = L.s((x0 + x1) / 2, (z0 + z1) / 2), t = L.d((x0 + x1) / 2, (z0 + z1) / 2), wall = ink(hue, 0.92), sheet = [ink(0x9fb4c4), ink(0x8aa0b6)], n = Math.max(2, Math.round((z1 - z0) / 4.4)), k = (z1 - z0) / n;
  s.box(x0, 0, z0, x1, h, z1, wall, wall, 't'); s.box(x0 - 0.06, 0, z0 - 0.06, x1 + 0.06, 0.6, z1 + 0.06, ink(hue, 0.7));
  for (let i = 0; i < n; i++) { const a0 = z0 + i * k, m = Math.max(1, Math.round((x1 - x0) / 1.5)), u = (x1 - x0) / m; // each tooth falls toward the viewer
    for (let j = 0; j < m; j++) s.quad([x0 + j * u, h, a0 + k], [x0 + (j + 1) * u, h, a0 + k], [x0 + (j + 1) * u, h + 1.7, a0], [x0 + j * u, h + 1.7, a0], sheet[j % 2]);
    for (let j = 0; j < m; j++) s.quad([x0 + (j + 1) * u, h, a0], [x0 + j * u, h, a0], [x0 + j * u, h + 1.6, a0], [x0 + (j + 1) * u, h + 1.6, a0], ink(j % 2 ? 0x5f8fb5 : 0x8fc4e6)); // the glass
    s.tri([x1, h, a0 + k], [x1, h, a0], [x1, h + 1.7, a0], wall); s.tri([x0, h, a0], [x0, h, a0 + k], [x0, h + 1.7, a0], wall); s.box(x0 - 0.1, h + 1.6, a0 - 0.12, x1 + 0.1, h + 1.8, a0 + 0.14, CREAM);
    if ((i + c) % 2) { const v = x0 + (x1 - x0) * 0.3; t.quad([v, h + 0.45, a0 + k * 0.76], [v + 2, h + 0.45, a0 + k * 0.76], [v + 2, h + 1.32, a0 + k * 0.26], [v, h + 1.32, a0 + k * 0.26], ink(0xc0765a)); } }
  const m = Math.max(1, Math.floor((x1 - x0) / 4.4)), u = (x1 - x0) / m; for (let i = 0; i < m; i++) { const v = x0 + u * (i + 0.5); for (let j = 0; j < 7; j++) t.wall(v - 1.4, 0.1 + j * 0.4, v + 1.4, 0.5 + j * 0.4, z1 + 0.04, ink(j % 2 ? 0x9d92bd : 0x8679ab)); t.box(v - 1.6, 2.95, z1, v + 1.6, 3.1, z1 + 0.7, CREAM); }
  if (!map.solid(c, r - 1)) { t.at((x0 + x1) / 2, 0, z0, Math.PI); for (let i = 0; i < m; i++) { const v = u * (i + 0.5) - (x1 - x0) / 2; for (let j = 0; j < 7; j++) t.wall(v - 1.4, 0.1 + j * 0.4, v + 1.4, 0.5 + j * 0.4, 0.08, ink(j % 2 ? 0x9d92bd : 0x8679ab)); t.box(v - 1.6, 2.95, 0, v + 1.6, 3.1, 0.7, CREAM); } t.at(0, 0, 0); } // and the same shutters on the north side
  if (mark) { s.cyl(x1 - 2.4, h, z0 + 2.2, 1, 0.75, 7.5, 10, RUST, null); s.cyl(x1 - 2.4, h + 5.6, z0 + 2.2, 0.86, 0.82, 0.8, 10, CREAM, null); s.cyl(x1 - 2.4, h + 7.5, z0 + 2.2, 0.95, 0.95, 0.35, 10, INK, DARK); }
}

// ------------------------------------------------------------------ harbour

function trawler(L: Layers, x: number, z: number, yaw: number, hull: number, band: number, cabin: number): void {
  const s = L.s(x, z).at(x, -0.05, z, yaw), st: [number, number, number][] = [[-5.2, 1.5, 1.35], [-3, 1.95, 1.15], [0, 2.05, 1.1], [2.8, 1.6, 1.35], [5.6, 0.08, 2.1]];
  for (let i = 0; i < 4; i++) { const [za, wa, ha] = st[i], [zb, wb, hb] = st[i + 1];
    for (const e of [-1, 1]) { const P = (zz: number, w: number, h: number, k: number): V => [e * w * (0.72 + 0.28 * k), 0.05 + h * k, zz], q = (k0: number, k1: number, c: number) => { const a = P(za, wa, ha, k0), b = P(zb, wb, hb, k0), d = P(zb, wb, hb, k1), g = P(za, wa, ha, k1); e > 0 ? s.quad(b, a, g, d, ink(c)) : s.quad(a, b, d, g, ink(c)); }; q(0, 0.6, hull); q(0.6, 1, band);
      const ia: V = [e * wa * 0.88, ha, za], ib: V = [e * wb * 0.88, hb, zb], oa: V = [e * wa, ha + 0.12, za], ob: V = [e * wb, hb + 0.12, zb]; e > 0 ? s.quad(ia, oa, ob, ib, CREAM) : s.quad(oa, ia, ib, ob, CREAM); }
    s.quad([-wa * 0.88, 0.75, za], [-wb * 0.88, 0.8, zb], [wb * 0.88, 0.8, zb], [wa * 0.88, 0.75, za], i % 2 ? PLANK : ink(0xd9a272)); }
  s.wall(-1.5, 0, 1.5, 1.4, -5.2, ink(band)); s.quad([1.5, 0, -5.2], [-1.5, 0, -5.2], [-1.5, 1.4, -5.2], [1.5, 1.4, -5.2], ink(band));
  s.cbox(0, 0.75, -2.6, 2.3, 1.9, 2.5, ink(cabin), CREAM); s.cbox(0, 2.65, -2.6, 2.7, 0.16, 2.9, ink(band)); for (const e of [-0.6, 0.6]) s.wall(e - 0.4, 1.65, e + 0.4, 2.35, -1.33, DARK);
  s.cbox(0, 0.8, 1.6, 0.18, 5, 0.18, INK); s.cbox(0, 5.2, 1.6, 2.4, 0.1, 0.1, INK); s.cbox(1, 0.8, 0.2, 0.7, 0.55, 0.7, ink(C.sky), CREAM); s.cbox(-0.9, 0.8, 0.6, 0.8, 0.5, 0.8, ink(C.marigold), CREAM);
  s.wire([0, 5.7, 1.6], [0, 2.2, 5.4], 0.2, 0.05, INK, 4); s.wire([0, 5.7, 1.6], [0, 2.8, -3.4], 0.2, 0.05, INK, 4);
  const l = L.l(x, z).at(x, 0, z, yaw).sway(4, 5.6, 0.12); for (let i = 0; i < 4; i++) { const t = i / 4; l.tri([0, 5.5 - t * 2.6, 1.8 + t * 3], [0, 5.2 - t * 2.6, 2.4 + t * 3], [0.55, 5 - t * 2.6, 2 + t * 3], ink([C.marigold, C.offwhite, C.terracotta, C.sky][i])); }
  s.at(0, 0, 0); l.at(0, 0, 0);
}

function harbour(map: WorldMap, L: Layers, atlas: SignAtlas): void {
  const rng = cityRng(51), hues = [[C.sea, C.offwhite, C.mustard], [C.terracotta, C.offwhite, C.sky], [C.mustard, C.sea, C.offwhite], [0x3f78a8, C.marigold, C.mint], [C.foliage, C.cream, C.terracotta], [C.lilac, C.terracotta, C.offwhite]];
  const berth = (i: number, x: number, z: number, yaw: number) => trawler(L, x, z, yaw, hues[i % 6][0], hues[i % 6][1], hues[i % 6][2]);
  [[-105.6, 213, 0], [-105.4, 243.5, 0.05], [-94.8, 218, Math.PI], [-94.6, 244, Math.PI + 0.04], [-65.2, 212, 0.03], [-65.4, 244.5, 0], [-46.4, 244, Math.PI], [-128, 217, 0.2], [-100, 264.5, 1.52], [-62, 265, -1.6]].forEach(([x, z, y], i) => berth(i, x, z, y));
  // the crane: straddles the east quay, jib out over the basin with a net of fish on the hook
  const X = -35, Z = 220, s = L.s(X, Z), y = ink(C.mustard), yd = ink(C.mustard, 0.82), H = 9;
  for (const a of [-2.6, 2.6]) for (const b of [-2.6, 2.6]) { s.tube([[X + a, 0, Z + b], [X + a * 0.6, H, Z + b * 0.6]], [0.34, 0.26], 4, b > 0 ? y : yd); s.cbox(X + a, 0, Z + b, 1, 0.5, 1, DARK); map.extras.push({ x0: X + a - 0.5, z0: Z + b - 0.5, x1: X + a + 0.5, z1: Z + b + 0.5 }); }
  for (const h of [3.2, 6.2]) { const k = 2.6 - (h / H) * 1.04; for (const e of [-1, 1]) { s.box(X - k, h, Z + e * k - 0.12, X + k, h + 0.24, Z + e * k + 0.12, y); s.box(X + e * k - 0.12, h, Z - k, X + e * k + 0.12, h + 0.24, Z + k, y); } }
  s.cbox(X, H, Z, 4.2, 0.4, 4.2, INK, ink(0x6b5a94)); s.cbox(X + 0.8, H + 0.4, Z, 3.2, 2.3, 2.6, y, CREAM); s.wall(X + 0.4, H + 1.2, X + 1.8, H + 2.2, Z + 1.32, DARK); s.cbox(X + 4.2, H + 0.8, Z, 2.6, 1.5, 2.2, DARK, INK);
  const tip: V = [X - 17, H + 5, Z + 1.2]; for (const e of [-0.8, 0.8]) { s.tube([[X - 0.8, H + 1.2, Z + e], [tip[0], tip[1], tip[2] + e * 0.3]], [0.24, 0.16], 4, y); s.tube([[X - 0.8, H + 2.6, Z + e], [tip[0], tip[1] + 0.5, tip[2] + e * 0.3]], [0.16, 0.12], 4, yd); } for (let i = 1; i < 10; i++) { const t = i / 10, x = X - 0.8 + (tip[0] - X + 0.8) * t, h = H + 1.2 + (tip[1] - H - 1.2) * t; s.box(x - 0.1, h, Z + 1.2 * t - 0.8 + t * 0.5, x + 0.1, h + 0.16, Z + 1.2 * t + 0.8 - t * 0.5, i % 2 ? CREAM : y); }
  s.tube([tip, [tip[0], 4, tip[2]]], [0.06, 0.06], 4, INK); s.lump(tip[0], 3.2, tip[2], 1.2, 1.2, 1.2, ink(C.seaLight), ink(C.sea), rng, 1);
  // containers and ice boxes, stacked where a rider can use them as walls
  for (const [x, z, k, top] of [[-21.7, 206.5, C.terracotta, C.sky], [-21.7, 214, C.sea, 0], [-90.2, 201.8, C.marigold, 0], [-42, 251.7, C.sky, C.mustard]] as const) { const e = L.s(x, z), w = x < -80 || z > 250 ? 6.4 : 2.6, d = w > 3 ? 2.6 : 6.4; for (let j = 0; j < (top ? 2 : 1); j++) { const h = ink(j ? top : k), o = j * 0.3; e.cbox(x + o, j * 2.5, z, w, 2.45, d, h, ink(j ? top : k, 1.08)); for (let i = 0; i < 8; i++) w > 3 ? e.box(x + o - w / 2 + 0.3 + i * 0.75, j * 2.5 + 2.45, z - d / 2, x + o - w / 2 + 0.5 + i * 0.75, j * 2.5 + 2.55, z + d / 2, ink(j ? top : k, 0.86)) : e.box(x + o - w / 2, j * 2.5 + 2.45, z - d / 2 + 0.3 + i * 0.75, x + o + w / 2, j * 2.5 + 2.55, z - d / 2 + 0.5 + i * 0.75, ink(j ? top : k, 0.86)); } map.extras.push({ x0: x - w / 2, z0: z - d / 2, x1: x + w / 2, z1: z + d / 2 }); }
  map.extras.push({ x0: -23, z0: 209.5, x1: -20.4, z1: 211 }); // the slot between two containers is narrower than a scooter
  // nets spread to dry and the morning's catch laid out in rows
  const G = L.ground; for (const [x, z, w, d, k] of [[-66, 205, 8, 5, C.sea], [-104, 256, 9, 4.6, C.terracotta], [-28, 236, 5, 8, C.foliage]] as const) { for (let i = 0; i <= w; i += 0.8) G.stroke([[x + i - w / 2, z - d / 2], [x + i - w / 2 + 0.7, z], [x + i - w / 2 + 0.2, z + d / 2]], 0.09, 0.05, ink(k)); for (let j = 0; j <= d; j += 0.8) G.stroke([[x - w / 2, z + j - d / 2], [x, z + j - d / 2 + 0.3], [x + w / 2, z + j - d / 2]], 0.09, 0.052, ink(k)); for (let i = 0; i < 9; i++) G.disc(x - w / 2 + (i * w) / 8, z + d / 2 + 0.2, 0.24, 0.056, ink(C.marigold), 6); }
  for (const [x, z] of [[-80, 203.5], [-52, 203.6], [-84, 256]]) { G.flat(x - 2.6, z - 1.5, x + 2.6, z + 1.5, 0.045, ink(C.sky)); for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) { const a = x - 2.2 + i * 0.55, b = z - 1 + j; G.tri([a, 0.055, b - 0.32], [a - 0.13, 0.055, b + 0.1], [a + 0.13, 0.055, b + 0.1], ink(i % 3 ? C.offwhite : C.peach)); G.tri([a, 0.055, b + 0.05], [a - 0.13, 0.055, b + 0.36], [a + 0.13, 0.055, b + 0.36], ink(C.lilac)); } }
  gate(L, atlas, -45, 200.4, 'JHINGA BANDAR', C.sea, C.sea, 0xfff1d8, 0x0f5f66, 6);
  for (const [a, b] of [[-114, -100], [-100, -86], [-72, -58]] as const) string(L, [a, 5, 262.4], [b, 5, 262.4], 1, true); for (const x of [-114, -100, -86, -72, -58, -44]) { L.s(x, 262.4).cyl(x, 0, 259.6, 0.12, 0.09, 5.1, 5, INK, null); } string(L, [-86, 5, 259.6], [-72, 5, 259.6], 1, false); string(L, [-58, 5, 259.6], [-44, 5, 259.6], 1, false, 2);
  // a stubby harbour light on the corner of the mole, cousin of the big one up the beach
  const q = L.s(-117, 261); q.cyl(-118.6, 0, 258.8, 1.5, 1.35, 0.8, 10, STONE); for (let i = 0; i < 3; i++) q.cyl(-118.6, 0.8 + i * 1.3, 258.8, 1 - i * 0.12, 0.88 - i * 0.12, 1.3, 10, i % 2 ? CREAM : ink(C.foliage), null); L.g(0, 0).cyl(-118.6, 4.7, 258.8, 0.5, 0.5, 0.8, 8, LIT, null); q.cyl(-118.6, 5.5, 258.8, 0.8, 0.05, 0.8, 8, ink(C.foliage)); map.extras.push({ x0: -122, z0: 257.6, x1: -117.2, z1: 262 }); // out to the water: a scooter cannot fit behind it
}

// ------------------------------------------------------------------ old town

function oldTown(map: WorldMap, L: Layers, atlas: SignAtlas): void {
  const { x0, z0, x1, z1, steps, tread, drop } = TANK, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, s = L.s(cx, cz), t = L.d(cx, cz), inks = [ink(0xf7dcc0), ink(0xeec09a)], rise = [ink(0xb9786e), ink(0x9d6472)];
  for (let i = 0; i < steps; i++) { // seven steps down to the water, each a frame inside the last
    const a = i * tread + 1, b = a + tread, y = -i * drop + (i ? 0 : 0.12), yb = -(i + 1) * drop, f = t, X0 = x0 + a, X1 = x1 - a, Z0 = z0 + a, Z1 = z1 - a, u0 = x0 + b, u1 = x1 - b, v0 = z0 + b, v1 = z1 - b, k = inks[i % 2];
    f.flat(X0, Z0, X1, v0, y, k); f.flat(X0, v1, X1, Z1, y, k); f.flat(X0, v0, u0, v1, y, k); f.flat(u1, v0, X1, v1, y, k);
    f.quad([u0, yb, v0], [u1, yb, v0], [u1, y, v0], [u0, y, v0], rise[i % 2]); f.quad([u0, yb, v1], [u0, yb, v0], [u0, y, v0], [u0, y, v1], rise[1]); f.quad([u1, yb, v0], [u1, yb, v1], [u1, y, v1], [u1, y, v0], rise[0]);
    // the little diamond stairs that zig-zag down the walls
    if (i) for (let p = u0 + 2 + (i % 2) * 2; p < u1 - 1.5; p += 4) { f.flat(p - 0.7, v0 - tread, p + 0.7, v0, y + 0.02, CREAM); f.flat(p - 0.7, v1, p + 0.7, v1 + tread, y + 0.02, CREAM); }
    if (i) for (let p = v0 + 2 + (i % 2) * 2; p < v1 - 1.5; p += 4) { f.flat(u0 - tread, p - 0.7, u0, p + 0.7, y + 0.02, CREAM); f.flat(u1, p - 0.7, u1 + tread, p + 0.7, y + 0.02, CREAM); }
  }
  for (const q of [[x0, z0, x1, z0 + 1], [x0, z1 - 1, x1, z1], [x0, z0, x0 + 1, z1], [x1 - 1, z0, x1, z1]]) L.ground.flat(q[0], q[1], q[2], q[3], 0.006, ink(FLAG));
  // rim wall and corner kiosks
  const RW = ink(0xf0a58a), a = 0.98; for (const q of [[x0 + a, z0 + a, x1 - a, z0 + a + 0.45], [x0 + a, z1 - a - 0.45, x1 - a, z1 - a], [x0 + a, z0 + a, x0 + a + 0.45, z1 - a], [x1 - a - 0.45, z0 + a, x1 - a, z1 - a]]) s.box(q[0], 0, q[1], q[2], 0.75, q[3], RW, CREAM);
  for (const [x, z] of [[x0 + 2.2, z0 + 2.2], [x1 - 2.2, z0 + 2.2], [x0 + 2.2, z1 - 2.2], [x1 - 2.2, z1 - 2.2]]) { s.cbox(x, 0, z, 2.9, 0.9, 2.9, RW, CREAM); for (const e of [-1, 1]) for (const f of [-1, 1]) s.cbox(x + e, 0.9, z + f, 0.26, 2, 0.26, CREAM); s.cbox(x, 2.9, z, 2.9, 0.25, 2.9, CREAM); s.cyl(x, 3.15, z, 1.25, 0.95, 0.7, 12, ink(C.terracotta), null); s.cyl(x, 3.85, z, 0.95, 0.08, 0.7, 12, ink(C.terracotta, 1.08), null); s.cyl(x, 4.5, z, 0.09, 0.02, 0.6, 5, ink(C.marigold)); }
  // the pavilion in the middle, reflected in nothing but legend
  const wy = -steps * drop; s.cbox(cx, wy, cz, 5.4, 1.1, 4.6, STONE, CREAM); for (const e of [-1.9, 1.9]) for (const f of [-1.5, 1.5]) s.cbox(cx + e, wy + 1.1, cz + f, 0.4, 2.7, 0.4, CREAM);
  for (let i = 0; i < 4; i++) s.cbox(cx, wy + 3.8 + i * 0.8, cz, 5.2 - i * 1.25, 0.8, 4.4 - i * 1.05, ink([C.terracotta, C.mustard, C.terracotta, C.mustard][i]), ink([0xf0a070, C.cream, 0xf0a070, C.cream][i])); s.cyl(cx, wy + 7, cz, 0.35, 0.02, 1.1, 6, ink(C.marigold));
  const G = L.d(cx, cz); for (const [x, z, k] of [[cx - 7, cz + 2, 0.8], [cx + 6.4, cz - 2.3, 0.7], [cx + 8, cz + 2.6, 0.55], [cx - 5.4, cz - 2.8, 0.6]]) { G.disc(x, z, k, wy + 0.09, ink(C.foliage), 9); G.disc(x + 0.9, z + 0.4, k * 0.7, wy + 0.1, LAWN, 8); G.disc(x, z, k * 0.36, wy + 0.14, ink(C.peach), 6); }
  // festoons across the tank, corner to corner, and over the lanes
  string(L, [x0 + 2.2, 4.4, z0 + 2.2], [cx, wy + 7.6, cz], 0.5, false); string(L, [x1 - 2.2, 4.4, z0 + 2.2], [cx, wy + 7.6, cz], 0.5, false, 2); string(L, [x0 + 2.2, 4.4, z1 - 2.2], [cx, wy + 7.6, cz], 0.5, true); string(L, [x1 - 2.2, 4.4, z1 - 2.2], [cx, wy + 7.6, cz], 0.5, true);
  gate(L, atlas, colX(29), -20.8, 'CHANDAN POL', 0x4f7fc4, 0x3a5fae, 0xfff1d8, 0x2a2050); gate(L, atlas, colX(38), -20.8, 'CHANDAN POL', 0x4f7fc4, 0x3a5fae, 0xfff1d8, 0x2a2050);
  gate(L, atlas, colX(34), -130.8, 'SAAT SEEDHI KUND', C.terracotta, C.terracotta, 0xfff1d8, 0x2a2050);
  // rangoli on the flagstones where the lanes meet
  const R = L.ground, rang = (x: number, z: number, k: number, h: number[]) => { R.disc(x, z, k, 0.03, CREAM, 20); R.disc(x, z, k * 0.9, 0.034, ink(h[0]), 8); R.ring(x, z, k * 0.5, k * 0.62, 0.038, CREAM, 16); R.disc(x, z, k * 0.42, 0.04, ink(h[1]), 8); for (let i = 0; i < 8; i++) { const a = i * 0.7854; R.disc(x + Math.sin(a) * k * 0.76, z + Math.cos(a) * k * 0.76, k * 0.1, 0.042, ink(h[1]), 6); } };
  rang(colX(29), rowZ(7), 3.2, [C.terracotta, C.marigold]); rang(colX(40), rowZ(7), 3.2, [0x4f7fc4, C.mustard]); rang(colX(34), rowZ(4), 2.7, [C.foliage, C.marigold]); rang(colX(38), rowZ(10), 2.7, [C.terracotta, C.sky]); rang(colX(33), rowZ(10), 2.2, [0x4f7fc4, C.offwhite]);
}

/** Two crooked slivers of house squeezing every alley, with washing strung between them. */
function alleys(map: WorldMap, L: Layers): void {
  const rng = cityRng(53);
  for (const t of map.alleys()) for (const [i, b] of t.walls.entries()) {
    const blue = t.r < 13, hue = blue ? rng.pick([0x7fa8e0, 0x9dbcf0, C.cream]) : rng.pick([C.terracotta, C.peach, C.mustard]), h = rng.range(3.4, 5), x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, s = L.s(x, z), in0 = 0.15;
    s.box(b.x0, 0, b.z0, b.x1, h, b.z1, ink(hue, 0.95), ink(blue ? 0xc3d2ee : 0xd7c4c4)); s.box(b.x0 - 0.05, 0, b.z0, b.x1 + 0.05, 0.5, b.z1, ink(hue, 0.72)); s.box(b.x0 + in0, h, b.z0 + in0, b.x1 - in0, h + 0.35, b.z0 + 0.4, CREAM); s.box(b.x0 + in0, h, b.z1 - 0.4, b.x1 - in0, h + 0.35, b.z1, CREAM);
    if (!i && t.along === 'z') { const w = t.walls[1]; string(L, [b.x1, 3.3, z + rng.range(-3, 3)], [w.x0, 3.3, z + rng.range(-3, 3)], 0.35, false, t.c); }
    // painted posts at the mouth: this way for two wheels only
    if (map.char(t.c, t.r + 1) !== 'n') { const e = i ? b.x0 + 0.05 : b.x1 - 0.05; s.cyl(e, 0, b.z1 + 0.5, 0.2, 0.2, 1.1, 7, ink(C.terracotta), CREAM); s.cyl(e, 0.5, b.z1 + 0.5, 0.22, 0.22, 0.25, 7, CREAM, null); }
  }
}

// ------------------------------------------------------------------ tech park

function cloud(g: Geo, x: number, z: number, k: number, y: number, col: Ink): void { for (const [a, b, r] of [[-1.1, 0.2, 0.75], [-0.25, -0.35, 1], [0.8, -0.05, 0.8], [1.45, 0.3, 0.5], [0, 0.35, 0.7]]) g.disc(x + a * k, z + b * k, r * k, y, col, 14); }
function techPark(map: WorldMap, L: Layers, atlas: SignAtlas): void {
  const rng = cityRng(54);
  OFFICES.forEach(([c, r, w, d, h, hue], n) => {
    const a = map.boxes[r * map.cols + c]!, b = map.boxes[(r + d - 1) * map.cols + c + w - 1]!, { x0, z0 } = a, { x1, z1 } = b, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, s = L.s(cx, cz), t = L.d(cx, cz), g = L.g(cx, cz), glass = [ink(hue), ink(hue, 0.86), ink(hue, 1, C.cream, 0.35)], frame = ink(C.offwhite);
    s.box(x0, 0, z0, x1, h, z1, ink(hue, 0.8), ink(0xe9e2ee)); s.box(x0 - 0.35, 0, z0 - 0.35, x1 + 0.35, 0.3, z1 + 0.35, frame);
    const m = Math.round((x1 - x0) / 2.3), u = (x1 - x0) / m, f = Math.floor(h / 2.1), v = (h - 0.7) / f;
    for (let i = 0; i < m; i++) for (let j = 0; j < f; j++) { const lit = rng.chance(0.22), q = lit ? g : t; q.wall(x0 + i * u + 0.1, 0.4 + j * v, x0 + (i + 1) * u - 0.1, 0.4 + (j + 1) * v - 0.18, z1 + 0.05, lit ? LIT : glass[(i + j * 2 + n) % 3]); }
    t.at(cx, 0, z0, Math.PI); for (let i = 0; i < m; i++) for (let j = 0; j < f; j++) t.wall(i * u + 0.1 - (x1 - x0) / 2, 0.4 + j * v, (i + 1) * u - 0.1 - (x1 - x0) / 2, 0.4 + (j + 1) * v - 0.18, 0.05, glass[(i * 2 + j + n) % 3]); t.at(0, 0, 0);
    for (const [x, yaw] of [[x0 - 0.05, -Math.PI / 2], [x1 + 0.05, Math.PI / 2]] as const) { const k = Math.round((z1 - z0) / 2.6), o = (z1 - z0) / k; t.at(x, 0, cz, yaw); for (let i = 0; i < k; i++) for (let j = 0; j < f; j++) t.wall(-(z1 - z0) / 2 + i * o + 0.1, 0.4 + j * v, -(z1 - z0) / 2 + (i + 1) * o - 0.1, 0.4 + (j + 1) * v - 0.18, 0, glass[(i * 2 + j + n) % 3]); t.at(0, 0, 0); }
    for (const q of [[x0, z0, x1, z0 + 0.4], [x0, z1 - 0.4, x1, z1 + 0.08], [x0, z0, x0 + 0.4, z1], [x1 - 0.4, z0, x1, z1]]) s.box(q[0], h, q[1], q[2], h + 0.5, q[3], frame);
    // roofs differ: a logo, a garden, a helipad, rows of panels
    const roof = n % 4, y = h + 0.03;
    if (roof === 0) { t.ring(cx, cz, 5.6, 6, y, ink(C.sea), 28); t.disc(cx, cz, 5.4, y, ink(hue, 1, C.cream, 0.4), 28); cloud(t, cx, cz + 0.3, 2.3, y + 0.03, ink(C.offwhite)); }
    else if (roof === 1) { t.flat(x0 + 1.2, z0 + 1.2, x1 - 1.2, z1 - 1.2, y, LAWN); t.ring(cx, cz, 2.2, 3.1, y + 0.02, CREAM, 20); for (let i = 0; i < 6; i++) s.lump(rng.range(x0 + 2, x1 - 2), h + 0.5, i % 2 ? z0 + 2 : z1 - 2, 1, 0.85, 1, ink(C.foliage), ink(C.foliageDark), rng, 1); }
    else if (roof === 2) { const R = Math.min(x1 - x0, z1 - z0) * 0.34; t.disc(cx, cz, R, y, ink(0x8d83ad), 24); t.ring(cx, cz, R * 0.86, R * 0.95, y + 0.02, ink(C.mustard), 28); for (const e of [-1, 1]) t.flat(cx + e * R * 0.36 - 0.25, cz - R * 0.45, cx + e * R * 0.36 + 0.25, cz + R * 0.45, y + 0.03, CREAM); t.flat(cx - R * 0.36, cz - 0.25, cx + R * 0.36, cz + 0.25, y + 0.03, CREAM); }
    else for (let i = 0; i < Math.floor((x1 - x0 - 2) / 3.4); i++) for (let j = 0; j < Math.floor((z1 - z0 - 1.4) / 2.6); j++) { const X = x0 + 1.4 + i * 3.4, Z = z0 + 2.6 + j * 2.6; s.quad([X, h + 0.15, Z], [X + 2.9, h + 0.15, Z], [X + 2.9, h + 0.95, Z - 1.5], [X, h + 0.95, Z - 1.5], ink(0x3a5a8c)); for (let k = 0; k < 4; k++) s.quad([X + 0.3 + k * 0.7, h + 0.19, Z - 0.05], [X + 0.38 + k * 0.7, h + 0.19, Z - 0.05], [X + 0.38 + k * 0.7, h + 0.98, Z - 1.45], [X + 0.3 + k * 0.7, h + 0.98, Z - 1.45], ink(C.sky)); }
    if (roof !== 1) for (const e of [0, 1.7]) s.cbox(x1 - 1.6 - e, h, z0 + 1.4, 1.3, 0.9, 1.1, ink(0xcfc4d6), ink(0xf6eef2));
  });
  // clipped trees and round hedges down the boulevard, never in the way of a wheel
  for (let r = 15; r < 27; r++) for (let c = 28; c < 42; c++) { if (map.char(c, r) !== 'l' || (r > 17 && r < 21 && c > 36)) continue; const x = colX(c), z = rowZ(r); for (const e of [-1, 1]) { if (!map.solid(c + e, r) || map.char(c + e, r) !== '#') continue; const X = x + e * 4.7; if ([...map.drops, ...map.pickups].some((p) => Math.hypot(p.doorX - X, p.doorZ - z) < 5)) continue; if ((c + r) % 2) L.l(X, z).lump(X, 0.5, z, 0.8, 0.8, 0.8, ink(C.foliage), ink(C.foliageDark), rng, 1); else tree(L.s(X, z), L.l(X, z), X, z, 0.7, rng, 'neem'); } }
  cloud(L.ground, colX(31) + 5, rowZ(18), 2.6, 0.03, ink(C.offwhite)); cloud(L.ground, colX(38) + 5, rowZ(25), 2.6, 0.03, ink(C.offwhite));
  gate(L, atlas, colX(35), 0.6, 'BAADAL PARK', C.offwhite, 0xfdf6ea, 0x1f7f8f, 0x9fd8d0);
  site(map, L, atlas);
}

function site(map: WorldMap, L: Layers, atlas: SignAtlas): void {
  const rng = cityRng(55), a = map.boxes[SITE.r * map.cols + SITE.c]!, e = map.boxes[(SITE.r + 1) * map.cols + SITE.c + 1]!, { x0, z0 } = a, { x1, z1 } = e, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, s = L.s(cx, cz), con = ink(0xc6b8c6), slab = ink(0xddd0da), bar = ink(0x9a4a38);
  s.flat(x0, z0, x1, z1, 0.03, ink(0xb8a6b4));
  for (let f = 0; f < 3; f++) { const y = f * 3; const back = f < 2 ? z1 : z0 + (z1 - z0) * 0.5; for (const u of [0, 1, 2, 3]) for (const v of [0, 1, 2]) { const X = x0 + 0.6 + (u * (x1 - x0 - 1.2)) / 3, Z = z0 + 0.6 + (v * (z1 - z0 - 1.2)) / 2; if (Z > back + 0.5) { for (const k of [-0.12, 0.12]) s.cbox(X + k, y, Z, 0.06, 0.9, 0.06, bar); continue; } s.cbox(X, y, Z, 0.55, 3, 0.55, con); } if (f < 2 || true) s.box(x0, y + 2.75, z0, x1, y + 3, back, con, slab); }
  for (let i = 0; i < 8; i++) s.cbox(x0 + 1 + i * 2.3, 9, z0 + 0.7, 0.07, 1, 0.07, bar); s.cbox(x0 + 4, 9, z0 + 4.5, 3, 0.7, 1.4, ink(0xc9684a), ink(0xdb8565)); s.cbox(x1 - 4, 6, z1 - 3.5, 2.6, 0.9, 1.6, ink(C.sky), CREAM);
  for (let i = 0; i < 9; i++) s.box(x0 - 0.1 + i * 2.25, 0, z1 + 0.05, x0 + i * 2.25 + 0.05, 6.4, z1 + 0.15, ink(0xc79a5a)); for (const y of [1.6, 3.4, 5.2]) s.box(x0 - 0.2, y, z1 + 0.12, x1 + 0.2, y + 0.12, z1 + 0.22, ink(0xc79a5a));
  L.g(cx, cz).quad([cx - 4.4, 3.2, z1 + 0.3], [cx + 4.4, 3.2, z1 + 0.3], [cx + 4.4, 5.3, z1 + 0.24], [cx - 4.4, 5.3, z1 + 0.24], ink(0xffffff), atlas.sign('READY SINCE 2019', C.mustard, 0x2a2050, 0xe2603f, 1));
  // tower crane
  const X = colX(28) + 5, Z = rowZ(24) + 5, H = 16, y = ink(C.marigold), yd = ink(C.marigold, 0.8), q = L.s(X, Z); q.cbox(X, 0, Z, 3.2, 0.8, 3.2, con, slab); map.extras.push({ x0: X - 1.6, z0: Z - 1.6, x1: X + 1.6, z1: Z + 1.6 });
  for (const u of [-0.6, 0.6]) for (const v of [-0.6, 0.6]) q.cbox(X + u, 0.8, Z + v, 0.18, H, 0.18, v > 0 ? y : yd); for (let i = 0; i < 10; i++) { const h = 1 + i * 1.6; q.quad([X - 0.6, h, Z + 0.7], [X - 0.45, h, Z + 0.7], [X + 0.6, h + 1.5, Z + 0.7], [X + 0.45, h + 1.5, Z + 0.7], y); q.cbox(X, h, Z, 1.35, 0.12, 1.35, yd); }
  q.cbox(X + 0.9, H, Z + 0.4, 1.4, 1.5, 1.6, CREAM, ink(C.terracotta)); q.cbox(X, H + 1.6, Z, 0.35, 2.6, 0.35, y);
  for (let i = 0; i < 12; i++) { const u = X - 5 + i * 2; q.box(u, H + 1.3, Z - 0.5, u + 2, H + 1.45, Z - 0.32, y); q.box(u, H + 1.3, Z + 0.32, u + 2, H + 1.45, Z + 0.5, y); q.box(u, H + 2, Z - 0.08, u + 2, H + 2.14, Z + 0.08, yd); q.box(u + 0.9, H + 1.32, Z - 0.5, u + 1.1, H + 1.44, Z + 0.5, i % 2 ? CREAM : y); } q.cbox(X - 4.4, H + 0.1, Z, 1.6, 1.4, 1.6, con); q.wire([X, H + 4.2, Z], [X + 18, H + 2.1, Z], 0.1, 0.07, INK, 3); q.wire([X, H + 4.2, Z], [X - 4.6, H + 2, Z], 0.1, 0.07, INK, 3); q.tube([[X + 13, H + 1.3, Z], [X + 13, 9.4, Z]], [0.05, 0.05], 3, INK); q.cbox(X + 13, 8.6, Z, 2.4, 0.5, 1.2, ink(0xc9684a));
  // pipes under the jump, sand, bricks, fence
  const pz = rowZ(26), p = L.s(185, pz); for (let i = 0; i < 3; i++) for (let k = 0; k < (i === 1 ? 2 : 1); k++) { const u = 184.3 + i * 1.2 + 0, h = k ? 1 : 0; p.at(u, h + 0.55, pz); for (let j = 0; j < 9; j++) { const A = (j / 9) * 6.2832, B = ((j + 1) / 9) * 6.2832; p.quad([Math.cos(A) * 0.56, Math.sin(A) * 0.56, 2.3], [Math.cos(A) * 0.56, Math.sin(A) * 0.56, -2.3], [Math.cos(B) * 0.56, Math.sin(B) * 0.56, -2.3], [Math.cos(B) * 0.56, Math.sin(B) * 0.56, 2.3], j % 2 ? con : slab); p.tri([0, 0, 2.32], [Math.cos(A) * 0.5, Math.sin(A) * 0.5, 2.32], [Math.cos(B) * 0.5, Math.sin(B) * 0.5, 2.32], DARK); } p.at(0, 0, 0); }
  for (const [x, z, k] of [[140, 81.6, 1], [150, 82, 0.8], [190, 81.6, 1.1], [170, 82, 0.8]]) { L.s(x, z).lump(x, 0, z, 2.4 * k, 1.5 * k, 1.9 * k, ink(C.sand), ink(C.sand, 0.86), rng, 1); map.extras.push({ x0: x - 1.6 * k, z0: z - 1.2 * k, x1: x + 1.6 * k, z1: z + 1.2 * k }); }
  // an excavator resting by the gate, and a mixer that never stops being about to start
  { const x = 190, z = 100, h = 2.356, m = L.s(x, z).at(x, 0, z, h); for (const e of [-1.1, 1.1]) { m.cbox(e, 0, 0, 0.7, 0.9, 3.6, DARK, INK); } m.cbox(0, 0.9, 0, 2.5, 0.3, 2.4, INK); m.cbox(0, 1.2, -0.5, 2.6, 1.3, 2.4, y, ink(C.marigold, 1.06)); m.cbox(-0.6, 1.2, 0.9, 1.1, 2, 1.2, CREAM, yd); m.wall(-1, 2, -0.2, 3, 1.52, DARK); m.tube([[0.6, 1.8, 0.6], [0.6, 4.6, 2]], [0.3, 0.24], 5, y); m.tube([[0.6, 4.6, 2], [0.6, 1.9, 3]], [0.24, 0.18], 5, yd); m.cbox(0.6, 1, 3.1, 1.2, 1, 0.9, DARK, INK); m.at(0, 0, 0); map.extras.push({ x0: x - 2.4, z0: z - 2.4, x1: x + 2.4, z1: z + 2.4 }); }
  { const x = 160, z = 81.9, m = L.s(x, z).at(x, 0, z, 0.5); m.cbox(0, 0.3, 0, 2, 0.4, 1.2, INK); for (const e of [-0.8, 0.8]) m.cbox(e, 0, 0.7, 0.6, 0.7, 0.25, DARK); m.cyl(0, 0.8, 0, 0.6, 1.05, 0.8, 9, ink(C.sky), null); m.cyl(0, 1.6, 0, 1.05, 0.55, 0.8, 9, ink(C.sky, 0.85), DARK); m.at(0, 0, 0); map.extras.push({ x0: x - 1.1, z0: z - 1, x1: x + 1.1, z1: z + 1 }); }
  for (const [c, r] of [[28, 23], [29, 23], [31, 23], [32, 23], [33, 23]]) { const x = colX(c), z = rowZ(r) - 4.7, f = L.s(x, z); for (let i = 0; i < 5; i++) f.box(x - 4.6 + i * 1.8, 0.1, z - 0.06, x - 3 + i * 1.8, 1.5, z + 0.06, ink(i % 2 ? C.sea : C.offwhite, 0.95)); }
}

// ------------------------------------------------------------------ the fair

function fair(map: WorldMap, L: Layers, atlas: SignAtlas): void {
  const G = L.ground, { x, z } = TENT, s = L.s(x, z), n = 20, R = 8.8, RED = ink(C.terracotta), poles: V[] = [];
  // big top: twenty gores of canvas, the loudest thing in the south of the city
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, k = i % 2 ? CREAM : RED, kd = i % 2 ? ink(C.cream, 0.88) : ink(C.terracotta, 0.85), P = (t: number, r: number, y: number): V => [x + Math.sin(t) * r, y, z + Math.cos(t) * r]; s.quad(P(a, R - 0.4, 0), P(b, R - 0.4, 0), P(b, R, 3.4), P(a, R, 3.4), kd); s.quad(P(a, R + 0.5, 3.1), P(b, R + 0.5, 3.1), P(b, R * 0.52, 5.9), P(a, R * 0.52, 5.9), k); s.quad(P(a, R * 0.52, 5.9), P(b, R * 0.52, 5.9), P(b, 0.5, 9.6), P(a, 0.5, 9.6), k); s.tri(P(a, R + 0.5, 3.1), P((a + b) / 2, R + 0.6, 2.2), P(b, R + 0.5, 3.1), i % 2 ? RED : CREAM); }
  s.cyl(x, 9.4, z, 0.6, 0.6, 0.4, 8, ink(C.marigold)); s.cyl(x, 9.8, z, 0.09, 0.06, 3, 5, INK, null); const l = L.l(x, z).sway(0, 13, 0.3); l.tri([x, 12.8, z], [x, 11.2, z], [x + 2.6, 12, z + 0.5], ink(C.marigold));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832 + 0.2; s.wire([x + Math.sin(a) * (R + 0.4), 3.1, z + Math.cos(a) * (R + 0.4)], [x + Math.sin(a) * (R + 2.2), 0.05, z + Math.cos(a) * (R + 2.2)], 0, 0.06, INK, 1); }
  // painted rings under the rides
  for (const [q, r] of [[WHEEL, 13.4], [CAROUSEL, 11]] as const) { G.ring(q.x, q.z, r - 0.5, r, 0.028, CREAM, 40); for (let i = 0; i < 24; i++) if (i % 2) G.ring(q.x, q.z, r - 1.5, r - 0.7, 0.028, ink([C.terracotta, C.marigold, C.sea][i % 3]), 1, (i / 24) * 6.2832, ((i + 1) / 24) * 6.2832); }
  G.ring(TENT.x, TENT.z, 11.2, 11.7, 0.028, CREAM, 40);
  // wheel towers, carousel plinth
  const W = L.s(WHEEL.x, WHEEL.z), st = ink(C.sea), sd = ink(C.sea, 0.8);
  for (const e of [-1.6, 1.6]) { for (const o of [-5.6, 5.6]) W.tube([[WHEEL.x + o, 0, WHEEL.z + e * 1.7], [WHEEL.x, WHEEL.y, WHEEL.z + e]], [0.42, 0.32], 5, e > 0 ? st : sd); W.cbox(WHEEL.x, 3.4, WHEEL.z + e * 1.45, 7.8, 0.28, 0.28, st); } W.cbox(WHEEL.x, 0, WHEEL.z, 15, 0.7, 7.4, ink(C.lilac), ink(0xdccbea)); W.cbox(WHEEL.x + 5, 0.7, WHEEL.z + 2.6, 2, 2, 1.6, RED, CREAM);
  { const c = CAROUSEL, k = L.s(c.x, c.z); k.cyl(c.x, 0, c.z, 8, 8, 0.55, 28, ink(C.sea), ink(0xf6d9a0)); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832, b = a + 0.3927; if (i % 2) L.d(c.x, c.z).ring(c.x, c.z, 5.6, 7.9, 0.57, ink(C.peach), 2, a, b); } k.cyl(c.x, 0.55, c.z, 1.1, 1, 3.4, 10, ink(C.mustard), null); }
  // stalls round the edge, their awnings facing in
  const hue = [C.marigold, C.sea, C.terracotta, C.mustard, C.foliage, C.lilac, C.sky];
  [[140, 201.8], [150, 201.8], [160, 201.8], [170, 201.8], [220, 201.8], [230, 201.8], [240, 201.8], [250, 201.8]].forEach(([a, b], i) => stall(map, L, a, b, 0, hue[i % 7])); [[220, 240, -Math.PI / 2], [268.4, 230, -Math.PI / 2], [268.4, 240, -Math.PI / 2]].forEach(([a, b, y], i) => stall(map, L, a, b, y, hue[(i + 3) % 7]));
  // light poles with bulbs slung between them, and the arch
  for (const [pn, ps] of [[132, 132], [162, 168], [188, 202], [212, 218], [238, 240], [268, 268]]) for (const pz of [207.4, 249]) { const px = pz < 220 ? pn : ps; poles.push([px, 6.4, pz]); L.s(px, pz).cyl(px, 0, pz, 0.16, 0.1, 6.6, 6, CREAM, null); L.g(px, pz).cbox(px, 6.6, pz, 0.6, 0.6, 0.6, LIT); map.extras.push({ x0: px - 0.2, z0: pz - 0.2, x1: px + 0.2, z1: pz + 0.2 }); }
  for (let i = 0; i + 2 < poles.length; i += 2) { string(L, poles[i], poles[i + 2], 1.4, true); if (i !== 2) string(L, poles[i + 1], poles[i + 3], 1.4, true); if (i !== 2) string(L, poles[i], poles[i + 3], 2, false, i); }
  slide(map, L, 250, 240); for (const [a, b] of [[214, 210], [160, 214], [196, 212], [258, 222], [146, 243]] as const) balloons(L, a, b);
  for (const [a, b, h] of [[152, 245, 0.2], [226, 246, -0.1], [214, 240, 0.5]] as const) hayRing(L, a, b, h);
  gate(L, atlas, 205, 200.5, 'CHAKKAR MAIDAN', C.marigold, C.terracotta, 0xfff1d8, 0x2a2050, 6.4);
  // the stunt: three retired autos between two kickers, and a hoop of bulbs to fly through
  const z0 = rowZ(39); for (const [i, u] of [180.6, 184, 187.4].entries()) { const a = L.s(u, z0).at(u, 0, z0, 0.06 * (i - 1)); a.box(-1.05, 0.35, -1.6, 1.05, 1.15, 1.6, ink(C.foliage), ink(C.foliage)); a.box(-0.95, 1.15, -1.3, 0.95, 1.95, 1, DARK, DARK); a.box(-1.1, 1.95, -1.5, 1.1, 2.15, 1.2, ink([C.marigold, C.mustard, C.marigold][i]), ink([C.marigold, C.mustard, C.marigold][i], 1.05)); a.flat(-0.5, -0.9, 0.5, 0.7, 2.18, CREAM); for (const e of [-1, 1]) a.cbox(e * 0.95, 0, 1, 0.25, 0.7, 0.7, DARK); a.at(0, 0, 0); }
  const hoop = L.g(184, z0), hs = L.s(184, z0); for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.2832, b = ((i + 1) / 20) * 6.2832, P = (t: number, r: number): V => [184, 4.3 + Math.cos(t) * r, z0 + Math.sin(t) * r]; hs.quad(P(a, 3), P(b, 3), P(b, 3.35), P(a, 3.35), RED); hs.quad(P(b, 3), P(a, 3), P(a, 3.35), P(b, 3.35), RED); const q = P(a, 3.17); hoop.cbox(q[0], q[1] - 0.18, q[2], 0.4, 0.36, 0.36, ink(i % 2 ? 0xffe2a0 : 0xffae1f)); } for (const e of [-3.2, 3.2]) hs.cbox(184, 0, z0 + e, 0.24, 4.3, 0.24, CREAM);
}

/** Helter-skelter: a striped tower with a chute wound round it. */
function slide(map: WorldMap, L: Layers, x: number, z: number): void {
  const s = L.s(x, z), n = 26, R = (y: number) => 2.7 - y * 0.13; map.extras.push({ x0: x - 3, z0: z - 3, x1: x + 3, z1: z + 3 }); L.ground.disc(x, z, 5.4, 0.026, ink(C.sky), 26); L.ground.ring(x, z, 5.4, 5.9, 0.028, CREAM, 26);
  for (let j = 0; j < 5; j++) s.cyl(x, j * 1.8, z, R(j * 1.8), R(j * 1.8 + 1.8), 1.8, 14, j % 2 ? CREAM : ink(C.sea), null); s.cyl(x, 9, z, 2.3, 0.05, 2.4, 12, ink(C.terracotta), null); s.cyl(x, 11.2, z, 0.12, 0.05, 1.4, 4, CREAM, null);
  for (let i = 0; i < n; i++) { const a = i * 0.42, b = a + 0.42, y0 = 0.4 + (i / n) * 7.6, y1 = 0.4 + ((i + 1) / n) * 7.6, P = (t: number, y: number, o: number, u = 0): V => [x + Math.sin(t) * (R(y) + o), y + u, z + Math.cos(t) * (R(y) + o)], k = ink(i % 4 < 2 ? C.marigold : C.mustard); s.quad(P(a, y0, 1.5), P(b, y1, 1.5), P(b, y1, 0), P(a, y0, 0), k); s.quad(P(a, y0, 1.5), P(b, y1, 1.5), P(b, y1, 1.5, 0.45), P(a, y0, 1.5, 0.45), ink(C.terracotta)); s.quad(P(b, y1, 1.5), P(a, y0, 1.5), P(a, y0, 1.5, 0.45), P(b, y1, 1.5, 0.45), ink(C.terracotta)); }
}
function balloons(L: Layers, x: number, z: number): void {
  const s = L.s(x, z), l = L.l(x, z).sway(1.5, 4.4, 0.22), rng = cityRng(Math.round(x + z)), hue = [C.terracotta, C.marigold, C.sky, C.mint, C.lilac, C.mustard]; s.cbox(x, 0, z, 0.7, 0.9, 0.5, ink(C.sea), CREAM);
  for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.32 * Math.sqrt(i) * 1.15, y = 3.6 - r * 0.7 + rng.range(-0.15, 0.15); l.lump(x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0.42, 0.5, 0.42, ink(hue[i % 6]), ink(hue[i % 6], 0.8), rng, 1); } s.cyl(x, 0.9, z, 0.05, 0.03, 2.5, 4, INK, null);
}
function hayRing(L: Layers, x: number, z: number, h: number): void { const s = L.d(x, z); for (let i = 0; i < 4; i++) { s.at(x + (i % 2) * 2.4 - 1.2, 0, z + (i >> 1) * 1.2 - 0.6, h + (i % 3) * 0.12); s.cbox(0, 0, 0, 1.9, 0.75, 0.95, ink(C.mustard, 0.85), ink(C.mustard, 1.04)); for (const u of [-0.5, 0.5]) s.cbox(u, 0.74, 0, 0.09, 0.03, 0.97, ink(0xb5793f)); } s.at(0, 0, 0); }

/** Things that make the old lanes feel used: a worn runner, cloth shades slung wall to wall, neems in round plinths, copper pots. */
function lanes(map: WorldMap, L: Layers): void {
  const rng = cityRng(56), G = L.ground, run = ink(0xf9cfa6), edge = ink(0xc98274), hue = [C.marigold, C.terracotta, C.offwhite, C.mint, C.mustard, C.lilac, C.sky], old = (c: number, r: number) => map.char(c, r) === 'o', wall = (c: number, r: number) => map.char(c, r) === '#';
  for (let r = 3; r < 13; r++) for (let c = 28; c < 42; c++) {
    if (!old(c, r)) continue; const x = colX(c), z = rowZ(r), ns = wall(c - 1, r) && wall(c + 1, r), ew = wall(c, r - 1) && wall(c, r + 1);
    // drains and a paler track down the middle, turning the plain into streets
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (wall(c + dc, r + dr) || map.char(c + dc, r + dr) === 'k') { G.at(x, 0, z, Math.atan2(dc, dr)); G.flat(-5, 3.5, 5, 3.85, 0.022, edge); for (let i = 0; i < 4; i++) G.flat(-4.6 + i * 2.5, 3.95, -2.9 + i * 2.5, 4.05, 0.022, CREAM); G.at(0, 0, 0); }
    if (r === 4 || r === 10) for (let i = 0; i < 5; i++) { G.flat(x - 5 + i * 2 + 0.1, z - 1.3, x - 3 + i * 2 - 0.1, z - 0.1, 0.02, i % 2 ? run : ink(0xf5c090)); G.flat(x - 6 + i * 2 + 0.1, z + 0.1, x - 4 + i * 2 - 0.1, z + 1.3, 0.02, i % 2 ? ink(0xf5c090) : run); }
    if ((ns || ew) && (c * 3 + r) % 2 === 0) { // shades
      for (let i = 0; i < 3; i++) { const l = L.l(x, z).at(x, 0, z, ns ? 0 : Math.PI / 2).sway(3.8, 5.4, 0.1), v = -3.4 + i * 3.3, k = ink(hue[(i + c + r) % 7]), t = rng.range(-0.7, 0.7); const P: V[] = [[-4.3, 4.5, v - 1], [0, 3.9, v - 1 + t], [4.3, 4.5, v - 1 + t], [4.3, 4.6, v + 1 + t], [0, 4, v + 1], [-4.3, 4.6, v + 1]]; l.quad(P[5], P[4], P[1], P[0], k); l.quad(P[4], P[3], P[2], P[1], k); l.at(0, 0, 0); }
    }
  }
  const spots: [number, number][] = [[colX(31) - 1, rowZ(10) + 3.2], [colX(36) + 2, rowZ(4) - 3.2], [colX(35), rowZ(10) + 3.2], [colX(41) + 1, rowZ(4) - 3.2], [colX(28) + 2, rowZ(10) + 3.2], [colX(30) + 3, rowZ(4) - 3.2]]; // against the shop fronts, off the middle of the lane
  for (const [i, [x, z]] of spots.entries()) { if ([...map.drops, ...map.pickups].some((p) => Math.hypot(p.x - x, p.z - z) < 5 || Math.hypot(p.doorX - x, p.doorZ - z) < 5) || map.breakers.some((b) => Math.hypot(b.x - x, b.z - z) < 5)) continue; const s = L.s(x, z); s.cyl(x, 0, z, 1.35, 1.2, 0.7, 10, ink(i % 2 ? 0x4f7fc4 : C.terracotta), CREAM); tree(s, L.l(x, z), x, z, 1.15, rng, i % 3 ? 'neem' : 'flame'); map.extras.push({ x0: x - 1.1, z0: z - 1.1, x1: x + 1.1, z1: z + 1.1 }); }
  for (const [x, z, h] of [[colX(32) - 3.2, rowZ(5) - 2.4, 0], [colX(37) + 3.2, rowZ(9) + 2.2, 1], [colX(32) - 3.2, rowZ(8), 2], [colX(37) + 3.2, rowZ(6), 3]] as const) stall(map, L, x, z, Math.PI / 2, hue[h]);
}

/** Static parts of all four districts. */
export function buildDistricts(map: WorldMap, L: Layers, atlas: SignAtlas): void { for (const _ of districtSteps(map, L, atlas)); }
export function* districtSteps(map: WorldMap, L: Layers, atlas: SignAtlas): Generator<void> {
  L.ground.flat(-131, 186, -119.5, 202, 0.004, ink(C.sand)); // the last corner of beach, behind the mole
  quays(map, L); yield; ramps(map, L); yield; harbour(map, L, atlas); yield; oldTown(map, L, atlas); yield; lanes(map, L); yield; alleys(map, L); yield; techPark(map, L, atlas); yield; fair(map, L, atlas); yield;
  const hue = [C.terracotta, C.peach, C.mustard, C.terracotta, C.lilac, C.peach, C.sky]; SHEDS.forEach(([c, r, w, d], i) => shed(map, L, c, r, w, d, hue[i], i === 1 || i === 3));
}

/** The rides that turn: the big wheel and the merry-go-round. Off when out of sight, so they cost nothing elsewhere. */
export class Rides {
  readonly group = new THREE.Group();
  private wheel: THREE.Mesh; private cars: THREE.InstancedMesh; private top: THREE.Mesh; private m = new THREE.Matrix4(); private t = 0;
  constructor() {
    const g = new Geo(false, false, false), wb = new Geo(false, false, false), tb = new Geo(false, false, false), R = WHEEL.r, N = 12, a1 = ink(C.terracotta), a2 = CREAM, bulb = ink(0xffe2a0);
    for (const z of [-1.1, 1.1]) for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.2832, b = ((i + 1) / 24) * 6.2832, P = (t: number, r: number, o = 0): V => [Math.sin(t) * r, Math.cos(t) * r, z + o]; const k = i % 2 ? a1 : a2; g.quad(P(b, R - 0.45), P(a, R - 0.45), P(a, R), P(b, R), k); g.quad(P(a, R, -0.2), P(b, R, -0.2), P(b, R), P(a, R), k); g.quad(P(b, R - 0.45, -0.2), P(a, R - 0.45, -0.2), P(a, R - 0.45), P(b, R - 0.45), k); g.quad(P(b, R * 0.5), P(a, R * 0.5), P(a, R * 0.5 + 0.2), P(b, R * 0.5 + 0.2), ink(C.mustard)); const q = P(a, R - 0.22); wb.cbox(q[0], q[1] - 0.16, z + (z > 0 ? 0.1 : -0.1), 0.32, 0.32, 0.24, bulb); }
    for (let i = 0; i < N; i++) { const a = (i / N) * 6.2832; for (const z of [-1.1, 1.1]) g.tube([[0, 0, z], [Math.sin(a) * R, Math.cos(a) * R, z]], [0.13, 0.1], 4, i % 2 ? ink(C.sea) : ink(C.marigold)); g.tube([[Math.sin(a) * R, Math.cos(a) * R, -1.3], [Math.sin(a) * R, Math.cos(a) * R, 1.3]], [0.1, 0.1], 4, INK); }
    g.at(0, 0, 0); for (const z of [-1.7, 1.7]) for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832, b = ((i + 1) / 12) * 6.2832; g.tri([0, 0, z], [Math.sin(b) * 1.2, Math.cos(b) * 1.2, z], [Math.sin(a) * 1.2, Math.cos(a) * 1.2, z], i % 2 ? ink(C.marigold) : a1); }
    const mat = printMaterial({ dots: 'none', cutout: true, side: THREE.DoubleSide }); this.wheel = new THREE.Mesh(g.build(), mat); this.wheel.position.set(WHEEL.x, WHEEL.y, WHEEL.z);
    const c = new Geo(false, false, false); c.box(-0.95, -1.9, -0.8, 0.95, -1.05, 0.8, CREAM, ink(0x9a6a58)); c.box(-0.98, -1.55, -0.83, 0.98, -1.3, 0.83, a1); for (const x of [-0.85, 0.85]) c.cbox(x, -1.1, 0, 0.09, 1.1, 0.09, INK); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832, b = ((i + 1) / 8) * 6.2832; c.tri([0, 0.35, 0], [Math.sin(a) * 1.35, -0.15, Math.cos(a) * 1.2], [Math.sin(b) * 1.35, -0.15, Math.cos(b) * 1.2], i % 2 ? CREAM : ink(0xffffff)); }
    this.cars = new THREE.InstancedMesh(c.build(), mat, N); const hue = [C.marigold, C.mint, C.sky, C.lilac, C.mustard, C.peach], k = new THREE.Color(); for (let i = 0; i < N; i++) this.cars.setColorAt(i, k.set(hue[i % 6]));
    this.cars.frustumCulled = false;
    const t = new Geo(false, false, false), n = 18, T = 8.4; for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, P = (q: number, r: number, y: number): V => [Math.sin(q) * r, y, Math.cos(q) * r], h = i % 3 === 0 ? ink(C.marigold) : i % 3 === 1 ? CREAM : ink(C.sea); t.quad(P(a, T, 3.9), P(b, T, 3.9), P(b, 2.2, 5.6), P(a, 2.2, 5.6), h); t.quad(P(a, 2.2, 5.6), P(b, 2.2, 5.6), P(b, 0.3, 7.4), P(a, 0.3, 7.4), h); t.quad(P(a, T, 3.3), P(b, T, 3.3), P(b, T, 3.9), P(a, T, 3.9), i % 2 ? a1 : CREAM); tb.cbox(Math.sin(a) * T, 3.5, Math.cos(a) * T, 0.32, 0.32, 0.32, bulb); tb.cbox(Math.sin(a) * 5.2, 4.75, Math.cos(a) * 5.2, 0.3, 0.3, 0.3, bulb); }
    t.cyl(0, 7.3, 0, 0.35, 0.02, 1.2, 6, a1); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832, x = Math.sin(a) * 6.6, z = Math.cos(a) * 6.6, h = 0.35 * (i % 2); t.at(x, 0, z, a + Math.PI / 2); t.cbox(0, 0.6, 0, 0.08, 2.8, 0.08, ink(C.mustard)); const w = i % 3 ? CREAM : ink(C.lilac); t.box(-0.24, 1 + h, -0.75, 0.24, 1.55 + h, 0.6, w); t.box(-0.17, 1.4 + h, 0.4, 0.17, 2.15 + h, 0.85, w); t.box(-0.13, 1.85 + h, 0.8, 0.13, 2.1 + h, 1.25, w); t.box(-0.27, 1.5 + h, -0.35, 0.27, 1.62 + h, 0.2, a1); t.at(0, 0, 0); }
    this.top = new THREE.Mesh(t.build(), mat); this.top.position.set(CAROUSEL.x, 0, CAROUSEL.z);
    const lamp = new THREE.MeshBasicMaterial({ vertexColors: true }); this.wheel.add(new THREE.Mesh(wb.build(), lamp)); this.top.add(new THREE.Mesh(tb.build(), lamp));
    for (const o of [this.wheel, this.cars, this.top]) { o.castShadow = o.receiveShadow = true; this.group.add(o); }
    this.update(0, WHEEL.x, WHEEL.z); this.group.visible = false;
  }
  update(dt: number, px: number, pz: number): void {
    this.group.visible = Math.abs(px - 215) < 105 && Math.abs(pz - WHEEL.z) < 90; if (!this.group.visible) return;
    this.t += dt; const a = this.t * 0.24; this.wheel.rotation.z = -a; this.top.rotation.y = this.t * 0.7;
    for (let i = 0; i < 12; i++) { const q = a + (i / 12) * 6.2832; this.m.makeRotationZ(0.1 * Math.sin(this.t * 1.3 + i)).setPosition(WHEEL.x + Math.sin(q) * WHEEL.r, WHEEL.y + Math.cos(q) * WHEEL.r, WHEEL.z); this.cars.setMatrixAt(i, this.m); }
    this.cars.instanceMatrix.needsUpdate = true;
  }
}

/** Every patch of still water: the harbour basins, the reflecting pool and the tank, as one flat sheet. */
export function waterPatches(map: WorldMap): THREE.BufferGeometry {
  const p: number[] = [], q = (x0: number, z0: number, x1: number, z1: number, y: number) => p.push(x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0);
  for (let r = 14; r < map.rows; r++) for (let c = 3; c < map.cols; c++) if (isWater(map.char(c, r))) q(colX(c) - 5, rowZ(r) - 5, colX(c) + 5, rowZ(r) + (r === map.rows - 1 ? 8 : 5), 0.024);
  const k = TANK.steps * TANK.tread + 0.9; q(TANK.x0 + k, TANK.z0 + k, TANK.x1 - k, TANK.z1 - k, -TANK.steps * TANK.drop + 0.06);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(p.map((_, i) => (i % 3 === 1 ? 1 : 0))), 3)); return g;
}
