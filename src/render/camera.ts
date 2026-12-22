import * as THREE from 'three';
import type { GameCtx } from '../types';
import { CFG } from '../game/config';
import { clamp, damp, smoothstep } from '../game/math';
import { VIEW, across, downward, turnTo, turnView } from '../game/view';
import { impact } from './impact';

const C = CFG.camera;

/** Metres a second the look-ahead may fall back at most; the hardest braking only brushes it, a crash would go far past it. */
const RETREAT = 14;

/** The window, measured only when it changes: asking the browser every frame makes it bring all styles up to date first. */
export const PANE = { w: 1, h: 1 };
if (typeof window !== 'undefined') {
  const measure = (): void => { PANE.w = window.innerWidth; PANE.h = window.innerHeight; };
  measure(); for (const k of ['resize', 'orientationchange'] as const) window.addEventListener(k, measure);
}

/** How much farther back a narrow window has to stand to keep a useful width of street. */
export const fit = (aspect: number): number => clamp(1.5 / aspect, 1, 2);

/**
 * Follows a point that moved evenly from `was` to `to` during the frame. The plain ease treats that as one jump at the end,
 * so its distance behind changes with the frame time and every late frame nudges the rider across the screen; this one does not.
 */
export const trail = (at: number, was: number, to: number, k: number): number => { const lag = (to - was) / k; return to - lag + (at - was + lag) * Math.exp(-k); };

/** A framed view for the introduction: metres away, radians below the horizon and round the rider, and how far to slide the picture right and up. */
export interface Shot { dist: number; pitch: number; yaw: number; side: number; lift: number }

/** Follow camera that turns with the rider, so the way ahead is always up the screen. Look-ahead, speed zoom and trauma shake. */
export class ChaseCamera {
  readonly cam = new THREE.PerspectiveCamera(C.fov, 1, 4, 260);
  /** ground point the camera looks at */
  readonly focus = new THREE.Vector3();
  trauma = 0;
  /** extra zoom, eased; negative pulls in */
  zoom = 0;
  /** set to take the camera away from the ride; null hands it back */
  shot: Shot | null = null;
  /** share of the screen the picture sits higher, for the tall title */
  lift = 0;
  /** the street behind the menu fills the whole picture: no sliding */
  plain = false;
  private pitch: number = C.pitch; private yaw = 0;
  /** how far the picture is turned to put the rider's way ahead at the top, and how fast it is turning */
  private turn = 0; private turnV = 0;
  /** screen axes: x across, z down */
  private lookX = 0; private lookZ = 0; private aimX = 0; private aimZ = 0; private baseX = 0; private baseZ = 0;
  private dist: number = C.distance;
  private t = 0;
  private kickX = 0; private kickZ = 0; private air = 0;

  addTrauma(v: number): void { this.trauma = clamp(this.trauma + v, 0, 1); }
  kick(x: number, z: number): void { this.kickX += x; this.kickZ += z; }

  snap(ctx: GameCtx): void {
    this.lookX = this.lookZ = 0; this.trauma = this.air = 0; this.kickX = this.kickZ = 0;
    this.turn = turnTo(0, ctx.player.h + Math.PI); this.turnV = 0; turnView(this.turn);
    this.lookZ = C.southBias; this.focus.set(ctx.player.x + VIEW.sin * C.southBias, 0, ctx.player.z + VIEW.cos * C.southBias); this.aimX = this.baseX = ctx.player.x; this.aimZ = this.baseZ = ctx.player.z;
    this.pitch = C.pitch; this.yaw = 0;
    // Out of the introduction or the title the camera drops the last few metres into place.
    this.dist = this.shot && !ctx.settings.reducedMotion ? 27 : C.distance; this.shot = null;
    this.update(ctx, ctx.player.x, ctx.player.z, 0.0001);
  }

  /** x, z and head are where the rider is drawn, between two steps of the simulation; the raw step would shake the picture. */
  update(ctx: GameCtx, x: number, z: number, dt: number, head = ctx.player.h): void {
    if (impact.holding && !this.shot) return; // a held frame holds the camera too; the shake waits behind it
    this.t += dt;
    const p = ctx.player, calm = ctx.settings.reducedMotion;
    // Turn with the bars, softly at both ends: lazy about small corrections and shoves, brisk in a real corner. A scooter sliding on its side after the last hit is not steering, so the picture stays put.
    if (dt > 0 && p.alive) {
      // A critically damped spring in fixed small steps, so a late frame lands in the same place as an early one: no overshoot, no snap.
      for (let left = Math.min(dt, 0.25); left > 1e-6; left -= 1 / 120) {
        const h = Math.min(left, 1 / 120), off = turnTo(this.turn, head + Math.PI), w = C.turnCalm + (C.turnRate - C.turnCalm) * smoothstep(0.08, 0.9, Math.abs(off));
        this.turnV += (off * w * w - 2 * w * this.turnV) * h / (1 + w * h) ** 2; this.turnV = clamp(this.turnV, -C.turnMax, C.turnMax); this.turn += this.turnV * h;
      }
      this.turn = turnTo(0, this.turn);
    }
    turnView(this.turn);
    // Half where it is going, half where it points: the view starts to turn as the bars do.
    const sp = p.forward * 0.5, lx = p.vx * 0.5 + Math.sin(p.h) * sp, lz = p.vz * 0.5 + Math.cos(p.h) * sp;
    // The tilt shows less ground below the middle of the frame than above it, so sit a little low and lead harder going south.
    const la = across(lx, lz), ld = downward(lx, lz);
    let tx = la * C.lookSide, tz = ld * (ld > 0 ? C.lookSouth : C.lookAhead) + C.southBias;
    // Lean toward company, fading in with closeness so a change of nearest chaser never jumps the frame.
    let near = 0, px = 0, pz = 0, sum = 0;
    for (const c of ctx.chasers) {
      if (c.dead || c.state !== 'chase') continue;
      const dx = c.x - x, dz = c.z - z, w = clamp(1 - Math.hypot(dx, dz) / 26, 0, 1);
      near = Math.max(near, Math.min(1, w * 2)); px += dx * w; pz += dz * w; sum += w;
    }
    if (sum > 0) {
      const m = C.threatPull * near / sum;
      // Never lean back so far that the road ahead leaves the frame: company behind counts for a quarter.
      const v = Math.hypot(p.vx, p.vz), back = v > 6 ? Math.min(0, (px * p.vx + pz * p.vz) / v) * 0.75 : 0;
      const wx = (px - (v > 6 ? (p.vx / v) * back : 0)) * m, wz = (pz - (v > 6 ? (p.vz / v) * back : 0)) * m;
      tx += across(wx, wz); tz += downward(wx, wz);
    }
    // Look-ahead and lean together stop short of pushing the rider under the HUD.
    tz = clamp(tz, -13, 14);
    // Nor, on a narrow screen, off the side: keep the rider within about half of the half width.
    const side = this.cam.aspect * this.dist * fit(this.cam.aspect) * 0.17; tx = clamp(tx, -side, side);
    const k = damp(C.lookSmooth, dt);
    // A crash takes the look-ahead away in one step; giving it back at a capped rate keeps the street from being yanked backwards.
    this.lookX += (tx - this.lookX) * k; this.lookZ += Math.min((tz - this.lookZ) * k, (calm ? RETREAT / 2 : RETREAT) * dt);
    const cut = this.shot, own = cut ? 0.25 : 1; // a framed shot stays on the rider
    const gx = this.lookX * own, gz = this.lookZ * own;
    if (dt > 0) {
      // Only the rider is trailed. The look-ahead turns rigidly with the picture, so the rider keeps his place on the screen while the town swings round him.
      this.baseX = trail(this.baseX, this.aimX, x, C.smooth * 2 * dt); this.baseZ = trail(this.baseZ, this.aimZ, z, C.smooth * 2 * dt); this.aimX = x; this.aimZ = z;
      this.focus.x = this.baseX + gx * VIEW.cos + gz * VIEW.sin; this.focus.z = this.baseZ - gx * VIEW.sin + gz * VIEW.cos;
    }

    // A real jump gets a little more sky around it, and the landing drops the view back.
    const air = !calm && !p.grounded && p.y > 0.7 && !cut ? Math.min(1, p.y / 2) : 0; this.air += (air - this.air) * damp(air > this.air ? 5 : 9, dt);
    const speedT = calm ? 0 : clamp((p.speed - 10) / 14, 0, 1);
    const want = cut ? cut.dist : C.distance + speedT * C.speedZoom + near * 3 + this.zoom + this.air * 3.5;
    this.dist += (want - this.dist) * damp(cut ? 4.5 : 2.2, dt);
    this.pitch += ((cut?.pitch ?? C.pitch) - this.pitch) * damp(4.5, dt); this.yaw += ((cut?.yaw ?? 0) - this.yaw) * damp(cut ? 3 : 6, dt);
    const aspectFix = fit(this.cam.aspect);
    const d = this.dist * aspectFix;

    this.kickX *= Math.exp(-9 * dt); this.kickZ *= Math.exp(-9 * dt);
    this.trauma = Math.max(0, this.trauma - CFG.feel.traumaDecay * dt);
    const s = ctx.settings.shake ? this.trauma * this.trauma : 0;
    const n = (o: number) => Math.sin(this.t * 41 + o) * 0.6 + Math.sin(this.t * 67 + o * 2.3) * 0.4;
    const sx = n(0) * s * CFG.feel.shakeMax + this.kickX, sz = n(9) * s * CFG.feel.shakeMax + this.kickZ;

    const flat = Math.cos(this.pitch) * d, yaw = this.turn + this.yaw;
    this.cam.position.set(this.focus.x + sx + Math.sin(yaw) * flat, Math.sin(this.pitch) * d, this.focus.z + Math.cos(yaw) * flat + sz);
    this.cam.up.set(0, 1, 0);
    this.cam.lookAt(this.focus.x + sx, 0, this.focus.z + sz);
    if (!calm) this.cam.rotateZ(n(4) * s * CFG.feel.shakeRoll);
  }

  /** Slides the picture sideways by a share of the screen, so the title can sit beside the action. */
  private shiftNow = 0; private liftNow = 0;
  shift(want: number, dt: number): void {
    if (this.plain) { if (this.cam.view?.enabled) this.cam.clearViewOffset(); this.shiftNow = this.liftNow = 0; return; }
    const up = this.shot ? this.shot.lift : this.lift; want = this.shot ? this.shot.side : want;
    if (Math.abs(this.shiftNow - want) < 0.001 && !want && Math.abs(this.liftNow - up) < 0.001 && !up) { if (this.cam.view?.enabled) this.cam.clearViewOffset(); this.shiftNow = this.liftNow = 0; return; }
    this.shiftNow += (want - this.shiftNow) * damp(4, dt); this.liftNow += (up - this.liftNow) * damp(4, dt);
    const { w, h } = PANE;
    this.cam.setViewOffset(w, h, -w * this.shiftNow, h * this.liftNow, w, h);
  }

  resize(w: number, h: number): void { this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
}
