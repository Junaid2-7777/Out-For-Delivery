import * as THREE from 'three';
import { COLOURS as C } from '../game/config';
import { EAST, HALF_H, HALF_W, SOUTH } from '../world/map';
import { PRINT, applyPrint } from './print';

const NOISE = /* glsl */ `
  float ch1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float cn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(ch1(i), ch1(i + vec2(1, 0)), f.x), mix(ch1(i + vec2(0, 1)), ch1(i + vec2(1, 1)), f.x), f.y); }`;
const glCol = (h: number) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };

/** Flat ink sea: hand-cut wave strokes, a lapping edge of foam and paper-coloured glitter. */
export function makeSea(still?: THREE.BufferGeometry): THREE.Mesh {
  // still: harbour basins and pools, where the edge is a wall drawn elsewhere, so no lapping and no foam
  const m = new THREE.MeshLambertMaterial({ color: C.sea });
  applyPrint(m, { dots: 'world' });
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r);
    s.fragmentShader = s.fragmentShader.replace('void main() {', `${NOISE}
      float shoreAt(float z) { return -134.2 + 0.8 * sin(z * 0.13) + 0.45 * sin(z * 0.41 + 1.3) + smoothstep(196.0, 203.0, z) * 19.0; }
      float cut(vec2 p, float gap, float len, float thick, float seed) { // one family of tapered strokes
        float row = floor(p.x / gap), a = ch1(vec2(row, seed));
        float q = p.y / len + a * 17.0, k = fract(q), on = step(0.42, ch1(vec2(floor(q), row + seed)));
        float w = thick * sin(min(1.0, k / 0.72) * 3.1416) * step(k, 0.72);
        float d = abs((fract(p.x / gap) - 0.5) * gap), aa = fwidth(p.x) + 0.01;
        return on * (1.0 - smoothstep(w - aa, w + aa, d)) * step(0.02, w);
      }
      void main() {`).replace('#include <color_fragment>', `
        vec2 sp = vPw.xz; float t = uTime;
        float edge = shoreAt(sp.y) + 0.75 * sin(t * 0.7 + sp.y * 0.05) + 0.3 * sin(sp.y * 1.1 + t * 0.4);
        float off = ${still ? '16.0; //' : ''} edge - sp.x; // metres out from the lapping edge
        float torn = -176.0 + 1.4 * sin(sp.y * 0.27) + 1.6 * cn(sp * 0.9);
        float far = (sp.y > 0.0 ? ${(SOUTH + 3.5).toFixed(1)} : ${(HALF_H + 3.5).toFixed(1)}) + 1.4 * sin(sp.x * 0.31) + 1.2 * cn(sp * 0.8 + 9.0);
        if (${still ? "" : "(sp.y > 199.6 && sp.x > (sp.y < 260.9 ? -120.9 : -119.9)) || "}off < 0.0 || sp.x < torn || abs(sp.y) > far) discard;
        vec3 sea = ${glCol(C.sea)}, lite = ${glCol(C.seaLight)}, paper = ${glCol(C.cream)};
        float bank = off + 1.3 * sin(sp.y * 0.19 + 1.0) + 0.6 * sin(sp.y * 0.53 - t * 0.25);
        vec3 col = mix(sea, mix(sea, lite, 0.62), 1.0 - step(4.2, bank));
        col = mix(col, mix(sea, lite, 0.28), step(4.2, bank) * (1.0 - step(9.5, bank)));
        vec2 w = vec2(sp.x + 0.5 * sin(sp.y * 0.32 + t * 0.5) - t * -0.35, sp.y);
        col = mix(col, lite, cut(w, 2.7, 7.5, 0.13, 3.0) * step(3.0, off));
        col = mix(col, ${glCol(0x178f94)}, cut(w + vec2(1.4, 3.0), 3.9, 11.0, 0.24, 8.0) * step(6.0, off));
        // glitter, brightest in a lane under the low sun
        vec2 gp = vec2(sp.y * 0.0 + sp.x / 1.7, sp.y / 0.62), gi = floor(gp), gf = fract(gp);
        float tw = ch1(gi + floor(t * 1.6 + ch1(gi) * 5.0) * 0.37), lane = 1.0 - smoothstep(0.0, 26.0, abs(mod(sp.y + 40.0, 110.0) - 55.0));
        col = mix(col, paper, step(0.965 - 0.09 * lane, tw) * step(abs(gf.y - 0.5), 0.17) * step(abs(gf.x - 0.5), 0.36) * step(5.0, off));
        // foam: one thick scalloped lip and a thinner one falling back
        float scallop = 0.55 + 0.32 * abs(sin(sp.y * 0.9 + sin(sp.y * 0.23) * 2.0));
        col = mix(col, paper, 1.0 - step(scallop, off));
        float back = 2.1 + 0.8 * sin(t * 0.7 + 2.2 + sp.y * 0.05) + 0.35 * sin(sp.y * 0.7 + t * 0.3);
        col = mix(col, paper, step(abs(off - back), 0.13 + 0.1 * sin(sp.y * 1.7)) * step(0.3, cn(vec2(sp.y * 0.35, floor(t * 0.2)))));
        diffuseColor.rgb = col;`);
  };
  const lit = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { lit.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
        if (uNight > 0.3) { // moonlight: a broken silver path that keeps pace with whoever is looking
          float mt = uTime, mz = vPw.z - uCamPos.z + 34.0, out1 = clamp((-134.0 - vPw.x) / 40.0, 0.0, 1.0);
          vec2 mp = vec2(vPw.x / 2.4, vPw.z / 0.62 + 0.5 * sin(vPw.x * 0.5 + mt * 0.7)), mi = floor(mp), mf;
          mp.x += ch1(vec2(mi.y, 4.0)) * 7.0 + 0.3 * mt * (ch1(vec2(mi.y, 9.0)) - 0.5); mi = floor(mp); mf = fract(mp);
          float path = exp(-mz * mz / (26.0 + 60.0 * out1)), tw = 0.5 + 0.5 * sin(mt * (1.5 + 2.5 * ch1(mi)) + ch1(mi + 3.0) * 6.28);
          float on = step(1.0 - (0.06 + 0.8 * path) * (0.45 + 0.55 * tw), ch1(mi + 7.0));
          float dash = step(abs(mf.y - 0.5), 0.34 * sin(mf.x * 3.1416)) * on;
          outgoingLight = mix(outgoingLight, mix(vec3(0.40, 0.62, 0.86), vec3(1.0, 0.93, 0.78), path), dash * 0.4 * smoothstep(0.35, 1.0, uNight) * step(vPw.x, -137.5));
        }
        #include <opaque_fragment>`); };
  m.customProgramCacheKey = () => (still ? 'city-still' : 'city-sea');
  const long = HALF_H + SOUTH + 14, mesh = new THREE.Mesh(still ?? new THREE.PlaneGeometry(64, long).rotateX(-Math.PI / 2).translate(-151, 0.024, (SOUTH - HALF_H) / 2), m);
  mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
  return mesh;
}

/** Cloud shadows: one faint flat tint sliding over roofs and roads alike, dotted only along its rim. */
export function makeClouds(): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: PRINT.uTime, uGrain: PRINT.uGrain }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec2 vP; uniform float uTime; uniform sampler2D uGrain;
      // It covers the whole sheet, so its noise is a lookup and not eight hashes a pixel.
      float cn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return textureLod(uGrain, (i + f + 256.5) / 512.0, 0.0).r; }
      void main() {
        if (vP.x < -153.0 || vP.x > ${EAST + 3}.0 || vP.y < -153.0 || vP.y > ${SOUTH + 3}.0) discard;
        vec2 q = vP - vec2(uTime * 2.1, uTime * 0.9);
        float n = cn(q / 46.0) * 0.72 + cn(q / 17.0 + 7.0) * 0.28;
        float k = smoothstep(0.64, 0.68, n); if (k <= 0.0) discard;
        vec2 g = fract(mat2(0.866, -0.5, 0.5, 0.866) * vP / 0.72) - 0.5; float d = length(g) * 1.4142, aa = fwidth(d) + 0.02;
        gl_FragColor = vec4(${glCol(0x4a3c86)}, smoothstep(d - aa, d + aa, k * 1.2) * 0.09);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(EAST + HALF_W + 20, SOUTH + HALF_H + 20).rotateX(-Math.PI / 2).translate((EAST - HALF_W) / 2, 11, (SOUTH - HALF_H) / 2), m);
  mesh.renderOrder = 4; mesh.matrixAutoUpdate = false; mesh.frustumCulled = false;
  return mesh;
}

/** The lighthouse lamp: two dotted blades of light that sweep the water, the sand and the beach road after dark. */
export class Beam {
  readonly mesh: THREE.Mesh;
  constructor(x: number, z: number) {
    const g = new THREE.PlaneGeometry(104, 17).rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uNight: PRINT.uNight }, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vP; varying vec2 vL; void main() { vL = position.xz; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec2 vP; varying vec2 vL; uniform float uNight;
        void main() {
          float r = abs(vL.x), k = (1.0 - smoothstep(0.05, 0.155, abs(vL.y) / max(r, 0.1))) * (1.0 - smoothstep(12.0, 51.0, r)) * smoothstep(3.0, 5.0, r);
          if (k <= 0.01) discard;
          vec2 g = fract(mat2(0.866, -0.5, 0.5, 0.866) * vP / 0.6) - 0.5; float d = length(g) * 1.4142, aa = fwidth(d) + 0.02;
          gl_FragColor = vec4(1.0, 0.80, 0.42, smoothstep(d - aa, d + aa, k * 0.95) * 0.5 * smoothstep(0.5, 1.0, uNight));
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.position.set(x, 0.2, z); this.mesh.renderOrder = 3; this.mesh.visible = false;
  }
  update(px: number): void { this.mesh.visible = PRINT.uNight.value > 0.5 && px < -60; this.mesh.rotation.y = PRINT.uTime.value * 0.55; }
}

const N = 9;
/** A loose skein of egrets that crosses the view now and then, shadows and all. */
export class Birds {
  readonly mesh: THREE.InstancedMesh;
  private t = 6; private x = 0; private z = 0; private h = 0; private clock = 0;
  private readonly d = new THREE.Object3D();
  private readonly off: number[] = [];
  constructor() {
    const g = new THREE.BufferGeometry(); // wings lie flat at y = 0 and rise with scale.y
    const p = [0, 0, 0.42, 0.95, 1, -0.1, 0, 0, -0.18, 0, 0, 0.42, 0, 0, -0.18, -0.95, 1, -0.1, 0.09, 0.02, 0.1, 0, 0.02, 0.8, -0.09, 0.02, 0.1, 0.12, 0.02, -0.5, 0, 0.02, 0.2, -0.12, 0.02, -0.5];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: C.offwhite, side: THREE.DoubleSide }), N);
    this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.mesh.visible = false;
    for (let i = 0; i < N; i++) { const r = Math.ceil(i / 2), s = i % 2 ? 1 : -1; this.off.push(s * r * 1.7 + Math.sin(i * 7.7) * 0.6, -r * 1.5 + Math.cos(i * 5.1) * 0.5); }
  }
  update(dt: number, px: number, pz: number): void {
    this.clock += dt; this.t -= dt;
    if (this.t < 0) { this.t = 70 + Math.random() * 40; this.h = -0.9 + Math.random() * 0.7 + (Math.random() < 0.5 ? Math.PI : 0); this.x = px - Math.sin(this.h) * 75 + (Math.random() < 0.5 ? -1 : 1) * (22 + Math.random() * 10); /* beside the lane, not over it */ this.z = pz - Math.cos(this.h) * 75; this.mesh.visible = true; }
    if (!this.mesh.visible) return;
    const s = Math.sin(this.h), c = Math.cos(this.h); this.x += s * 11.5 * dt; this.z += c * 11.5 * dt;
    if (Math.abs(this.x - px) > 120 || Math.abs(this.z - pz) > 120) { this.mesh.visible = false; return; }
    for (let i = 0; i < N; i++) {
      const a = this.off[i * 2], b = this.off[i * 2 + 1], d = this.d;
      d.position.set(this.x + a * c + b * s, 17 + Math.sin(this.clock * 0.8 + i) * 0.5, this.z - a * s + b * c);
      d.rotation.y = this.h; d.scale.set(1.15, Math.sin(this.clock * 8.5 + i * 1.3) * 0.62 + 0.15, 1.15); d.updateMatrix(); this.mesh.setMatrixAt(i, d.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
