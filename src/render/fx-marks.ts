/**
 * One instanced quad mesh that can draw any printed mark. Shapes are drawn as
 * maths in the fragment shader, so they stay crisp at every zoom and hundreds
 * of different marks cost a single draw call.
 */
import * as THREE from 'three';
import { PRINT } from './print';

const STRIDE = 16;
export const FLAT = 0, FACE = 1;

const VERT = /* glsl */ `
  attribute vec4 iPos, iSize, iInk, iRim;
  uniform float uLift;
  varying vec2 vP, vSize; varying vec3 vInk, vRim, vW; varying float vShape, vT, vSeed;
  float hole(int id, float size, float t) { HOLE }
  void main() {
    // An eight-sided band: a round mark loses its empty corners and a ring its empty middle, a square one gets its corners back.
    float h = hole(int(iInk.w + 0.5), iSize.x, iRim.w);
    vec2 at = h < 0.0 ? sign(position.xy) : position.xy;
    if (position.z > 0.5) at *= max(h, 0.0) * 0.89;
    vP = at; vSize = iSize.xy; vInk = iInk.rgb; vShape = iInk.w; vRim = iRim.rgb; vT = iRim.w; vSeed = iSize.w;
    float s = sin(iPos.w), c = cos(iPos.w); vec2 q = at * iSize.xy; vec4 mv; float lift = uLift;
    vW = iPos.xyz;
    if (iSize.z < 0.5) {
      vW += vec3(-c, 0.0, s) * q.x + vec3(s, 0.0, c) * q.y;
      mv = viewMatrix * vec4(vW, 1.0);
    } else {
      mv = viewMatrix * vec4(iPos.xyz, 1.0);
      mv.xy += vec2(q.x * c - q.y * s, q.x * s + q.y * c);
      lift += max(iSize.x, iSize.y) * 0.75;
    }
    // Slide toward the eye along the view ray: same pixel, nearer depth, no z-fighting with road paint.
    mv.xyz *= 1.0 - lift / max(length(mv.xyz), 1.0);
    gl_Position = projectionMatrix * mv;
  }`;

const HEAD = /* glsl */ `
  uniform float uTime; varying vec2 vP, vSize; varying vec3 vInk, vRim, vW; varying float vShape, vT, vSeed;
  const vec3 INK = vec3(INK_RGB); const vec3 PAPER = vec3(PAPER_RGB); const vec3 PINK = vec3(PINK_RGB);
  float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  // Coverage of "d < 0" with a one pixel edge.
  float cov(float d) { float w = max(fwidth(d), 1e-4); return clamp(0.5 - d / w, 0.0, 1.0); }
  float dots(vec2 w, float pitch) { vec2 q = fract(mat2(0.866, -0.5, 0.5, 0.866) * w / pitch) - 0.5; return length(q) * 1.4142; }
  float tri(float x) { return abs(fract(x) - 0.5) * 2.0; }
`;
const rgb = (hex: number) => { const c = new THREE.Color(hex); return `${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)}`; };

export interface MarkOpts {
  /** GLSL body of `void draw(int id, vec2 p, out vec3 col, out float a)` */
  shapes: string;
  capacity: number;
  /** hard: opaque cut-outs that write depth, so the key-line pass outlines them. blend: ground ink. */
  look: 'hard' | 'blend';
  /** seen through buildings */
  over?: boolean;
  /** GLSL body of `float hole(int id, float size, float t)`: the empty radius in the middle of a round mark, 0 for a disc, -1 for a mark that needs its corners. Leave it out and every mark is a plain quad. */
  hole?: string;
  lift?: number;
}

export class Marks {
  readonly mesh: THREE.Mesh;
  private data: Float32Array; private buf: THREE.InstancedInterleavedBuffer; private geo = new THREE.InstancedBufferGeometry();
  private n = 0; private cap: number;

  constructor(o: MarkOpts) {
    this.cap = o.capacity;
    this.data = new Float32Array(o.capacity * STRIDE);
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE); this.buf.setUsage(THREE.DynamicDrawUsage);
    if (o.hole) {
      const rim = [1, -0.5, 1, 0.5, 0.5, 1, -0.5, 1, -1, 0.5, -1, -0.5, -0.5, -1, 0.5, -1], at: number[] = [], idx: number[] = [];
      for (let z = 0; z < 2; z++) for (let i = 0; i < 16; i += 2) at.push(rim[i], rim[i + 1], z);
      for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; idx.push(i, j, j + 8, i, j + 8, i + 8); }
      this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3)); this.geo.setIndex(idx);
    } else {
      this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
      this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    }
    ['iPos', 'iSize', 'iInk', 'iRim'].forEach((k, i) => this.geo.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    const hard = o.look === 'hard';
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: PRINT.uTime, uLift: { value: o.lift ?? 0.12 } },
      vertexShader: VERT.replace('HOLE', o.hole ?? 'return -1.0;'),
      fragmentShader: HEAD.replace('INK_RGB', rgb(0x2a2050)).replace('PAPER_RGB', rgb(0xfff1d8)).replace('PINK_RGB', rgb(0xff2e74)) + o.shapes + /* glsl */ `
        void main() { vec3 col = vInk; float a = 0.0; draw(int(vShape + 0.5), vP, col, a);
          ${hard ? 'if (a < 0.5) discard; a = 1.0;' : 'if (a < 0.01) discard;'}
          gl_FragColor = vec4(col, a);
          #include <colorspace_fragment>
        }`,
      side: THREE.DoubleSide, transparent: !hard, depthWrite: hard, depthTest: true,
      depthFunc: o.over ? THREE.AlwaysDepth : THREE.LessEqualDepth,
    });
    this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.frustumCulled = false;
    this.geo.instanceCount = 0;
  }

  begin(): void { this.n = 0; }

  add(shape: number, mode: number, x: number, y: number, z: number, rot: number, sx: number, sy: number, seed: number, ink: THREE.Color, rim: THREE.Color, t: number): void {
    this.raw(shape, mode, x, y, z, rot, sx, sy, seed, ink.r, ink.g, ink.b, rim.r, rim.g, rim.b, t);
  }

  raw(shape: number, mode: number, x: number, y: number, z: number, rot: number, sx: number, sy: number, seed: number,
    a: number, b: number, c: number, d: number, e: number, f: number, t: number): void {
    if (this.n >= this.cap) return;
    const D = this.data; let i = this.n++ * STRIDE;
    D[i++] = x; D[i++] = y; D[i++] = z; D[i++] = rot; D[i++] = sx; D[i++] = sy; D[i++] = mode; D[i++] = seed;
    D[i++] = a; D[i++] = b; D[i++] = c; D[i++] = shape; D[i++] = d; D[i++] = e; D[i++] = f; D[i] = t;
  }

  end(): void {
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * STRIDE); this.buf.needsUpdate = true;
  }
}

/** Plain data for one kind of moving mark; Particles copies it, so specs can be shared constants. */
export interface Spec {
  shape: number; mode: number; life: number; size: number; aspect?: number;
  ink: THREE.Color; rim: THREE.Color;
  gravity?: number; drag?: number; spin?: number;
  /** pop: swell then shrink. hold: thump in, stay. grow: expand steadily. fall: tumble like paper. */
  curve: 'pop' | 'hold' | 'grow' | 'fall';
  /** point along the velocity */
  aim?: boolean;
}

/** A fixed ring of moving marks. Oldest are overwritten; nothing is allocated after construction. */
export class Particles {
  private f: Float32Array; private spec: (Spec | null)[]; private head = 0; private live = 0;
  private static F = 12;
  constructor(private cap: number, private marks: Marks) { this.f = new Float32Array(cap * Particles.F); this.spec = new Array(cap).fill(null); }

  clear(): void { this.spec.fill(null); this.live = 0; }

  emit(s: Spec, x: number, y: number, z: number, vx: number, vy: number, vz: number, scale = 1, rot = Math.random() * 6.283, life = 1): void {
    const i = this.head; this.head = (this.head + 1) % this.cap;
    const f = this.f, o = i * Particles.F;
    if (!this.spec[i]) this.live++;
    this.spec[i] = s;
    f[o] = x; f[o + 1] = y; f[o + 2] = z; f[o + 3] = vx; f[o + 4] = vy; f[o + 5] = vz;
    f[o + 6] = s.aim ? Math.atan2(vx, vz) : rot; f[o + 7] = 0; f[o + 8] = s.life * life * (s.curve === 'hold' ? 1 : 0.8 + Math.random() * 0.4);
    f[o + 9] = s.size * scale; f[o + 10] = Math.random(); f[o + 11] = (Math.random() * 2 - 1) * (s.spin ?? 0);
  }

  update(dt: number): void {
    const f = this.f, m = this.marks;
    // Oldest first, and only until every live one has been met.
    for (let k = 0, i = this.head, left = this.live; left > 0 && k < this.cap; k++, i++) {
      if (i === this.cap) i = 0;
      const s = this.spec[i]; if (!s) continue;
      left--;
      const o = i * Particles.F, age = (f[o + 7] += dt), t = age / f[o + 8];
      if (t >= 1) { this.spec[i] = null; this.live--; continue; }
      const dr = s.drag ? Math.exp(-s.drag * dt) : 1;
      f[o + 3] *= dr; f[o + 5] *= dr; f[o + 4] = (f[o + 4] - (s.gravity ?? 0) * dt) * (s.curve === 'fall' ? dr : 1);
      f[o] += f[o + 3] * dt; f[o + 1] += f[o + 4] * dt; f[o + 2] += f[o + 5] * dt;
      if (f[o + 1] < 0.06 && s.gravity) { f[o + 1] = 0.06; f[o + 4] *= -0.35; f[o + 3] *= 0.6; f[o + 5] *= 0.6; if (s.curve === 'fall') f[o + 11] *= 0.7; }
      f[o + 6] += f[o + 11] * dt;
      let g = f[o + 9], tilt = 1;
      if (s.curve === 'pop') g *= t < 0.16 ? 0.35 + 0.75 * Math.sin((t / 0.16) * 1.5708) : 1.1 - 0.45 * ((t - 0.16) / 0.84);
      else if (s.curve === 'grow') g *= 1 - Math.pow(1 - t, 3);
      else if (s.curve === 'hold') { const q = Math.min(1, age / 0.09); g *= 1 + 0.35 * (1 - q) * (1 - q) ; }
      else { tilt = 0.25 + 0.75 * Math.abs(Math.cos(age * (5 + f[o + 10] * 5))); if (t > 0.85) g *= (1 - t) / 0.15; }
      m.add(s.shape, s.mode, f[o], f[o + 1], f[o + 2], f[o + 6], g, g * (s.aspect ?? 1) * tilt, f[o + 10], s.ink, s.rim, t);
    }
  }
}
