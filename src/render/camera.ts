import * as THREE from 'three';
import type { GameCtx } from '../types';
import { CFG } from '../game/config';
import { clamp, damp } from '../game/math';

const C = CFG.camera;

/** Follow camera with look-ahead, speed zoom and trauma shake. */
export class ChaseCamera {
  readonly cam = new THREE.PerspectiveCamera(C.fov, 1, 4, 260);
  /** ground point the camera looks at */
  readonly focus = new THREE.Vector3();
  trauma = 0;
  /** extra zoom, eased; negative pulls in */
  zoom = 0;
  private lookX = 0; private lookZ = 0;
  private dist: number = C.distance;
  private t = 0;
  private kickX = 0; private kickZ = 0;

  addTrauma(v: number): void { this.trauma = clamp(this.trauma + v, 0, 1); }
  kick(x: number, z: number): void { this.kickX += x; this.kickZ += z; }

  snap(ctx: GameCtx): void {
    this.lookX = this.lookZ = 0; this.trauma = 0; this.kickX = this.kickZ = 0;
    this.focus.set(ctx.player.x, 0, ctx.player.z);
    this.dist = C.distance;
    this.update(ctx, ctx.player.x, ctx.player.z, 0.0001);
  }

  update(ctx: GameCtx, x: number, z: number, dt: number): void {
    this.t += dt;
    const p = ctx.player, calm = ctx.settings.reducedMotion;
    let tx = p.vx * C.lookAhead, tz = p.vz * C.lookAhead;
    // More road ahead than behind: the screen is wider than it is tall.
    tz *= 1.05;
    let near = 0, nd = 24;
    for (const c of ctx.chasers) {
      if (c.dead || (c.state !== 'chase')) continue;
      const d = Math.hypot(c.x - x, c.z - z);
      if (d < nd) { nd = d; near = 1; tx += (c.x - x) * C.threatPull; tz += (c.z - z) * C.threatPull; break; }
    }
    const k = damp(2.6, dt);
    this.lookX += (tx - this.lookX) * k; this.lookZ += (tz - this.lookZ) * k;
    const f = damp(C.smooth * 2, dt);
    this.focus.x += (x + this.lookX - this.focus.x) * f;
    this.focus.z += (z + this.lookZ - this.focus.z) * f;

    const speedT = calm ? 0 : clamp((p.speed - 10) / 14, 0, 1);
    const want = C.distance + speedT * C.speedZoom + near * 3 + this.zoom;
    this.dist += (want - this.dist) * damp(2.2, dt);
    const aspectFix = clamp(1.5 / this.cam.aspect, 1, 1.75);
    const d = this.dist * aspectFix;

    this.kickX *= Math.exp(-9 * dt); this.kickZ *= Math.exp(-9 * dt);
    this.trauma = Math.max(0, this.trauma - CFG.feel.traumaDecay * dt);
    const s = ctx.settings.shake ? this.trauma * this.trauma : 0;
    const n = (o: number) => Math.sin(this.t * 41 + o) * 0.6 + Math.sin(this.t * 67 + o * 2.3) * 0.4;
    const sx = n(0) * s * CFG.feel.shakeMax + this.kickX, sz = n(9) * s * CFG.feel.shakeMax + this.kickZ;

    this.cam.position.set(this.focus.x + sx, Math.sin(C.pitch) * d, this.focus.z + Math.cos(C.pitch) * d + sz);
    this.cam.up.set(0, 1, 0);
    this.cam.lookAt(this.focus.x + sx, 0, this.focus.z + sz);
    if (!calm) this.cam.rotateZ(n(4) * s * CFG.feel.shakeRoll);
  }

  /** Slides the picture sideways by a share of the screen, so the title can sit beside the action. */
  private shiftNow = 0;
  shift(want: number, dt: number): void {
    if (Math.abs(this.shiftNow - want) < 0.001 && !want) { if (this.cam.view?.enabled) this.cam.clearViewOffset(); this.shiftNow = 0; return; }
    this.shiftNow += (want - this.shiftNow) * damp(4, dt);
    const w = window.innerWidth, h = window.innerHeight;
    this.cam.setViewOffset(w, h, -w * this.shiftNow, 0, w, h);
  }

  resize(w: number, h: number): void { this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
}
