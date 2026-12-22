import * as THREE from 'three';
import { EffectComposer, EffectPass, RenderPass, SMAAEffect } from 'postprocessing';
import { COLOURS } from '../game/config';
import { PRINT, PrintEffect, SUN_DIR } from './print';

const SUN_X = new THREE.Vector3(0, 1, 0).cross(SUN_DIR).normalize(), SUN_Y = SUN_DIR.clone().cross(SUN_X);
/** Metres: tallest roof a shadow can land on, farthest ground worth shading, softness of a shadow edge. */
const ROOF = 14, REACH = 110, BLUR = 0.6;

export type Tier = 'low' | 'medium' | 'high';

/** Renderer, sun, shadow box and the print pass. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly sun = new THREE.DirectionalLight(0xffffff, Math.PI);
  readonly print = new PrintEffect();
  readonly composer: EffectComposer;
  tier: Tier = 'high';
  private box = 0; private v = new THREE.Vector3();
  private slow = 0; private changes = 0;
  /** eased effect levels */
  mis = 0; flash = 0; speed = 0; fade = 0;

  constructor(canvas: HTMLCanvasElement, private camera: THREE.PerspectiveCamera) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, depth: false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.info.autoReset = false;
    this.scene.background = new THREE.Color(COLOURS.cream);
    this.sun.castShadow = true;
    const s = this.sun.shadow;
    s.mapSize.set(2048, 2048);
    Object.assign(s.camera, { near: 10, far: 220 });
    s.bias = -0.0006; s.normalBias = 0.06;
    this.scene.add(this.sun, this.sun.target);
    this.composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 0 });
    this.composer.addPass(new RenderPass(this.scene, camera));
    this.composer.addPass(new EffectPass(camera, this.print));
    this.composer.addPass(new EffectPass(camera, new SMAAEffect()));
    this.setTier('high');
  }

  setTier(t: Tier): void {
    this.tier = t;
    const cap = t === 'high' ? 1.5 : t === 'medium' ? 1 : 0.75;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, cap));
    const size = t === 'low' ? 1024 : 2048;
    if (this.sun.shadow.mapSize.x !== size) { this.sun.shadow.mapSize.set(size, size); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.box = 0; }
    this.resize();
  }

  /** Steps quality down when frames stay slow. Locks after two changes. */
  watch(frame: number, auto: boolean): void {
    if (!auto || this.changes >= 2 || frame > 0.2) return;
    this.slow = frame > 0.021 ? this.slow + frame : Math.max(0, this.slow - frame * 2);
    if (this.slow > 2) { this.slow = 0; this.changes++; if (this.tier !== 'low') this.setTier(this.tier === 'high' ? 'medium' : 'low'); }
  }

  resize(): void {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.composer.setSize(w, h);
    this.print.set('uLine', Math.max(0.8, this.renderer.getPixelRatio() * 0.85));
  }

  /** Wraps the shadow box around what the camera can see, in steps, and locks it to its own texels so edges never crawl. */
  private aimSun(focus: THREE.Vector3): void {
    const cam = this.camera, v = this.v, s = this.sun.shadow; cam.updateMatrixWorld();
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, 0.5).unproject(cam).sub(cam.position);
      const top = i & 4 ? ROOF : 0, k = v.y < -0.001 ? Math.min(REACH / v.length(), (top - cam.position.y) / v.y) : REACH / v.length();
      v.multiplyScalar(k).add(cam.position);
      const x = v.dot(SUN_X), y = v.dot(SUN_Y);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const need = Math.max(x1 - x0, y1 - y0) + 2 * BLUR;
    if (need > this.box || need < this.box - 14) {
      this.box = Math.ceil(need / 8) * 8;
      const h = this.box / 2, c = s.camera; c.left = c.bottom = -h; c.right = c.top = h; c.updateProjectionMatrix();
      s.radius = (BLUR * s.mapSize.x) / this.box;
    }
    const texel = this.box / s.mapSize.x, x = Math.round((x0 + x1) / 2 / texel) * texel, y = Math.round((y0 + y1) / 2 / texel) * texel;
    // Depth only has to stay in range, so it moves in whole metres and never in step with the camera.
    this.sun.target.position.copy(SUN_X).multiplyScalar(x).addScaledVector(SUN_Y, y).addScaledVector(SUN_DIR, Math.round(focus.dot(SUN_DIR)));
    this.sun.position.copy(this.sun.target.position).addScaledVector(SUN_DIR, 110);
  }

  render(focus: THREE.Vector3, player: THREE.Vector3, dt: number, time: number): void {
    this.aimSun(focus);
    this.mis *= Math.exp(-7 * dt); this.flash = Math.max(0, this.flash - dt * 9);
    PRINT.uTime.value = time; PRINT.uPlayer.value.copy(player); PRINT.uCamPos.value.copy(this.camera.position);
    this.print.set('uMis', this.mis); this.print.set('uFlash', this.flash > 0 ? 1 : 0);
    this.print.set('uSpeed', this.speed); this.print.set('uFade', this.fade); this.print.set('uSeed', time);
    this.renderer.info.reset();
    this.composer.render(dt);
  }
}
