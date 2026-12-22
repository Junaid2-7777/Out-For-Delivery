import * as THREE from 'three';
import type { GameCtx } from '../types';
import { CFG, COLOURS } from '../game/config';
import { clamp, damp, lerp, smoothstep } from '../game/math';
import { makeRig, REST_POSE, type Rig, type RigKind, type RigPose } from './models';
import { PRINT, inkMaterial } from './print';

/** Who else is stuck here: kind, metres east and north of the rider, heading off straight ahead, colour. The queue has spilled over the centre line, as queues do. */
const QUEUE: [RigKind, number, number, number, number?][] = [
  ['cop', 4.4, 6.5, 0.1], ['uncle', 7.4, 13, 0.04], ['rival', 1.9, 13.5, -0.12], ['auto', 4.6, 21, 0], ['dog', -8.9, 5.2, -1.9], ['dog', -7.9, 7.6, -2.5],
];
/** Metres: where the camera stands from the rider in a wide window and a tall one, west, up and back; what it looks at is far up the street. */
const WIDE = { x: -4.3, y: 1.9, z: 9.6, fov: 44, up: 0.035 }, TALL = { x: -0.7, y: 2.5, z: 8.6, fov: 50, up: 0.16 };
/** Metres north of the rider to the printed skyline and to the sky behind it. The skyline stands just short of the first big junction. */
const SKYLINE = 96, SKY = 150;
/** Nothing past the painted sky is drawn, so the far half of the town stays in its box. */
const FAR = SKY + 16;
/** Seconds: the crane, and the short one for somebody who has seen it. */
const CRANE = 1.5, QUICK = 1.05;

const ease = (t: number): number => t * t * t * (t * (6 * t - 15) + 10);

/** The street the menu's truck is stuck in: the rider's own starting line, seen from the road. Because it is the real start, the camera only has to climb. */
export class RedLight {
  readonly group = new THREE.Group();
  /** the ground the shot looks at; the city keeps the blocks round it on stage */
  readonly focus = new THREE.Vector3();
  active = false;
  private rigs: { rig: Rig; pose: RigPose; x: number; z: number; h: number }[] = [];
  private far = 260; private x = 0; private z = 0; private t = 0; private back = 0; private out = -1; private rush = 1; private span = CRANE;
  private pos = new THREE.Vector3(); private turn = new THREE.Quaternion(); private eye = new THREE.Euler(0, 0, 0, 'YXZ');

  constructor(spawn: { x: number; z: number }, cam: THREE.PerspectiveCamera) {
    this.far = cam.far;
    this.x = spawn.x; this.z = spawn.z; this.focus.set(spawn.x, 0, spawn.z - 32);
    this.group.visible = false;
    this.backdrop();
  }

  /** Back at the light, camera close in; it eases back at once, or again when settle is called. */
  enter(): void {
    if (!this.rigs.length) for (const [kind, x, n, h, colour] of QUEUE) {
      const rig = makeRig(kind, colour); this.group.add(rig.root);
      this.rigs.push({ rig, pose: { ...REST_POSE }, x: this.x + x, z: this.z - n, h: Math.PI + h });
    }
    for (const r of this.rigs) { r.rig.root.position.set(r.x, 0, r.z); r.rig.root.rotation.y = r.h; Object.assign(r.pose, REST_POSE); r.rig.root.visible = true; }
    this.active = this.group.visible = true; this.out = -1; this.settle();
  }

  /** Plays the easing back again: call it when the loading close-up lets go. */
  settle(): void { this.back = 1; }

  /** Green. The camera climbs into the ride, which is already running underneath. */
  leave(quick: boolean): void { if (!this.active) return; this.out = 0; this.rush = 1; this.span = quick ? QUICK : CRANE; }
  /** A key during the crane: the rest of the climb goes by in a blink. */
  hurry(): void { if (this.leaving) this.rush = 5; }
  /** Straight to the ride: reduced motion, or a run that was never on the menu. */
  cut(cam: THREE.PerspectiveCamera): void {
    if (!this.active) return;
    this.active = this.group.visible = false; PRINT.uCut.value = 1;
    cam.fov = CFG.camera.fov; cam.far = this.far; cam.updateProjectionMatrix();
  }
  /** true while the ride has begun and the camera is still climbing */
  get leaving(): boolean { return this.active && this.out >= 0; }

  /** Call after the ride's own camera has been placed: that is where the crane is going. */
  update(ctx: GameCtx, cam: THREE.PerspectiveCamera, dt: number): boolean {
    if (!this.active) return false;
    const calm = ctx.settings.reducedMotion;
    if (this.out >= 0) { this.out += (dt * this.rush) / this.span; if (this.out >= 1 || calm) { this.cut(cam); return false; } }
    this.t += dt; this.back = calm ? 0 : this.back - this.back * damp(3.2, dt);
    this.cast(dt, calm);

    const tall = clamp((1.15 - cam.aspect) / 0.5, 0, 1), k = (a: number, b: number) => lerp(a, b, tall), sway = calm ? 0 : 1;
    const x = this.x + k(WIDE.x, TALL.x) + Math.sin(this.t * 0.31) * 0.12 * sway, y = k(WIDE.y, TALL.y) + Math.sin(this.t * 0.47) * 0.05 * sway, z = this.z + k(WIDE.z, TALL.z) - this.back * 2.2;
    const u = this.out < 0 ? 0 : ease(this.out), high = this.out < 0 ? 0 : ease(clamp(this.out * 1.12, 0, 1));
    this.eye.set(k(WIDE.up, TALL.up), 0, 0); this.turn.setFromEuler(this.eye);
    // Up first, then over: the street opens out below before the view tips down on it.
    this.pos.set(lerp(x, cam.position.x, u), lerp(y, cam.position.y, high), lerp(z, cam.position.z, u));
    this.turn.slerp(cam.quaternion, u);
    cam.position.copy(this.pos); cam.quaternion.copy(this.turn);
    cam.fov = lerp(k(WIDE.fov, TALL.fov), CFG.camera.fov, u); cam.far = lerp(FAR, this.far, u); cam.updateProjectionMatrix();
    // Nothing stands between this camera and the rider, so no holes are punched in the houses until the ride's own view is nearly there.
    PRINT.uCut.value = u > 0.9 ? 1 : 0;
    return true;
  }

  private cast(dt: number, calm: boolean): void {
    const go = this.out < 0 ? -1 : this.out * this.span;
    this.rigs.forEach((r, i) => {
      const p = r.pose, root = r.rig.root, dog = r.rig.kind === 'dog';
      if (go < 0) {
        // Engines tick over; every few seconds somebody edges forward and thinks better of it.
        const beat = Math.sin(this.t * 0.7 + i * 2.3), nudge = calm ? 0 : smoothstep(0.86, 1, beat);
        root.position.z = r.z - nudge * (dog ? 0 : 0.45); p.speed = 0; p.steer = dog || calm ? 0 : beat * 0.25; p.alert = r.rig.kind === 'cop' ? 0.25 : 0;
        root.position.y = dog || calm ? 0 : Math.abs(Math.sin(this.t * 27 + i)) * 0.012; p.rest = false;
      } else {
        // Green: everyone guns it at once, and is out of the frame before the camera is up.
        const wait = 0.06 + (i % 3) * 0.05, s = Math.max(0, go - wait), way = 0.5 * 52 * s * s;
        p.speed = 52 * s; p.steer = 0; p.alert = 1;
        root.position.set(r.x + (dog ? -way * 0.5 : 0), 0, r.z - (dog ? 0 : way)); if (dog) root.rotation.y = -Math.PI / 2;
        root.visible = way < 60;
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
    add(new THREE.CircleGeometry(34, 64), COLOURS.pink, -25, 27, SKY - 3);
    add(new THREE.ShapeGeometry(skyline(3, 9, 17)), 0xe88fa0, 0, -1, SKYLINE + 9);
    add(new THREE.ShapeGeometry(skyline(11, 5, 11)), 0x9a6fb0, 0, -1, SKYLINE);
  }
}

/** A row of roofs with the odd water tank, dome and mast, from far west to far east. */
function skyline(seed: number, low: number, high: number): THREE.Shape {
  let n = seed; const rnd = () => { n = (n * 16807) % 2147483647; return (n % 9973) / 9973; };
  const s = new THREE.Shape(); let x = -190; s.moveTo(x, -4);
  while (x < 190) {
    const w = 7 + rnd() * 9, h = low + rnd() * (high - low), top = rnd(), m = x + w / 2;
    s.lineTo(x, h);
    if (top < 0.25) { s.lineTo(m - 2, h); s.lineTo(m - 2, h + 1.2); s.lineTo(m - 1.4, h + 1.2); s.lineTo(m - 1.4, h + 3); s.lineTo(m + 1.4, h + 3); s.lineTo(m + 1.4, h + 1.2); s.lineTo(m + 2, h + 1.2); s.lineTo(m + 2, h); }
    else if (top < 0.4) { s.lineTo(m - 3, h); s.absarc(m, h, 3, Math.PI, 0, true); }
    else if (top < 0.55) { s.lineTo(m - 0.2, h); s.lineTo(m - 0.2, h + 5); s.lineTo(m + 0.2, h + 5); s.lineTo(m + 0.2, h); }
    s.lineTo(x + w, h); x += w;
  }
  s.lineTo(x, -4); return s;
}
