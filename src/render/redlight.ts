import * as THREE from 'three';
import type { GameCtx } from '../types';
import { CFG, COLOURS } from '../game/config';
import { clamp, damp, lerp, smoothstep } from '../game/math';
import { VIEW, turnTo } from '../game/view';
import { PANE } from './camera';
import { makeRig, REST_POSE, type Rig, type RigKind, type RigPose } from './models';
import { PRINT, inkMaterial } from './print';

/** Who else is stuck here: kind, then metres east and north of the rider in a wide window and in a tall one, and heading off straight ahead. */
const QUEUE: [RigKind, number, number, number, number, number][] = [
  ['cop', 3.7, 6.5, 2.3, 5.5, 0.06], ['rival', -1.2, 17, -1.9, 9, -0.04], ['dog', -4.9, 5.2, -1.95, 2.2, -1.75],
];
/** Where the camera stands from the rider, metres west, up and back, and where on the screen the street vanishes, as shares of its width and height. The truck fills the rest. */
const WIDE = { x: -1.15, y: 1.55, z: 7.9, fov: 44, vx: 0.62, vy: 0.63 }, TALL = { x: 0, y: 2.3, z: 16, fov: 48, vx: 0.5, vy: 0.79 };
/** Metres north of the rider to the printed skyline and to the sky behind it. The skyline stands just short of the first big junction. */
const SKYLINE = 96, SKY = 150;
/** Nothing past the painted sky is drawn, so the far half of the town stays in its box. */
const FAR = SKY + 16;
/** Seconds: the crane, and the short one for somebody who has seen it. */
const CRANE = 1.4, QUICK = 1.1;

const ease = (t: number): number => t * t * t * (t * (6 * t - 15) + 10);

/** Things of the ride's that the shot touches: the rider, the group the traffic hangs in, the town, and what to clear off the road. */
interface Props { rider: THREE.Object3D; traffic: THREE.Object3D; town: THREE.Object3D; clear: THREE.Object3D[] }

/** The street the menu's truck is stuck in: the rider's own starting line, seen from the road. Because it is the real start, the camera only has to climb. */
export class RedLight {
  readonly group = new THREE.Group();
  /** the ground the shot looks at; the city keeps the blocks round it on stage */
  readonly focus = new THREE.Vector3();
  active = false;
  private rigs: { rig: Rig; pose: RigPose; at: readonly number[]; x: number; z: number; h: number }[] = [];
  private far = 260; private x = 0; private z = 0; private t = 0; private back = 0; private out = -1; private rush = 1; private push = 1; private span = CRANE;
  private set: Props | null = null; private words: THREE.Material | null = null;
  /** how far the ride's own picture has turned since the light went green, counted on past half a circle */
  private way = 0;
  private pos = new THREE.Vector3(); private spin = new THREE.Quaternion(); private turn = new THREE.Quaternion(); 

  constructor(spawn: { x: number; z: number }, cam: THREE.PerspectiveCamera) {
    this.far = cam.far;
    this.x = spawn.x; this.z = spawn.z; this.focus.set(spawn.x, 0, spawn.z - 32);
    this.group.visible = false;
    this.backdrop();
  }

  /** What the shot borrows from the ride, so it can clear the road and let the traffic in gently. */
  dress(set: Props): void { this.set = set; if (this.active) this.tidy(true); }

  /** Paint on the road, passers-by and markers are for the view from above. */
  private tidy(on: boolean): void {
    const s = this.set; if (!s) return;
    for (const o of s.clear) o.visible = !on;
    this.paint(on ? 0 : 1);
  }

  private paint(k: number): void {
    const s = this.set!;
    if (!this.words) s.town.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshLambertMaterial | undefined; if (m && !Array.isArray(m) && m.transparent && (m.map?.image as HTMLCanvasElement | undefined)?.width === 2048) this.words = m; });
    if (this.words) { this.words.opacity = k; this.words.visible = k > 0; }
  }

  /** Back at the light, camera close in; it eases back at once, or again when settle is called. */
  enter(): void {
    if (!this.rigs.length) for (const [kind, ...at] of QUEUE) {
      const rig = makeRig(kind); this.group.add(rig.root);
      this.rigs.push({ rig, pose: { ...REST_POSE }, at, x: 0, z: 0, h: Math.PI + at[4] });
    }
    for (const r of this.rigs) { r.rig.root.rotation.y = r.h; Object.assign(r.pose, REST_POSE); r.rig.root.visible = true; }
    this.active = this.group.visible = true; this.out = -1; this.tidy(true); this.settle();
  }

  /** Plays the easing back again: call it when the loading close-up lets go. */
  settle(): void { this.back = 1; }

  /** Green. The camera climbs into the ride, which is already running underneath. */
  leave(quick: boolean): void { if (!this.active) return; this.out = 0; this.rush = this.push = 1; this.span = quick ? QUICK : CRANE; document.documentElement.classList.add('craning'); }
  /** A key during the crane: the rest of the climb gathers pace. */
  hurry(): void { if (this.leaving) this.push = 2.2; }
  /** Straight to the ride: reduced motion, or a run that was never on the menu. */
  cut(cam: THREE.PerspectiveCamera): void {
    if (!this.active) return;
    this.active = this.group.visible = false; PRINT.uCut.value = 1; this.tidy(false); this.grow(1); document.documentElement.classList.remove('craning');
    if (this.set) this.set.rider.scale.y = 1;
    cam.fov = CFG.camera.fov; cam.far = this.far; cam.clearViewOffset(); cam.updateProjectionMatrix();
  }
  private grow(k: number): void { if (this.set) for (const o of this.set.traffic.children) if (o !== this.set.rider) o.scale.setScalar(k); }
  /** true while the ride has begun and the camera is still climbing */
  get leaving(): boolean { return this.active && this.out >= 0; }

  /** Call after the ride's own camera has been placed: that is where the crane is going. */
  update(ctx: GameCtx, cam: THREE.PerspectiveCamera, dt: number): boolean {
    if (!this.active) return false;
    dt = Math.min(dt, 1 / 30); // a slow frame pauses the crane, it never makes it jump
    const calm = ctx.settings.reducedMotion;
    if (this.out >= 0) {
      this.rush += (this.push - this.rush) * damp(6, dt); this.out += (dt * this.rush) / this.span;
      if (this.out >= 1 || calm) { this.cut(cam); return false; }
    }
    this.t += dt; this.back = calm ? 0 : this.back - this.back * damp(2.6, dt);
    const tall = smoothstep(1.15, 0.65, cam.aspect), k = (a: number, b: number) => lerp(a, b, tall), sway = calm ? 0 : 1;
    const u = this.out < 0 ? 0 : ease(this.out), p = ctx.player, s = this.set;
    this.cast(dt, tall > 0.5);
    if (s) {
      s.rider.scale.y = 1 + Math.sin(this.t * 1.9) * 0.007 * sway * (1 - u);
      if (this.out < 0) this.tidy(true); else { if (u > 0.3) for (const o of s.clear) o.visible = true; this.paint(smoothstep(0.3, 0.8, u)); }
      if (this.out >= 0) this.grow(Math.max(0.001, smoothstep(0.02, 0.35, u)));
    }

    // The camera swings up round the rider: the same easing turns, lifts and backs it off, so he stays in the frame all the way.
    const ax = lerp(this.x, p.x, u), az = lerp(this.z, p.z, u);
    const x0 = k(WIDE.x, TALL.x) + Math.sin(this.t * 0.31) * 0.1 * sway, y0 = k(WIDE.y, TALL.y) + Math.sin(this.t * 0.43) * 0.04 * sway, z0 = k(WIDE.z, TALL.z) - this.back * 1.2;
    // It climbs in the ride's own turned picture and comes round to it on the way, so steering early never sends it over the top.
    this.way = this.out < 0 ? 0 : this.way + turnTo(this.way, VIEW.yaw);
    const dx = cam.position.x - ax, dz = cam.position.z - az, s1 = Math.sin(this.way), c1 = Math.cos(this.way), sn = Math.sin(this.way * u), cs = Math.cos(this.way * u);
    const x1 = dx * c1 - dz * s1, y1 = cam.position.y, z1 = dx * s1 + dz * c1;
    const tilt = lerp(Math.atan2(y0, z0), Math.atan2(y1, z1), u), far = Math.exp(lerp(Math.log(Math.hypot(y0, z0)), Math.log(Math.hypot(y1, z1)), u));
    const px = lerp(x0, x1, u), pz = Math.cos(tilt) * far; this.pos.set(ax + px * cs + pz * sn, Math.sin(tilt) * far, az - px * sn + pz * cs);
    this.turn.identity().slerp(cam.quaternion.premultiply(this.spin.setFromAxisAngle(cam.up, -this.way)), u).premultiply(this.spin.setFromAxisAngle(cam.up, this.way * u));
    cam.position.copy(this.pos); cam.quaternion.copy(this.turn);
    // The focus strolls in a small circle while the menu waits: every block the crane will pass over is fetched one a frame, long before Start.
    this.focus.set(lerp(this.x + Math.sin(this.t) * 20, p.x, u), 0, lerp(this.z - 38 + Math.cos(this.t) * 20, p.z, u));
    cam.fov = lerp(k(WIDE.fov, TALL.fov), CFG.camera.fov, u); cam.far = u > 0.55 ? this.far : FAR;
    // The picture slides on the plate instead of the camera turning, so every wall stays upright.
    const { w, h } = PANE, off = 1 - u;
    cam.setViewOffset(w, h, w * (0.5 - k(WIDE.vx, TALL.vx)) * off, h * (0.5 - k(WIDE.vy, TALL.vy)) * off, w, h);
    // Nothing stands between this camera and the rider, so no holes are punched in the houses until the ride's own view is nearly there.
    PRINT.uCut.value = u > 0.9 ? 1 : 0;
    return true;
  }

  private cast(dt: number, tall: boolean): void {
    const go = this.out < 0 ? -1 : this.out * this.span, i = tall ? 2 : 0;
    this.rigs.forEach((r, n) => {
      const p = r.pose, root = r.rig.root, dog = r.rig.kind === 'dog';
      r.x = this.x + r.at[i]; r.z = this.z - r.at[i + 1];
      if (go < 0) { root.position.set(r.x, 0, r.z); p.speed = p.steer = p.alert = 0; }
      else {
        // Green: everyone pulls away ahead of the rider.
        const s = Math.max(0, go - 0.05 - n * 0.06), way = 16 * s * s + 44 * s * s * s;
        p.speed = 32 * s + 132 * s * s; p.alert = 1;
        root.position.set(r.x - (dog ? way * 0.5 : 0), 0, r.z - (dog ? 0 : way)); if (dog) root.rotation.y = -Math.PI / 2;
      }
      r.rig.update(p, dt);
    });
  }

  /** Flat sky, one big sun, and the far end of the avenue as a paper cut-out. */
  private backdrop(): void {
    const add = (g: THREE.BufferGeometry, colour: number, x: number, y: number, n: number) => {
      const m = new THREE.Mesh(g, inkMaterial(colour)); m.position.set(this.x + x, y, this.z - n); this.group.add(m);
    };
    add(new THREE.PlaneGeometry(900, 420), 0xffc39a, 0, 120, SKY);
    add(new THREE.CircleGeometry(27.5, 96), COLOURS.pink, WIDE.x + 1, 40, SKY - 3);
    add(new THREE.ShapeGeometry(skyline(3, 6, 10)), 0xe88fa0, 0, -1, SKYLINE + 9);
    add(new THREE.ShapeGeometry(skyline(11, 3, 7)), 0x9a6fb0, 0, -1, SKYLINE);
  }
}

/** A row of roofs with the odd water tank and dome, from far west to far east. */
function skyline(seed: number, low: number, high: number): THREE.Shape {
  let n = seed; const rnd = () => { n = (n * 16807) % 2147483647; return (n % 9973) / 9973; };
  const s = new THREE.Shape(); let x = -190; s.moveTo(x, -4);
  while (x < 190) {
    const w = 7 + rnd() * 9, h = low + rnd() * (high - low), top = rnd(), m = x + w / 2;
    s.lineTo(x, h);
    if (top < 0.25) { s.lineTo(m - 2, h); s.lineTo(m - 2, h + 1.2); s.lineTo(m - 1.4, h + 1.2); s.lineTo(m - 1.4, h + 3); s.lineTo(m + 1.4, h + 3); s.lineTo(m + 1.4, h + 1.2); s.lineTo(m + 2, h + 1.2); s.lineTo(m + 2, h); }
    else if (top < 0.4) { s.lineTo(m - 3, h); s.absarc(m, h, 3, Math.PI, 0, true); }
    s.lineTo(x + w, h); x += w;
  }
  s.lineTo(x, -4); return s;
}
