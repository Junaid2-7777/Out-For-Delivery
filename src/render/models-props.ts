/** Street furniture and trees. Base at y = 0, front faces +Z. */
import * as THREE from 'three';
import { COLOURS as K } from '../game/config';
import { Sculpt, type V3 } from './models-sculpt';
import type { PropKind } from './models';

const INK = K.ink, WOOD = 0xb9794a, WOODD = 0x8a5a3a, STEEL = 0xb9aecb, X = Math.PI / 2;

/** A drooping leaf with a raised rib and ragged edges, drawn on both faces so it throws a shadow. */
function frond(s: Sculpt, ink: number, dark: number, root: V3, yaw: number, len: number, wid: number, lift: number, droop: number, n = 6): void {
  const at = (t: number): [number, number] => [t * len * (1 - 0.12 * t * droop), lift * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62) - droop * t * t * len * 0.5];
  for (const side of [1, -1]) {
    const v: number[] = [];
    const tri = (a: V3, b: V3, c: V3) => { const q = side > 0 ? [a, b, c] : [a, c, b]; for (const p of [...q, a, side > 0 ? c : b, side > 0 ? b : c]) v.push(...p); };
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n, [z0, y0] = at(t0), [z1, y1] = at(t1), w = wid * Math.sin(Math.PI * (0.16 + 0.8 * (t0 + 0.5 / n)));
      const tip: V3 = [side * w, (y0 + y1) / 2 - w * 0.5, z1 + len * 0.07];
      tri([0, y0, z0], tip, [0, y1, z1]);
      if (i) tri([0, y0, z0], [side * w * 0.62, (y0 + y1) / 2 - w * 0.36, z0 + len * 0.06], tip);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    s.add(side > 0 ? ink : dark, g, root, [0, yaw, 0], 0.01);
  }
}

const BUILD: Record<PropKind, (s: Sculpt) => void> = {
  crate(s) {
    s.slab(WOODD, 0.72, 0.5, 0.56, [0, 0.03, 0], { r: 0.04, b: 0.02, q: 1 });
    for (const y of [0.05, 0.22, 0.39]) s.slab(WOOD, 0.8, 0.12, 0.64, [0, y, 0], { r: 0.04, b: 0.02, q: 1 });
    for (const [x, z, c] of [[-0.2, -0.13, K.terracotta], [0.02, 0.12, K.marigold], [0.22, -0.1, K.terracotta], [-0.2, 0.14, K.marigold], [0.24, 0.14, K.terracotta], [0.02, -0.15, K.marigold]]) s.ball(c, 0.13, 0.12, 0.13, [x, 0.54, z], 6, 5);
  },
  cone(s) { s.slab(INK, 0.56, 0.07, 0.56, [0, 0, 0], { r: 0.08, b: 0.02, q: 1 }).cyl(K.terracotta, 0.22, 0.05, 0.72, [0, 0.42, 0], undefined, 10).cyl(K.cream, 0.165, 0.115, 0.2, [0, 0.45, 0], undefined, 10); },
  chair(s) { // the moulded plastic one, obviously
    const c = K.terracotta;
    s.slab(c, 0.56, 0.08, 0.54, [0, 0.42, 0.02], { r: 0.12, b: 0.03 }).slab(c, 0.56, 0.5, 0.08, [0, 0.46, -0.24], { r: 0.03, b: 0.03, top: [0.84, 1], shift: -0.1, q: 1 });
    for (const x of [0.22, -0.22]) for (const z of [0.2, -0.2]) s.limb(c, [x, 0.42, z], [x * 1.18, 0.02, z * 1.2], 0.045, 0.04, 5);
    for (const k of [1, -1]) s.limb(c, [k * 0.29, 0.66, -0.26], [k * 0.29, 0.64, 0.2], 0.04, 0.04, 5);
  },
  drum(s) { s.cyl(K.seaLight, 0.36, 0.36, 0.94, [0, 0.47, 0], undefined, 14).cyl(K.sea, 0.385, 0.385, 0.07, [0, 0.32, 0], undefined, 14).cyl(K.sea, 0.385, 0.385, 0.07, [0, 0.62, 0], undefined, 14).cyl(K.sea, 0.385, 0.385, 0.06, [0, 0.92, 0], undefined, 14).cyl(INK, 0.3, 0.3, 0.03, [0, 0.94, 0], undefined, 12); },
  pot(s) {
    s.cyl(K.terracotta, 0.22, 0.32, 0.42, [0, 0.21, 0], undefined, 10).cyl(0xb84a30, 0.36, 0.36, 0.1, [0, 0.45, 0], undefined, 10);
    for (let i = 0; i < 6; i++) frond(s, K.foliage, K.foliageDark, [0, 0.46, 0], i * 1.05, 0.62, 0.17, 0.4, 0.7, 3);
  },
  barrier(s) {
    for (const x of [0.75, -0.75]) s.slab(INK, 0.12, 1.0, 0.12, [x, 0, 0], { r: 0.03, b: 0.02, q: 1 }).slab(INK, 0.14, 0.09, 0.66, [x, 0, 0], { r: 0.04, b: 0.02, q: 1 });
    for (const y of [0.42, 0.78]) for (let i = 0; i < 6; i++) s.slab((i + (y > 0.5 ? 1 : 0)) % 2 ? K.cream : K.terracotta, 0.335, 0.27, 0.13, [-0.84 + i * 0.335, y, 0.02], { r: 0.01, b: 0.01, q: 1 });
  },
  fruitcart(s) {
    s.slab(WOOD, 2.0, 0.16, 1.15, [0, 0.74, 0], { r: 0.06, b: 0.03, q: 1 }).slab(WOODD, 2.08, 0.1, 1.23, [0, 0.86, 0], { r: 0.06, b: 0.02, q: 1 });
    for (const x of [0.7, -0.7]) for (const z of [0.5, -0.5]) s.wheel(0.34, 0.1, [x, 0.34, z], INK, K.cream, 10);
    const cols = [K.marigold, 0x9ab84a, K.terracotta, K.mustard];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) s.ball(cols[(i + j * 2) % 4], 0.22, 0.24, 0.24, [-0.72 + i * 0.48, 1.0, -0.25 + j * 0.5], 7, 5);
    for (const x of [0.92, -0.92]) s.limb(WOODD, [x, 0.8, -0.5], [x, 2.05, -0.5], 0.04, 0.04, 5);
    for (let i = 0; i < 6; i++) s.slab(i % 2 ? K.cream : K.foliage, 0.38, 0.06, 1.05, [-0.95 + i * 0.38, 1.98, -0.5], { r: 0.01, b: 0.01, q: 1, rot: [0.2, 0, 0] });
  },
  chaistall(s) {
    s.slab(K.sea, 2.0, 0.95, 0.8, [0, 0, 0.2], { r: 0.06, b: 0.03, q: 1 }).slab(WOOD, 2.15, 0.09, 0.95, [0, 0.95, 0.2], { r: 0.06, b: 0.03, q: 1 }).slab(K.cream, 1.5, 0.44, 0.04, [0, 0.28, 0.6], { r: 0.01, b: 0.01, q: 1 });
    s.cyl(STEEL, 0.26, 0.2, 0.42, [-0.55, 1.25, 0.2], undefined, 10).cyl(INK, 0.07, 0.06, 0.08, [-0.55, 1.5, 0.2], undefined, 6).limb(STEEL, [-0.32, 1.22, 0.24], [-0.14, 1.4, 0.28], 0.045, 0.035, 5);
    for (let i = 0; i < 5; i++) s.cyl(i % 2 ? K.terracotta : K.sand, 0.06, 0.08, 0.15, [0.12 + i * 0.18, 1.11, 0.36 - (i % 2) * 0.18], undefined, 6);
    for (const x of [1.0, -1.0]) for (const z of [-0.6, 0.62]) s.limb(WOODD, [x, 0, z], [x, z < 0 ? 2.5 : 2.12, z], 0.045, 0.045, 5);
    for (let i = 0; i < 7; i++) { const c = i % 2 ? K.cream : K.marigold, x = -1.14 + i * 0.38; s.slab(c, 0.38, 0.06, 1.75, [x, 2.32, 0.05], { r: 0.01, b: 0.01, q: 1, rot: [0.28, 0, 0] }).slab(c, 0.38, 0.2, 0.04, [x, 1.9, 0.89], { r: 0.01, b: 0.01, q: 1 }); }
    s.slab(WOODD, 1.5, 0.07, 0.34, [0, 0.42, 1.25], { r: 0.03, b: 0.02, q: 1 }); for (const x of [0.6, -0.6]) s.slab(WOODD, 0.08, 0.42, 0.28, [x, 0, 1.25], { r: 0.02, b: 0.01, q: 1 });
  },
  umbrella(s) {
    s.cyl(STEEL, 0.045, 0.045, 2.3, [0, 1.15, 0], undefined, 6).cyl(INK, 0.32, 0.26, 0.14, [0, 0.07, 0], undefined, 10);
    const n = 8, R = 1.45;
    for (let i = 0; i < n; i++) {
      const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2, am = (a0 + a1) / 2, p = (a: number, r: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
      const top: V3 = [0, 2.55, 0], m0 = p(a0, R * 0.55, 2.4), m1 = p(a1, R * 0.55, 2.4), b0 = p(a0, R, 2.05), b1 = p(a1, R, 2.05), bm = p(am, R * 0.9, 2.02);
      const v: number[] = []; for (const t of [[top, m1, m0], [m0, m1, bm], [m0, bm, b0], [m1, b1, bm]]) for (const q of [...t, t[0], t[2], t[1]]) v.push(...q);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); s.add(i % 2 ? K.cream : K.terracotta, g, [0, 0, 0], [0, 0, 0], 0.01);
    }
    s.ball(INK, 0.08, 0.1, 0.08, [0, 2.6, 0], 6, 4);
  },
  bench(s) {
    for (const z of [-0.16, 0.06, 0.28]) s.slab(WOOD, 1.7, 0.08, 0.18, [0, 0.44, z], { r: 0.03, b: 0.02, q: 1 });
    for (const y of [0.62, 0.86]) s.slab(WOOD, 1.7, 0.18, 0.07, [0, y, -0.3 - (y - 0.62) * 0.3], { r: 0.02, b: 0.02, q: 1 });
    for (const x of [0.65, -0.65]) s.slab(INK, 0.12, 0.44, 0.56, [x, 0, 0.04], { r: 0.03, b: 0.02, q: 1 }).slab(INK, 0.1, 0.6, 0.08, [x, 0.42, -0.26], { r: 0.02, b: 0.01, shift: -0.1, q: 1 });
  },
  signal(s) {
    s.cyl(INK, 0.24, 0.2, 0.3, [0, 0.15, 0], undefined, 8).cyl(STEEL, 0.085, 0.07, 3.6, [0, 1.9, 0], undefined, 7).slab(INK, 0.52, 1.35, 0.4, [0, 2.7, 0.06], { r: 0.1, b: 0.05 });
    [K.danger, K.marigold, K.foliage].forEach((c, i) => { const y = 3.8 - i * 0.4; s.cyl(c, 0.145, 0.145, 0.05, [0, y, 0.27], [X, 0, 0], 10).slab(INK, 0.38, 0.05, 0.24, [0, y + 0.15, 0.34], { r: 0.08, b: 0.01, q: 1 }); });
  },
  lamp(s) {
    s.cyl(INK, 0.2, 0.15, 0.5, [0, 0.25, 0], undefined, 8).cyl(0x5a4c8a, 0.09, 0.065, 5, [0, 2.8, 0], undefined, 7).limb(0x5a4c8a, [0, 5.25, 0], [0, 5.65, 0.75], 0.06, 0.055, 6).limb(0x5a4c8a, [0, 5.65, 0.75], [0, 5.65, 1.3], 0.055, 0.05, 6);
    s.slab(INK, 0.36, 0.13, 0.85, [0, 5.6, 1.55], { r: 0.14, b: 0.05 }).slab(K.cream, 0.26, 0.05, 0.7, [0, 5.56, 1.55], { r: 0.1, b: 0.01, q: 1 });
  },
  palm(s) {
    const pt = (t: number): V3 => [Math.sin(t * 1.5) * 0.9, t * 6.2, t * t * 0.35];
    for (let i = 0; i < 7; i++) s.limb(i % 2 ? 0xa9745a : 0xc08a68, pt(i / 7), pt((i + 1) / 7), 0.25 - i * 0.018, 0.2 - i * 0.016, 7);
    const top = pt(1);
    for (let i = 0; i < 5; i++) { const a = i * 1.257; s.ball(i % 2 ? K.marigold : 0x7a9a3c, 0.19, 0.22, 0.19, [top[0] + Math.cos(a) * 0.26, top[1] - 0.16, top[2] + Math.sin(a) * 0.26], 6, 5); }
    for (let i = 0; i < 9; i++) frond(s, i % 3 ? K.foliage : 0x46ad7c, K.foliageDark, top, i * 0.698 + (i % 2) * 0.12, 2.75 + (i % 3) * 0.25, 0.62, 0.75, 0.62 + (i % 2) * 0.16, 7);
    for (let i = 0; i < 4; i++) frond(s, 0x46ad7c, K.foliage, [top[0], top[1] + 0.1, top[2]], i * 1.571 + 0.4, 1.7, 0.42, 1.1, 0.35, 4);
  },
  banyan(s) {
    s.limb(WOODD, [0, 0.1, 0], [0.1, 2.6, 0], 0.75, 0.5, 9);
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3; s.limb(WOODD, [Math.cos(a) * 1.0, 0, Math.sin(a) * 1.0], [Math.cos(a) * 0.4, 1.1, Math.sin(a) * 0.4], 0.16, 0.26, 5).limb(WOODD, [0, 2.3, 0], [Math.cos(a) * 1.9, 3.8, Math.sin(a) * 1.9], 0.3, 0.18, 6); }
    for (let i = 0; i < 7; i++) { const a = i * 0.898; s.limb(0xa9745a, [Math.cos(a) * 1.8, 3.7, Math.sin(a) * 1.7], [Math.cos(a) * 1.75, 1.1 + (i % 3) * 0.6, Math.sin(a) * 1.65], 0.05, 0.03, 4); }
    const blobs: [number, number, number, number, number][] = [[0, 5.0, 0, 2.0, 1], [1.8, 4.2, 0.4, 1.45, 0], [-1.7, 4.3, 0.7, 1.5, 0], [0.5, 4.2, 1.9, 1.4, 0], [-0.6, 4.4, -1.8, 1.5, 0], [1.4, 4.6, -1.3, 1.25, 1]];
    for (const [x, y, z, r, c] of blobs) s.add(c ? K.foliage : K.foliageDark, new THREE.IcosahedronGeometry(1, 1).scale(r, r * 0.66, r), [x, y, z], [0.3, x, 0], 0.2);
  },
  bush(s) {
    for (const [x, y, z, r, c] of [[0, 0.42, 0, 0.56, K.foliage], [0.42, 0.3, 0.12, 0.38, K.foliageDark], [-0.42, 0.32, 0.06, 0.42, K.foliageDark], [0.08, 0.28, 0.4, 0.34, K.foliage]] as const) s.add(c, new THREE.IcosahedronGeometry(1, 1).scale(r, r * 0.85, r), [x, y, z], [x, z, 0], 0.2);
    for (const [x, y, z] of [[0.2, 0.86, 0.1], [-0.3, 0.7, 0.2], [0.45, 0.62, 0.2], [0, 0.62, 0.62]]) s.ball(K.marigold, 0.1, 0.08, 0.1, [x, y, z], 5, 4);
  },
  deliverybag(s) { s.slab(K.cream, 0.62, 0.62, 0.44, [0, 0, 0], { r: 0.05, b: 0.03, top: [1.06, 1.04], q: 1 }).slab(K.pink, 0.67, 0.13, 0.48, [0, 0.58, 0], { r: 0.06, b: 0.03, q: 1 }).mark(K.pink, 0.46, [0, 0.33, 0.235], [X, 0, 0]).mark(K.cream, 0.36, [0, 0.71, 0]); for (const k of [1, -1]) s.limb(INK, [k * 0.14, 0.7, 0.14], [k * 0.14, 0.7, -0.14], 0.03, 0.03, 4); },
  biscuits(s) {
    s.slab(K.mustard, 0.62, 0.2, 0.34, [0, 0, -0.1], { r: 0.05, b: 0.05, rot: [0, 0.35, 0], q: 1 }).slab(K.terracotta, 0.24, 0.21, 0.36, [0, 0, -0.1], { r: 0.02, b: 0.04, rot: [0, 0.35, 0], q: 1 });
    for (const [x, z, r] of [[0.28, 0.24, 0.3], [-0.06, 0.32, 1.2], [-0.36, 0.2, 2.1], [0.1, 0.5, 0.7]]) s.cyl(WOOD, 0.13, 0.13, 0.07, [x, 0.05, z], [0.12, r, 0], 9);
  },
  bone(s) { s.limb(K.offwhite, [-0.32, 0.13, 0], [0.32, 0.13, 0], 0.085, 0.085, 7); for (const x of [0.4, -0.4]) for (const z of [0.1, -0.1]) s.ball(K.offwhite, 0.14, 0.12, 0.13, [x, 0.13, z], 8, 6); },
};

export const PROP_KINDS = Object.keys(BUILD) as PropKind[];
export function buildProp(kind: PropKind): Sculpt { const s = new Sculpt(); BUILD[kind](s); return s; }
