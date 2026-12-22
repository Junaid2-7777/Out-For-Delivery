import { COLOURS as C } from '../game/config';
import type { Rng } from '../game/rng';
import { COLS, HALF_H, HALF_W, ROWS, TILE, type Box, type WorldMap } from '../world/map';
import { reserved } from './city-districts';
import { Geo, cityRng, ink, isPaper, type Ink, type Layers, type SignAtlas, type V } from './city-geo';

interface Lot { c: number; r: number; w: number; h: number; box: Box; open: { n: boolean; s: boolean; e: boolean; w: boolean }; low: boolean; zone: 'market' | 'colony' | 'main' | 'south' | 'beach' | 'edge' | 'east' | 'old' }

const WALLS = [C.peach, C.mint, C.sky, C.mustard, C.lilac, 0xf3ddc3, 0xf0a58a, 0xb9d6c4];
/** The old town was painted by one very large batch of indigo. */
const OLD_WALLS = [0x7fa8e0, 0x9dbcf0, 0x6f97d6, C.cream, 0xb7ccf2], OLD_ROOFS = [ink(0x8fb0ea), ink(0xa9c3f2), ink(0x7b9fdf), ink(0xe9dfe2), ink(0x9ab6ea)];
const TRIM = ink(0xfbead2), DARK = ink(C.ink, 1, C.asphaltDark, 0.45), LIT = ink(0xffcf6b), LIT2 = ink(0xffe9bd), LINE = ink(0x5a4a80);
const TERRA = [ink(C.terracotta, 0.92, 0xf0a070, 0.18), ink(C.terracotta, 0.87, 0xf0a070, 0.15)], SHEET = [ink(0x9fb4c4), ink(0x879db2)];
const CLOTH = [C.sky, C.mustard, C.mint, C.offwhite, C.terracotta, C.lilac, C.marigold, C.offwhite];
const SHOPS = ['RAJU TAILORS', 'LUCKY FANS', 'GUDDU CYCLE WORKS', 'MEENA BANGLES', 'HOTEL SUNNY DAY', 'PAPPU MOBILES', 'COPY LAMINATION', 'TIP TOP SALOON', 'ASHA MEDICALS', 'BRIGHT TUITIONS', 'STAR PAINTS', 'FRESH FISH', 'MANGO JUICE', 'A1 PUNCTURE', 'NAINA OPTICALS', 'ROYAL FURNITURE', 'HONEST TRADERS', 'BUN & TEA', 'SPEEDY TYPING', 'NEW OLD BOOKS', 'BALU BRASS BAND', 'COCONUT POINT', 'DELUXE LODGE', 'KITES & STRING'];
const BOARD: [number, number, number][] = [[0x1f7a63, 0xfff1d8, 0x2a2050], [0xffae1f, 0x2a2050, 0xfff1d8], [0xfff1d8, 0xc9452c, 0xf2c14e], [0x3a2f6b, 0xffd27a, 0xe2603f], [0xe2603f, 0xfff1d8, 0x2a2050], [0x8fc4e6, 0x2a2050, 0xfff1d8]];

/** Roofs and fronts are the last thing to look at. How far their fittings are pulled toward the roof or wall behind them, and how many a roof keeps. */
const QUIET = { roof: 0.42, paint: 0.6, front: 0.3, stripe: 0.45, items: 3 } as const;

/** Every solid '#' tile becomes part of a building, a walled yard or the Sijjy store. */
export class Buildings {
  /** roof or parapet height per tile, for signs and wires */
  readonly top: number[] = new Array(COLS * ROWS).fill(0);
  /** extra height of a pitched roof, so boards clear it */
  private readonly ridge: number[] = new Array(COLS * ROWS).fill(0);
  /** shop boards that face the camera, so trees and poles can stand clear of them */
  readonly boards: { x: number; z: number; hw: number }[] = [];
  /** where the address boards will go; roofs keep clutter out from in front */
  readonly plates: { x: number; z: number }[] = [];
  private rng = cityRng(20); private shop = 0; private lastWall = -1; private yards = 0;
  /** later: leave the raising to the caller, who runs raise() a lot at a time. */
  constructor(private map: WorldMap, private L: Layers, private atlas: SignAtlas, later = false) {
    for (const p of [...map.pickups, ...map.drops]) { const dx = Math.sign(p.doorX - p.x), dz = Math.sign(p.doorZ - p.z); if (!(dx && dz)) this.plates.push({ x: p.x + dx * 8.9, z: p.z + dz * 6 + (dz < 0 ? -0.35 : 1.4 * dz) }); }
    this.plates.push({ x: 103, z: 69 }); // the station board
    if (!later) for (const _ of this.raise());
  }
  /** Builds one lot, or one landmark, at each step. */
  *raise(): Generator<void> {
    for (const lot of this.lots()) { this.build(lot); yield; }
    this.station(); yield; this.store(); yield; for (const s of [...this.map.pickups, ...this.map.drops]) { this.doorstep(s); yield; }
  }

  heightAt(x: number, z: number): number { const c = this.map.col(x), r = this.map.row(z); return c < 0 || r < 0 || c >= COLS || r >= ROWS ? 0 : this.top[r * COLS + c]; }

  // ---------------------------------------------------------------- lots
  private lots(): Lot[] {
    const { map, rng } = this, used = new Uint8Array(COLS * ROWS), out: Lot[] = [];
    const free = (c: number, r: number) => c >= 0 && r >= 0 && c < COLS && r < ROWS && map.char(c, r) === '#' && !used[r * COLS + c] && c !== 23 && !isPaper(c, r) && !reserved(c, r);
    for (const [c, r] of [[16, 23], [17, 23], [16, 24], [17, 24], [24, 20], [25, 20], [24, 21], [25, 21]]) used[r * COLS + c] = 1;
    const uniform = (c: number, r: number, w: number, h: number) => {
      const col = (cc: number) => { let n = 0; for (let i = 0; i < h; i++) n += map.solid(cc, r + i) ? 1 : 0; return n === 0 || n === h; };
      const row = (rr: number) => { let n = 0; for (let i = 0; i < w; i++) n += map.solid(c + i, rr) ? 1 : 0; return n === 0 || n === w; };
      return col(c - 1) && col(c + w) && row(r - 1) && row(r + h);
    };
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (!free(c, r)) continue;
      const tries = rng.shuffle([[2, 1], [2, 2], [1, 2], [1, 1], [2, 1], [3, 1], [2, 2], [1, 2]]);
      for (const [w, h] of [...tries, [1, 1]]) {
        let ok = true;
        for (let i = 0; i < w && ok; i++) for (let j = 0; j < h && ok; j++) ok = free(c + i, r + j);
        if (!ok || !uniform(c, r, w, h)) continue;
        for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) used[(r + j) * COLS + c + i] = 1;
        const a = map.boxes[r * COLS + c]!, b = map.boxes[(r + h - 1) * COLS + c + w - 1]!;
        const open = { n: !map.solid(c, r - 1), s: !map.solid(c, r + h), w: !map.solid(c - 1, r), e: !map.solid(c + w, r) };
        const north = map.char(c, r - 1), g = 0.14;
        const box = { x0: a.x0 + (open.w ? 0 : g), z0: a.z0 + (open.n ? 0 : g), x1: b.x1 - (open.e ? 0 : g), z1: b.z1 - (open.s ? 0 : g) };
        const zone = r === 0 || r > ROWS - 3 || c > COLS - 3 ? 'edge' : c > 27 && r < 13 ? 'old' : r > 27 ? (c > 27 ? 'market' : c < 14 ? 'colony' : 'south') : c > 23 ? 'east' : c < 6 ? 'beach' : c === 13 || c === 12 || c === 16 ? 'main' : r < 13 ? (c < 14 ? 'market' : 'colony') : 'south';
        out.push({ c, r, w, h, box, open, low: open.n && north !== '=', zone }); break;
      }
    }
    return out;
  }

  private build(l: Lot): void {
    const { rng, L } = this, b = l.box, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, s = L.s(cx, cz);
    const w = b.x1 - b.x0, d = b.z1 - b.z0;
    const set = (h: number) => { for (let i = 0; i < l.w; i++) for (let j = 0; j < l.h; j++) this.top[(l.r + j) * COLS + l.c + i] = h; };
    const hasDoor = [...this.map.pickups, ...this.map.drops].some((p) => p.doorX > b.x0 - 1.6 && p.doorX < b.x1 + 1.6 && p.doorZ > b.z0 - 1.6 && p.doorZ < b.z1 + 1.6);
    if (l.w * l.h === 1 && !hasDoor && l.zone !== 'edge' && rng.chance(0.3) && this.yards < 20) { this.yards++; this.yard(l); set(1.4); return; }
    if ((l.zone === 'east' && this.map.char(l.c, l.r) === '#' && !this.tower && l.w * l.h >= 2)) { this.tower = true; this.waterTower(l); set(1.6); return; }
    this.wash = l.zone === 'old'; let wi = rng.int(0, WALLS.length - 1); if (wi === this.lastWall) wi = (wi + 3) % WALLS.length; this.lastWall = wi;
    const hex = this.wash ? OLD_WALLS[wi % OLD_WALLS.length] : WALLS[wi], wall = ink(hex, 0.96), plinth = ink(hex, 0.72), floor = 3.1;
    const pitched = rng.chance(this.wash ? 0.1 : l.zone === 'beach' ? 0.7 : l.zone === 'market' ? 0.32 : l.zone === 'colony' ? 0.4 : l.zone === 'south' ? 0.45 : 0.22) && Math.max(l.w, l.h) <= 2;
    let h = l.low ? rng.range(3.7, 4.7) : l.open.n ? rng.range(4.8, 7) : l.r === 0 ? rng.range(6, 9.5) : rng.chance(0.45) ? rng.range(6.3, 7) : rng.range(3.9, 9.4);
    if (pitched) h = Math.min(h, l.low ? 3.2 : 6.2);
    // two deep lots step up toward the viewer: the front half hides only the back half's roof
    if (l.h === 2 && !pitched && rng.chance(0.75)) {
      const zm = b.z0 + d * rng.range(0.4, 0.6), h2 = Math.min(9.5, Math.max(h, 3.6) + rng.range(2.6, 3.4));
      this.block(s, b.x0, b.z0, b.x1, zm, h, wall, plinth); this.flatRoof(b.x0, b.z0, b.x1, zm, h, hex, false);
      this.block(s, b.x0, zm, b.x1, b.z1, h2, wall, plinth); this.flatRoof(b.x0, zm, b.x1, b.z1, h2, hex, true);
      this.facades(l, h, h2, zm, floor, hex); set(h2 + 0.4); for (let i = 0; i < l.w; i++) this.top[l.r * COLS + l.c + i] = h + 0.4; return;
    }
    this.block(s, b.x0, b.z0, b.x1, b.z1, h, wall, plinth);
    if (pitched) { const rise = Math.min(2.3, Math.min(w, d) * 0.24); for (let i = 0; i < l.w; i++) for (let j = 0; j < l.h; j++) this.ridge[(l.r + j) * COLS + l.c + i] = rise * 0.85; rng.chance(0.4) ? this.hip(s, b, h, rise) : this.gable(s, b, h, rise, w >= d, wall); } else {
      this.flatRoof(b.x0, b.z0, b.x1, b.z1, h, hex, true);
      if (!l.low && w > 12 && rng.chance(0.6)) { // set-back upper room
        const uw = w * rng.range(0.4, 0.55), left = rng.chance(0.5), ux0 = left ? b.x0 + 0.5 : b.x1 - 0.5 - uw, uz0 = b.z0 + 1, uz1 = b.z0 + d * 0.62;
        s.box(ux0, h, uz0, ux0 + uw, h + 2.7, uz1, ink(hex, 0.9)); this.flatRoof(ux0, uz0, ux0 + uw, uz1, h + 2.7, hex, false); this.windowsRow(ux0, ux0 + uw, h, uz1, 0, ink(hex, 0.9));
      }
    }
    this.facades(l, h, h, b.z1, floor, hex); set(h + (pitched ? 0.2 : 0.4));
  }
  private tower = false; private wash = false;

  private block(s: Geo, x0: number, z0: number, x1: number, z1: number, h: number, wall: Ink, plinth: Ink): void {
    s.box(x0, 0, z0, x1, h, z1, wall, wall, 't'); s.box(x0 - 0.06, 0, z0 - 0.06, x1 + 0.06, 0.55, z1 + 0.06, plinth);
  }

  // ---------------------------------------------------------------- roofs
  private gable(s: Geo, b: Box, h: number, rise: number, alongX: boolean, wall: Ink): void {
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, L = (alongX ? b.x1 - b.x0 : b.z1 - b.z0) / 2, W = (alongX ? b.z1 - b.z0 : b.x1 - b.x0) / 2, ov = 0.42, n = Math.round(W / 0.62);
    const cast = s; s = this.L.d(cx, cz); s.at(cx, h, cz, alongX ? 0 : Math.PI / 2); cast.at(cx, h, cz, alongX ? 0 : Math.PI / 2);
    cast.quad([-L - ov, rise - 0.3, 0], [L + ov, rise - 0.3, 0], [L + ov, -0.22, W + ov], [-L - ov, -0.22, W + ov], TRIM); cast.quad([L + ov, rise - 0.3, 0], [-L - ov, rise - 0.3, 0], [-L - ov, -0.22, -W - ov], [L + ov, -0.22, -W - ov], TRIM); cast.at(0, 0, 0);
    for (const k of [1, -1]) for (let i = 0; i < n; i++) { // tile courses, each lapping the next
      const t0 = i / n, t1 = (i + 1) / n, z0 = (W + ov) * (1 - t0), z1 = (W + ov) * (1 - t1), y0 = rise * t0 - 0.16, y1 = rise * t1 - 0.16, c = TERRA[i % 2], e = L + ov, u = 0.03;
      k > 0 ? s.quad([-e, y0 + u, z0], [e, y0 + u, z0], [e, y1, z1], [-e, y1, z1], c) : s.quad([e, y0 + u, -z0], [-e, y0 + u, -z0], [-e, y1, -z1], [e, y1, -z1], c);
      if (this.rng.chance(0.35)) { const x = this.rng.range(-e + 0.6, e - 1.6), q = ink(0xe4764a); if (k > 0) s.quad([x, y0 + u + 0.02, z0], [x + 1, y0 + u + 0.02, z0], [x + 1, y1 + 0.03, z1], [x, y1 + 0.03, z1], q); }
    }
    s.box(-L - ov - 0.05, rise - 0.2, -0.2, L + ov + 0.05, rise + 0.08, 0.2, ink(0xf2b48c));
    for (const k of [1, -1]) k > 0 ? s.tri([L, 0, W], [L, 0, -W], [L, rise - 0.2, 0], wall) : s.tri([-L, 0, -W], [-L, 0, W], [-L, rise - 0.2, 0], wall);
    s.box(-L - ov, -0.26, W + ov - 0.12, L + ov, -0.04, W + ov, TRIM); s.box(-L - ov, -0.26, -W - ov, L + ov, -0.04, -W - ov + 0.12, TRIM);
    s.at(0, 0, 0);
  }
  private hip(s: Geo, b: Box, h: number, rise: number): void {
    const X = (b.x1 - b.x0) / 2 + 0.42, Z = (b.z1 - b.z0) / 2 + 0.42, m = Math.min(X, Z), n = 7, hx = (b.x0 + b.x1) / 2, hz = (b.z0 + b.z1) / 2, cast = s; s = this.L.d(hx, hz); s.at(hx, h, hz);
    { const a = X - m, c = Z - m, y = rise - 0.35, o = -0.12; cast.at(hx, h, hz); cast.quad([-a, y, c], [a, y, c], [X, o, Z], [-X, o, Z], TRIM); cast.quad([a, y, -c], [-a, y, -c], [-X, o, -Z], [X, o, -Z], TRIM); cast.quad([a, y, c], [a, y, -c], [X, o, -Z], [X, o, Z], TRIM); cast.quad([-a, y, -c], [-a, y, c], [-X, o, Z], [-X, o, -Z], TRIM); cast.at(0, 0, 0); }
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n, a = X - m * t0, c = Z - m * t0, a1 = X - m * t1, c1 = Z - m * t1, y0 = rise * t0 - 0.06, y1 = rise * t1 - 0.14, k = TERRA[i % 2];
      s.quad([-a, y0, c], [a, y0, c], [a1, y1, c1], [-a1, y1, c1], k); s.quad([a, y0, -c], [-a, y0, -c], [-a1, y1, -c1], [a1, y1, -c1], k);
      s.quad([a, y0, c], [a, y0, -c], [a1, y1, -c1], [a1, y1, c1], k); s.quad([-a, y0, -c], [-a, y0, c], [-a1, y1, c1], [-a1, y1, -c1], k);
    }
    const r: Ink = ink(0xf2b48c), L = X - m, K = Z - m; s.box(-L - 0.18, rise - 0.25, -K - 0.18, L + 0.18, rise + 0.02, K + 0.18, r);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.tube([[sx * X, 0, sz * Z], [sx * L, rise - 0.08, sz * K]], [0.15, 0.15], 4, r);
    s.at(0, 0, 0);
  }

  private flatRoof(x0: number, z0: number, x1: number, z1: number, h: number, hex: number, rich: boolean): void {
    const { rng } = this, s = this.L.s((x0 + x1) / 2, (z0 + z1) / 2), p = 0.24, ph = 0.42, rim = ink(hex, 1, 0xfdf0dc, 0.42), inner = ink(hex, 0.86);
    const floor = rng.pick([ink(0xd7c4c4), ink(0xcdb6b0), ink(0xe0c9ae), ink(0xc2b6cc), ink(0xcf9a80)]), washed = this.wash ? OLD_ROOFS[(this.shade = (this.shade * 5 + 3) % 7) % OLD_ROOFS.length] : floor;
    const fl = this.L.d((x0 + x1) / 2, (z0 + z1) / 2); fl.flat(x0, z0, x1, z1, h, washed);
    s.box(x0, h, z0, x1, h + ph, z0 + p, inner, rim); s.box(x0, h - 0.3, z1 - p, x1 + 0.03, h + ph, z1 + 0.05, inner, rim); s.box(x0, h, z0 + p, x0 + p, h + ph, z1 - p, inner, rim); s.box(x1 - p, h, z0 + p, x1, h + ph, z1 - p, inner, rim);
    const w = x1 - x0 - 1, d = z1 - z0 - 1; if (w < 2 || d < 2) return;
    // rain stains and waterproofing patches
    for (let i = 0; i < 2; i++) { const a = rng.range(1, w * 0.45), e = rng.range(0.7, d * 0.4), X = rng.range(x0 + 0.4 + a / 2, x1 - 0.4 - a / 2), Z = rng.range(z0 + 0.4 + e / 2, z1 - 0.4 - e / 2); fl.blob(X, Z, a / 2, e / 2, h + 0.015 + i * 0.012, ink(i ? 0xe7d5cb : 0xb9a3b4, 1, washed.getHex(), 0.65), rng, 8, 0.2); }
    const cw = 3.6, cd = 3.2, nx = Math.max(1, Math.floor(w / cw)), nz = Math.max(1, Math.floor(d / cd)), spots: [number, number][] = [];
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const X = x0 + 0.5 + (w / nx) * (i + 0.5), Z = z0 + 0.5 + (d / nz) * (j + 0.5); if (!this.plates.some((q) => Math.abs(q.x - X) < 4.6 && Z > q.z - 2.4 && Z < q.z + 3.6)) spots.push([X, Z]); }
    const list = rng.shuffle(spots), kit = rng.shuffle(['tank', 'stair', 'line', 'dish', 'solar', 'garden', 'tarp', 'cot', rng.chance(0.35) ? 'chilli' : 'rangoli', 'rebar', 'tank', 'line', 'ac', 'shed', 'coop', 'aerial', 'sky']);
    const count = Math.min(list.length, rich ? Math.min(7, Math.max(2, Math.round(w * d / rng.range(17, 30)))) : rng.int(1, 2));
    // Dropped items are still drawn, into a bin, so the seeded town keeps its shape.
    const keep = rich ? Math.min(QUIET.items, Math.ceil(w * d / 55)) : 1;
    for (let i = 0; i < count; i++) this.roofItem(kit[i], list[i][0], h, list[i][1], hex, washed, i >= keep);
    // whatever is still bare gets paint: flat, shadowless and almost free
    const bare = list.length - count, put = rich ? Math.min(bare, 1) : 0; for (let i = 0; i < put; i++) { const [X, Z] = list[count + Math.floor(bare / 2)], n = fl.tris; this.roofPaint(fl, X, h + 0.045, Z, floor); fl.fade(n, washed, QUIET.paint); }
  }

  private painted = 0; private chalk = cityRng(41);
  /** Games and marks somebody painted on their own roof. Thinned toward the roof's colour so they stay quiet. */
  private roofPaint(g: Geo, x: number, y: number, z: number, floor: Ink): void {
    const { chalk } = this, thin = (hex: number, t = 0.3) => ink(hex, 1, floor.getHex(), t), W = thin(C.offwhite, 0.18), D = thin(C.ink, 0.45), four = [C.terracotta, C.foliage, C.mustard, C.sky].map((c) => thin(c));
    g.at(x, y, z, chalk.range(-0.22, 0.22));
    switch (this.painted++ % 6) {
      case 0: { // ludo
        g.flat(-1.3, -1.3, 1.3, 1.3, 0, W); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], i) => { g.flat(a * 0.77 - 0.45, b * 0.77 - 0.45, a * 0.77 + 0.45, b * 0.77 + 0.45, 0.015, four[i]); g.disc(a * 0.77, b * 0.77, 0.24, 0.03, W, 6); });
        for (const k of [-0.9, -0.55, 0.55, 0.9]) { g.flat(k - 0.09, -0.09, k + 0.09, 0.09, 0.015, D); g.flat(-0.09, k - 0.09, 0.09, k + 0.09, 0.015, D); } g.disc(0, 0, 0.3, 0.015, four[0], 4); break; }
      case 1: { // hopscotch
        const c = thin(chalk.pick([C.sky, C.mint, C.marigold])); let v = -1.5; for (const two of [0, 0, 1, 0, 1, 0]) { for (const u of two ? [-0.3, 0.3] : [0]) { g.flat(u - 0.28, v, u + 0.28, v + 0.46, 0, W); g.flat(u - 0.2, v + 0.07, u + 0.2, v + 0.39, 0.015, two ? c : floor); } v += 0.5; } break; }
      case 2: { // a kite left drying
        const a = thin(chalk.pick([C.terracotta, C.lilac, C.marigold]), 0.15); g.tri([0, 0, -1.2], [-0.85, 0, -0.2], [0, 0, 0.75], a); g.tri([0, 0, -1.2], [0, 0, 0.75], [0.85, 0, -0.2], W); g.stroke([[0, 0.75], [0.25, 1], [-0.1, 1.25], [0.2, 1.6]], 0.08, 0, D); g.tri([0.2, 0, 1.4], [-0.05, 0, 1.75], [0.45, 0, 1.75], a); break; }
      case 3: { // chess
        g.flat(-1.2, -1.2, 1.2, 1.2, 0, D); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2) g.flat(-1.08 + i * 0.36, -1.08 + j * 0.36, -0.72 + i * 0.36, -0.72 + j * 0.36, 0.015, W); break; }
      case 4: { // terrace cricket: crease, stumps, a good length
        g.flat(-1.3, 0.95, 1.3, 1.07, 0, W); g.flat(-0.95, -1.4, -0.85, 1.4, 0, W); g.flat(0.85, -1.4, 0.95, 1.4, 0, W); for (const u of [-0.24, 0, 0.24]) g.flat(u - 0.05, 1.12, u + 0.05, 1.55, 0, four[0]); g.disc(0.2, -0.5, 0.2, 0, four[0], 8); break; }
      case 5: { // a sun for the crows
        const c = thin(C.marigold, 0.2); g.disc(0, 0, 0.62, 0, c, 12); for (let i = 0; i < 10; i++) { const a = i * 0.6283, p = (t: number, r: number): V => [Math.sin(t) * r, 0, Math.cos(t) * r]; g.tri(p(a + 0.17, 0.78), p(a - 0.17, 0.78), p(a, 1.3), i % 2 ? c : W); } break; }
    }
    g.at(0, 0, 0);
  }

  private bin = new Geo(); private scraps = new Geo(false, true);
  private roofItem(kind: string, x: number, h: number, z: number, hex: number, floor: Ink, drop: boolean): void {
    const { rng, bin, scraps } = this, L = drop ? { s: () => bin, d: () => bin, l: () => scraps } : this.L, s = L.s(x, z), l = L.l(x, z), all = [s, l, L.d(x, z)], from = all.map((g) => g.tris), yaw = rng.range(-0.12, 0.12); s.at(x, h, z, yaw); l.at(x, h, z, yaw);
    switch (kind) {
      case 'tank': { const c = rng.pick([ink(0x3d3268), ink(0x3d3268), ink(0xf6e7d0), ink(0x5f8fb5)]), lid = ink(0x6a5c96); for (const k of rng.chance(0.4) ? [-0.95, 0.95] : [0]) { s.cbox(k, 0, 0, 1.75, 0.5, 1.75, ink(0xc9b3ae)); s.cyl(k, 0.5, 0, 0.8, 0.8, 1.25, 10, c, null); s.cyl(k, 1.75, 0, 0.8, 0.34, 0.28, 10, c, lid); } break; }
      case 'stair': { s.cbox(0, 0, 0, 2.3, 2.25, 2.5, ink(hex, 0.93)); s.cbox(0, 2.25, 0.1, 2.8, 0.2, 3, TRIM); s.wall(-0.5, 0, 0.45, 1.85, 1.27, ink(C.terracotta, 0.7)); if (rng.chance(0.5)) { s.cyl(0.4, 2.45, -0.4, 0.62, 0.62, 0.95, 10, ink(0x3d3268), ink(0x6a5c96)); } break; }
      case 'line': { for (const k of [-1.7, 1.7]) s.cbox(k, 0, 0, 0.1, 1.9, 0.1, LINE); s.wire([-1.7, 1.85, 0], [1.7, 1.85, 0], 0.12, 0.05, LINE, 4); l.sway(1.8, 0.7, 0.16); let u = -1.5; while (u < 1.2) { const w = rng.range(0.4, 0.9), y = rng.range(0.55, 1.05), c = ink(rng.pick(CLOTH)); l.quad([u, y, 0.34], [u + w, y, 0.34], [u + w, 1.8, 0], [u, 1.8, 0], c); u += w + 0.1; } break; }
      case 'dish': { s.cyl(0, 0, 0, 0.07, 0.07, 0.8, 5, LINE); const n = 10; for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, P = (t: number): V => [Math.sin(t) * 0.72, 1.05 + Math.cos(t) * 0.45, 0.25 - Math.cos(t) * 0.55]; s.tri([0, 0.88, -0.08], P(b), P(a), ink(C.offwhite)); s.tri([0, 0.88, -0.08], P(a), P(b), ink(C.offwhite)); } s.cbox(0, 1.1, 0.62, 0.14, 0.14, 0.14, DARK); break; }
      case 'solar': { s.quad([-1.1, 0.25, 0.9], [1.1, 0.25, 0.9], [1.1, 1.15, -0.6], [-1.1, 1.15, -0.6], ink(0x3a5a8c)); for (let i = 0; i < 5; i++) { const u = -0.95 + i * 0.45; s.quad([u, 0.29, 0.86], [u + 0.09, 0.29, 0.86], [u + 0.09, 1.19, -0.56], [u, 1.19, -0.56], ink(C.sky)); } s.box(-1.2, 1.1, -1.05, 1.2, 1.6, -0.55, ink(C.offwhite)); break; }
      case 'garden': { const s = L.d(x, z).at(x, h, z, yaw); for (let i = 0; i < 6; i++) { const a = -1.2 + (i % 3) * 1.2 + (i > 2 ? 0.4 : 0), b = i < 3 ? -0.6 : 0.6; s.cyl(a, 0, b, 0.2, 0.3, 0.42, 4, ink(C.terracotta, 0.95), null); s.lump(a, 0.68, b, 0.42, 0.4, 0.42, ink(C.foliage), ink(C.foliageDark), rng, 0); if (i % 3 === 0) s.disc(a, b, 0.17, 1.09, ink(C.marigold), 5); } s.at(0, 0, 0); break; }
      case 'tarp': { const c = ink(rng.pick([C.sky, C.marigold, C.mint, 0x5b8fc0])); for (const a of [-1.5, 1.5]) for (const b of [-1.2, 1.2]) s.cbox(a, 0, b, 0.09, b < 0 ? 2 : 1.65, 0.09, LINE); l.sway(0, 1, 0.035); l.quad([-1.7, 1.6, 1.35], [0, 1.45, 1.35], [0, 1.85, -1.35], [-1.7, 2.05, -1.35], c); l.quad([0, 1.45, 1.35], [1.7, 1.62, 1.35], [1.7, 2, -1.35], [0, 1.85, -1.35], c); break; }
      case 'cot': { s.cbox(0, 0.32, 0, 1, 0.1, 2, ink(0xa8683e), ink(0xf6e2bb)); for (let i = 0; i < 4; i++) s.flat(-0.42, -0.8 + i * 0.45, 0.42, -0.65 + i * 0.45, 0.43, ink(0xd9a765)); s.cbox(0, 0.42, -0.72, 0.7, 0.14, 0.34, ink(C.sky)); s.cbox(1.2, 0, 0.3, 0.5, 0.4, 0.5, ink(C.mint)); break; }
      case 'chilli': { for (const k of [-0.95, 0.95]) { s.flat(k - 0.85, -1.1, k + 0.85, 1.1, 0.05, ink(C.offwhite)); s.blob(k, 0, 0.68, 0.9, 0.08, k < 0 ? ink(0xd64a2e) : ink(C.mustard), rng, 10, 0.18); } break; }
      case 'rangoli': { const s = L.d(x, z).at(x, h, z, yaw), a = ink(rng.pick([C.mint, C.sky, C.marigold, C.lilac])); s.disc(0, 0, 1.35, 0.04, ink(C.offwhite), 16); s.disc(0, 0, 1.1, 0.05, a, 8); s.ring(0, 0, 0.55, 0.72, 0.06, ink(C.offwhite), 12); s.disc(0, 0, 0.3, 0.06, ink(C.terracotta), 8); s.at(0, 0, 0); break; }
      case 'coop': { s.cbox(0, 0.5, 0, 1.9, 1.1, 1, ink(C.sky, 0.9), ink(0xc9684a)); for (const a of [-0.8, 0.8]) s.cbox(a, 0, 0, 0.12, 0.5, 0.8, LINE); for (let i = 0; i < 3; i++) s.wall(-0.75 + i * 0.55, 0.75, -0.4 + i * 0.55, 1.2, 0.51, DARK); for (const [a, b] of [[-1.5, 0.9], [-1.1, 1.3], [1.4, 0.8], [0.9, 1.4], [0.2, 1.2]]) s.tri([a, 0.12, b + 0.3], [a + 0.18, 0.12, b - 0.2], [a - 0.18, 0.12, b - 0.2], ink(C.offwhite)); break; }
      case 'aerial': { s.cyl(0, 0, 0, 0.06, 0.05, 3.2, 4, LINE, null); s.box(-1.1, 3.1, -0.05, 1.1, 3.2, 0.05, LINE); for (let i = 0; i < 5; i++) s.box(-1 + i * 0.5 - 0.04, 3.12, -0.6 + i * 0.07, -1 + i * 0.5 + 0.04, 3.2, 0.6 - i * 0.07, LINE); break; }
      case 'sky': { s.quad([-1.2, 0.2, 0.9], [1.2, 0.2, 0.9], [1.2, 0.9, 0], [-1.2, 0.9, 0], ink(C.seaLight)); s.quad([1.2, 0.2, -0.9], [-1.2, 0.2, -0.9], [-1.2, 0.9, 0], [1.2, 0.9, 0], ink(C.seaLight)); for (const u of [-0.4, 0.4]) s.quad([u - 0.05, 0.24, 0.9], [u + 0.05, 0.24, 0.9], [u + 0.05, 0.94, 0], [u - 0.05, 0.94, 0], ink(C.offwhite)); break; }
      case 'rebar': { for (const a of [-1.3, 1.3]) for (const b of [-1, 1]) { s.cbox(a, 0, b, 0.36, 1, 0.36, ink(0xb9a9b4)); for (const e of [-0.1, 0.1]) s.cbox(a + e, 1, b, 0.05, 0.75, 0.05, ink(0x9a4a38)); } s.cbox(0, 0, 0, 1.1, 0.4, 0.7, ink(0xc9684a), ink(0xdb8565)); break; }
      case 'ac': { for (const k of [-0.7, 0.7]) { s.cbox(k, 0.1, 0, 0.95, 0.72, 0.5, ink(C.offwhite)); s.at(x, h, z, yaw); s.disc(k, 0, 0.18, 0.83, LINE, 8); } break; }
      case 'shed': { const c = SHEET; for (const a of [-1.4, 1.4]) s.cbox(a, 0, 1, 0.12, 1.7, 0.12, LINE); s.cbox(0, 0, -0.9, 2.9, 1.9, 0.3, ink(hex, 0.85)); for (let i = 0; i < 8; i++) { const u = -1.6 + i * 0.4; s.quad([u, 1.75, 1.4], [u + 0.4, 1.75, 1.4], [u + 0.4, 2.35, -1.2], [u, 2.35, -1.2], c[i % 2]); } break; }
    }
    s.at(0, 0, 0); l.at(0, 0, 0); if (!drop) all.forEach((g, i) => g.fade(from[i], floor, QUIET.roof));
  }

  // ---------------------------------------------------------------- walls
  private windowsRow(x0: number, x1: number, y: number, z: number, yaw: number, _w: Ink): void {
    const n = Math.max(1, Math.floor((x1 - x0) / 2.6)), st = (x1 - x0) / n; void yaw;
    for (let i = 0; i < n; i++) this.window(this.L.d((x0 + x1) / 2, z), this.L.g((x0 + x1) / 2, z), x0 + st * (i + 0.5), y + 0.8, z, true);
  }
  private window(s: Geo, g: Geo, x: number, y: number, z: number, hood: boolean, rng = this.rng): void {
    const w = 0.62, h = 1.35;
    s.box(x - w - 0.13, y - 0.13, z, x + w + 0.13, y + h + 0.13, z + 0.06, TRIM, TRIM, 'newt');
    if (rng.chance(0.5)) g.wall(x - w, y, x + w, y + h, z + 0.08, rng.chance(0.5) ? LIT : LIT2); else s.wall(x - w, y, x + w, y + h, z + 0.08, DARK);
    s.wall(x - 0.05, y, x + 0.05, y + h, z + 0.1, TRIM);
    if (hood) s.box(x - w - 0.3, y + h + 0.18, z, x + w + 0.3, y + h + 0.32, z + 0.6, ink(0xf2dcc6), ink(0xf2dcc6), 'new');
  }

  /** Front of house: rows of windows, balconies, shutters and awnings on every wall that faces the open. */
  private facades(l: Lot, hBack: number, hFront: number, zm: number, floor: number, hex: number): void {
    const b = l.box, split = hBack !== hFront;
    if (l.open.s) this.front((b.x0 + b.x1) / 2, b.z1, 0, b.x1 - b.x0, hFront, floor, hex, l, true);
    if (l.open.n) this.front((b.x0 + b.x1) / 2, b.z0, Math.PI, b.x1 - b.x0, hBack, floor, hex, l, false);
    for (const [o, x, yaw] of [[l.open.w, b.x0, -Math.PI / 2], [l.open.e, b.x1, Math.PI / 2]] as const) {
      if (!o) continue;
      if (split) { this.front(x, (b.z0 + zm) / 2, yaw, zm - b.z0, hBack, floor, hex, l, false); this.front(x, (zm + b.z1) / 2, yaw, b.z1 - zm, hFront, floor, hex, l, false); } else this.front(x, (b.z0 + b.z1) / 2, yaw, b.z1 - b.z0, hFront, floor, hex, l, false);
    }
  }
  private front(x: number, z: number, yaw: number, w: number, h: number, floor: number, hex: number, l: Lot, south: boolean): void {
    const { rng, L } = this, s = L.d(x, z), g = L.g(x, z), cast = L.s(x, z).at(x, 0, z, yaw), north = yaw === Math.PI, own = north ? cityRng(700 + Math.round(x * 7 + z * 131)) : rng, from = s.tris; // north fronts roll their own dice, so the rest of the town stays as it was
    s.at(x, 0, z, yaw); g.at(x, 0, z, yaw);
    const n = Math.max(1, Math.floor((w - 0.6) / 2.75)), st = w / n, floors = Math.max(1, Math.floor((h + 0.4) / floor));
    const shops = l.zone === 'market' ? 0.85 : l.zone === 'main' ? 0.8 : l.zone === 'colony' ? 0.12 : l.zone === 'edge' ? 0.4 : 0.42, shop = rng.chance(shops);
    let bl = 9, br = -9, hue: number = C.mint; const door = [...this.map.pickups, ...this.map.drops].some((p) => Math.hypot(p.doorX - x, p.doorZ - z) < w / 2 + 1);
    if (shop) { // shutters, lit counters, one long awning, one painted board
      const m = Math.max(1, Math.round(w / 4.2)), sw = w / m;
      for (let i = 0; i < m; i++) {
        const c = -w / 2 + sw * (i + 0.5), hw = sw / 2 - 0.35;
        if (own.chance(0.62)) { g.wall(c - hw, 0.3, c + hw, 2.3, 0.05, LIT); s.box(c - hw, 0, 0, c + hw, 0.85, 0.55, ink(own.pick([C.mint, C.sky, C.mustard, C.terracotta]), 0.9), TRIM); for (let k = 0; k < 4; k++) s.cbox(c - hw + 0.35 + k * (hw / 2.1), 0.85, 0.28, 0.3, 0.25, 0.3, ink(own.pick(CLOTH))); } else for (let k = 0; k < 6; k++) s.wall(c - hw, 0.1 + k * 0.38, c + hw, 0.1 + (k + 1) * 0.38, 0.05, k % 2 ? ink(0x9d92bd) : ink(0x8679ab));
        if (!door || south) this.awning(s, c, 2.75, hw + 0.2, rng.range(1.15, 1.6), ink((hue = rng.pick([C.marigold, C.mint, C.terracotta, C.sky, C.foliage, C.mustard]))), rng.chance(0.72) ? ink(C.offwhite, 1, hue, QUIET.stripe) : null, cast);
      }
      const px = x, clash = this.plates.some((q) => Math.abs(q.x - px) < w / 2 + 1 && Math.abs(q.z - z) < 4) && w < 12, crossing = Math.abs(x) < 26 && Math.abs(z + 20) < 4; // address boards and signals come first
      if (south && w > 5 && !clash && !crossing) { const bw = Math.min(6.4, w - 1), k = BOARD[this.shop % BOARD.length], uv = this.atlas.sign(SHOPS[this.shop % SHOPS.length], k[0], k[1], k[2], this.shop % 3), bh = bw / 4.3, bx = rng.range(-1, 1) * (w - bw) * 0.4; this.shop++; this.boards.push({ x: x + bx, z, hw: bw / 2 });
        const low = h <= 5.5, y = low ? h + 0.1 : 2.9, lean = 0.55, F = low && !this.ridge[l.r * COLS + l.c] ? 0.24 : 0.82; if (!low) { bl = bx - bw / 2 - 0.9; br = bx + bw / 2 + 0.9; } // painted boards tip back so the street can read them
        s.box(bx - bw / 2 - 0.1, y - 0.1, 0, bx + bw / 2 + 0.1, y + 0.05, F + 0.04, LINE); s.quad([bx + bw / 2, y, F - 0.09], [bx - bw / 2, y, F - 0.09], [bx - bw / 2, y + bh, F - 0.09 - lean], [bx + bw / 2, y + bh, F - 0.09 - lean], LINE);
        g.quad([bx - bw / 2, y, F], [bx + bw / 2, y, F], [bx + bw / 2, y + bh, F - lean], [bx - bw / 2, y + bh, F - lean], ink(0xffffff), uv); }
    } else for (let i = 0; i < n; i++) { const c = -w / 2 + st * (i + 0.5); if (i === Math.floor(n / 2) && !door) { s.wall(c - 0.55, 0.1, c + 0.55, 2.3, 0.06, ink(own.pick([C.terracotta, C.foliageDark, 0x6b5a9a]), 0.85)); s.box(c - 0.95, 2.45, 0, c + 0.95, 2.6, 0.9, TRIM); s.box(c - 0.8, 0, 0, c + 0.8, 0.22, 0.6, ink(0xe8cdb8)); } else this.window(s, g, c, 0.95, 0, south || north, own); }
    for (let f = 1; f < floors; f++) {
      const y = f * floor; s.box(-w / 2, y - 0.12, 0, w / 2, y + 0.06, 0.1, ink(hex, 1, 0xfdf0dc, 0.5), TRIM, 'newt');
      const balcony = south && rng.chance(0.62), bx = balcony && !(f === 1 && bl < 9) ? rng.int(0, Math.max(0, n - 2)) : -9;
      for (let i = 0; i < n; i++) { const c = -w / 2 + st * (i + 0.5); if (f === 1 && c > bl && c < br) continue; this.window(s, g, c, y + (balcony && i >= bx && i <= bx + 1 ? 0.35 : 0.85), 0, (south || north) && !(balcony && i >= bx && i <= bx + 1), own); }
      if (bx >= 0) { const a = -w / 2 + st * bx + 0.25, e = Math.min(w / 2, -w / 2 + st * (bx + 2)) - 0.25, rail = ink(rng.pick([C.offwhite, C.sky, C.mint, C.mustard]));
        cast.box(a, y, 0, e, y + 0.16, 1.15, TRIM); s.box(a, y + 0.85, 1.05, e, y + 0.97, 1.17, rail); for (let u = a; u <= e; u += 0.42) s.wall(u, y + 0.16, u + 0.12, y + 0.86, 1.12, rail); s.box(a, y + 0.85, 0, a + 0.1, y + 0.97, 1.1, rail); s.box(e - 0.1, y + 0.85, 0, e, y + 0.97, 1.1, rail);
        if (rng.chance(0.6)) { const lf = L.l(x, z).at(x, 0, z, yaw).sway(y + 0.95, y + 0.1, 0.07); const u = rng.range(a, e - 1.3); lf.quad([u, y + 0.15, 1.24], [u + 1.1, y + 0.15, 1.24], [u + 1.1, y + 1, 1.2], [u, y + 1, 1.2], ink(rng.pick(CLOTH))); lf.at(0, 0, 0); } }
    }
    s.fade(from, ink(hex, 0.96), QUIET.front); s.at(0, 0, 0); g.at(0, 0, 0);
  }

  private awning(s: Geo, c: number, y: number, hw: number, out: number, a: Ink, b: Ink | null, cast: Geo | null = null): void {
    (cast ?? s).quad([c - hw, y - 0.06, 0.02], [c + hw, y - 0.06, 0.02], [c + hw, y - 0.61, out], [c - hw, y - 0.61, out], a); // underside, for the shadow
    const n = Math.max(3, Math.round(hw * 2 / 0.55)), w = (hw * 2) / n;
    for (let i = 0; i < n; i++) { const x = c - hw + i * w, k = b && i % 2 ? b : a; s.quad([x, y - 0.55, out], [x + w, y - 0.55, out], [x + w, y, 0.02], [x, y, 0.02], k); s.wall(x, y - 0.8, x + w, y - 0.55, out, k); }
    s.tri([c + hw, y - 0.55, out], [c + hw, y - 0.55, 0], [c + hw, y, 0], a); s.tri([c - hw, y - 0.55, 0], [c - hw, y - 0.55, out], [c - hw, y, 0], a);
  }

  // ---------------------------------------------------------------- yards and landmarks
  private wallRing(s: Geo, b: Box, h: number, col: Ink, top: Ink): void { const t = 0.22; s.box(b.x0, 0, b.z0, b.x1, h, b.z0 + t, col, top); s.box(b.x0, 0, b.z1 - t, b.x1, h, b.z1, col, top); s.box(b.x0, 0, b.z0, b.x0 + t, h, b.z1, col, top); s.box(b.x1 - t, 0, b.z0, b.x1, h, b.z1, col, top); }
  private yard(l: Lot): void {
    const { rng, L } = this, b = l.box, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, s = L.s(cx, cz), lf = L.l(cx, cz), hex = rng.pick(WALLS);
    this.wallRing(s, b, 1.1, ink(hex, 0.92), ink(0xfdf0dc)); s.flat(b.x0, b.z0, b.x1, b.z1, 0.05, this.yards % 2 ? ink(C.foliage, 1, C.dust, 0.42) : ink(C.dust, 0.95));
    if (this.yards % 3 === 0) { // someone is always building something
      for (const a of [-2.6, 0, 2.6]) for (const e of [-2.4, 2.2]) { s.cbox(cx + a, 0, cz + e, 0.42, 3, 0.42, ink(0xb9a9b4)); s.cbox(cx + a, 3, cz + e, 0.12, 0.8, 0.12, ink(0x9a4a38)); }
      s.box(cx - 3, 1.7, cz - 2.8, cx + 3, 1.95, cz + 0.4, ink(0xcdbfc8)); s.cbox(cx + 2.2, 0, cz + 0.8, 1.6, 0.9, 1, ink(0xc9684a), ink(0xdb8565)); s.lump(cx - 2, 0.1, cz + 1.3, 1.4, 0.9, 1.2, ink(C.sand), ink(C.sand, 0.85), rng, 1);
      for (let i = 0; i < 4; i++) s.box(cx - 3.2, 0.4 + i * 0.75, cz + 2.65, cx + 3.2, 0.48 + i * 0.75, cz + 2.75, ink(0xc79a5a)); return;
    }
    tree(s, lf, cx - 1, cz - 0.6, rng.range(0.95, 1.2), rng, this.yards % 4 === 1 ? 'flame' : 'neem');
    for (let i = 0; i < 4; i++) lf.lump(b.x0 + 1 + rng.next() * (b.x1 - b.x0 - 2), 0.4, b.z1 - 1 - rng.next() * 2, 0.8, 0.65, 0.7, ink(C.foliage), ink(C.foliageDark), rng, 0);
    s.cbox(cx + 2, 0, cz + 1.4, 1.5, 0.5, 0.5, TRIM);
  }
  private waterTower(l: Lot): void {
    const { L, rng } = this, b = l.box, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, s = L.s(cx, cz), g = L.g(cx, cz), wh = ink(0xf4dfc6), bl = ink(C.sky, 0.95);
    this.wallRing(s, b, 1.2, ink(C.mustard, 0.9), ink(0xfdf0dc)); s.flat(b.x0, b.z0, b.x1, b.z1, 0.05, ink(C.foliage, 1, C.dust, 0.5));
    const n = 8; for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; s.tube([[cx + Math.sin(a) * 2.5, 0, cz + Math.cos(a) * 2.5], [cx + Math.sin(a) * 2.2, 9, cz + Math.cos(a) * 2.2]], [0.26, 0.22], 4, wh); }
    for (const y of [3, 6]) s.cyl(cx, y, cz, 2.55, 2.55, 0.3, 16, wh); s.cyl(cx, 0, cz, 0.5, 0.5, 9, 8, bl, null);
    s.cyl(cx, 8.6, cz, 2.3, 3.7, 1, 18, wh, null); s.cyl(cx, 9.6, cz, 3.7, 3.7, 2.2, 18, bl, null); s.cyl(cx, 11.8, cz, 3.9, 3.9, 0.25, 18, wh); s.cyl(cx, 12.05, cz, 3.6, 0.5, 1, 18, bl, wh); s.cyl(cx, 13, cz, 0.35, 0.35, 0.5, 8, DARK);
    g.quad([cx - 2.6, 10, cz + 3.78], [cx + 2.6, 10, cz + 3.78], [cx + 2.6, 11.4, cz + 3.6], [cx - 2.6, 11.4, cz + 3.6], ink(0xffffff), this.atlas.sign('SAVE WATER', 0xfff1d8, 0x2f6b8f, 0x8fc4e6));
    tree(s, L.l(cx, cz), b.x0 + 1.9, b.z1 - 2, 0.75, rng, 'neem');
  }

  /** Sijjy City Junction: striped platform roof, clock tower and the yellow board every traveller looks for. */
  private station(): void {
    const { map, L } = this, a = map.boxes[20 * COLS + 24]!, e = map.boxes[21 * COLS + 25]!, x0 = a.x0, z0 = a.z0, x1 = e.x1 - 0.14, z1 = e.z1, h = 5.4, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const s = L.s(cx, cz), t = L.d(cx, cz), g = L.g(cx, cz), CR = ink(0xfbead2), BR = ink(C.terracotta, 0.9), TEAL = ink(C.sea, 0.95);
    s.box(x0, 0, z0, x1, h, z1, ink(0xf0c9a0), CR, 't'); s.box(x0 - 0.05, 0, z0, x1 + 0.06, 0.6, z1 + 0.08, BR);
    const n = 10, d = (z1 - z0) / n; for (let i = 0; i < n; i++) { const a0 = z0 + i * d, up = i % 2 ? 0.55 : 0; s.quad([x0, h + 0.55 - up, a0 + d], [x1, h + 0.55 - up, a0 + d], [x1, h + up, a0], [x0, h + up, a0], i % 4 < 2 ? CR : TEAL); }
    const m = 6, w = (x1 - x0) / m; t.at(cx, 0, z1); g.at(cx, 0, z1);
    for (let i = 0; i < m; i++) { const c = (i - (m - 1) / 2) * w, lit = i % 3 !== 1, q = lit ? g : t, k = lit ? LIT : DARK; q.wall(c - 1.05, 0.2, c + 1.05, 2.5, 0.1, k); for (let j = 0; j < 6; j++) { const u = (j / 6) * Math.PI, v = ((j + 1) / 6) * Math.PI; q.tri([c, 2.5, 0.1], [c + Math.cos(u) * 1.05, 2.5 + Math.sin(u) * 1.05, 0.1], [c + Math.cos(v) * 1.05, 2.5 + Math.sin(v) * 1.05, 0.1], k); } t.box(c - w / 2 - 0.16, 0, 0, c - w / 2 + 0.16, 4.2, 0.22, BR, BR, 'nt'); }
    t.wall(-cx + x0, 4.2, x1 - cx, 4.6, 0.16, BR); t.at(0, 0, 0); g.at(0, 0, 0);
    s.quad([cx - 5.2 + 3, h + 0.4, z1 + 0.1], [cx + 9.6, h + 0.4, z1 + 0.1], [cx + 9.6, h + 2.5, z1 - 1.1], [cx - 2.2, h + 2.5, z1 - 1.1], ink(C.ink));
    g.quad([cx - 1.9, h + 0.55, z1 + 0.12], [cx + 9.3, h + 0.55, z1 + 0.12], [cx + 9.3, h + 2.38, z1 - 0.92], [cx - 1.9, h + 2.38, z1 - 0.92], ink(0xffffff), this.atlas.sign('SIJJY CITY JN.', 0xffd21f, 0x2a2050, 0xf2a01f));
    const X = x0 + 4, Z = z1 - 2.4, r = 1.9, H = 10.6; s.box(X - r, 0, Z - r, X + r, H, Z + r + 0.5, ink(0xf0c9a0)); s.box(X - r - 0.3, H - 0.5, Z - r - 0.3, X + r + 0.3, H, Z + r + 0.8, CR);
    s.at(X, H, Z + 0.25, Math.PI / 4); s.cyl(0, 0, 0, 3.05, 0.05, 2.6, 4, ink(C.terracotta), null); s.at(0, 0, 0); s.cyl(X, H + 2.5, Z + 0.25, 0.07, 0.03, 1.3, 4, DARK, null);
    const clock = (q: Geo, R: number, zz: number, k: Ink) => { for (let j = 0; j < 14; j++) { const u = (j / 14) * 6.2832, v = ((j + 1) / 14) * 6.2832; q.tri([X, 8.5, zz], [X + Math.cos(u) * R, 8.5 + Math.sin(u) * R, zz], [X + Math.cos(v) * R, 8.5 + Math.sin(v) * R, zz], k); } };
    clock(t, 1.45, Z + r + 0.53, DARK); clock(g, 1.22, Z + r + 0.56, LIT2); t.wall(X - 0.08, 8.4, X + 0.08, 9.45, Z + r + 0.6, DARK); t.wall(X - 0.1, 8.42, X + 0.75, 8.58, Z + r + 0.6, DARK);
    for (const [c, q] of [[24, 20], [25, 20], [24, 21], [25, 21]]) this.top[q * COLS + c] = h + 0.6;
  }

  /** The hero: a pink slab of a roof with one huge cream S, slightly out of register. */
  private store(): void {
    const { map, L } = this, a = map.boxes[23 * COLS + 16]!, e = map.boxes[24 * COLS + 17]!, b = { x0: a.x0, z0: a.z0, x1: e.x1, z1: e.z1 - 0.14 }, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, h = 5.2;
    const s = L.s(cx, cz), g = L.g(cx, cz), P = ink(C.pink), PD = ink(C.pink, 0.72), CR = ink(C.cream);
    s.box(b.x0, 0, b.z0, b.x1, h, b.z1, CR, P); s.box(b.x0 - 0.05, h - 1.1, b.z0 - 0.05, b.x1 + 0.05, h - 0.35, b.z1 + 0.05, P);
    const p = 0.42; for (const q of [[b.x0, b.z0, b.x1, b.z0 + p], [b.x0, b.z1 - p, b.x1, b.z1], [b.x0, b.z0, b.x0 + p, b.z1], [b.x1 - p, b.z0, b.x1, b.z1]]) s.box(q[0], h, q[1], q[2], h + 0.6, q[3], CR);
    const S = (ox: number, oz: number, w: number, y: number, c: Ink, on: Geo = s) => { const R = 3.15, pts: [number, number][] = []; for (let i = 0; i <= 18; i++) { const t = (28 + i * (242 / 18)) * Math.PI / 180; pts.push([ox + Math.cos(t) * R * 1.22, oz - R - Math.sin(t) * R]); } for (let i = 1; i <= 18; i++) { const t = (90 - i * (242 / 18)) * Math.PI / 180; pts.push([ox + Math.cos(t) * R * 1.22, oz + R - Math.sin(t) * R]); } on.stroke(pts, w, y, c); };
    // the same roof again in the ink that ignores the dark: after sunset it is the brightest thing in town
    g.flat(b.x0 + p, b.z0 + p, b.x1 - p, b.z1 - p, h + 0.06, P); g.ring(cx, cz, 8.0, 8.35, h + 0.1, CR, 40); S(cx + 0.4, cz + 0.45, 2.5, h + 0.09, PD, g); S(cx, cz, 2.5, h + 0.13, CR, g);
    for (const [x, z] of [[b.x1 - 1.6, b.z0 + 1.6], [b.x1 - 1.6, b.z1 - 1.8]]) { s.cbox(x, h, z, 1.5, 0.9, 1.1, CR); s.disc(x, z, 0.4, h + 0.93, PD, 10); }
    // shopfront on the avenue: glass, a long striped awning, riders' bags stacked by the door
    s.at(b.x0, 0, cz, -Math.PI / 2); g.at(b.x0, 0, cz, -Math.PI / 2); const hw = (b.z1 - b.z0) / 2 - 0.5;
    g.wall(-hw, 0.5, hw, 2.6, 0.05, LIT2); for (let u = -hw; u <= hw; u += 2.2) s.box(u - 0.1, 0, 0, u + 0.1, 2.7, 0.14, P); this.awning(s, 0, 3.6, hw + 0.3, 2.3, P, CR);
    s.at(0, 0, 0); g.at(0, 0, 0);
    const bag = (x: number, z: number, yaw: number, y = 0) => { s.at(x, y, z, yaw); s.cbox(0, 0.05, 0, 0.72, 0.7, 0.6, P, ink(C.pink, 1, C.cream, 0.18)); s.cbox(0, 0.36, 0, 0.75, 0.1, 0.63, CR); s.flat(-0.14, -0.2, 0.14, 0.2, 0.765, CR); s.at(0, 0, 0); };
    for (let i = 0; i < 4; i++) { bag(b.x0 - 0.45, b.z0 + 1.2 + i * 0.85, 0.1 * (i % 3) - 0.1, 0.1); } bag(b.x0 - 0.45, b.z0 + 1.6, 0.3, 0.8); bag(b.x0 - 0.45, b.z1 - 1.2, 0.2, 0.1); bag(b.x0 - 0.45, b.z1 - 2.1, -0.15, 0.1);
    // north face, seen by riders coming down Depot Road, and a tall totem on the corner
    const uv = this.atlas.sign('SIJJY', C.pink, C.cream, 0xa8114a); g.box(b.x0 + 0.5, h + 0.6, b.z0 + 0.5, b.x0 + 0.9, h + 3.1, b.z0 + 0.9, P); g.box(b.x0 + 5.5, h + 0.6, b.z0 + 0.5, b.x0 + 5.9, h + 3.1, b.z0 + 0.9, P);
    s.box(b.x0 + 0.1, h + 1.35, b.z0 + 0.45, b.x0 + 6.5, h + 3.1, b.z0 + 0.7, P); g.quad([b.x0 + 0.2, h + 1.45, b.z0 + 0.74], [b.x0 + 6.4, h + 1.45, b.z0 + 0.74], [b.x0 + 6.4, h + 3, b.z0 + 0.74], [b.x0 + 0.2, h + 3, b.z0 + 0.74], ink(0xffffff), uv);
    for (const [c, r] of [[16, 23], [17, 23], [16, 24], [17, 24]]) this.top[r * COLS + c] = h + 0.6;
  }

  private shade = 1; private stepN = 0;
  /** Each address has its own awning colour, a mat, pots and a name board that tips toward the rider. */
  private doorstep(p: WorldMap['drops'][number]): void {
    if (p.id === 'p_sijjy' || p.zone === 'fair') return;
    const { L, atlas, map } = this, corner = p.doorX !== p.x && p.doorZ !== p.z, dx = corner ? 0 : Math.sign(p.doorX - p.x), dz = Math.sign(p.doorZ - p.z), x = corner ? p.x + Math.sign(p.doorX - p.x) * 9.2 : p.x + dx * 6, z = p.z + dz * 6, s = L.s(x, z), g = L.g(x, z), i = this.stepN++, pick = p.id.startsWith('p_');
    const hues = [C.marigold, C.foliage, C.beacon, C.terracotta, C.sea, C.mustard, 0x6b4fa0], hue = hues[i % hues.length] === C.beacon ? 0x3f78a8 : hues[i % hues.length], col = ink(hue), cream = ink(C.cream), k: [number, number] = hue === C.mustard || hue === C.marigold ? [0x2a2050, 0xfff1d8] : [0xfff1d8, 0x2a2050];
    const uv = atlas.sign(p.name.toUpperCase(), hue, k[0], k[1]);
    if (p.id === 'd_pavilion') { // no wall out here: a striped shamiana on poles
      s.at(p.x, 0, p.z + 7.6); for (const a of [-3.4, 3.4]) for (const b of [-2, 2]) s.cyl(a, 0, b, 0.09, 0.09, 3, 6, cream, null);
      const lf = L.l(x, z).at(p.x, 0, p.z + 7.6).sway(0, 3, 0.05); for (let j = 0; j < 8; j++) { const u = -3.6 + j * 0.9, c = j % 2 ? cream : col; lf.quad([u, 2.8, 2.2], [u + 0.9, 2.8, 2.2], [u + 0.9, 3.7, 0], [u, 3.7, 0], c); lf.quad([u + 0.9, 2.8, -2.2], [u, 2.8, -2.2], [u, 3.7, 0], [u + 0.9, 3.7, 0], c); lf.quad([u, 2.45, 2.22], [u + 0.9, 2.45, 2.22], [u + 0.9, 2.82, 2.2], [u, 2.82, 2.2], c); }
      g.at(p.x, 0, p.z + 7.6); g.quad([-2.7, 3.1, 2.1], [2.7, 3.1, 2.1], [2.7, 4.2, 1.5], [-2.7, 4.2, 1.5], ink(0xffffff), uv); s.at(0, 0, 0); g.at(0, 0, 0); lf.at(0, 0, 0); L.ground.flat(p.x - 1.6, p.z + 4.4, p.x + 1.6, p.z + 5.6, 0.05, col); return;
    }
    const yaw = Math.atan2(-dx, -dz), out = pick ? 2.3 : 1.9, hw = pick ? 3 : 2.3; s.at(x, 0, z, yaw); g.at(x, 0, z, yaw);
    s.box(-1.05, 0, 0, 1.05, 2.65, 0.16, cream); g.wall(-0.8, 0.1, 0.8, 2.4, 0.2, LIT); s.box(-1.3, 0, 0, 1.3, 0.2, 0.8, cream);
    this.awning(s, 0, 3.3, hw, out, col, cream); for (const a of [-1.75, 1.75]) { s.cyl(a, 0.1, 0.5, 0.2, 0.3, 0.45, 6, ink(C.terracotta), null); s.lump(a, 0.85, 0.5, 0.42, 0.45, 0.42, ink(C.foliage), ink(C.foliageDark), this.rng, 0); }
    s.at(0, 0, 0); g.at(0, 0, 0);
    const G = L.ground.at(x, 0, z, yaw); G.flat(-1.25, 0.85, 1.25, 2.15, 0.125, cream); G.flat(-1.1, 1, 1.1, 2, 0.14, col); G.at(0, 0, 0);
    // roof board, always square to the camera
    const cell = map.row(z + dz * 3) * COLS + map.col(x + dx * 3), up = this.ridge[cell], h = Math.max(3.4, this.top[cell]) + up, bx = x + dx * 0.6, bz = z + dz * (dz < 0 ? 0.35 : 1.4), w = 2.9, y = h + 0.35;
    const X = dx > 0 ? bx + w - 0.6 : dx < 0 ? bx - w + 0.6 : bx;
    s.quad([X - w - 0.1, y - 0.1, bz], [X + w + 0.1, y - 0.1, bz], [X + w + 0.1, y + 1.3, bz - 0.9], [X - w - 0.1, y + 1.3, bz - 0.9], cream); s.quad([X + w + 0.1, y - 0.1, bz], [X - w - 0.1, y - 0.1, bz], [X - w - 0.1, y + 1.3, bz - 0.9], [X + w + 0.1, y + 1.3, bz - 0.9], LINE);
    g.quad([X - w, y, bz - 0.03], [X + w, y, bz - 0.03], [X + w, y + 1.22, bz - 0.81], [X - w, y + 1.22, bz - 0.81], ink(0xffffff), uv); for (const o of [-w + 0.4, w - 0.4]) s.cbox(X + o, h - 0.4 - up, bz - 0.4, 0.12, 1 + up, 0.12, LINE);
  }
}

/** Broad crown of three to five torn lumps on a forked trunk. */
export function tree(s: Geo, lf: Geo, x: number, z: number, k: number, rng: Rng, kind: 'neem' | 'flame' | 'banyan'): void {
  s.at(0, 0, 0); const bark = ink(kind === 'banyan' ? 0x9a7464 : 0x8a5f58), top = kind === 'flame' ? ink(0xf0703a) : ink(C.foliage), dark = kind === 'flame' ? ink(0xc9482e) : ink(C.foliageDark);
  if (kind === 'banyan') {
    s.tube([[x, 0, z], [x + 0.1, 1.2, z], [x, 3.6, z]], [1.45, 0.95, 1.2], 8, bark);
    for (let i = 0; i < 7; i++) { const a = i * 0.9, r = 2.4 + (i % 3) * 1.3; s.tube([[x + Math.sin(a) * 0.6, 3, z + Math.cos(a) * 0.6], [x + Math.sin(a) * r, 5, z + Math.cos(a) * r]], [0.4, 0.2], 5, bark); }
    lf.at(0, 0, 0).sway(4, 9, 0.09);
    for (let i = 0; i < 12; i++) { const a = i * 2.4, r = i ? 1.6 + Math.sqrt(i) * 1.45 : 0; lf.lump(x + Math.sin(a) * r, 6.6 - r * 0.22 + rng.next() * 0.5, z + Math.cos(a) * r, 2.7, 1.75, 2.6, i % 4 === 3 ? ink(C.foliage, 1.1, C.mint, 0.16) : top, dark, rng, 1); } return;
  }
  s.tube([[x, 0, z], [x + 0.15, 1.6 * k, z], [x - 0.1, 3.1 * k, z + 0.1]], [0.3 * k, 0.22 * k, 0.16 * k], 6, bark);
  lf.at(0, 0, 0).sway(2 * k, 5 * k, 0.08); const n = kind === 'flame' ? 6 : 5;
  for (let i = 0; i < n; i++) { const a = i * 2.2 + rng.next(), r = i ? 1.45 * k : 0; lf.lump(x + Math.sin(a) * r, (4.1 - (i ? 0.45 : -0.35)) * k, z + Math.cos(a) * r, 1.65 * k, (kind === 'flame' ? 0.9 : 1.25) * k, 1.55 * k, i % 3 === 2 && kind === 'neem' ? ink(C.foliage, 1.1, C.mint, 0.18) : top, dark, rng, 1); }
}
void HALF_W; void HALF_H; void TILE;
