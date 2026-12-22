import { COLOURS as C } from '../game/config';
import { COLS, EAST, HALF_H, HALF_W, KERB, ROWS, SOUTH, TILE, colX, rowZ, type WorldMap } from '../world/map';
import { TANK, districtInk, districtTile } from './city-districts';
import { cityRng, ink, isPaper, type Geo, type Ink, type Layers, type WordAtlas } from './city-geo';

const Y = { base: 0, mark: 0.012, patch: 0.02, paint: 0.032, word: 0.045 };
export const shoreX = (z: number) => -134.2 + 0.8 * Math.sin(z * 0.13) + 0.45 * Math.sin(z * 0.41 + 1.3);

const ASPHALT = ink(C.asphalt), ROUGH = ink(C.asphaltDark), PAINT = ink(C.paint, 0.97), FADED = ink(C.paint, 1, C.asphalt, 0.3);
/** Wear and lettering stay close to the road they lie on; lane lines, crossings and breakers carry the contrast. */
const WORN = ink(C.asphaltDark, 1, C.asphalt, 0.6), CRACK = ink(C.asphaltDark, 0.94, C.asphalt, 0.45), LETTER = ink(C.paint, 1, C.asphalt, 0.58), STRIPE = ink(C.paint, 1, C.asphalt, 0.2), LATTICE = ink(C.paint, 1, C.asphalt, 0.7);
const MARKET = ink(0xdba184), COLONY = ink(0xb3bfae), PLAZA = ink(0xe0c9b4), WALK = ink(C.pavement), KERBTOP = ink(0xefe0cf);

/** Everything that lies flat: roads, paint, paving, dust, sand, and the sheet the town is printed on. */
export function* buildGround(map: WorldMap, L: Layers, words: WordAtlas): Generator<void> {
  const g = L.ground;
  yield* tiles(map, g); yield; roads(map, g); yield; breakers(map, L); maidan(g); yield; beach(g); yield; junctions(map, L, words); yield; sheet(L, words);
}

function* tiles(map: WorldMap, g: Geo): Generator<void> {
  const rng = cityRng(1);
  const base = (ch: string): Ink => districtInk(ch) ?? (ch === 'm' ? MARKET : ch === 'c' ? COLONY : ch === 'p' ? PLAZA : ch === 'g' ? ink(C.dust) : ch === 's' ? ink(C.sand) : ch === 'u' ? ROUGH : ch === '#' || ch === 'v' ? WALK : ASPHALT);
  for (let r = 0; r < ROWS; r++, yield) for (let c = 0; c < COLS; c++) {
    const ch = map.char(c, r), x0 = c * TILE - HALF_W, z0 = r * TILE - HALF_H, x1 = x0 + TILE, z1 = z0 + TILE;
    if (ch === '~' || ch === 'w' || ch === 'k') continue;
    if (!isPaper(c, r)) g.flat(x0, z0, x1, z1, Y.base, base(ch));
    if (ch === '#' || ch === 'v') { kerbs(map, g, c, r, x0, z0, x1, z1); continue; }
    if (districtTile(map, g, rng, ch, c, r, x0, z0)) continue;
    if (ch === 'm') { // worn stone slabs laid across the lane
      const a = ink(0xdba184, 0.97), b = ink(0xdba184, 1.03);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const t = rng.next(); if (t < 0.42) { const ox = j % 2 ? 1.25 : 0, sx = x0 + i * 2.5 + ox; g.flat(sx + 0.06, z0 + j * 2.5 + 0.06, Math.min(x1, sx + 2.44), z0 + j * 2.5 + 2.44, Y.mark, t < 0.22 ? a : b); } }
    } else if (ch === 'c') { // cast concrete with joints and a drain down each side
      const j = ink(0xb3bfae, 0.92);
      g.flat(x0, z0 + 4.95, x1, z0 + 5.05, Y.mark, j); g.flat(x0 + 4.95, z0, x0 + 5.05, z1, Y.mark, j);
      if (rng.chance(0.5)) g.flat(x0 + (rng.chance(0.5) ? 0 : 5), z0 + (rng.chance(0.5) ? 0 : 5), x0 + 10, z0 + 10, Y.mark * 0.6, ink(0xb3bfae, 1.03));
      const dr = ink(C.asphaltDark, 0.75);
      if (map.solid(c - 1, r)) g.flat(x0 + 0.1, z0, x0 + 0.4, z1, Y.patch, dr);
      if (map.solid(c + 1, r)) g.flat(x1 - 0.4, z0, x1 - 0.1, z1, Y.patch, dr);
    } else if (ch === 'p') {
      const a = ink(0xcfae9c, 1, 0xe0c9b4, 0.55), b = ink(C.mint, 1, 0xe0c9b4, 0.72);
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if ((i + j + c + r) % 2) g.flat(x0 + i * 2 + 0.04, z0 + j * 2 + 0.04, x0 + i * 2 + 1.96, z0 + j * 2 + 1.96, Y.mark, (i * 7 + j * 3) % 5 === 0 ? b : a);
    } else if (ch === 'u') {
      for (let i = 0; i < 5; i++) g.flat(x0 + i * 2 + 0.2, z0 + 0.2, x0 + i * 2 + 0.5, z1 - 0.2, Y.mark, ink(C.asphaltDark, 0.86));
    } else if (ch === '.' || ch === '=') { // patched, potholed, honest
      if (rng.chance(0.34)) { const w = rng.range(1.4, 3.6), h = rng.range(1.2, 4), x = rng.range(x0 + 2.4, x1 - 2.4), z = rng.range(z0 + 2.2, z1 - 2.2); g.blob(x, z, w / 2, h / 2, Y.mark, WORN, rng, 7, 0.16); }
      if (rng.chance(0.15)) { const x = rng.range(x0 + 2, x1 - 2), z = rng.range(z0 + 2, z1 - 2), k = rng.range(0.5, 0.95); g.blob(x, z, k * 1.35, k, Y.patch, ink(C.asphalt, 1.04), rng, 9); g.blob(x + 0.05, z + 0.08, k * 1.05, k * 0.72, Y.paint, CRACK, rng, 8); }
      if (rng.chance(0.1)) { const x = x0 + rng.range(2, 8), z = z0 + rng.range(2, 8); g.disc(x, z, 0.62, Y.patch, CRACK, 12); }
      if (rng.chance(0.2)) { const x = x0 + rng.range(1, 9), z = z0 + rng.range(1, 9), a = rng.range(0, 6), pts: [number, number][] = [[x, z]]; for (let i = 1; i < 5; i++) pts.push([x + Math.cos(a) * i * 0.9 + rng.range(-0.3, 0.3), z + Math.sin(a) * i * 0.9 + rng.range(-0.3, 0.3)]); g.stroke(pts, 0.07, Y.patch, CRACK); }
    }
  }
}

/** Raised walk with a painted kerb. Main roads get the municipal two-tone stripes. */
function kerbs(map: WorldMap, g: Geo, c: number, r: number, x0: number, z0: number, x1: number, z1: number): void {
  const h = 0.11, w = 0.26, dark = ink(0xefe0cf, 1, C.asphaltDark, 0.5);
  const side = (dc: number, dr: number) => {
    const n = map.char(c + dc, r + dr); if (map.solid(c + dc, r + dr)) return;
    const hide = dc > 0 ? 'nsw' : dc < 0 ? 'nse' : dr > 0 ? 'new' : 'nsew'; // only the road side of a kerb is ever seen
    const main = n === '=', plain = ink(n === 'm' ? 0xc98a6e : n === 'c' ? 0xd5dbc9 : 0xefe0cf);
    if (dc) { const e = dc > 0 ? x1 : x0, i = e - dc * KERB * 1.1; g.box(Math.min(e, i), 0, z0, Math.max(e, i), h, z1, WALK, WALK, hide); } else { const e = dr > 0 ? z1 : z0, i = e - dr * KERB * 1.1; g.box(x0, 0, Math.min(e, i), x1, h, Math.max(e, i), WALK, WALK, hide); }
    const n2 = main ? 8 : 1, s = TILE / n2;
    for (let k = 0; k < n2; k++) {
      const col = main ? (k % 2 ? dark : KERBTOP) : plain;
      if (dc) { const e = dc > 0 ? x1 : x0, i = e - dc * w; g.box(Math.min(e, i) - (dc < 0 ? 0.02 : 0), 0, z0 + k * s, Math.max(e, i) + (dc > 0 ? 0.02 : 0), h + 0.02, z0 + (k + 1) * s, col, col, hide); } else { const e = dr > 0 ? z1 : z0, i = e - dr * w; g.box(x0 + k * s, 0, Math.min(e, i) - (dr < 0 ? 0.02 : 0), x0 + (k + 1) * s, h + 0.02, Math.max(e, i) + (dr > 0 ? 0.02 : 0), col, col, hide); }
    }
  };
  side(1, 0); side(-1, 0); side(0, 1); side(0, -1);
}

type Road = WorldMap['roads'][number];
const inRoad = (o: Road, x: number, z: number, pad: number) => o.axis === 'x' ? Math.abs(z - o.at) < o.width / 2 + pad && x > o.from - 5 - pad && x < o.to + 5 + pad : Math.abs(x - o.at) < o.width / 2 + pad && z > o.from - 5 - pad && z < o.to + 5 + pad;

function roads(map: WorldMap, g: Geo): void {
  const rng = cityRng(2);
  for (const rd of map.roads) {
    const X = rd.axis === 'x', cross = map.roads.filter((o) => o.axis !== rd.axis);
    const at = (t: number, o: number): [number, number] => X ? [t, rd.at + o] : [rd.at + o, t];
    const strip = (t0: number, t1: number, o: number, w: number, col: Ink) => { const [ax, az] = at(t0, o - w / 2), [bx, bz] = at(t1, o + w / 2); g.flat(ax, az, bx, bz, Y.paint, col); };
    const clear = (t: number, pad: number) => { const [x, z] = at(t, 0); return !cross.some((o) => inRoad(o, x, z, pad)); };
    const a = rd.from - 5, b = rd.to + 5;
    if (rd.main) {
      for (let t = a; t < b; t += 1) if (clear(t + 0.5, 7.5)) { strip(t, t + 1, -0.22, 0.16, PAINT); strip(t, t + 1, 0.22, 0.16, PAINT); }
      for (let t = a; t < b; t += 5) for (const o of [-5, 5]) if (clear(t + 1.2, 7.5) && rng.chance(0.94)) strip(t, t + 2.4, o, 0.17, rng.chance(0.3) ? FADED : PAINT);
    } else for (let t = a + 1; t < b - 1; t += 4.6) if (clear(t + 1, 5.4) && rng.chance(0.9)) strip(t, t + 2.1, 0, 0.17, rng.chance(0.35) ? FADED : PAINT);
    // edge lines run only where a kerb or an open edge backs them, so side lanes read as gaps
    for (let t = a; t < b; t += 2) for (const s of [-1, 1]) {
      const [x, z] = at(t + 1, s * (rd.width / 2 + 2)), ch = map.charAt(x, z);
      if ((ch === '#' || ch === 'v' || ch === 's' || ch === 'g' || ch === 'f') && clear(t + 1, rd.main ? 7 : 1.5) && rng.chance(0.95)) strip(t, t + 2, s * (rd.width / 2 - 0.55), 0.13, rng.chance(0.4) ? FADED : PAINT);
    }
  }
}

function zebra(g: Geo, x: number, z: number, axis: 'x' | 'z', width: number, rng = cityRng(Math.round(x * 3 + z))): void {
  for (let o = -width / 2 + 0.75; o < width / 2 - 0.5; o += 1.12) {
    const col = rng.chance(0.25) ? FADED : STRIPE, w = 0.56, l = 1.45;
    if (axis === 'z') g.flat(x + o, z - l, x + o + w, z + l, Y.paint, col); else g.flat(x - l, z + o, x + l, z + o + w, Y.paint, col);
  }
}

function junctions(map: WorldMap, L: Layers, words: WordAtlas): void {
  const g = L.ground, rng = cityRng(3), d = L.decal;
  for (const s of map.signals) {
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const ax = dx ? 'x' : 'z', zx = s.x + dx * (s.half + 3), zz = s.z + dz * (s.half + 3);
    zebra(g, zx, zz, ax, 20);
    // stop line and arrows on the incoming (left-hand) half
    const sx = s.x + dx * (s.half + 5.6), sz = s.z + dz * (s.half + 5.6);
    const lx = -dz, lz = dx; // left of traffic arriving from this arm
    const hx = Math.abs(dx) * 0.25, hz = Math.abs(dz) * 0.25; g.flat(Math.min(sx, sx + lx * 9.4) - hx, Math.min(sz, sz + lz * 9.4) - hz, Math.max(sx, sx + lx * 9.4) + hx, Math.max(sz, sz + lz * 9.4) + hz, Y.paint, PAINT);
    for (const o of [2.6, 7.3]) arrow(g, sx + dx * 6 + lx * o, sz + dz * 6 + lz * o, Math.atan2(-dx, -dz), o > 5);
  }
  // yellow box of the junction, drawn as a worn cream lattice
  for (let i = -8; i <= 8; i += 4) { const a = Math.max(-8, i - 8), b = Math.min(8, i + 8); g.stroke([[s.x + a, s.z + i - a], [s.x + b, s.z + i - b]].filter((p) => Math.abs(p[1] - s.z) <= 8.1) as [number, number][], 0.12, Y.paint, LATTICE); g.stroke([[s.x + a, s.z - i + a], [s.x + b, s.z - i + b]].filter((p) => Math.abs(p[1] - s.z) <= 8.1) as [number, number][], 0.12, Y.paint, LATTICE); }
  }
  for (const a of map.roads) for (const b of map.roads) {
    if (a.axis === b.axis || (a.main && b.main)) continue;
    // zebra across road a, just outside road b
    for (const e of [-1, 1]) {
      const t = b.at + e * (b.width / 2 + 2.6); if (t < a.from + 1 || t > a.to - 1) continue;
      if (a.axis === 'x' ? a.at < b.from - 6 || a.at > b.to + 6 : a.at < b.from - 6 || a.at > b.to + 6) continue;
      if (!b.main && !a.main && !rng.chance(0.45)) continue;
      if (a.main && !rng.chance(0.4)) continue;
      const x = a.axis === 'x' ? t : a.at, z = a.axis === 'x' ? a.at : t;
      if (map.charAt(x, z) === 'u' || map.charAt(x, z) === '#') continue;
      zebra(g, x, z, a.axis, a.width);
    }
  }
  const slow = words.line('SLOW', 150, 1), school = words.line('SCHOOL', 150, 1), clear = words.line('KEEP CLEAR', 150, 0.8), gently = words.line('HORN OK', 150, 1.1);
  const word = (w: typeof slow, x: number, z: number, h: number, len: number) => { const W = Math.min(len * w.ratio, 8.2); d.at(x, 0, z, h); d.flat(-W / 2, -len / 2, W / 2, len / 2, Y.word, LETTER, w.uv); };
  // heading: the reader rides along local -Z
  word(slow, colX(21) , rowZ(8.5) + 6, 0, 2.6); word(slow, colX(3) - 2.3, rowZ(18) + 7, 0, 2.6); word(slow, colX(27) - 2.3, rowZ(11) + 7, 0, 2.6);
  word(slow, colX(8) - 7, rowZ(7) - 2.4, -Math.PI / 2, 2.6); word(slow, colX(17), rowZ(8.5) + 6, 0, 2.6);
  word(school, colX(19), rowZ(20.5), 0, 2.9); word(school, colX(19), rowZ(15.6), Math.PI, 2.9);
  word(clear, colX(14) + 0.2, rowZ(24), 0, 2.9); word(gently, colX(8), rowZ(25) + 2.4, Math.PI / 2, 2.6); word(gently, -5, rowZ(4), 0, 2.9);
  word(slow, colX(42) - 2.3, rowZ(18) + 7, 0, 2.6); word(slow, colX(27) - 2.3, rowZ(31) + 7, 0, 2.6); word(gently, colX(20), rowZ(40) + 2.4, Math.PI / 2, 2.6); word(clear, colX(14) + 0.2, rowZ(38), 0, 2.9); word(slow, colX(38) - 7, rowZ(27) - 2.4, -Math.PI / 2, 2.6);
  d.at(0, 0, 0);
}

function arrow(g: Geo, x: number, z: number, h: number, bend: boolean): void {
  g.at(x, 0, z, h);
  g.flat(-0.14, -2, 0.14, bend ? 0.6 : 1.1, Y.paint, PAINT);
  if (bend) { g.flat(0, 0.34, 0.95, 0.62, Y.paint, PAINT); g.tri([0.95, Y.paint, 1.05], [1.75, Y.paint, 0.48], [0.95, Y.paint, -0.1], PAINT); }
  else g.tri([0, Y.paint, 2.2], [0.62, Y.paint, 0.95], [-0.62, Y.paint, 0.95], PAINT);
  g.at(0, 0, 0);
}

function breakers(map: WorldMap, L: Layers): void {
  const g = L.ground, dark = ink(C.ink, 1, C.asphaltDark, 0.35), pale = ink(C.mustard, 1, C.paint, 0.25);
  for (const b of map.breakers) {
    g.at(b.x, 0, b.z, b.axis === 'x' ? Math.PI / 2 : 0);
    const n = 10, w = (b.width - 0.6) / n, prof: [number, number][] = [[0.95, 0.02], [0.45, 0.15], [-0.45, 0.15], [-0.95, 0.02]];
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
      const x0 = -b.width / 2 + 0.3 + i * w, sk = 0.5; // slanted stripes
      const p = prof[k], q = prof[k + 1];
      g.quad([x0 + p[0] * sk, p[1], p[0]], [x0 + w + p[0] * sk, p[1], p[0]], [x0 + w + q[0] * sk, q[1], q[0]], [x0 + q[0] * sk, q[1], q[0]], i % 2 ? dark : pale);
    }
  }
  g.at(0, 0, 0);
}

export const PITCH = { x: -58, z: 42 };
function maidan(g: Geo): void {
  const rng = cityRng(4), x0 = -110, x1 = -10, z0 = 10, z1 = 80;
  const pale = ink(C.dust, 1.07), deep = ink(C.dust, 0.9), grass = ink(C.foliage, 1, C.dust, 0.52), tuft = ink(C.foliage, 1, C.dust, 0.25);
  // grass survives round the edge; feet and tyres have won the middle
  for (let i = 0; i < 46; i++) {
    const side = rng.int(0, 3), t = rng.next(), e = rng.range(1, 9), x = side < 2 ? x0 + 4 + t * (x1 - x0 - 8) : side === 2 ? x0 + e : x1 - e, z = side === 0 ? z0 + e : side === 1 ? z1 - e : z0 + 4 + t * (z1 - z0 - 8);
    const rx = Math.min(rng.range(2.5, 6.5), x - x0, x1 - x), rz = Math.min(rng.range(1.6, 4), z - z0, z1 - z); if (rx < 1 || rz < 0.8) continue;
    g.blob(x, z, rx, rz, 0.006 + i * 0.00006, i % 3 ? grass : ink(C.foliage, 1, C.dust, 0.62), rng, 13, 0.34);
  }
  for (let i = 0; i < 26; i++) g.blob(rng.range(x0 + 12, x1 - 12), rng.range(z0 + 9, z1 - 9), rng.range(2, 7), rng.range(1, 3.2), 0.0125 + i * 0.00005, i % 2 ? pale : deep, rng, 12, 0.36);
  for (let i = 0; i < 90; i++) { const x = rng.range(x0 + 1, x1 - 1), z = rng.range(z0 + 1, z1 - 1); if (Math.hypot(x - PITCH.x, z - PITCH.z) < 24) continue; for (let k = 0; k < 3; k++) g.tri([x + k * 0.32 - 0.1, 0.02, z], [x + k * 0.32 + 0.12, 0.02, z], [x + k * 0.36, 0.02, z - 0.55], tuft); }
  // scooter shortcuts worn diagonally across
  for (const p of [[[-75, 10], [-70, 22], [-84, 40], [-92, 60], [-108, 72]], [[-35, 10], [-31, 26], [-26, 46], [-12, 62]], [[-10, 30], [-30, 26], [-60, 17], [-80, 14], [-109, 24]]]) for (const o of [-0.55, 0.55]) g.stroke(smooth(p as [number, number][]).map(([x, z]) => [x + o, z + o * 0.6]), 0.34, 0.016, ink(C.dust, 0.84));
  const { x, z } = PITCH;
  g.blob(x, z, 11, 17, 0.0145, ink(C.dust, 1.04, C.foliage, 0.12), rng, 22, 0.1);
  const turf = ink(C.cream, 1, C.dust, 0.42); for (let i = 0; i < 26; i++) { const w = () => 1.75 + rng.next() * 0.22; g.quad([x - w(), 0.02, z - 11.7 + i * 0.9], [x + w(), 0.02, z - 11.7 + i * 0.9], [x + w(), 0.02, z - 12.6 + i * 0.9], [x - w(), 0.02, z - 12.6 + i * 0.9], turf); }
  g.blob(x + 0.2, z - 8.3, 1, 1.9, 0.024, ink(C.dust, 0.9), rng, 9); g.blob(x - 0.2, z + 8.3, 1, 1.9, 0.024, ink(C.dust, 0.9), rng, 9);
  for (const s of [-1, 1]) { const c = z + s * 8.8; g.flat(x - 1.9, c - 0.06, x + 1.9, c + 0.06, 0.03, PAINT); g.flat(x - 1.9, c - s * 1.3 - 0.06, x + 1.9, c - s * 1.3 + 0.06, 0.03, PAINT); for (const o of [-1.35, 1.35]) g.flat(x + o - 0.05, c - 1.3, x + o + 0.05, c + 1.3, 0.03, PAINT); }
  // boundary: chalked rope, scuffed away where bikes cross it
  for (let i = 0; i < 90; i++) if (rng.chance(0.88)) g.ring(x, z, 27.4, 27.75, 0.03, PAINT, 1, (i / 90) * 6.2832, ((i + 0.72) / 90) * 6.2832, 0.98);
}

export function smooth(p: [number, number][], n = 6): [number, number][] {
  const out: [number, number][] = [], P = (i: number) => p[Math.max(0, Math.min(p.length - 1, i))];
  for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < n; k++) { const t = k / n, f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); out.push([f(P(i - 1)[0], P(i)[0], P(i + 1)[0], P(i + 2)[0]), f(P(i - 1)[1], P(i)[1], P(i + 1)[1], P(i + 2)[1])]); }
  out.push(p[p.length - 1]); return out;
}

function beach(g: Geo): void {
  const rng = cityRng(5), sand = ink(C.sand), wet = ink(C.sand, 0.8, C.asphalt, 0.2);
  for (let z = -140; z < 200; z += 2) { // sand runs past the last tile, under the water
    g.quad([-140, 0.002, z + 2], [-130, 0.002, z + 2], [-130, 0.002, z], [-140, 0.002, z], sand);
    g.quad([-140, 0.01, z + 2], [shoreX(z + 2) + 1.5 + 0.3 * Math.sin(z), 0.01, z + 2], [shoreX(z) + 1.5 + 0.3 * Math.sin(z - 2), 0.01, z], [-140, 0.01, z], wet);
  }
  for (let i = 0; i < 40; i++) g.blob(rng.range(-129, -122), rng.range(-136, 126), rng.range(0.8, 1.9), rng.range(1.5, 5), 0.008 + i * 0.00005, ink(C.sand, i % 2 ? 0.93 : 1.05), rng, 11, 0.3);
  // tyre tracks and footprints
  for (const o of [0, 1.5]) g.stroke(smooth([[-124 + o, -138], [-126 + o, -100], [-123.5 + o, -60], [-126.5 + o, -20], [-124 + o, 30], [-126 + o, 80], [-123 + o, 126], [-125.5 + o, 160], [-123 + o, 178]], 14), 0.3, 0.014, ink(C.sand, 0.86));
  for (let w = 0; w < 7; w++) { let x = rng.range(-129, -122), z = -132 + w * 36, a = rng.range(-0.5, 0.5); for (let i = 0; i < 30; i++) { a += rng.range(-0.16, 0.16); x = Math.min(-121.4, Math.max(-131, x + Math.sin(a) * 0.75)); z += 0.75; const s = i % 2 ? 0.17 : -0.17; g.disc(x + s, z, 0.1, 0.016, ink(C.sand, 0.76), 5, 0.19); } }
  const lip = (z: number) => -119.7 + 0.55 * Math.sin(z * 0.23) * Math.sin(z * 0.071 + 1) + 0.18 * Math.sin(z * 1.1); // sand blown over the road edge
  for (let z = -140; z < 180; z += 1) g.quad([-120.6, 0.036, z + 1], [lip(z + 1), 0.036, z + 1], [lip(z), 0.036, z], [-120.6, 0.036, z], sand);
}

/** Beyond the last wall: a torn ink edge, then bare paper with the printer's marks. */
function sheet(L: Layers, words: WordAtlas): void {
  const g = L.ground, rng = cityRng(6), I = ink(C.ink), y = -0.03, H = HALF_H, W = HALF_W, S = SOUTH, E = EAST, edge = ink(C.asphaltDark);
  for (const [x0, z0, x1, z1] of [[-330, -330, 490, TANK.z0], [-330, TANK.z1, 490, 460], [-330, TANK.z0, TANK.x0, TANK.z1], [TANK.x1, TANK.z0, 490, TANK.z1]]) g.flat(x0, z0, x1, z1, -0.06, ink(C.cream)); // the tank is sunk through the paper
  const wob = (t: number) => 3.6 + 0.9 * Math.sin(t * 0.21) + 0.5 * Math.sin(t * 0.83 + 2) + rng.range(-0.28, 0.28);
  const run = (put: (t: number, o: number) => [number, number], a: number, b: number, flip: boolean) => {
    let po = wob(a); for (let t = a; t < b; t += 1.3) { const [mx, mz] = put(t + 0.65, -1); if (isPaper(Math.floor((mx + W) / TILE), Math.floor((mz + H) / TILE))) continue;
      const o = wob(t + 1.3), A = put(t, -1), B = put(t + 1.3, -1), Cc = put(t + 1.3, o), D = put(t, po); po = o;
      const q = [A, B, Cc, D].map(([x, z]) => [x, y, z] as const); flip ? g.quad(q[3], q[2], q[1], q[0], edge) : g.quad(q[0], q[1], q[2], q[3], edge);
      if (rng.chance(0.12)) { const [x, z] = put(t, o + rng.range(0.4, 1.8)); g.blob(x, z, rng.range(0.12, 0.5), rng.range(0.1, 0.4), y, edge, rng, 7); } }
  };
  run((t, o) => [t, -H - o], -W + 28, E + 3, false); run((t, o) => [t, S + o], -19.6, E + 3, true); run((t, o) => [E + o, t], -H - 3, S + 3, true);
  const reg = (x: number, z: number) => { g.ring(x, z, 1.5, 1.68, y, I, 28); g.ring(x, z, 0.62, 0.8, y, I, 18); g.flat(x - 2.8, z - 0.07, x + 2.8, z + 0.07, y + 0.004, I); g.flat(x - 0.07, z - 2.8, x + 0.07, z + 2.8, y + 0.004, I); };
  const inksUsed = [C.pink, C.cream, C.ink, C.asphalt, C.peach, C.mint, C.sky, C.mustard, C.lilac, C.terracotta, C.foliage, C.sea, C.marigold, C.beacon];
  const bar = (x: number, z: number, dx: number, dz: number) => inksUsed.forEach((k, i) => { const X = x + dx * i * 2.5, Z = z + dz * i * 2.5; g.flat(X - 0.12, Z - 0.12, X + 2.52, Z + 2.52, y, I); g.flat(X, Z, X + 2.4, Z + 2.4, y + 0.005, ink(k)); });
  // Three gaps in the wall of houses, at the head and foot of the avenue and the end of MG Road, where you can see the margin.
  run((t, o) => [t, -H + 8.6 - o * 0.42], -31, 30, false); run((t, o) => [t, S - 18.6 + o * 0.42], -31, 30, true); run((t, o) => [E - 8.6 + o * 0.42, t], -31, 10, true);
  const d = L.decal, title = words.line('OUT FOR DELIVERY', 210, 0.12, 10), sub = words.line('SIJJY CITY   \u2022   SHEET 1 OF 1   \u2022   PRINTED AT DUSK', 84, 0.08, 6), end = words.line('END OF SHEET. THE ORDERS CONTINUE.', 110, 0.1, 5);
  const put = (w: typeof title, x: number, z: number, h: number, col: Ink, yaw = 0, y2 = 0) => { const wd = h * w.ratio; d.at(x, y2, z, yaw); d.flat(-wd / 2, -h / 2, wd / 2, h / 2, 0, col, w.uv); };
  put(title, 0.4, -H + 0.95, 5.2, ink(C.pink), 0, 0.01); put(title, 0, -H + 0.6, 5.2, I, 0, 0.02); put(sub, 0, -H + 4.4, 1.55, I, 0, 0.01);
  reg(-26.5, -H + 1.5); reg(26.5, -H + 1.5); bar(-17.5, -H - 6.2, 1, 0);
  put(end, 0, S - 14.6, 1.7, I, 0, 0.01); reg(-23, S - 14.6); reg(23, S - 14.6); bar(-17.5, S - 11.6, 1, 0);
  put(title, E - 3.8, -9.7, 3.4, ink(C.pink), Math.PI / 2, 0.01); put(title, E - 4.05, -10, 3.4, I, Math.PI / 2, 0.02); reg(E - 4.2, -27); reg(E - 4.2, 7); bar(E - 0.6, -27.5, 0, 1);
  d.at(0, 0, 0);
}
