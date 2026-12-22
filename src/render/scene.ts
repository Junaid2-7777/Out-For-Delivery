import * as THREE from 'three';
import { EffectComposer, EffectPass, RenderPass, SMAAEffect } from 'postprocessing';
import { COLOURS } from '../game/config';
import { PRINT, PrintEffect, SUN_DIR } from './print';

export type Tier = 'low' | 'medium' | 'high';

/** Renderer, sun, shadow box and the print pass. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly sun = new THREE.DirectionalLight(0xffffff, Math.PI);
  readonly print = new PrintEffect();
  readonly composer: EffectComposer;
  tier: Tier = 'high';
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
    Object.assign(s.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 10, far: 220 });
    s.bias = -0.0006; s.normalBias = 0.06; s.radius = 10;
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
    if (this.sun.shadow.mapSize.x !== size) { this.sun.shadow.mapSize.set(size, size); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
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

  render(focus: THREE.Vector3, player: THREE.Vector3, dt: number, time: number): void {
    // Snap the shadow box to its own texels so shadow edges do not shimmer.
    const texel = 124 / this.sun.shadow.mapSize.x;
    const fx = Math.round(focus.x / texel) * texel, fz = Math.round(focus.z / texel) * texel;
    this.sun.target.position.set(fx, 0, fz);
    this.sun.position.set(fx, 0, fz).addScaledVector(SUN_DIR, 110);
    this.mis *= Math.exp(-7 * dt); this.flash = Math.max(0, this.flash - dt * 9);
    PRINT.uTime.value = time; PRINT.uPlayer.value.copy(player); PRINT.uCamPos.value.copy(this.camera.position);
    this.print.set('uMis', this.mis); this.print.set('uFlash', this.flash > 0 ? 1 : 0);
    this.print.set('uSpeed', this.speed); this.print.set('uFade', this.fade); this.print.set('uSeed', time);
    this.renderer.info.reset();
    this.composer.render(dt);
  }
}
