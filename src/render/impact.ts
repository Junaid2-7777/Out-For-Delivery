/**
 * Impact frames: on the biggest moments the picture is held for a few drawings as a stark poster, three flat inks
 * and the silhouettes of whoever met whom, then the same drawing with its inks swapped, then the city comes back
 * dot by dot. Game decides when (at most one every four seconds) and stops time for as long as the poster hides
 * the street. This file decides what each one looks like; the drawing is in print.ts.
 */
import * as THREE from 'three';
import { BLOWS, type Blow } from '../game/game';
import type { GameCtx } from '../types';
import { across, downward } from '../game/view';

const INK = 0x2a2050, PAPER = 0xfff1d8, PINK = 0xff2e74, MARI = 0xffae1f, RED = 0xe8342f, BLUE = 0x2f6bff;
/** Seconds the city takes to come back. */
const LET_GO = 0.13;

/** outside the burst, buildings outside it, speed lines, inside the burst, the slipped plate, and the figures with their light parts */
type Inks = readonly [ground: number, mass: number, line: number, burst: number, slip: number, figure: number, light: number];
interface Look {
  a: Inks; b: Inks;
  /** spikes, reach of the valleys and of the tips in screen heights, unevenness 0..1. Valleys beyond the tips turn the spikes inward. */
  star: readonly [number, number, number, number];
  /** speed lines: how many, how near they start, how fat */
  ray: readonly [number, number, number];
  /** how far the burst is pulled out along the blow */
  pull: number;
  /** how close the camera is for the first drawing and for the second, 1 is its usual place */
  near: readonly [number, number];
  /** the slipped plate, in screen heights */
  slip: number;
}

const LOOKS: Record<Blow, Look> = {
  // You hit something hard: an uneven red burst thrown along the blow.
  crash: { a: [INK, 0x17103a, RED, PAPER, RED, INK, PAPER], b: [RED, INK, PAPER, INK, PAPER, PAPER, RED], star: [11, 0.17, 0.44, 0.85], ray: [46, 0.34, 0.62], pull: 1.35, near: [0.44, 0.39], slip: 0.022 },
  // One of them did: many short marigold spikes.
  chaser: { a: [MARI, INK, INK, PAPER, INK, INK, MARI], b: [INK, 0x17103a, MARI, MARI, PAPER, INK, PAPER], star: [17, 0.2, 0.36, 0.55], ray: [60, 0.3, 0.5], pull: 1.1, near: [0.46, 0.41], slip: 0.018 },
  // The door, on time, not a scratch: an even pink sun.
  perfect: { a: [PINK, INK, PAPER, PAPER, INK, INK, PINK], b: [PAPER, PINK, PINK, PINK, INK, INK, PAPER], star: [12, 0.22, 0.33, 0.0], ray: [24, 0.2, 0.5], pull: 1, near: [0.42, 0.38], slip: 0.016 },
  // The last of a late-shift special: a wide marigold crown with pink under it.
  special: { a: [INK, PINK, MARI, MARI, PINK, INK, PAPER], b: [MARI, INK, PINK, INK, PINK, MARI, PAPER], star: [22, 0.24, 0.48, 0.35], ray: [44, 0.36, 0.55], pull: 1, near: [0.46, 0.4], slip: 0.028 },
  // Caught: everything points inward. Beacon blue is the cop's.
  bust: { a: [BLUE, INK, PAPER, PAPER, INK, INK, BLUE], b: [INK, 0x17103a, BLUE, BLUE, PAPER, INK, PAPER], star: [18, 0.4, 0.27, 0.12], ray: [30, 0.42, 0.42], pull: 1, near: [0.42, 0.37], slip: 0.02 },
  // The end: the biggest, black and paper, with the rider's pink slipped out from under him.
  final: { a: [INK, 0x17103a, PAPER, PAPER, PINK, INK, PAPER], b: [PAPER, INK, INK, INK, PINK, PAPER, PINK], star: [13, 0.2, 0.62, 1], ray: [70, 0.42, 0.7], pull: 1.5, near: [0.38, 0.33], slip: 0.036 },
};

const lin = (v: THREE.Color, hex: number): void => { v.set(hex); };

export class Impact {
  /** uniforms of the print pass; shared objects, so nothing is copied per frame */
  readonly u = {
    uBlow: { value: 0 }, uBlowAt: { value: new THREE.Vector2(0.5, 0.5) }, uBlowAxis: { value: new THREE.Vector3(1, 0, 1) }, uBlowStar: { value: new THREE.Vector4(11, 0.2, 0.4, 0.5) },
    uBlowRay: { value: new THREE.Vector3(48, 0.3, 0.5) }, uBlowSlip: { value: new THREE.Vector2() }, uBlowSeed: { value: 1 },
    uBlowInk: { value: Array.from({ length: 7 }, () => new THREE.Color()) },
  };
  /** 0 to 1: how much of the poster covers the city */
  cover = 0;
  /** share of the camera's distance to keep; 1 leaves it alone */
  near = 1;
  /** for the harness: hold the clock at this many seconds */
  pin = -1;
  readonly at = new THREE.Vector3();
  private look: Look = LOOKS.crash; private cause: Blow = 'crash'; private t = 9; private fresh = false; private nx = 1; private nz = 0; private seed = 1; private drawn = -1; private v = new THREE.Vector3();
  private calm = (): boolean => false;

  wire(ctx: GameCtx): void {
    this.calm = () => ctx.settings.reducedMotion;
    ctx.bus.on('blow', (e) => this.strike(e.cause, e.x, e.z, e.nx, e.nz));
    ctx.bus.on('runStart', () => this.clear());
    ctx.bus.on('phase', (e) => { if (e.phase === 'title') this.clear(); });
  }
  clear(): void { this.t = 9; this.cover = 0; this.near = 1; this.flag(); }
  /** Lets the interface get out of the way: <html data-blow> is there while the poster is. */
  private flag(): void { const d = document.documentElement; if (d.hasAttribute('data-blow') !== this.cover > 0) d.toggleAttribute('data-blow', this.cover > 0); }
  /** The poster is up and time stands still. */
  get holding(): boolean { return this.t < BLOWS[this.cause][0] + BLOWS[this.cause][1]; }
  get on(): boolean { return this.cover > 0; }

  /** With reduced motion there is no poster at all: the stop and the sound carry it. */
  strike(cause: Blow, x: number, z: number, nx: number, nz: number): void {
    if (this.calm()) return;
    this.cause = cause; this.look = LOOKS[cause]; this.at.set(x, 0.7, z); this.nx = nx; this.nz = nz; this.t = 0; this.fresh = true; this.drawn = -1; this.seed = 1 + Math.floor(Math.random() * 40);
  }

  /** Once per drawn frame, before drawing. Returns true on the frame the city starts to come back. */
  step(dt: number, cam: THREE.PerspectiveCamera): boolean {
    if (this.t >= 9) { this.cover = 0; return false; }
    const [a, b] = BLOWS[this.cause], was = this.t;
    if (this.pin >= 0) this.t = this.pin;
    else if (this.fresh) this.fresh = false;
    else {
      this.t += Math.min(dt, 0.05);
      // However slow the machine, both drawings are seen.
      if (was < a && this.t > a) this.t = a; else if (was < a + b && this.t > a + b) this.t = a + b;
    }
    const t = this.t, second = t >= a, out = Math.max(0, (t - a - b) / LET_GO), L = this.look, u = this.u;
    if (out >= 1) { this.clear(); return false; }
    const p = this.v.copy(this.at).project(cam), tall = cam.aspect < 1 ? 0.8 : 1; // a tall window stands farther back to begin with
    if (Math.abs(p.x) > 0.98 || Math.abs(p.y) > 0.98 || p.z > 1) { this.clear(); return false; }
    this.cover = 1 - out; this.flag();
    // Pulled in hard, then let go fast at first so the road ahead is back almost at once.
    this.near = out > 0 ? 1 - (1 - L.near[1] * tall) * (1 - out) ** 3 : L.near[second ? 1 : 0] * tall;
    u.uBlow.value = this.cover; u.uBlowAt.value.set(p.x / 2 + 0.5, p.y / 2 + 0.5);
    const drawing = second ? 1 : 0;
    if (drawing !== this.drawn) {
      this.drawn = drawing; (second ? L.b : L.a).forEach((c, i) => lin(u.uBlowInk.value[i], c));
      const room = Math.min(1, Math.max(0.56, cam.aspect * 0.95)), grow = room * (second ? 1.14 : 1), turn = Math.atan2(-downward(this.nx, this.nz), across(this.nx, this.nz)), [n, v, r, j] = L.star;
      u.uBlowAxis.value.set(Math.cos(turn), Math.sin(turn), L.pull); u.uBlowStar.value.set(n, v * grow, r * grow, j);
      u.uBlowRay.value.set(L.ray[0], L.ray[1] * grow, L.ray[2]); u.uBlowSeed.value = this.seed + drawing * 7;
      const s = (second ? -0.7 : 1) * L.slip, away = turn + 0.9; u.uBlowSlip.value.set(Math.cos(away) * s, Math.sin(away) * s);
    }
    return was < a + b && t >= a + b;
  }
}

/** One press, one poster at a time: Fx wires it to the bus, Stage draws it, the camera holds still for it. */
export const impact = new Impact();
