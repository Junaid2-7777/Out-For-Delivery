import * as THREE from 'three';
import { COLOURS as C } from '../game/config';
import { Rng } from '../game/rng';
import { COLS, HALF_H, HALF_W, ROWS, TILE } from '../world/map';
import { applyPrint } from './print';

export type V = readonly [number, number, number];
export type UV = readonly [number, number, number, number]; // u0 v0 u1 v1
export type Ink = THREE.Color;

const inks = new Map<string, Ink>();
/** An ink, optionally darkened, optionally mixed with a second one. */
export function ink(hex: number, k = 1, other = -1, t = 0): Ink {
  const key = `${hex}|${k}|${other}|${t}`;
  let c = inks.get(key);
  if (!c) { c = new THREE.Color(hex); if (other >= 0) c.lerp(new THREE.Color(other), t); c.multiplyScalar(k); inks.set(key, c); }
  return c;
}

/** Fixed seed: the town is the same town every time. */
export const cityRng = (n: number) => new Rng(0x51a7 + n * 7919);

/** Grows one merged, flat-shaded, vertex-coloured mesh. Local frame: origin plus yaw. */
export class Geo {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private u: number[] = []; private s: number[] = [];
  private ox = 0; private oy = 0; private oz = 0; private cs = 1; private sn = 0;
  private sw0 = 0; private sw1 = 1; private swA = 0;
  /** cull drops faces that point due north, which the fixed camera never sees; flat also drops undersides */
  constructor(readonly hasUv = false, readonly hasSway = false, private cull = true, private flatOnly = false) {}
  get tris(): number { return this.p.length / 9; }

  at(x: number, y: number, z: number, yaw = 0): this { this.ox = x; this.oy = y; this.oz = z; this.cs = Math.cos(yaw); this.sn = Math.sin(yaw); return this; }
  /** Sway grows from 0 at local height y0 to amt at y1. */
  sway(y0: number, y1: number, amt: number): this { this.sw0 = y0; this.sw1 = y1; this.swA = amt; return this; }

  tri(a: V, b: V, c: V, col: Ink, ua = 0.007, va = 0.997, ub = 0.007, vb = 0.997, uc = 0.007, vc = 0.997): void {
    const { p, cs, sn, ox, oy, oz } = this, i = p.length;
    p.push(a[0] * cs + a[2] * sn + ox, a[1] + oy, a[2] * cs - a[0] * sn + oz, b[0] * cs + b[2] * sn + ox, b[1] + oy, b[2] * cs - b[0] * sn + oz, c[0] * cs + c[2] * sn + ox, c[1] + oy, c[2] * cs - c[0] * sn + oz);
    const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if ((this.cull && nz < -0.97) || (this.flatOnly && ny < -0.6)) { p.length = i; return; }
    this.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.c.push(col.r, col.g, col.b, col.r, col.g, col.b, col.r, col.g, col.b);
    if (this.hasUv) this.u.push(ua, va, ub, vb, uc, vc);
    if (this.hasSway) this.s.push(this.sf(a[1]), this.sf(b[1]), this.sf(c[1]));
  }
  private sf(y: number): number { return this.swA * Math.min(1, Math.max(0, (y - this.sw0) / (this.sw1 - this.sw0))); }

  /** Pulls every ink laid since a triangle count toward another one: how scenery is kept quieter than the street. */
  fade(since: number, to: Ink, t: number): void {
    const { c } = this; for (let i = since * 9; i < c.length; i += 3) { c[i] += (to.r - c[i]) * t; c[i + 1] += (to.g - c[i + 1]) * t; c[i + 2] += (to.b - c[i + 2]) * t; }
  }

  /** Counter-clockwise from the front; a is bottom-left. */
  quad(a: V, b: V, c: V, d: V, col: Ink, uv: UV = WHITE_UV): void {
    this.tri(a, b, c, col, uv[0], uv[1], uv[2], uv[1], uv[2], uv[3]);
    this.tri(a, c, d, col, uv[0], uv[1], uv[2], uv[3], uv[0], uv[3]);
  }
  flat(x0: number, z0: number, x1: number, z1: number, y: number, col: Ink, uv?: UV): void { this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], col, uv); }
  /** Upright quad facing local +Z. */
  wall(x0: number, y0: number, x1: number, y1: number, z: number, col: Ink, uv?: UV): void { this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], col, uv); }

  /** Box without a bottom. skip is any of n s e w t. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: Ink, top: Ink = col, skip = ''): void {
    if (!skip.includes('s')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col);
    if (!skip.includes('n')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col);
    if (!skip.includes('e')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col);
    if (!skip.includes('w')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col);
    if (!skip.includes('t')) this.flat(x0, z0, x1, z1, y1, top);
  }
  cbox(x: number, y0: number, z: number, w: number, h: number, d: number, col: Ink, top?: Ink): void { this.box(x - w / 2, y0, z - d / 2, x + w / 2, y0 + h, z + d / 2, col, top); }

  cyl(x: number, y0: number, z: number, r0: number, r1: number, h: number, n: number, col: Ink, top: Ink | null = col): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2;
      const sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b);
      this.quad([x + sa * r0, y0, z + ca * r0], [x + sb * r0, y0, z + cb * r0], [x + sb * r1, y0 + h, z + cb * r1], [x + sa * r1, y0 + h, z + ca * r1], col);
      if (top && r1 > 0.02) this.tri([x, y0 + h, z], [x + sa * r1, y0 + h, z + ca * r1], [x + sb * r1, y0 + h, z + cb * r1], top);
    }
  }
  /** Tube through points, for leaning trunks and pipes. */
  tube(pts: V[], r: number[], n: number, col: Ink): void {
    for (let k = 0; k < pts.length - 1; k++) for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, P = pts[k], Q = pts[k + 1], r0 = r[k], r1 = r[k + 1];
      this.quad([P[0] + Math.sin(a) * r0, P[1], P[2] + Math.cos(a) * r0], [P[0] + Math.sin(b) * r0, P[1], P[2] + Math.cos(b) * r0], [Q[0] + Math.sin(b) * r1, Q[1], Q[2] + Math.cos(b) * r1], [Q[0] + Math.sin(a) * r1, Q[1], Q[2] + Math.cos(a) * r1], col);
    }
  }
  disc(x: number, z: number, r: number, y: number, col: Ink, n = 14, rz = r): void {
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; this.tri([x, y, z], [x + Math.sin(a) * r, y, z + Math.cos(a) * rz], [x + Math.sin(b) * r, y, z + Math.cos(b) * rz], col); }
  }
  ring(x: number, z: number, r0: number, r1: number, y: number, col: Ink, n = 24, a0 = 0, a1 = Math.PI * 2, kz = 1): void {
    for (let i = 0; i < n; i++) {
      const a = a0 + ((a1 - a0) * i) / n, b = a0 + ((a1 - a0) * (i + 1)) / n;
      this.quad([x + Math.sin(a) * r1, y, z + Math.cos(a) * r1 * kz], [x + Math.sin(b) * r1, y, z + Math.cos(b) * r1 * kz], [x + Math.sin(b) * r0, y, z + Math.cos(b) * r0 * kz], [x + Math.sin(a) * r0, y, z + Math.cos(a) * r0 * kz], col);
    }
  }
  /** Torn, hand-cut blob lying on the ground. */
  blob(x: number, z: number, rx: number, rz: number, y: number, col: Ink, rng: Rng, n = 9, rough = 0.28): void {
    const r: number[] = [], f1 = rng.next() * 6, f2 = rng.next() * 6, soft = n >= 12; if (soft) n = Math.round(n * 1.8);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; r.push(soft ? 1 - rough * (0.5 + 0.3 * Math.sin(a * 2 + f1) + 0.2 * Math.sin(a * 5 + f2) + (rng.next() - 0.5) * 0.12) : 1 - rng.next() * rough); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = (i / n) * Math.PI * 2, b = (j / n) * Math.PI * 2; this.tri([x, y, z], [x + Math.sin(a) * rx * r[i], y, z + Math.cos(a) * rz * r[i]], [x + Math.sin(b) * rx * r[j], y, z + Math.cos(b) * rz * r[j]], col); }
  }
  /** Flat stroke of constant width through ground points. */
  stroke(pts: readonly (readonly [number, number])[], w: number, y: number, col: Ink): void {
    let lx = 0, lz = 0, rx = 0, rz = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
      const nx = (dz / l) * w / 2, nz = (-dx / l) * w / 2, L: V = [pts[i][0] + nx, y, pts[i][1] + nz], R: V = [pts[i][0] - nx, y, pts[i][1] - nz];
      if (i) this.quad([rx, y, rz], R, L, [lx, y, lz], col);
      lx = L[0]; lz = L[2]; rx = R[0]; rz = R[2];
    }
  }
  /** Sagging cable: a flat ribbon, seen from above. */
  wire(a: V, b: V, sag: number, w: number, col: Ink, n = 7): void {
    const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, nx = (dz / l) * w / 2, nz = (-dx / l) * w / 2;
    let px = a[0], py = a[1], pz = a[2];
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = a[0] + dx * t, z = a[2] + dz * t, y = a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t);
      this.quad([px - nx, py, pz - nz], [x - nx, y, z - nz], [x + nx, y, z + nz], [px + nx, py, pz + nz], col);
      px = x; py = y; pz = z;
    }
  }
  /** Rough leafy or rocky lump. */
  lump(x: number, y: number, z: number, rx: number, ry: number, rz: number, col: Ink, dark: Ink, rng: Rng, detail = 1): void {
    const g = lumps[detail] ??= new THREE.IcosahedronGeometry(1, detail), a = g.attributes.position, k = rng.next() * 9, yaw = rng.next() * 6;
    const v = (i: number): V => { const px = a.getX(i), py = a.getY(i), pz = a.getZ(i), j = 0.88 + 0.16 * Math.sin(px * 5.1 + k) * Math.cos(pz * 4.3 + py * 3.7 + k); const c = Math.cos(yaw), s = Math.sin(yaw); return [x + (px * c + pz * s) * rx * j, y + py * ry * j, z + (pz * c - px * s) * rz * j]; };
    for (let i = 0; i < a.count; i += 3) { const p = v(i), q = v(i + 1), r = v(i + 2); if ((p[1] + q[1] + r[1]) / 3 < y - ry * 0.72) continue; this.tri(p, q, r, (p[1] + q[1] + r[1]) / 3 > y + ry * 0.15 ? col : dark); }
  }
  /** Bakes another vertex-coloured geometry in. */
  add(src: THREE.BufferGeometry, scale = 1): void {
    const g = src.index ? src.toNonIndexed() : src, a = g.attributes.position, c = g.attributes.color;
    const col = new THREE.Color();
    const v = (i: number): V => [a.getX(i) * scale, a.getY(i) * scale, a.getZ(i) * scale];
    for (let i = 0; i < a.count; i += 3) { if (c) col.setRGB(c.getX(i), c.getY(i), c.getZ(i)); else col.setRGB(0.8, 0.8, 0.8); this.tri(v(i), v(i + 1), v(i + 2), col); }
  }
  /** Splits by triangle centre into square cells, so big flat things can be culled too. Works in steps; the cells land in the map given. */
  *split(cell: number, out: Map<number, Geo>): Generator<void> {
    const { p, n, c } = this;
    for (let i = 0; i < p.length; i += 9) {
      if (i % 36000 === 0) yield;
      const k = Math.floor((p[i] + p[i + 3] + p[i + 6]) / 3 / cell + 0.5) * 1000 + Math.floor((p[i + 2] + p[i + 5] + p[i + 8]) / 3 / cell + 0.5);
      let g = out.get(k); if (!g) out.set(k, (g = new Geo()));
      for (let j = i; j < i + 9; j++) { g.p.push(p[j]); g.n.push(n[j]); g.c.push(c[j]); }
    }
  }
  /** Grows a box to hold everything drawn so far. */
  bounds(b: THREE.Box3): void {
    const { p } = this, { min, max } = b;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2];
      if (x < min.x) min.x = x; if (x > max.x) max.x = x; if (y < min.y) min.y = y; if (y > max.y) max.y = y; if (z < min.z) min.z = z; if (z > max.z) max.z = z;
    }
  }
  /** Hands over the raw lists and forgets them. */
  take(): { p: number[]; n: number[]; c: number[]; u: number[]; s: number[] } { const { p, n, c, u, s } = this; this.p = []; this.n = []; this.c = []; this.u = []; this.s = []; return { p, n, c, u, s }; }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('color', f(this.c, 3));
    if (this.hasUv) g.setAttribute('uv', f(this.u, 2));
    if (this.hasSway) g.setAttribute('sway', f(this.s, 1));
    g.computeBoundingSphere(); this.p = this.n = this.c = this.u = this.s = [];
    return g;
  }
}
const lumps: THREE.BufferGeometry[] = [];

/** first: how many indices belong to the first part */
export interface Packed { geometry: THREE.BufferGeometry; first: number; bytes: number }
/**
 * Prints finished parts into one compact mesh: the two triangles of a quad share their corners, normals take a byte
 * an axis and inks half a float, which is under half of what build() needs.
 */
export function pack(parts: Geo[]): Packed {
  const raw = parts.map((g) => g.take()), uv = parts[0].hasUv, sway = parts[0].hasSway;
  let max = 0; for (const r of raw) max += r.p.length / 3;
  const P = new Float32Array(max * 3), N = new Int8Array(max * 4), C = new Uint16Array(max * 3), U = new Float32Array(uv ? max * 2 : 0), S = new Float32Array(sway ? max : 0), I = new Uint32Array(max);
  const half = THREE.DataUtils.toHalfFloat; let v = 0, i = 0, first = 0;
  for (const [k, { p, n, c, u, s }] of raw.entries()) {
    const put = (a: number): void => {
      const j = a * 3, w = v * 3;
      P[w] = p[j]; P[w + 1] = p[j + 1]; P[w + 2] = p[j + 2];
      N[v * 4] = Math.round(n[j] * 127); N[v * 4 + 1] = Math.round(n[j + 1] * 127); N[v * 4 + 2] = Math.round(n[j + 2] * 127);
      if (a % 3 && c[j] === c[j - 3] && c[j + 1] === c[j - 2] && c[j + 2] === c[j - 1]) { C[w] = C[w - 3]; C[w + 1] = C[w - 2]; C[w + 2] = C[w - 1]; } else { C[w] = half(c[j]); C[w + 1] = half(c[j + 1]); C[w + 2] = half(c[j + 2]); }
      if (uv) { U[v * 2] = u[a * 2]; U[v * 2 + 1] = u[a * 2 + 1]; }
      if (sway) S[v] = s[a];
      v++;
    };
    const same = (a: number, b: number): boolean => {
      for (let q = 0; q < 3; q++) if (p[a * 3 + q] !== p[b * 3 + q] || c[a * 3 + q] !== c[b * 3 + q] || Math.abs(n[a * 3 + q] - n[b * 3 + q]) > 0.004) return false;
      return (!uv || (u[a * 2] === u[b * 2] && u[a * 2 + 1] === u[b * 2 + 1])) && (!sway || s[a] === s[b]);
    };
    for (let a = 0; a < p.length / 3; a += 3) {
      const o = v; put(a); put(a + 1); put(a + 2); I[i++] = o; I[i++] = o + 1; I[i++] = o + 2;
      if (a + 5 < p.length / 3 && same(a, a + 3) && same(a + 2, a + 4)) { put(a + 5); I[i++] = o; I[i++] = o + 2; I[i++] = o + 3; a += 3; }
    }
    if (!k) first = i;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(P.slice(0, v * 3), 3)); geometry.setAttribute('normal', new THREE.BufferAttribute(N.slice(0, v * 4), 4, true));
  geometry.setAttribute('color', new THREE.Float16BufferAttribute(C.slice(0, v * 3), 3));
  if (uv) geometry.setAttribute('uv', new THREE.BufferAttribute(U.slice(0, v * 2), 2));
  if (sway) geometry.setAttribute('sway', new THREE.BufferAttribute(S.slice(0, v), 1));
  geometry.setIndex(new THREE.BufferAttribute(v < 65536 ? new Uint16Array(I) : I, 1)); geometry.computeBoundingSphere();
  let bytes = geometry.index!.array.byteLength; for (const a of Object.values(geometry.attributes)) bytes += a.array.byteLength;
  return { geometry, first, bytes };
}

/** Blocks the printer left blank: solid to ride into, but bare paper to look at. */
export const isPaper = (c: number, r: number): boolean => ((r === 0 || r >= ROWS - 2) && c >= 12 && c <= 17) || (c >= COLS - 2 && r >= 12 && r <= 15);

const CH = 60, CNX = Math.ceil((COLS * TILE) / CH), CNZ = Math.ceil((ROWS * TILE) / CH); // chunks of 60 m, the outer ones open-ended, so the camera and the sun cull most of the town
export class Layers {
  /** solid casts shadows; detail is everything too small or too flat to bother the sun with */
  readonly solid: Geo[] = []; readonly detail: Geo[] = []; readonly leaf: Geo[] = []; readonly glow: Geo[] = [];
  readonly ground = new Geo(); readonly decal = new Geo(true);
  constructor() { for (let i = 0; i < CNX * CNZ; i++) { this.solid.push(new Geo()); this.detail.push(new Geo(false, false, true, true)); this.leaf.push(new Geo(false, true, false)); this.glow.push(new Geo(true)); } }
  private i(x: number, z: number): number { const f = (v: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor(v / CH))); return f(z + HALF_H, CNZ) * CNX + f(x + HALF_W, CNX); }
  s(x: number, z: number): Geo { return this.solid[this.i(x, z)].at(0, 0, 0); }
  d(x: number, z: number): Geo { return this.detail[this.i(x, z)].at(0, 0, 0); }
  l(x: number, z: number): Geo { return this.leaf[this.i(x, z)].at(0, 0, 0).sway(0, 1, 0); }
  g(x: number, z: number): Geo { void x; void z; return this.glow[0].at(0, 0, 0); } // a couple of thousand triangles in all: one draw call
}

// ------------------------------------------------------------------ lettering

const AW = 2048, AH = 3072, CW = 512, CHH = 128;
export const WHITE_UV: UV = [0.005, 0.995, 0.01, 0.999];
export const FACE = "'Impact','Haettenschweiler','Passion One','Arial Narrow Bold','Oswald','Arial Black',sans-serif";

/** Sheet of small hand-painted boards. The first cell is solid white for plain lit shapes. */
export class SignAtlas {
  readonly canvas = document.createElement('canvas');
  readonly texture: THREE.CanvasTexture;
  private x: CanvasRenderingContext2D; private n = 1; private made = new Map<string, UV>();
  constructor() {
    this.canvas.width = AW; this.canvas.height = AH; this.x = this.canvas.getContext('2d')!;
    this.x.fillStyle = '#fff'; this.x.fillRect(0, 0, CW, CHH);
    this.texture = new THREE.CanvasTexture(this.canvas); this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.anisotropy = 8;
  }
  sign(text: string, bg: number, fg: number, drop: number, style = 0): UV {
    const key = `${text}${bg}${style}`, old = this.made.get(key); if (old) return old;
    const i = Math.min(95, this.n++), X = (i % 4) * CW, Y = Math.floor(i / 4) * CHH, g = this.x, h = (v: number) => '#' + v.toString(16).padStart(6, '0');
    g.save(); g.beginPath(); g.rect(X, Y, CW, CHH); g.clip(); g.fillStyle = h(bg); g.fillRect(X, Y, CW, CHH);
    if (style === 1) { g.fillStyle = h(drop); g.beginPath(); g.moveTo(X, Y + CHH); g.lineTo(X, Y + 70); g.lineTo(X + 90, Y + CHH); g.fill(); g.beginPath(); g.moveTo(X + CW, Y); g.lineTo(X + CW, Y + 58); g.lineTo(X + CW - 90, Y); g.fill(); }
    if (style === 2) { g.fillStyle = h(drop); g.fillRect(X, Y + 98, CW, 30); }
    g.strokeStyle = h(fg); g.lineWidth = 7; g.strokeRect(X + 9, Y + 9, CW - 18, CHH - 18);
    let size = 88; do { g.font = `${size}px ${FACE}`; size -= 3; } while (g.measureText(text).width > CW - 60 && size > 24);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.translate(X + CW / 2, Y + CHH / 2 + 4);
    g.fillStyle = h(drop); g.fillText(text, 6, 5); g.fillStyle = h(fg); g.fillText(text, 0, 0); g.restore();
    const uv: UV = [(X + 2) / AW, 1 - (Y + CHH - 2) / AH, (X + CW - 2) / AW, 1 - (Y + 2) / AH];
    this.made.set(key, uv); return uv;
  }
}

const WH = 1280;
/** Transparent sheet: faded road words and the title set in the margin. */
export class WordAtlas {
  readonly canvas = document.createElement('canvas'); readonly texture: THREE.CanvasTexture;
  private x: CanvasRenderingContext2D; private y = 0;
  constructor() {
    this.canvas.width = 2048; this.canvas.height = WH; this.x = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas); this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.anisotropy = 8;
  }
  /** Full-width line. Returns its uv and its width over height. */
  line(text: string, px: number, wear: number, spacing = 0): { uv: UV; ratio: number } {
    const g = this.x, y = this.y; this.y += Math.ceil(px * 1.12) + 6;
    g.font = `${px}px ${FACE}`; (g as unknown as { letterSpacing: string }).letterSpacing = `${spacing}px`;
    g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'; const w = Math.min(2044, g.measureText(text).width + 6);
    g.fillText(text, 3, y + px * 0.95, 2040);
    if (wear > 0) { // tyres have rubbed the paint away in streaks and flecks
      g.globalCompositeOperation = 'destination-out'; const r = cityRng(px + text.length);
      for (let i = 0; i < w * px * wear * 0.004; i++) { g.globalAlpha = 0.5 + r.next() * 0.5; g.beginPath(); g.ellipse(r.next() * w, y + r.next() * px * 1.1, 1 + r.next() * 3, 2 + r.next() * 11, r.range(-0.2, 0.2), 0, 7); g.fill(); }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
    return { uv: [0, 1 - (y + px * 1.1) / WH, w / 2048, 1 - y / WH], ratio: w / (px * 1.1) };
  }
}

// ------------------------------------------------------------------ materials

/** Boards and lit windows: the shade ink is laid thin here so they stay readable on shadowed walls. */
export function glowMaterial(map: THREE.Texture): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, map });
  applyPrint(m, { cutout: true });
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { base.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('mix(uLit, uShade, ink)', 'mix(uLit, mix(vec3(1.0), uShade, 0.22), ink)').replace('diffuseColor.rgb * day', 'diffuseColor.rgb * mix(day, vec3(1.1, 1.0, 0.86), uNight * 0.88)'); };
  m.customProgramCacheKey = () => 'city-glow';
  return m;
}

/** Leaves, cloth and bunting that move in the sea breeze. */
export function leafMaterial(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  applyPrint(m, { cutout: true });
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float gust = 0.6 + 0.4 * sin(uTime * 0.55 + position.x * 0.03);
        transformed.x += sway * gust * (sin(uTime * 1.9 + position.x * 0.35 + position.z * 0.5) + 0.35 * sin(uTime * 4.7 + position.z * 1.7));
        transformed.z += sway * gust * 0.6 * sin(uTime * 2.3 + position.x * 0.9);`);
  };
  m.customProgramCacheKey = () => 'city-leaf';
  return m;
}
export const PAL = C;
