import * as THREE from 'three';
import { CFG } from '../game/config';

/** Tyre ink. A ring buffer of quads in one mesh, overprinted (multiplied) on whatever it crosses. */
const MAX = 3000, V = 4;
export const RUBBER = 0, RUT = 1;

interface Track { x: number; z: number; lx: number; lz: number; rx: number; rz: number; w: number; len: number; on: boolean; k: number }

export class Skids {
  readonly mesh: THREE.Mesh;
  private pos = new Float32Array(MAX * V * 3); private inf = new Float32Array(MAX * V * 4);
  private aPos: THREE.BufferAttribute; private aInf: THREE.BufferAttribute;
  private head = 0; private from = -1; private count = 0; private wrapped = false;
  private tracks: Track[] = [];
  private geo = new THREE.BufferGeometry();

  constructor(tracks: number) {
    for (let i = 0; i < tracks; i++) this.tracks.push({ x: 0, z: 0, lx: 0, lz: 0, rx: 0, rz: 0, w: 0, len: 0, on: false, k: 0 });
    const idx = new Uint16Array(MAX * 6);
    for (let i = 0; i < MAX; i++) { const a = i * 4, o = i * 6; idx[o] = a; idx[o + 1] = a + 1; idx[o + 2] = a + 2; idx[o + 3] = a + 2; idx[o + 4] = a + 1; idx[o + 5] = a + 3; }
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage); this.aInf = new THREE.BufferAttribute(this.inf, 4).setUsage(THREE.DynamicDrawUsage);
    this.geo.setIndex(new THREE.BufferAttribute(idx, 1)); this.geo.setAttribute('position', this.aPos); this.geo.setAttribute('inf', this.aInf); this.geo.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uRub: { value: new THREE.Color(0.17, 0.11, 0.33) }, uRut: { value: new THREE.Color(0.70, 0.52, 0.55) } },
      vertexShader: `attribute vec4 inf; varying vec4 vI; void main() { vI = inf; vec4 mv = modelViewMatrix * vec4(position, 1.0); mv.xyz *= 1.0 - 0.09 / length(mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `varying vec4 vI; uniform vec3 uRub, uRut;
        float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        void main() { // vI: side -1..1, metres along, ink load 0..1, kind
          float load = vI.z, side = abs(vI.x), px = max(fwidth(vI.x), 0.02);
          // A loaded brush: two hard shoulders and a dry middle that fills in as the slide deepens.
          float bristle = ns(vec2(vI.x * 5.5 + 9.0, vI.y * 0.35)), grain = ns(vec2(vI.x * 3.0, vI.y * 2.6) + 31.0);
          float dry = bristle * 0.66 + grain * 0.34, shoulder = smoothstep(0.42, 0.66, side);
          float ink = load * (0.86 + 0.42 * shoulder) + 0.10;
          float a = smoothstep(dry - 0.07, dry + 0.07, ink) * (1.0 - smoothstep(0.98 - 2.0 * px, 1.0, side + 0.10 * (grain - 0.4)));
          // Where it bites hardest the ink pools into a tread: short nicks, like a stamp.
          a *= 1.0 - 0.55 * step(0.86, fract(vI.y * 1.35 + side * 0.22)) * smoothstep(0.55, 0.9, load) * (1.0 - shoulder);
          if (vI.w > 0.5) a *= 0.55 + 0.45 * step(0.5, fract(vI.y * 1.6 + side * 0.25));
          gl_FragColor = vec4(mix(vec3(1.0), vI.w > 0.5 ? uRut : uRub, a * (vI.w > 0.5 ? 0.62 : 0.92)), 1.0);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending,
      blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
  }

  clear(): void { this.head = this.count = 0; this.wrapped = false; this.from = -1; this.geo.setDrawRange(0, 0); for (const t of this.tracks) t.on = false; }
  lift(i: number): void { this.tracks[i].on = false; }

  /** Call every frame for a wheel. load 0 lifts it off the paper. */
  lay(i: number, x: number, z: number, width: number, load: number, kind: number, step = 0.32): void {
    const t = this.tracks[i];
    if (load <= 0.02) { if (t.on && t.k > 0.05) this.seg(t, x, z, width, 0, kind); t.on = false; return; }
    const dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz);
    if (!t.on || d > 6) { t.on = true; t.x = x; t.z = z; t.w = 0; t.k = 0; return; }
    if (d < step) return;
    this.seg(t, x, z, width, Math.min(1, t.k + (Math.min(1, load) - t.k) * 0.6), kind);
  }

  private seg(t: Track, x: number, z: number, width: number, load: number, kind: number): void {
    const dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz);
    if (d < 0.02) return;
    const w = width * (0.55 + 0.45 * load), nx = (-dz / d) * w, nz = (dx / d) * w;
    if (t.w === 0) { t.lx = t.x + nx * 0.3; t.lz = t.z + nz * 0.3; t.rx = t.x - nx * 0.3; t.rz = t.z - nz * 0.3; }
    const i = this.head, p = this.pos, q = this.inf; let a = i * 12, b = i * 16;
    const lx = x + nx, lz = z + nz, rx = x - nx, rz = z - nz, len = t.len + d;
    p[a] = t.lx; p[a + 1] = 0.03; p[a + 2] = t.lz; p[a + 3] = t.rx; p[a + 4] = 0.03; p[a + 5] = t.rz;
    p[a + 6] = lx; p[a + 7] = 0.03; p[a + 8] = lz; p[a + 9] = rx; p[a + 10] = 0.03; p[a + 11] = rz;
    for (let k = 0; k < 4; k++, b += 4) { q[b] = k % 2 ? 1 : -1; q[b + 1] = k < 2 ? t.len : len; q[b + 2] = k < 2 ? t.k : load; q[b + 3] = kind; }
    t.x = x; t.z = z; t.lx = lx; t.lz = lz; t.rx = rx; t.rz = rz; t.w = w; t.len = len; t.k = load;
    if (this.from < 0) this.from = i;
    this.count++; this.head = i + 1;
    if (this.head >= MAX) { this.head = 0; this.wrapped = true; }
  }

  /** Only the new quads go up, in two pieces when the ring has just come round. three clears the ranges once they are sent. */
  private send(a: THREE.BufferAttribute, k: number): void {
    const n = Math.min(this.count, MAX - this.from), rest = Math.min(this.count - n, MAX);
    a.addUpdateRange(this.from * k, n * k); if (rest) a.addUpdateRange(0, rest * k); a.needsUpdate = true;
  }

  flush(): void {
    this.mesh.visible = this.wrapped || this.head > 0;
    if (!this.count) return;
    this.send(this.aPos, 12); this.send(this.aInf, 16);
    this.geo.setDrawRange(0, (this.wrapped ? MAX : this.head) * 6);
    this.from = -1; this.count = 0;
  }
}
export const SKID_AT = CFG.scooter.skidAt;
