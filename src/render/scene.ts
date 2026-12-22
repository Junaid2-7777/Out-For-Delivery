import * as THREE from 'three';
import { EffectComposer, EffectPass, RenderPass, SMAAEffect } from 'postprocessing';
import { COLOURS } from '../game/config';
import { makeRig, type RigKind } from './models';
import { hideNotice, showNotice } from './notice';
import { impact } from './impact';
import { afterDraw } from './photo';
import { PRINT, PrintEffect, SUN_DIR } from './print';
import { Governor, PHONE, STEPS, isPhone, type Step, type Tier } from './tiers';
import { fit } from './camera';
import { CFG } from '../game/config';

const SUN_X = new THREE.Vector3(0, 1, 0).cross(SUN_DIR).normalize(), SUN_Y = SUN_DIR.clone().cross(SUN_X);
/** Metres: tallest roof a shadow can land on, farthest ground worth shading, softness of a shadow edge. */
const ROOF = 14, REACH = 110, BLUR = 0.36;
/** Headings the shadow box is measured at, so that turning the picture never changes its size. */
const ROUND = Array.from({ length: 16 }, (_, i) => [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)] as const);

/** The shadow ink at each heat. The city starts violet and ends feverish; lit inks never move, so the route stays readable. */
const HEAT_INK = [[0.47, 0.36, 0.72], [0.47, 0.36, 0.72], [0.52, 0.33, 0.66], [0.6, 0.29, 0.6], [0.66, 0.26, 0.48], [0.74, 0.21, 0.38]].map((c) => new THREE.Color(...(c as [number, number, number])));
/** Seconds: the wave crossing the view, the wipe opening, and a punch snapping in, holding and letting go. */
const WAVE = 0.6, WIPE = 0.26, PUNCH = [0.04, 0.16, 0.28] as const;

export type { Tier };

/** Renderer, sun, shadow box and the print pass. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly sun = new THREE.DirectionalLight(0xffffff, Math.PI);
  readonly print = new PrintEffect(impact.u);
  /** for the harness */
  readonly impact = impact;
  readonly composer: EffectComposer;
  tier: Tier = 'high';
  private box = 0; private seen = new Float64Array(24); private v = new THREE.Vector3(); private home = new THREE.Vector3();
  private phone = isPhone(); private steps: readonly Step[] = this.phone ? PHONE : STEPS;
  private auto = new Governor(this.phone ? 1 : 0); private step = -1; private smaa: EffectPass;
  /** the GPU went away; main pauses the run on it */
  onLost: () => void = () => {};
  /** eased effect levels. flash is spent: impact frames took its place */
  mis = 0; flash = 0; speed = 0; fade = 0;
  /** multiplied over the shadow ink; see District */
  readonly tint = new THREE.Color(1, 1, 1);
  /** share of the rain strokes to draw */
  rain = 1;
  private inkA = HEAT_INK[1].clone(); private inkB = HEAT_INK[1].clone(); private heat = 1; private waveT = 9; private feverAt = 0;
  private punchT = 9; private punchCd = 0; private wipeT = 9; private calm = false;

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
    // Only the city needs the range above white. What the print pass hands to the smoothing is what the screen shows, in half the memory traffic.
    if (half) { const out = this.composer.outputBuffer.texture; out.type = THREE.UnsignedByteType; out.colorSpace = THREE.SRGBColorSpace; }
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
    PRINT.uBlowBy.value.z = impact.u.uBlow.value = 1; // the first big hit must not be the first time its branch runs
    this.composer.render(0);
    const gl = this.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); // wait for the driver
    PRINT.uBlowBy.value.z = impact.u.uBlow.value = 0;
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
  watch(frame: number, auto: boolean): void {
    if (!auto) return;
    const next = this.auto.frame(frame);
    if (next > 0 && !this.spare) this.spare = this.buildSpare();
    if (this.steps[next].smooth || this.spare?.isReady()) this.use(next);
  }

  /** The last step prints straight to the screen, which is another program. The driver builds it in the background, or that step would freeze the game for half a second. */
  private spare: { isReady(): boolean } | null = null;
  private buildSpare(): { isReady(): boolean } {
    const r = this.renderer, pass = this.composer.passes[1] as unknown as { scene: THREE.Scene; camera: THREE.Camera; fullscreenMaterial: THREE.Material };
    const to = r.getRenderTarget(); r.setRenderTarget(null); r.compile(pass.scene, pass.camera); r.setRenderTarget(to);
    return (r.properties.get(pass.fullscreenMaterial) as { currentProgram?: { isReady(): boolean } }).currentProgram ?? { isReady: () => true };
  }

  resize(): void {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.composer.setSize(w, h);
    // A dot never prints smaller than six real pixels: below that a halftone turns to shimmer.
    const pr = this.renderer.getPixelRatio(), metre = (h * pr) / (2 * CFG.camera.distance * fit(w / h) * Math.tan((CFG.camera.fov * Math.PI) / 360));
    PRINT.uDot.value = Math.min(0.62, Math.max(0.34, 6 / metre));
    this.print.set('uLine', Math.max(0.8, this.renderer.getPixelRatio() * 0.85));
  }

  /** Wraps the shadow box around what the camera can see, in steps, and locks it to its own texels so edges never crawl. */
  private aimSun(focus: THREE.Vector3): void {
    const cam = this.camera, v = this.v, s = this.sun.shadow; cam.updateMatrixWorld();
    // After the introduction the ride opens with the camera low and climbing. Once it is tilted as in a ride, size the box for riding height at speed at once, or the shadow edges step all the way up.
    const y = cam.position.y, ride = (CFG.camera.distance + CFG.camera.speedZoom) * fit(cam.aspect) * Math.sin(CFG.camera.pitch);
    const high = cam.getWorldDirection(v).y < -0.82 ? Math.max(y, ride) : y, reach = Math.max(REACH, high * 1.6); // a portrait camera stands farther back
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, 0.5).unproject(cam).sub(cam.position);
      const top = i & 4 ? ROOF : 0, far = reach / v.length(), to = (from: number) => (v.y < -0.001 ? Math.min(far, (top - from) / v.y) : far), k = to(y), full = to(high);
      for (let j = 0; j < 3; j++) this.seen[i * 3 + j] = v.getComponent(j) * full;
      v.multiplyScalar(k).add(cam.position);
      const a = v.dot(SUN_X), b = v.dot(SUN_Y);
      x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b);
    }
    // The view's footprint measures differently at each heading. Size the box for the widest, or every corner taken would redraw the shadow edges.
    let wide = Math.max(x1 - x0, y1 - y0); const seen = this.seen;
    for (const [c, n] of ROUND) {
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      for (let i = 0; i < 24; i += 3) {
        const x = seen[i] * c + seen[i + 2] * n, z = seen[i + 2] * c - seen[i] * n, a = x * SUN_X.x + z * SUN_X.z, b = x * SUN_Y.x + seen[i + 1] * SUN_Y.y + z * SUN_Y.z;
        a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b);
      }
      wide = Math.max(wide, a1 - a0, b1 - b0);
    }
    const need = wide + 2 * BLUR;
    if (need > this.box || (need < this.box * 0.72 && !impact.on)) { // slack enough for the speed zoom to come and go
      this.box = Math.ceil(need / 8) * 8;
      const h = this.box / 2, c = s.camera; c.left = c.bottom = -h; c.right = c.top = h; c.updateProjectionMatrix();
      s.radius = (BLUR * s.mapSize.x) / this.box;
    }
    const texel = this.box / s.mapSize.x, cx = Math.round((x0 + x1) / 2 / texel) * texel, cy = Math.round((y0 + y1) / 2 / texel) * texel;
    // Depth only has to stay in range, so it moves in whole metres and never in step with the camera.
    this.sun.target.position.copy(SUN_X).multiplyScalar(cx).addScaledVector(SUN_Y, cy).addScaledVector(SUN_DIR, Math.round(focus.dot(SUN_DIR)));
    this.sun.position.copy(this.sun.target.position).addScaledVector(SUN_DIR, 110);
  }

  /** Plays the opening half of the print wipe over whatever is on stage. The swap has already happened, so nothing waits for it. */
  wipe(calm = false): void { this.wipeT = 0; this.calm = calm; }

  /** The press comes down around a point in the world. One every three seconds at most, so it stays an event. Returns whether it did. */
  punch(x: number, z: number, ink: number, force = false): boolean {
    if (this.punchCd > 0 && !force) return false;
    if (impact.on) return false;
    const v = this.v.set(x, 0.8, z).project(this.camera);
    if (Math.abs(v.x) > 0.95 || Math.abs(v.y) > 0.95) return false;
    this.print.punchAt(v.x / 2 + 0.5, v.y / 2 + 0.5, ink); this.punchT = 0; this.punchCd = 3;
    return true;
  }

  /** A new heat level: going up, its ink rolls out from the rider; otherwise the sheet just eases to it. */
  heatInk(level: number, x = 0, z = 0, roll = false): void {
    this.inkA.copy(this.waveT < WAVE ? this.inkB : this.inkA); this.heat = Math.min(5, Math.max(0, level)); this.inkB.copy(HEAT_INK[this.heat]);
    PRINT.uWave.value.set(x, z, 0); this.waveT = roll ? 0 : 9;
  }
  /** Straight to a level, for the start of a run. */
  setHeat(level: number): void { this.heatInk(level); this.inkA.copy(this.inkB); this.feverAt = 0; this.punchT = 9; this.punchCd = 0; }

  private ink(dt: number, time: number): void {
    if (this.waveT < WAVE) {
      this.waveT += dt; const u = Math.min(1, this.waveT / WAVE);
      PRINT.uWave.value.z = 2 + 78 * u * u * (2 - u);
      if (u >= 1) { this.inkA.copy(this.inkB); PRINT.uWave.value.z = 0; }
    } else { PRINT.uWave.value.z = 0; this.inkA.lerp(this.inkB, Math.min(1, dt * 3)); }
    PRINT.uShade.value.copy(this.inkA).multiply(this.tint); PRINT.uShadeB.value.copy(this.inkB).multiply(this.tint);
    this.feverAt += ((this.heat >= 5 ? 1 : this.heat >= 4 ? 0.45 : 0) - this.feverAt) * Math.min(1, dt * 2.5);
    const beat = this.calm ? 0.8 : 0.78 + 0.22 * Math.pow(Math.max(0, Math.sin(time * 5.2)), 3); // a pulse, not a flicker
    this.print.set('uFever', this.feverAt * beat);
    this.punchT += dt; this.punchCd -= dt;
    const [a, b, c] = PUNCH, t = this.punchT;
    this.print.set('uPunch', t < b ? 1 : Math.max(0, 1 - (t - b) / c)); this.print.set('uPunchR', 0.2 * (t < a ? 1.5 - 0.5 * (t / a) : 1 + (t - a) * 0.5));
    this.wipeT += dt; const w = Math.min(1, this.wipeT / (this.calm ? 0.1 : WIPE));
    this.print.set('uFade', this.calm ? 0 : Math.max(this.fade, w < 1 ? Math.pow(1 - w, 1.6) : 0)); this.print.set('uVeil', this.calm && w < 1 ? 1 - w : 0);
  }

  render(focus: THREE.Vector3, player: THREE.Vector3, dt: number, time: number): void {
    const cam = this.camera, home = this.home.copy(cam.position); cam.updateMatrixWorld();
    // The poster takes the place of the punch and of the slip, and hands the slip back as it lifts: the plates settle into register.
    if (impact.step(dt, cam)) { this.mis = 13; this.print.dir(impact.u.uBlowSlip.value.x, impact.u.uBlowSlip.value.y); }
    // Closer along the line to the contact: it stays put on the screen and everything else rushes out from it.
    if (impact.on) { cam.position.sub(impact.at).multiplyScalar(impact.near).add(impact.at); this.punchT = 9; this.punchCd = 3; if (impact.holding) this.mis = 0; }
    impact.u.uBlow.value = impact.cover; PRINT.uBlowBy.value.set(impact.at.x, impact.at.z, impact.on ? 4.5 : 0);
    this.aimSun(focus);
    this.mis *= Math.exp(-7 * dt);
    PRINT.uTime.value = time; PRINT.uPlayer.value.copy(player); PRINT.uCamPos.value.copy(this.camera.position);
    this.print.set('uMis', this.mis);
    this.ink(dt, time); this.print.set('uRain', PRINT.uWet.value * this.rain);
    this.print.set('uSpeed', this.speed); this.print.set('uSeed', time);
    this.renderer.info.reset();
    this.composer.render(dt);
    if (impact.on) { cam.position.copy(home); cam.updateMatrixWorld(); } else afterDraw(this.renderer, cam, player); // no evidence photo of a poster
  }
}
