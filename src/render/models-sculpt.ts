/** A small clay kit: chunky primitives poured into one vertex-coloured triangle soup. */
import { markHead, markSpine } from '../ui/brand';
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

export type V3 = [number, number, number];
/** A colour, or 'panel' (optionally with a shade factor) for the area tinted by makeRig's colour argument. */
export type Ink = number | 'panel' | 'panelDark' | 'panelLight';

const PANEL = { panel: 1, panelDark: 0.72, panelLight: 1.18 } as const;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), EU = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), C = new THREE.Color(), A = new THREE.Vector3(), B = new THREE.Vector3();

export class Sculpt {
  private pos: number[] = []; private nor: number[] = [];
  /** rgb plus alpha: alpha 0 marks a tintable panel whose rgb is a shade factor */
  private col: number[] = [];
  /** applied to everything added while set */
  private frame: THREE.Matrix4 | null = null;

  within(at: V3, rot: V3, scale: number | V3, fn: () => void): this {
    const old = this.frame, s = typeof scale === 'number' ? [scale, scale, scale] : scale;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...s));
    this.frame = old ? old.clone().multiply(m) : m; fn(); this.frame = old; return this;
  }

  add(ink: Ink, g: THREE.BufferGeometry, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], crease = 0.75): this {
    g.applyMatrix4(M.compose(P.set(...at), Q.setFromEuler(EU.set(...rot)), S));
    if (this.frame) g.applyMatrix4(this.frame);
    for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
    const n = toCreasedNormals(g, crease), p = n.attributes.position.array, q = n.attributes.normal.array;
    let a = 1;
    if (typeof ink === 'string') { C.setScalar(PANEL[ink]); a = 0; } else C.set(ink);
    for (let t = 0; t < p.length; t += 9) {
      // Sphere poles and pinched tips leave slivers: drop them.
      A.set(p[t + 3] - p[t], p[t + 4] - p[t + 1], p[t + 5] - p[t + 2]); B.set(p[t + 6] - p[t], p[t + 7] - p[t + 1], p[t + 8] - p[t + 2]);
      if (A.cross(B).lengthSq() < 1e-12) continue;
      for (let i = t; i < t + 9; i += 3) { this.pos.push(p[i], p[i + 1], p[i + 2]); this.nor.push(q[i], q[i + 1], q[i + 2]); this.col.push(C.r, C.g, C.b, a); }
    }
    return this;
  }

  /** Skin over rings of equal length, capped at both ends. Caps are always flat ink. */
  loft(ink: Ink, rings: V3[][], at?: V3, rot?: V3, crease?: number, caps = true, skin = true): this {
    const n = rings[0].length, v: number[] = [], ix: number[] = [];
    for (const r of rings) for (const p of r) v.push(...p);
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) {
      const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n;
      ix.push(a, b, d, a, d, c);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix);
    if (skin) this.add(ink, g, at, rot, crease);
    if (!caps) return this;
    ix.length = 0;
    for (const [i, flip] of [[0, true], [rings.length - 1, false]] as const) for (let j = 1; j < n - 1; j++) {
      const o = i * n; if (flip) ix.push(o, o + j + 1, o + j); else ix.push(o, o + j, o + j + 1);
    }
    const lid = new THREE.BufferGeometry(); lid.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); lid.setIndex(ix);
    return this.add(ink, lid, at, rot, 0.05);
  }

  /** Rounded slab, base centred on `at`: w across x, h up, d along z. r corner radius, b edge bevel, top scales the lid. */
  slab(ink: Ink, w: number, h: number, d: number, at: V3, o: { r?: number; b?: number; top?: [number, number]; shift?: number; rot?: V3; q?: number } = {}): this {
    const r = Math.min(o.r ?? 0.08, w / 2 - 0.001, d / 2 - 0.001), b = Math.min(o.b ?? 0.04, h / 2.01), q = r <= 0.03 ? 0 : o.q ?? 2, [tx, tz] = o.top ?? [1, 1], sh = o.shift ?? 0;
    const ring = (y: number, inset: number): V3[] => {
      const t = y / h, sx = 1 + (tx - 1) * t, sz = 1 + (tz - 1) * t, out: V3[] = [];
      const rr = Math.max(0.004, r - inset), hx = w / 2 - inset - rr, hz = d / 2 - inset - rr;
      for (let c = 0; c < 4; c++) for (let k = 0; k <= q; k++) {
        const a = -(c + (q ? k / q : 0.5)) * Math.PI / 2, cx = c === 0 || c === 3 ? hx : -hx, cz = c < 2 ? -hz : hz;
        out.push([(cx + Math.cos(a) * rr) * sx, y, (cz + Math.sin(a) * rr) * sz + sh * t]);
      }
      return out;
    };
    if (b <= 0.012) return this.loft(ink, [ring(0, 0), ring(h, 0)], at, o.rot, 0.95);
    // Wall and chamfers are skinned apart, so each plane prints as one flat tone.
    const r0 = ring(0, b), r1 = ring(b, 0), r2 = ring(h - b, 0), r3 = ring(h, b);
    return this.loft(ink, [r1, r2], at, o.rot, 0.95, false).loft(ink, [r0, r3], at, o.rot, 0.95, true, false).loft(ink, [r0, r1], at, o.rot, 0.95, false).loft(ink, [r2, r3], at, o.rot, 0.95, false);
  }

  /** Soft body along z from [z, centre y, width, height, squareness 2 round to 5 boxy, centre x] sections. */
  body(ink: Ink, sec: number[][], seg = 12, at?: V3, rot?: V3, crease = 1.1): this {
    return this.loft(ink, sec.map(([z, y, w, h, n = 2.6, x = 0]) => {
      const out: V3[] = [];
      for (let i = 0; i < seg; i++) {
        const a = (i + 0.5) / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / n;
        out.push([x + Math.sign(c) * Math.abs(c) ** e * w / 2, y + Math.sign(s) * Math.abs(s) ** e * h / 2, z]);
      }
      return out;
    }), at, rot, crease);
  }

  ball(ink: Ink, rx: number, ry: number, rz: number, at: V3, w = 10, h = 7, rot?: V3): this {
    return this.add(ink, new THREE.SphereGeometry(1, w, h).scale(rx, ry, rz), at, rot, 1.4);
  }
  /** Upright cylinder or cone, centred on `at`. */
  cyl(ink: Ink, r0: number, r1: number, h: number, at: V3, rot?: V3, seg = 10): this { return this.add(ink, new THREE.CylinderGeometry(r1, r0, h, seg), at, rot, 0.9); }
  /** Round bar from a to b with rounded-off ends. */
  limb(ink: Ink, a: V3, b: V3, r0: number, r1 = r0, seg = 6): this {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length(); d.normalize();
    const g = new THREE.LatheGeometry([[0.001, -r0 * 0.7], [r0 * 0.8, -r0 * 0.45], [r0, 0], [r1, L], [r1 * 0.8, L + r1 * 0.45], [0.001, L + r1 * 0.7]].map((p) => new THREE.Vector2(p[0], p[1])), seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d));
    return this.add(ink, g, a, [0, 0, 0], 1.1);
  }
  /** Fat tyre with a pale hub, axle along x. */
  wheel(r: number, w: number, at: V3, tyre: number, hub: number, seg = 14): this {
    const g = new THREE.LatheGeometry([[r * 0.5, -w / 2], [r * 0.84, -w / 2], [r, -w * 0.24], [r, w * 0.24], [r * 0.84, w / 2], [r * 0.5, w / 2]].map((p) => new THREE.Vector2(p[0], p[1])), seg).rotateZ(-Math.PI / 2);
    this.add(tyre, g, at, [0, 0, 0], 0.7);
    this.add(hub, new THREE.CylinderGeometry(r * 0.52, r * 0.52, w * 0.86, 8).rotateZ(Math.PI / 2), at, [0, 0, 0], 0.7);
    // One dark spoke bar, so the spin reads.
    return this.add(tyre, new THREE.BoxGeometry(w * 0.94, r * 0.9, r * 0.16), at);
  }
  /** Flat ribbon through 2D points, raised by `t`. Lies in the xz plane before rotation. */
  ribbon(ink: Ink, pts: [number, number][], width: number, at: V3, rot?: V3, t = 0.025): this {
    const n = pts.length, L: V3[] = [], v: number[] = [], ix: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, ox = -dz / l * width / 2, oz = dx / l * width / 2;
      L.push([pts[i][0] + ox, t, pts[i][1] + oz], [pts[i][0] - ox, t, pts[i][1] - oz]);
    }
    for (const p of L) v.push(...p); for (const p of L) v.push(p[0], 0, p[2]);
    const N = L.length;
    for (let i = 0; i < n - 1; i++) { const a = i * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3, a, a + N, a + 2, a + 2, a + N, a + 2 + N, a + 1, a + 3, a + 1 + N, a + 3, a + 3 + N, a + 1 + N); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix);
    // Make sure the face looks up whichever way the path runs.
    g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { const k = g.index!.array; for (let i = 0; i < k.length; i += 3) { const q = k[i]; k[i] = k[i + 1]; k[i + 1] = q; } }
    return this.add(ink, g, at, rot, 0.3);
  }
  /** The Sijjy rider: the S is his body, the round disc his helmet, with an amber visor when `head` differs. In a unit square, scaled by `s`. */
  mark(ink: Ink, s: number, at: V3, rot?: V3, head: Ink = ink, visor?: Ink): this {
    const [hx, hz, r] = markHead(s), t = 0.03, disc = (i: Ink, x: number, z: number, q: number, y: number, n: number) => this.add(i, new THREE.CylinderGeometry(q, q, y, n).translate(x, y / 2, z), at, rot, 0.5);
    this.ribbon(ink, markSpine(s), 0.2 * s, at, rot); disc(head, hx, hz, r * 1.12, t, 14);
    if (visor !== undefined) disc(visor, hx + r * 0.5, hz + r * 0.05, r * 0.42, t * 1.6, 8);
    return this;
  }

  get triangles(): number { return this.pos.length / 9; }
  /** Raw geometry with rgba colour. */
  raw(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 4));
    return g;
  }
}

/** rgba kit colours to plain rgb, with panels tinted. */
export function tinted(src: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, tint: THREE.Color): Float32Array {
  const n = src.count, out = new Float32Array(n * 3), four = src.itemSize === 4;
  for (let i = 0; i < n; i++) {
    const p = four && src.getW(i) < 0.5, k = p ? 1 : 0;
    out[i * 3] = Math.min(1, src.getX(i) * (k ? tint.r : 1)); out[i * 3 + 1] = Math.min(1, src.getY(i) * (k ? tint.g : 1)); out[i * 3 + 2] = Math.min(1, src.getZ(i) * (k ? tint.b : 1));
  }
  return out;
}
