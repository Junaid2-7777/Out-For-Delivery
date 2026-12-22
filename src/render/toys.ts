import * as THREE from 'three';
import type { GameCtx } from '../types';
import type { ToyId } from '../play/progress';
import { COLOURS as C } from '../game/config';
import { damp, lerp } from '../game/math';
import { inkMaterial } from './print';

const MAX = 150, LINKS = 5, RIBBONS = [C.sea, C.marigold, C.pink, C.cream, C.sky];
const RANGOLI = [C.pink, C.marigold, C.cream, C.sea].map((c) => new THREE.Color(c));

/** Prizes everybody can see: a kite in tow, rangoli tyre prints, a nodding dog, ribbons. Two draw calls for all of them. */
export class Toys {
  readonly group = new THREE.Group();
  toy: ToyId | null = null;
  private plate: THREE.InstancedMesh; private block: THREE.InstancedMesh;
  private np = 0; private nb = 0; private t = 0; private nod = 0; private nodV = 0; private was = 0;
  private hand = { x: 0, y: 0, z: 0 }; private from = { x: 0, y: 0, z: 0 }; private to = { x: 0, y: 0, z: 0 };
  private link = Array.from({ length: LINKS }, () => ({ x: 0, y: 1, z: 0 }));
  /** rangoli stamps: x, z, turn, birth */
  private prints: { x: number; z: number; a: number; n: number; at: number }[] = []; private lx = 0; private lz = 0; private laid = 0;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private s = new THREE.Vector3(); private p = new THREE.Vector3(); private col = new THREE.Color();

  constructor() {
    const make = (g: THREE.BufferGeometry) => {
      const m = new THREE.InstancedMesh(g, inkMaterial(0xffffff), MAX); m.frustumCulled = false; m.count = 0; m.visible = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, this.col); this.group.add(m); return m;
    };
    this.plate = make(new THREE.CylinderGeometry(1, 1, 1, 4)); this.block = make(new THREE.BoxGeometry(1, 1, 1));
  }

  private put(plate: boolean, x: number, y: number, z: number, h: number, pitch: number, roll: number, sx: number, sy: number, sz: number, c: number | THREE.Color): void {
    const mesh = plate ? this.plate : this.block, i = plate ? this.np : this.nb;
    if (i >= MAX) return;
    this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(pitch, h, roll)), this.s.set(sx, sy, sz));
    mesh.setMatrixAt(i, this.m); mesh.setColorAt(i, this.col.set(c)); if (plate) this.np++; else this.nb++;
  }
  /** A thin stick between two points. */
  private line(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }, w: number, c: number): void {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz);
    this.put(false, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, Math.atan2(dx, dz), -Math.asin(dy / (d || 1)), 0, w, w, d, c);
  }

  update(ctx: GameCtx, x: number, z: number, h: number, dt: number): void {
    this.np = this.nb = 0; this.t += dt;
    const p = ctx.player, toy = ctx.run.phase === 'title' ? null : this.toy, fx = Math.sin(h), fz = Math.cos(h), calm = ctx.settings.reducedMotion;
    if (toy === 'kite' || toy === 'streamers') this.tow(x, p.y, z, fx, fz, toy, dt, calm ? 0.3 : 1);
    if (toy === 'nodder') {
      // His neck is a spring: he agrees with every corner, bump and kick.
      const jerk = dt > 0 ? (p.forward - this.was) / dt : 0; this.was = p.forward;
      this.nodV += (-this.nod * 160 - this.nodV * 5 - jerk * 0.5 + p.slip * 1.5) * Math.min(dt, 0.03); this.nod = Math.max(-0.7, Math.min(0.7, this.nod + this.nodV * Math.min(dt, 0.03)));
      const n = this.nod + (calm ? 0 : Math.sin(this.t * 7) * 0.12), bx = x - fx * 0.75, bz = z - fz * 0.75, y = p.y + 1.75, H = h + p.slip * 0.03;
      const at = (f: number, s: number) => [bx + fx * f - fz * s, bz + fz * f + fx * s] as const;
      let [a, b] = at(-0.08, 0); this.put(false, a, y, b, h, 0, 0, 0.46, 0.4, 0.5, C.dog);
      [a, b] = at(0.14 + n * 0.25, 0); this.put(false, a, y + 0.42, b, H, n, 0, 0.62, 0.5, 0.56, C.dog);
      [a, b] = at(0.48 + n * 0.25, 0); this.put(false, a, y + 0.34 - n * 0.2, b, H, n, 0, 0.32, 0.26, 0.3, C.cream);
      [a, b] = at(0.64 + n * 0.25, 0); this.put(false, a, y + 0.42 - n * 0.2, b, H, n, 0, 0.14, 0.12, 0.08, C.ink);
      for (const s of [-1, 1]) { [a, b] = at(0.05 + n * 0.25, s * 0.36); this.put(false, a, y + 0.55, b, H, n, s * 0.5, 0.16, 0.42, 0.26, C.ink); }
    }
    if (toy === 'rangoli') this.stamp(ctx, x - fx * 0.7, z - fz * 0.7, h); else this.prints.length = 0;
    for (const [mesh, n] of [[this.plate, this.np], [this.block, this.nb]] as const) {
      mesh.count = n; mesh.visible = n > 0; if (!n) continue;
      const m = mesh.instanceMatrix, c = mesh.instanceColor!; m.clearUpdateRanges(); m.addUpdateRange(0, n * 16); m.needsUpdate = true; c.clearUpdateRanges(); c.addUpdateRange(0, n * 3); c.needsUpdate = true;
    }
  }

  private tow(x: number, y: number, z: number, fx: number, fz: number, toy: 'kite' | 'streamers', dt: number, wave: number): void {
    const l = this.link, kite = toy === 'kite', gap = kite ? 1.1 : 0.62, hand = this.hand; hand.x = x - fx * 0.95; hand.y = y + 1.5; hand.z = z - fz * 0.95;
    if (Math.hypot(l[0].x - x, l[0].z - z) > 9) l.forEach((q, i) => { q.x = x - fx * (i + 1) * gap; q.z = z - fz * (i + 1) * gap; q.y = 1.5; });
    let a = hand;
    for (let i = 0; i < LINKS; i++) {
      const q = l[i], dx = q.x - a.x, dz = q.z - a.z, d = Math.hypot(dx, dz) || 1, sway = Math.sin(this.t * 5 - i * 0.9) * 0.16 * wave;
      q.x = a.x + (dx / d) * gap - fz * sway * 0.4; q.z = a.z + (dz / d) * gap + fx * sway * 0.4;
      q.y = lerp(q.y, kite ? 1.7 + i * 0.42 + sway * 1.5 : 1.45 - i * 0.12 + sway, damp(8, dt)); a = q;
    }
    a = hand;
    if (kite) {
      for (const q of l) { this.line(a, q, 0.05, C.ink); a = q; }
      const k = l[LINKS - 1], b = l[LINKS - 2], h = Math.atan2(b.x - k.x, b.z - k.z), r = Math.sin(this.t * 3.1) * 0.22 * wave, ux = Math.sin(h), uz = Math.cos(h);
      this.put(true, k.x, k.y, k.z, h, 0.25, r, 1.15, 0.07, 1.35, C.ink); this.put(true, k.x, k.y + 0.05, k.z, h, 0.25, r, 1.0, 0.07, 1.18, C.pink);
      this.put(true, k.x + ux * 0.42, k.y + 0.09, k.z + uz * 0.42, h, 0.25, r, 0.5, 0.07, 0.58, C.marigold);
      for (let i = 0; i < 4; i++) { const s = Math.sin(this.t * 6 - i) * 0.22 * wave * (i + 1) * 0.5, d = 1.55 + i * 0.5; this.put(true, k.x - ux * d - uz * s, k.y - 0.1 * i, k.z - uz * d + ux * s, h + s, 0, 0, 0.3, 0.06, 0.2, i % 2 ? C.cream : C.sea); }
    } else for (let s = -2; s <= 2; s++) {
      a = this.from; let b = this.to; a.x = hand.x - fz * s * 0.16; a.y = hand.y; a.z = hand.z + fx * s * 0.16;
      for (let i = 0; i < LINKS; i++) { const q = l[i], o = s * (0.16 + i * 0.13) + Math.sin(this.t * 9 + s * 1.7 - i) * 0.09 * i * wave, was = a; b.x = q.x - fz * o; b.y = q.y; b.z = q.z + fx * o; this.line(a, b, 0.13, RIBBONS[s + 2]); a = b; b = was; }
    }
  }

  /** Eight petals round a dot, every couple of metres of slide. */
  private stamp(ctx: GameCtx, x: number, z: number, h: number): void {
    const p = ctx.player;
    if (p.skidding && p.drifting && Math.hypot(x - this.lx, z - this.lz) > 1.9) { this.lx = x; this.lz = z; this.prints.push({ x, z, a: h, n: this.laid++, at: this.t }); if (this.prints.length > 28) this.prints.shift(); }
    for (const r of this.prints) {
      const age = this.t - r.at, k = Math.min(1, age * 7) * (1 - Math.max(0, age - 9) / 1.5); if (k <= 0) continue;
      const c = RANGOLI[r.n % 4], d = RANGOLI[(r.n + 1) % 4];
      for (let i = 0; i < 4; i++) { const a = r.a + (i * Math.PI) / 2; this.put(true, r.x + Math.sin(a) * 0.62 * k, 0.04, r.z + Math.cos(a) * 0.62 * k, a, 0, 0, 0.27 * k, 0.02, 0.5 * k, c); }
      this.put(true, r.x, 0.05, r.z, r.a, 0, 0, 0.36 * k, 0.02, 0.36 * k, d);
    }
  }
}
