/** The rider on the poster: the real model in the paint you wear, inked by hand once and kept as one picture. */
import * as THREE from 'three';
import { REST_POSE, makeRig } from '../render/models';

const INK = [42, 32, 80];
const SRGB = Uint8ClampedArray.from({ length: 256 }, (_, i) => { const c = i / 255; return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055); });
let set: { scene: THREE.Scene; cam: THREE.PerspectiveCamera } | null = null;

function table(): NonNullable<typeof set> {
  if (set) return set;
  const scene = new THREE.Scene(), tilt = new THREE.Group(), rig = makeRig('player'), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
  rig.update(REST_POSE, 0); tilt.add(rig.root); scene.add(tilt); rig.root.rotation.y = -0.7; tilt.rotation.z = 0.26;
  rig.root.traverse((o) => { o.frustumCulled = false; });
  cam.position.set(0, 1.2, 8.2); cam.lookAt(0, 0.95, 0);
  return (set = { scene, cam });
}

/** Two small off-screen draws, then flat ink, halftone shade and key-lines at the size it is shown. */
export function heroPlate(r: THREE.WebGLRenderer, size: number): HTMLCanvasElement {
  const S = Math.round(Math.min(1400, Math.max(640, size))), E = Math.max(2, Math.round(S / 300)), F = Math.max(1, Math.round(S / 600));
  const { scene, cam } = table(), rt = new THREE.WebGLRenderTarget(S, S), flat = new THREE.MeshBasicMaterial({ vertexColors: true }), norm = new THREE.MeshNormalMaterial();
  const a = new Uint8Array(S * S * 4), n = new Uint8Array(S * S * 4), col = new THREE.Color(), alpha = r.getClearAlpha(), was = r.getRenderTarget(), shadows = r.shadowMap.autoUpdate;
  r.getClearColor(col); r.shadowMap.autoUpdate = false;
  try {
    r.setClearColor(0, 0); r.setRenderTarget(rt);
    scene.overrideMaterial = flat; r.clear(); r.render(scene, cam); r.readRenderTargetPixels(rt, 0, 0, S, S, a);
    scene.overrideMaterial = norm; r.clear(); r.render(scene, cam); r.readRenderTargetPixels(rt, 0, 0, S, S, n);
  } finally { r.setRenderTarget(was); r.setClearColor(col, alpha); r.shadowMap.autoUpdate = shadows; rt.dispose(); flat.dispose(); norm.dispose(); }
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = S;
  const im = g.createImageData(S, S), d = im.data, cell = (S * 11) / 1200;
  for (let y = E; y < S - E; y++) for (let x = E; x < S - E; x++) {
    const p = ((S - 1 - y) * S + x) * 4, on = a[p + 3] > 100, row = S * 4; let edge = 0;
    for (const o of [p + E * 4, p - E * row, p - E * 4, p + E * row]) if ((a[o + 3] > 100) !== on) { edge = 9; break; }
    if (!on && !edge) continue;
    if (!edge) for (const o of [p + F * 4, p - F * row, p - F * 4, p + F * row]) edge = Math.max(edge, (Math.abs(n[p] - n[o]) + Math.abs(n[p + 1] - n[o + 1]) + Math.abs(n[p + 2] - n[o + 2])) / 120);
    let dark = edge > 1;
    if (!dark) {
      const lit = (n[p] - 128) * -0.55 + (n[p + 1] - 128) * 0.75 + (n[p + 2] - 128) * 0.3;
      if (lit < 36) { const u = ((x + y) * 0.7071) / cell, v = ((x - y) * 0.7071) / cell; dark = ((Math.cos(u * 6.283) + Math.cos(v * 6.283)) * 0.25 + 0.5) * 80 > lit + 44; }
    }
    const q = (y * S + x) * 4;
    d[q] = dark ? INK[0] : SRGB[a[p]]; d[q + 1] = dark ? INK[1] : SRGB[a[p + 1]]; d[q + 2] = dark ? INK[2] : SRGB[a[p + 2]]; d[q + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return c;
}
