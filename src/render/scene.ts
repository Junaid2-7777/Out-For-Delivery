import * as THREE from 'three';
import { EffectComposer, EffectPass, RenderPass, SMAAEffect } from 'postprocessing';
import { COLOURS } from '../game/config';
import { makeRig, type RigKind } from './models';
import { hideNotice, showNotice } from './notice';
import { PRINT, PrintEffect, SUN_DIR } from './print';
import { Governor, PHONE, STEPS, isPhone, type Step, type Tier } from './tiers';
import { fit } from './camera';
import { CFG } from '../game/config';

const SUN_X = new THREE.Vector3(0, 1, 0).cross(SUN_DIR).normalize(), SUN_Y = SUN_DIR.clone().cross(SUN_X);
/** Metres: tallest roof a shadow can land on, farthest ground worth shading, softness of a shadow edge. */
const ROOF = 14, REACH = 110, BLUR = 0.6;

export type { Tier };

/** Renderer, sun, shadow box and the print pass. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly sun = new THREE.DirectionalLight(0xffffff, Math.PI);
  readonly print = new PrintEffect();
  readonly composer: EffectComposer;
  tier: Tier = 'high';
  private box = 0; private v = new THREE.Vector3();
  private phone = isPhone(); private steps: readonly Step[] = this.phone ? PHONE : STEPS;
  private auto = new Governor(this.phone ? 1 : 0); private step = -1; private smaa: EffectPass;
  /** the GPU went away; main pauses the run on it */
  onLost: () => void = () => {};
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
    s.mapSize.set(this.steps[0].shadow, this.steps[0].shadow);
    Object.assign(s.camera, { near: 10, far: 220 });
    s.bias = -0.0006; s.normalBias = 0.06;
    this.scene.add(this.sun, this.sun.target);
    // Half floats need an extension some phones lack, and cost every phone twice the bandwidth; sRGB bytes hold these flat inks just as well.
    const ext = this.renderer.extensions, half = !this.phone && (ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float'));
    this.composer = new EffectComposer(this.renderer, { frameBufferType: half ? THREE.HalfFloatType : THREE.UnsignedByteType, multisampling: 0 });
    this.composer.addPass(new RenderPass(this.scene, camera));
    this.composer.addPass(new EffectPass(camera, this.print));
    this.composer.addPass((this.smaa = new EffectPass(camera, new SMAAEffect())));
    this.guard(canvas);
    this.use(this.auto.step);
  }

  /** three restores itself once the browser hands the context back; until then, say so instead of freezing. */
  private guard(canvas: HTMLCanvasElement): void {
    let late = 0;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault(); this.onLost();
      showNotice('The press jammed', 'Your graphics chip took a break. Loading fresh ink, your shift is on hold.');
      late = window.setTimeout(() => showNotice('The press jammed', 'Your graphics chip has not come back. A reload will fix it, and your best scores are safe.', 'Reload'), 6000);
    });
    canvas.addEventListener('webglcontextrestored', () => { clearTimeout(late); hideNotice(); this.sun.shadow.needsUpdate = true; this.use(this.step, true); });
  }

  /**
   * Draws one of everything behind the loader. Programs, shadow programs and vertex buffers are only truly built
   * at the first draw, so without this the first dog, the first wreck and the first bus each cost a visible stutter.
   */
  warm(tints: Partial<Record<RigKind, readonly number[]>>): void {
    const cast = new THREE.Group(), back: (() => void)[] = [];
    for (const k of ['cop', 'rival', 'uncle', 'dog', 'cow', 'train'] as const) cast.add(makeRig(k).root);
    for (const [k, list] of Object.entries(tints)) for (const c of list) cast.add(makeRig(k as RigKind, c).root);
    for (let i = 0; i < 5; i++) cast.add(makeRig('dog').root); // every coat
    this.scene.add(cast);
    this.scene.traverse((o) => {
      const m = o as THREE.InstancedMesh, { visible, frustumCulled } = o, count = m.count;
      o.visible = true; o.frustumCulled = false; if (m.isInstancedMesh && !count) m.count = 1;
      back.push(() => { o.visible = visible; o.frustumCulled = frustumCulled; if (m.isInstancedMesh) m.count = count; });
    });
    this.composer.render(0);
    const gl = this.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); // wait for the driver
    for (const f of back) f();
    this.scene.remove(cast);
  }

  setTier(t: Tier): void { this.tier = t; this.use(this.steps.findIndex((s) => s.name === t)); }

  private use(step: number, force = false): void {
    if (step === this.step && !force) return;
    this.step = step; const s = this.steps[step], shadow = this.sun.shadow;
    this.tier = s.name;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, s.cap) * s.scale);
    if (shadow.mapSize.x !== s.shadow) { shadow.mapSize.set(s.shadow, s.shadow); shadow.map?.dispose(); shadow.map = null; this.box = 0; }
    this.smaa.enabled = s.smooth; this.composer.passes[1].renderToScreen = !s.smooth;
    this.resize();
  }

  /** Automatic quality: see Governor. Call every frame with the real frame time. */
  watch(frame: number, auto: boolean): void { if (auto) this.use(this.auto.frame(frame)); }

  resize(): void {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.composer.setSize(w, h);
    // A dot never prints smaller than six real pixels: below that a halftone turns to shimmer.
    const pr = this.renderer.getPixelRatio(), metre = (h * pr) / (2 * CFG.camera.distance * fit(w / h) * Math.tan((CFG.camera.fov * Math.PI) / 360));
    PRINT.uDot.value = Math.min(0.62, Math.max(0.4, 6 / metre));
    this.print.set('uLine', Math.max(0.8, this.renderer.getPixelRatio() * 0.85));
  }

  /** Wraps the shadow box around what the camera can see, in steps, and locks it to its own texels so edges never crawl. */
  private aimSun(focus: THREE.Vector3): void {
    const cam = this.camera, v = this.v, s = this.sun.shadow; cam.updateMatrixWorld();
    const reach = Math.max(REACH, cam.position.y * 1.6); // a portrait camera stands farther back
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, 0.5).unproject(cam).sub(cam.position);
      const top = i & 4 ? ROOF : 0, k = v.y < -0.001 ? Math.min(reach / v.length(), (top - cam.position.y) / v.y) : reach / v.length();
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
