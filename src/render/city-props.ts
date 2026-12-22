import * as THREE from 'three';
import { COLOURS as C } from '../game/config';
import { COLS, HALF_H, ROWS, SOUTH, colX, rowZ, type WorldMap } from '../world/map';
import type { Buildings } from './city-buildings';
import { tree } from './city-buildings';
import { PITCH, shoreX } from './city-ground';
import { Geo, cityRng, ink, isPaper, type Layers, type SignAtlas, type V } from './city-geo';
import type { Rng } from '../game/rng';
import { lampPositions } from './night';

const CREAM = ink(C.cream), INK = ink(0x4a3c74), STONE = ink(0xd9bfae), STONE2 = ink(0xb898a0), WOOD = ink(0xa8683e);

export function buildProps(map: WorldMap, L: Layers, b: Buildings, atlas: SignAtlas): void {
  viaduct(map, L); coast(L); squares(map, L); streets(map, L, b); maidanProps(map, L); market(map, L, b, atlas);
}

/** Stone arcade along column 23 with a railway on its back. Rails top out at y = 7. */
function viaduct(map: WorldMap, L: Layers): void {
  const X = colX(23), x0 = X - 4, x1 = X + 4, D = 6.5, end = HALF_H + 40, south = SOUTH + 40, ballast = ink(0x8a7a9c), parapet = ink(0xe6cfbd);
  for (let z = -end; z < south; z += 5) {
    const r = map.row(z + 2.5), inside = r >= 0 && r < ROWS, s = L.s(X, z + 2.5), t = L.d(X, z + 2.5), under = inside && map.char(23, r) === 'u', za = z, zb = z + 5, solidN = !(inside && map.char(23, map.row(z - 2.5)) === 'u'), solidS = !(inside && map.char(23, map.row(z + 7.5)) === 'u');
    if (under) { s.box(x0, D - 0.9, za, x1, D, zb, STONE, ballast); s.quad([x0, D - 0.9, za], [x1, D - 0.9, za], [x1, D - 0.9, zb], [x0, D - 0.9, zb], STONE); } else {
      s.box(x0, 0, za, x1, D, zb, STONE, ballast, (solidN ? 'n' : '') + (solidS ? 's' : ''));
      // one blind arch a bay on each flank, with a pilaster between bays
      for (const e of [-1, 1]) { t.at(e < 0 ? x0 : x1, 0, z + 2.5, e * Math.PI / 2); t.wall(-1.5, 0.1, 1.5, 3.4, 0.03, INK); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI, c = ((i + 1) / 6) * Math.PI; t.tri([0, 3.4, 0.03], [Math.cos(a) * 1.5, 3.4 + Math.sin(a) * 1.5, 0.03], [Math.cos(c) * 1.5, 3.4 + Math.sin(c) * 1.5, 0.03], INK); t.quad([Math.cos(a) * 1.5, 3.4 + Math.sin(a) * 1.5, 0.06], [Math.cos(a) * 1.9, 3.4 + Math.sin(a) * 1.9, 0.06], [Math.cos(c) * 1.9, 3.4 + Math.sin(c) * 1.9, 0.06], [Math.cos(c) * 1.5, 3.4 + Math.sin(c) * 1.5, 0.06], i % 2 ? CREAM : STONE2); } t.at(0, 0, 0); s.box(e < 0 ? x0 - 0.3 : x1, 0, za - 0.35, e < 0 ? x0 : x1 + 0.3, D - 0.4, za + 0.35, STONE2); }
      if (!solidS) portal(t, zb, 1, X); 
    }
    for (const e of [-1, 1]) { const a = e < 0 ? x0 - 0.35 : x1 - 0.1; s.box(a, D - 0.35, za, a + 0.45, D + 0.6, zb, parapet, ink(0xf6e3d0)); }
    t.box(X - 2, D, za, X + 2, D + 0.18, zb, ink(0x9d8cab), ink(0x9d8cab));
    for (let k = 0; k < 5; k++) t.box(X - 1.45, D + 0.18, za + k + 0.2, X + 1.45, D + 0.32, za + k + 0.62, ink(0xc39a86), ink(0xc39a86), 'new');
    for (const o of [-0.82, 0.82]) t.box(X + o - 0.08, D + 0.32, za, X + o + 0.08, D + 0.5, zb, INK, ink(0xf3e2d4), 'n');
    if (Math.round((z + end) / 5) % 4 === 0) { s.box(x1 - 0.75, D, z + 2.4, x1 - 0.5, D + 5.4, z + 2.65, INK); s.box(X - 0.3, D + 4.7, z + 2.45, x1 - 0.5, D + 4.86, z + 2.6, INK); s.wire([X, D + 4.7, z + 2.5], [X, D + 4.7, z + 22.5], 0.25, 0.06, INK, 5); }
  }
}
function portal(s: Geo, z: number, dir: number, X: number): void { // warning stripes where the road ducks under
  s.at(X, 0, z, dir > 0 ? 0 : Math.PI); for (let i = 0; i < 10; i++) s.wall(-4 + i * 0.8, 5.2, -3.2 + i * 0.8, 5.6, 0.05, i % 2 ? ink(C.mustard) : INK); for (const e of [-3.7, 3.4]) for (let k = 0; k < 6; k++) s.wall(e, k * 0.6, e + 0.3, (k + 1) * 0.6, 0.05, k % 2 ? CREAM : INK); s.at(0, 0, 0);
}

/** Coconut palm: a leaning ringed trunk and a star of folded fronds. */
export function palm(s: Geo, l: Geo, x: number, z: number, h: number, lean: number, dir: number, rng: Rng): void {
  const tx = Math.sin(dir) * lean, tz = Math.cos(dir) * lean, pts: V[] = [], rad: number[] = [], n = 4;
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([x + tx * t * t, h * t, z + tz * t * t]); rad.push(0.26 - 0.12 * t + (i === 0 ? 0.12 : 0)); }
  s.at(0, 0, 0); s.tube(pts, rad, 5, ink(0xb58a72)); const X = x + tx, Z = z + tz;
  l.at(0, 0, 0).sway(h - 1.2, h + 0.6, 0.12); const m = 10, a0 = rng.next() * 6;
  for (let i = 0; i < m; i++) {
    const a = a0 + (i / m) * 6.2832 + rng.range(-0.14, 0.14), L = rng.range(2.7, 4.1), sx = Math.sin(a), cx = Math.cos(a), c = i % 3 === 0 ? ink(C.foliage, 1.12, C.mint, 0.18) : ink(C.foliage), d = ink(C.foliageDark);
    const P = (t: number): V => [X + sx * L * t, h + 0.75 * Math.sin(t * 2.6) - 1.5 * t * t, Z + cx * L * t];
    for (let k = 0; k < 4; k++) { const t0 = k / 4, t1 = (k + 1) / 4, w = (t: number) => 0.5 * Math.sin(Math.min(1, t * 0.95 + 0.14) * Math.PI) + 0.06, p = P(t0), q = P(t1), w0 = w(t0) * 0.5, w1 = w(t1) * (k === 3 ? 0.1 : 1.25);
      l.quad([p[0] + cx * w0, p[1] - w0 * 0.45, p[2] - sx * w0], [q[0] + cx * w1, q[1] - w1 * 0.45, q[2] - sx * w1], q, p, c); l.quad(p, q, [q[0] - cx * w1, q[1] - w1 * 0.45, q[2] + sx * w1], [p[0] - cx * w0, p[1] - w0 * 0.45, p[2] + sx * w0], d); }
  }
}

export function boat(s: Geo, x: number, z: number, yaw: number, hull: number, band: number, y = 0): void {
  s.at(x, y, z, yaw); const st: [number, number, number][] = [[-3, 0.45, 0.75], [-1.8, 0.85, 0.62], [0, 1, 0.6], [1.8, 0.78, 0.72], [3.1, 0.06, 1.15]]; // z, half width, sheer
  for (let i = 0; i < 4; i++) for (const e of [-1, 1]) { const [za, wa, ha] = st[i], [zb, wb, hb] = st[i + 1], q = (k0: number, k1: number, c: number, out = 0) => { const f = (z0: number, w: number, h: number, k: number): V => [e * (w * (0.55 + 0.45 * k) + out), 0.05 + h * k, z0]; const a = f(za, wa, ha, k0), b = f(zb, wb, hb, k0), d = f(zb, wb, hb, k1), g = f(za, wa, ha, k1); e > 0 ? s.quad(b, a, g, d, ink(c)) : s.quad(a, b, d, g, ink(c)); }; q(0, 0.62, hull); q(0.62, 1, band, 0.02);
    const ia: V = [e * wa * 0.86, 0.05 + ha, za], ib: V = [e * wb * 0.86, 0.05 + hb, zb], oa: V = [e * (wa + 0.02), 0.06 + ha, za], ob: V = [e * (wb + 0.02), 0.06 + hb, zb]; e > 0 ? s.quad(ia, oa, ob, ib, CREAM) : s.quad(oa, ia, ib, ob, CREAM); }
  for (let i = 0; i < 4; i++) { const [za, wa] = st[i], [zb, wb] = st[i + 1]; s.quad([-wa * 0.85, 0.32, za], [-wb * 0.85, 0.34, zb], [wb * 0.85, 0.34, zb], [wa * 0.85, 0.32, za], ink(0x9a6a58)); }
  for (const k of [-1.6, 0.1, 1.5]) s.cbox(0, 0.5, k, 1.5, 0.08, 0.34, ink(0xe9c79a)); s.wall(-0.45, 0.1, 0.45, 0.78, -3.0, ink(band)); s.at(0, 0, 0);
}

export const LIGHT = { x: -139.6, z: 88 };
function coast(L: Layers): void {
  const rng = cityRng(30), H = HALF_H;
  // low laterite wall where the drivable sand ends
  for (let z = -138; z < 194; z += 2.1) { if (rng.chance(0.2)) continue; const s = L.s(-131.6, z), h = rng.range(0.32, 0.55); s.at(-131.75 + rng.range(-0.08, 0.08), 0, z, rng.range(-0.04, 0.04)); s.box(-0.32, 0, 0, 0.32, h, 1.95, ink(0xd98a66), ink(0xeeb08c)); s.at(0, 0, 0); }
  for (let z = -136; z < 192; z += rng.range(6.5, 11)) if (Math.abs(z - 85) > 7) palm(L.s(-133, z), L.l(-133, z), -132.8 + rng.range(-0.5, 0.3), z, rng.range(6.6, 9.4), rng.range(0.8, 2.6), rng.range(0.4, 2.6), rng);
  const hues = [[C.sky, C.terracotta], [C.mustard, C.foliage], [C.offwhite, C.sea], [C.mint, C.marigold], [C.terracotta, C.offwhite]];
  [-112, -74, -47, -12, 22, 58, 122, 158].forEach((z, i) => { const s = L.s(-133.5, z); boat(s, shoreX(z) + 0.4, z, 1.1 + rng.range(-0.5, 0.5), hues[i % 5][0], hues[i % 5][1], 0.05); });
  [[-146, -92], [-158, -30], [-143, 14], [-156, 52], [-148, -128], [-160, 128], [-147, 172], [-152, 236], [-166, 262]].forEach(([x, z], i) => { const s = L.s(x, z); boat(s, x, z, 0.5 + i * 1.3, hues[(i + 2) % 5][0], hues[(i + 2) % 5][1], -0.12); if (i % 2 === 0) { const l = L.l(x, z).at(x, 0, z, 0.5 + i * 1.3).sway(0.6, 4, 0.1); s.at(x, 0, z, 0.5 + i * 1.3).cbox(0, 0.4, 0.2, 0.12, 4.3, 0.12, INK); s.at(0, 0, 0); l.tri([0, 0.9, 0.3], [0, 0.9, 2.8], [0, 4.5, 0.3], CREAM); l.tri([0, 0.9, 0.1], [0, 4, 0.1], [0, 0.9, -1.6], ink(hues[i % 5][1])); } });
  [-126, -90, -60, -26, 6, 38, 74, 104, 140, 176].forEach((z, i) => { const x = -133.4, s = L.s(x, z), l = L.l(x, z), c = ink(hues[i % 5][0]); s.cyl(x, 0, z, 0.06, 0.06, 2.5, 5, CREAM, null); l.at(x, 0, z).sway(2, 2.6, 0.04); for (let k = 0; k < 8; k++) { const a = k * 0.7854, b = a + 0.7854; l.tri([0, 2.75, 0], [Math.sin(a) * 1.6, 2.1, Math.cos(a) * 1.6], [Math.sin(b) * 1.6, 2.1, Math.cos(b) * 1.6], k % 2 ? CREAM : c); } l.at(0, 0, 0); s.at(x + 0.6, 0, z + 1.6, 0.4).cbox(0, 0.1, 0, 0.7, 0.15, 1.8, c); s.at(0, 0, 0); });
  // drying nets
  for (const z of [-34, 48]) { const l = L.l(-133, z); L.s(-133, z).cbox(-133, 0, z, 0.1, 1.6, 0.1, WOOD); L.s(-133, z).cbox(-133, 0, z + 4, 0.1, 1.6, 0.1, WOOD); l.sway(1.5, 0.2, 0.1); for (let k = 0; k < 6; k++) l.quad([-132.5, 0.25, z + k * 0.68], [-132.5, 0.25, z + k * 0.68 + 0.56], [-133, 1.5, z + k * 0.68 + 0.6], [-133, 1.5, z + k * 0.68], ink(k % 2 ? C.seaLight : C.sea)); }
  // the lighthouse on its rock, joined to the sand by a jetty
  const x = LIGHT.x, z = LIGHT.z, s = L.s(x, z), rock = ink(0xa88d9c), rk = ink(0x7d6a8c);
  for (let i = 0; i < 9; i++) { const a = i * 0.7; s.lump(x + Math.sin(a) * 3.6, 0.1, z + Math.cos(a) * 3.2, 2, 1.1 + rng.next() * 0.5, 1.9, rock, rk, rng, 1); } s.cyl(x, 0, z, 3.6, 3.3, 1.5, 12, STONE, ink(0xeed6c0));
  const R = (y: number) => 1.75 - y * 0.065; for (let k = 0; k < 5; k++) s.cyl(x, 1.5 + k * 2, z, R(k * 2), R(k * 2 + 2), 2, 14, k % 2 ? ink(C.terracotta) : CREAM, null);
  s.cyl(x, 11.5, z, 1.75, 1.75, 0.3, 14, INK, ink(0xeed6c0)); L.g(x, z).cyl(x, 11.8, z, 0.8, 0.8, 1.3, 10, ink(0xffd98a), null); s.cyl(x, 13.1, z, 1.15, 0.1, 1.1, 12, ink(C.terracotta)); for (let i = 0; i < 8; i++) s.cbox(x + Math.sin(i * 0.785) * 1.6, 11.8, z + Math.cos(i * 0.785) * 1.6, 0.08, 0.7, 0.08, INK);
  s.cbox(x + 1.9, 1.5, z + 1, 1.9, 1.7, 1.9, CREAM, ink(C.terracotta));
  for (let k = 0; k < 5; k++) s.box(x + 3.2 + k * 0.92, 0.5, z - 0.7, x + 3.95 + k * 0.92, 0.66, z + 0.7, WOOD, ink(0xdba877)); for (let k = 0; k < 2; k++) for (const e of [-0.7, 0.7]) s.cbox(x + 3.6 + k * 2.3, 0, z + e, 0.18, 1.2, 0.18, INK);
  for (let i = 0; i < 26; i++) { const zz = i % 2 ? rng.range(196, 203) : -H + rng.range(1, 9), xx = i % 2 ? rng.range(-138, -122) : rng.range(-137, -120.6); L.s(xx, zz).lump(xx, 0.1, zz, rng.range(0.8, 2.1), rng.range(0.6, 1.4), rng.range(0.8, 1.9), rock, rk, rng, 1); }
}

/** Palms, lamps, poles and the wires that stitch the streets together. */
function streets(map: WorldMap, L: Layers, b: Buildings): void {
  const rng = cityRng(31), open = (x: number, z: number) => map.charAt(x, z) !== '#' || isPaper(map.col(x), map.row(z));
  const doors = [...map.pickups, ...map.drops], nearDoor = (x: number, z: number, d: number) => doors.some((p) => Math.hypot(p.doorX - x, p.doorZ - z) < d);
  let i = 0;
  for (let z = -139.4; z < 256; z += 6.6) for (const e of [-1, 1]) {
    const x = e * 10.55; i++; if (open(e * 12, z) || open(e * 12, z - 1.2) || open(e * 12, z + 1.2) || nearDoor(x, z, 5.5) || (e > 0 && z > 78 && z < 104) || Math.abs(z - 190) < 17) continue;
    if (i % 3 !== 0) { if (b.heightAt(e * 13, z) < 7.2) palm(L.s(x, z), L.l(x, z), x, z, rng.range(7.6, 9.2), rng.range(0.7, 1.3), -e * Math.PI / 2 + rng.range(-0.5, 0.5), rng); }
  }
  for (const mz of [-10, 190]) for (let x = -96; x < 276; x += 14) for (const e of [-1, 1]) { const z = mz + e * 10.6; if (open(x, mz + e * 12) || nearDoor(x, z, 5) || Math.abs(x) < 16 || Math.abs(x - 85) < 8) continue; if (i++ % 2 || b.boards.some((q) => Math.abs(q.x - x) < q.hw + 1.9 && Math.abs(q.z - z) < 3)) continue; tree(L.s(x, z), L.l(x, z), x, z, 0.62, rng, i % 3 ? 'neem' : 'flame'); }
  for (const p of lampPositions(map)) { // poles stand exactly where the night pools expect them
    const dx = Math.sign(Math.round(p.lx - p.x)), dz = Math.sign(Math.round(p.lz - p.z)), reach = Math.abs(p.lx - p.x) + Math.abs(p.lz - p.z), ch = map.charAt(p.x, p.z);
    if (Math.abs(reach - 3) > 0.05 || (p.x > 10 && p.x < 12 && p.z > 78 && p.z < 104) || (ch !== '#' && ch !== 's' && ch !== 'g')) continue; lamp(L, p.x, p.z, dx, dz);
  }
  for (const rd of map.roads) {
    if (rd.main) continue; const X = rd.axis === 'x', side = rd.id === 'beach' ? 1 : rd.id === 'east' || rd.id === 'ring' ? 1 : -1; let prev: V[] | null = null, pt = 0;
    for (let t = rd.from + 3; t < rd.to; t += 1.5) {
      const o = side * (rd.width / 2 + 0.66), x = X ? t : rd.at + o, z = X ? rd.at + o : t, ox = X ? x : x + side * 2, oz = X ? z + side * 2 : z;
      if (X && Math.abs(t - 85) < 7) { prev = null; continue; }
      if ((prev && t - pt < 17.5) || open(ox, oz) || open(ox + (X ? 1 : 0), oz + (X ? 0 : 1)) || open(ox - (X ? 1 : 0), oz - (X ? 0 : 1)) || nearDoor(x, z, 3.6) || (X && b.boards.some((q) => Math.abs(q.x - x) < q.hw + 0.4 && q.z < z + 1 && q.z > z - 3))) continue;
      const s = L.s(x, z), h = 8.2; s.cyl(x, 0, z, 0.17, 0.12, h + 0.5, 6, ink(0xcdb9c2)); const ax = X ? 0 : 0.95, az = X ? 0.95 : 0; s.box(x - ax - 0.07, h - 0.1, z - az - 0.07, x + ax + 0.07, h + 0.08, z + az + 0.07, INK); s.box(x - ax * 0.7 - 0.06, h - 0.9, z - az * 0.7 - 0.06, x + ax * 0.7 + 0.06, h - 0.74, z + az * 0.7 + 0.06, INK);
      const pts: V[] = [-0.85, 0, 0.85].map((k): V => [x + (X ? 0 : k), h + 0.15, z + (X ? k : 0)]); for (const p of pts) s.cbox(p[0], h + 0.05, p[2], 0.14, 0.22, 0.14, CREAM);
      if (prev && t - pt < 48 && !(X && b.plates.some((q) => q.x > pt - 2 && q.x < t + 2 && z - q.z > 0 && z - q.z < 7))) for (let k = 0; k < 3; k++) L.s((prev[k][0] + pts[k][0]) / 2, (prev[k][2] + pts[k][2]) / 2).wire(prev[k], pts[k], 0.5 + (t - pt) * 0.028, 0.07, INK, 8);
      // service drops: a tangle slung over the road to the house opposite
      const fx = X ? x + rng.range(-5, 5) : rd.at - side * 6.2, fz = X ? rd.at - side * 6.2 : z + rng.range(-5, 5), fh = b.heightAt(fx, fz);
      if (fh > 3 && !open(fx, fz)) { s.wire([x, h - 0.8, z], [fx, Math.min(fh, 6), fz], 1.1, 0.065, INK, 8); if (rng.chance(0.5)) s.wire([x, h - 0.8, z], [fx + (X ? 2 : 0), Math.min(fh, 6), fz + (X ? 0 : 2)], 0.7, 0.065, INK, 8); }
      if (rng.chance(0.3)) { s.cbox(x + (X ? 0.5 : 0), 5, z + (X ? 0 : 0.5), 0.75, 1, 0.75, ink(0x9fa8bd)); }
      if (rng.chance(0.5)) { const c = ink(0xffdf9a); const dx = X ? 0 : -side, dz = X ? -side : 0; s.box(Math.min(x, x + dx * 1.6) - 0.05, 6.4, Math.min(z, z + dz * 1.6) - 0.05, Math.max(x, x + dx * 1.6) + 0.05, 6.5, Math.max(z, z + dz * 1.6) + 0.05, INK); L.g(x, z).cbox(x + dx * 1.7, 6.28, z + dz * 1.7, 0.42, 0.2, 0.42, c); }
      prev = pts; pt = t;
    }
  }
}

function lamp(L: Layers, x: number, z: number, dx: number, dz: number): void {
  const s = L.s(x, z), a = 2.3; s.cyl(x, 0, z, 0.22, 0.2, 0.7, 5, INK); s.cyl(x, 0.7, z, 0.11, 0.08, 6.6, 4, ink(0x6b5a94), null);
  s.box(Math.min(x, x + dx * a) - 0.06, 7.2, Math.min(z, z + dz * a) - 0.06, Math.max(x, x + dx * a) + 0.06, 7.34, Math.max(z, z + dz * a) + 0.06, ink(0x6b5a94));
  L.g(x, z).cbox(x + dx * a, 7.06, z + dz * a, dx ? 0.95 : 0.4, 0.2, dz ? 0.95 : 0.4, ink(0xffe2a0));
}

/** Four signal heads tipped up toward the camera. Lamps are repainted only when the light changes. */
export class Signals {
  readonly mesh: THREE.Mesh; private last = ''; private arms = 0; private blink = 0; private driven = false;
  constructor(map: WorldMap, L: Layers) {
    const g = new Geo(); for (const s0 of map.signals)
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = s0.x + dx * (s0.half + 5.6) - dz * 10.55, z = s0.z + dz * (s0.half + 5.6) + dx * 10.55, s = L.s(x, z), ix = dz * 1.9, iz = -dx * 1.9;
      s.cyl(x, 0, z, 0.24, 0.24, 0.5, 8, INK); s.cyl(x, 0.5, z, 0.11, 0.1, 5.2, 6, INK, null); s.box(Math.min(x, x + ix) - 0.07, 5.5, Math.min(z, z + iz) - 0.07, Math.max(x, x + ix) + 0.07, 5.68, Math.max(z, z + iz) + 0.07, INK);
      const hx = x + ix, hz = z + iz; s.quad([hx - 1.45, 5.3, hz + 0.45], [hx + 1.45, 5.3, hz + 0.45], [hx + 1.45, 6.1, hz - 0.45], [hx - 1.45, 6.1, hz - 0.45], INK); s.quad([hx + 1.45, 5.3, hz + 0.45], [hx - 1.45, 5.3, hz + 0.45], [hx - 1.45, 6.1, hz - 0.45], [hx + 1.45, 6.1, hz - 0.45], INK);
      for (let i = 0; i < 3; i++) for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.2832, b = ((k + 1) / 10) * 6.2832, cx = hx + (i - 1) * 0.9, P = (t: number): V => [cx + Math.sin(t) * 0.36, 5.74 + Math.cos(t) * -0.24, hz + 0.05 + Math.cos(t) * 0.27]; g.tri([cx, 5.74, hz + 0.05], P(a), P(b), INK); }
    }
    this.mesh = new THREE.Mesh(g.build(), new THREE.MeshBasicMaterial({ vertexColors: true })); this.mesh.matrixAutoUpdate = false; this.arms = map.signals.length * 4; this.paint('off', 'off');
  }
  set(l: { x: string; z: string }): void { this.driven = true; this.paint(l.x, l.z); }
  /** Nobody driving the lights: flash amber, as a tired Indian signal does after ten. */
  idle(dt: number): void { if (this.driven) return; this.blink = (this.blink + dt) % 1.4; const s = this.blink < 0.7 ? 'amber' : 'off'; this.paint(s, s); }
  private paint(x: string, z: string): void {
    const k = x + z; if (k === this.last) return; this.last = k;
    const a = this.mesh.geometry.attributes.color as THREE.BufferAttribute, on = [ink(C.danger), ink(C.marigold), ink(0x4be08a)], names = ['red', 'amber', 'green'], off = ink(0x51447c);
    for (let arm = 0; arm < this.arms; arm++) for (let i = 0; i < 3; i++) { const c = names[i] === (arm % 4 < 2 ? x : z) ? on[i] : off; for (let v = 0; v < 30; v++) a.setXYZ((arm * 3 + i) * 30 + v, c.r, c.g, c.b); }
    a.needsUpdate = true;
  }
}

/** The colony's round garden and the college fountain: open paving with one thing worth steering round. */
function squares(map: WorldMap, L: Layers): void {
  const rng = cityRng(34), G = L.ground, grass = ink(C.foliage, 1, C.mint, 0.5), rim = ink(C.cream, 0.98), solid = (x: number, z: number, r: number) => map.extras.push({ x0: x - r, z0: z - r, x1: x + r, z1: z + r });
  { const x = 50, z = -100, s = L.s(x, z);
    for (let q = 0; q < 4; q++) { const a = q * 1.5708 + 0.3, b = a + 0.97; G.ring(x, z, 3.7, 8.7, 0.03, rim, 9, a - 0.03, b + 0.03); G.ring(x, z, 4, 8.4, 0.04, grass, 9, a, b); for (let i = 0; i < 5; i++) { const t = a + 0.12 + i * 0.18; G.disc(x + Math.sin(t) * 5, z + Math.cos(t) * 5, 0.32, 0.05, ink([C.marigold, C.terracotta, C.lilac, C.mustard][q]), 6); } }
    G.at(0, 0, 0); s.cyl(x, 0, z, 2.3, 2.3, 0.55, 14, ink(C.terracotta, 0.95), ink(0xe8cdb8)); s.cyl(x, 0.55, z, 1.7, 1.6, 0.1, 12, grass, grass); tree(s, L.l(x, z), x, z, 1.3, rng, 'flame'); solid(x, z, 1.8); }
  { const x = 34, z = 45, s = L.s(x, z), w = L.d(x, z), cr = ink(C.cream), sea = ink(C.seaLight);
    G.ring(x, z, 3.1, 3.5, 0.03, ink(C.terracotta, 0.95), 20); G.ring(x, z, 3.9, 4.05, 0.03, ink(C.terracotta, 0.95), 24);
    s.cyl(x, 0, z, 2.5, 2.4, 0.6, 14, cr, cr); w.disc(x, z, 2.1, 0.64, ink(C.sea), 14); w.ring(x, z, 1.3, 1.45, 0.67, sea, 14); s.cyl(x, 0.6, z, 0.4, 0.3, 1.3, 8, cr, null); s.cyl(x, 1.9, z, 0.5, 1.25, 0.35, 12, cr, cr); w.disc(x, z, 1.05, 2.29, sea, 12); s.cyl(x, 2.2, z, 0.2, 0.14, 0.8, 6, cr); solid(x, z, 1.9); }
}

function maidanProps(map: WorldMap, L: Layers): void {
  const rng = cityRng(32), bx = -99, bz = 66, s = L.s(bx, bz), l = L.l(bx, bz);
  s.cyl(bx, 0, bz, 2.7, 2.7, 0.55, 12, ink(C.terracotta, 0.92), ink(0xe8cdb8)); tree(s, l, bx, bz, 1, rng, 'banyan'); map.extras.push({ x0: bx - 1.9, z0: bz - 1.9, x1: bx + 1.9, z1: bz + 1.9 });
  for (const e of [-1, 1]) for (const o of [-0.24, 0, 0.24]) L.s(PITCH.x, PITCH.z).cbox(PITCH.x + o, 0, PITCH.z + e * 8.8, 0.1, 0.8, 0.1, ink(0xf6d9a0));
  // boundary flags, every one a different shirt colour
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832 + 0.1, x = PITCH.x + Math.sin(a) * 28.4, z = PITCH.z + Math.cos(a) * 28; if (map.solid(map.col(x), map.row(z)) || Math.abs(z - 75) < 1) continue; L.s(x, z).cbox(x, 0, z, 0.07, 1.35, 0.07, CREAM); const f = L.l(x, z).at(x, 0, z).sway(0, 1.3, 0.05); f.tri([0, 1.32, 0], [0, 0.85, 0], [0.85, 1.1, 0.35], ink([C.marigold, C.sky, C.terracotta, C.mint][i % 4])); f.at(0, 0, 0); }
  // hedge and trees stand inside the walls round the ground, never on it
}

/** Bazaar overhead: cloth shades and strings of paper flags from roof to roof. */
function market(map: WorldMap, L: Layers, b: Buildings, atlas: SignAtlas): void {
  const rng = cityRng(33), hues = [C.marigold, C.mint, C.terracotta, C.sky, C.offwhite, C.mustard];
  // Strings are tied beside a painted board, never across it: slide the knot along the wall until it is clear.
  const clear = (x: number, z: number) => !b.boards.some((q) => Math.abs(q.x - x) < q.hw + 0.5 && Math.abs(q.z - z) < 2.5) && !b.plates.some((q) => Math.abs(q.x - x) < 3.5 && Math.abs(q.z - z) < 3);
  const tie = (x: number, z: number, lo: number, hi: number): number => { for (let k = 0; k < 24; k++) { const t = x + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5; if (t >= lo && t <= hi && clear(t, z)) return t; } return NaN; };
  const across = (x: number, z: number, xa: number, h0: number, xb: number, h1: number, sag: number, n: number) => { const p = tie(xa, z - 6, x - 5.6, x + 5.6), q = tie(xb, z + 6, x - 5.6, x + 5.6); if (p === p && q === q) span([p, h0, z - 6], [q, h1, z + 6], sag, n); };
  const span = (a: V, c: V, sag: number, n: number) => { const s = L.s(a[0], a[2]), l = L.l(a[0], a[2]); s.wire(a, c, sag, 0.065, INK, 8); const dx = c[0] - a[0], dz = c[2] - a[2]; for (let i = 1; i < n; i++) { const t = i / n, x = a[0] + dx * t, z = a[2] + dz * t, y = a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t), ex = dx / n * 0.36, ez = dz / n * 0.36; l.sway(y, y - 0.55, 0.13); l.tri([x - ex, y, z - ez], [x + ex, y, z + ez], [x + (dz ? 0.3 : 0), y - 0.6, z + (dx ? 0.3 : 0)], ink(hues[i % 6])); } };
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (map.char(c, r) !== 'm') continue; const x = colX(c), z = rowZ(r), ew = map.char(c - 1, r) === '#' && map.char(c + 1, r) === '#', ns = map.char(c, r - 1) === '#' && map.char(c, r + 1) === '#';
    if (ew) { const h0 = Math.min(5.6, b.heightAt(x - 7, z)), h1 = Math.min(5.6, b.heightAt(x + 7, z)); if (h0 > 3 && h1 > 3) for (const o of [-3, 2]) span([x - 6, h0, z + o], [x + 6, h1, z + o + rng.range(-1.5, 1.5)], 0.8, 13); }
    if (ns) { const h0 = Math.min(5.6, b.heightAt(x, z - 7)), h1 = Math.min(5.6, b.heightAt(x, z + 7)); if (h0 > 3 && h1 > 3) { across(x, z, x + rng.range(-4, 4), h0, x + rng.range(-4, 4), h1, 0.8, 13); if (rng.chance(0.4) && !b.boards.some((q) => Math.abs(q.x - x) < q.hw + 4 && Math.abs(q.z - z + 6) < 2)) { const u = x + rng.range(-3, 0), y = Math.min(h0, h1), k = ink(rng.pick(hues)), l = L.l(x, z).sway(0, 1, 0.05); l.quad([u, y - 0.7, z - 3], [u + 2.6, y - 0.75, z - 3], [u + 2.4, y, z - 6], [u + 0.2, y, z - 6], k); } } }
  }
  for (const [c, r] of [[18, 10], [20, 10], [17, 4]]) { const x = colX(c), z = rowZ(r), h0 = b.heightAt(x, z - 7), h1 = b.heightAt(x, z + 7); if (h0 > 3 && h1 > 3) across(x, z, x - 2, h0, x + 3, h1, 0.9, 12); }
  // painted gateways where the bazaar meets the traffic
  for (const [c, z, name, k] of [[8, -20.8, 'BADA BAZAAR', C.marigold], [6, -80.8, 'SABZI GALI', C.foliage]] as const) {
    const x = colX(c), s = L.s(x, z), g = L.g(x, z), post = ink(k), t = ink(C.terracotta);
    for (const e of [-5.72, 5.72]) { s.cbox(x + e, 0, z, 0.5, 5.4, 0.5, post); s.cbox(x + e, 1.6, z, 0.56, 0.5, 0.56, CREAM); s.cbox(x + e, 3.4, z, 0.56, 0.5, 0.56, CREAM); s.at(x + e, 5.4, z, Math.PI / 4); s.cyl(0, 0, 0, 0.5, 0.02, 0.9, 4, t, null); s.at(0, 0, 0); }
    s.box(x - 5.9, 5, z - 0.2, x + 5.9, 5.3, z + 0.35, t); s.quad([x - 4, 5.2, z + 0.3], [x + 4, 5.2, z + 0.3], [x + 4, 6.9, z - 0.7], [x - 4, 6.9, z - 0.7], INK); s.quad([x + 4, 5.2, z + 0.28], [x - 4, 5.2, z + 0.28], [x - 4, 6.9, z - 0.72], [x + 4, 6.9, z - 0.72], INK);
    g.quad([x - 3.85, 5.3, z + 0.33], [x + 3.85, 5.3, z + 0.33], [x + 3.85, 6.8, z - 0.55], [x - 3.85, 6.8, z - 0.55], ink(0xffffff), atlas.sign(name, k, k === C.marigold ? 0x2a2050 : 0xfff1d8, k === C.marigold ? 0xfff1d8 : 0x2a2050));
    for (let i = 0; i < 9; i++) g.cbox(x - 4.8 + i * 1.2, 4.72, z + 0.2, 0.26, 0.26, 0.26, ink(0xffe2a0));
  }
  // the margin is closed to traffic
  for (const [x, z, yaw] of [[-12, -141.3, 0], [-4, -141.3, 0], [4, -141.3, 0], [12, -141.3, 0], [-9, 261.3, 0], [0, 261.3, 0], [9, 261.3, 0], [281.3, -16, Math.PI / 2], [281.3, -10, Math.PI / 2], [281.3, -4, Math.PI / 2]] as const) {
    const s = L.s(x, z).at(x, 0.1, z, yaw); for (const e of [-1.3, 1.3]) s.cbox(e, 0, 0, 0.12, 0.9, 0.4, INK); for (let i = 0; i < 6; i++) s.box(-1.8 + i * 0.6, 0.42, -0.06, -1.2 + i * 0.6, 0.86, 0.1, i % 2 ? CREAM : ink(C.terracotta)); s.at(0, 0, 0);
  }
}
