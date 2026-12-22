import * as THREE from 'three';
import type { Chaser, GameCtx, Vehicle } from '../types';
import { angleDelta, clamp, lerp, lerpAngle } from '../game/math';
import { fit } from './camera';
import { makeRig, REST_POSE, type Rig, type RigKind, type RigPose } from './models';

interface View { rig: Rig; pose: RigPose; used: boolean; h: number }

/** Metres from the point the camera leads to, beyond which nobody can see a body or its shadow. An upright screen looks farther up and down the street. */
const FAR_X = 75, FAR_Z = 66;

const CHASER_RIG: Record<Chaser['kind'], RigKind> = { dogs: 'dog', cop: 'cop', uncle: 'uncle', rival: 'rival' };

/** Matches simulation bodies to rigs, pools them, and interpolates between fixed steps. */
export class ActorViews {
  readonly group = new THREE.Group();
  readonly player: Rig;
  private pose: RigPose = { ...REST_POSE };
  private views = new Map<object, View>();
  private pool = new Map<string, Rig[]>();
  private wreckT = 0;

  constructor() { this.player = makeRig('player'); this.group.add(this.player.root); }

  update(ctx: GameCtx, a: number, dt: number): void {
    const p = ctx.player, r = this.player.root;
    r.position.set(lerp(p.px, p.x, a), lerp(p.py, p.y, a), lerp(p.pz, p.z, a));
    r.rotation.y = lerpAngle(p.ph, p.h, a);
    this.wreckT = ctx.run.ended !== 'wrecked' ? 0 : Math.min(1, this.wreckT + dt * 4);
    Object.assign(this.pose, { speed: p.forward, steer: p.steer, lean: p.lean, slip: p.slip, wreck: this.wreckT, alert: p.nitro > 0 ? 1 : 0 });
    this.player.update(this.pose, dt);
    // Blink through the grace period after a hit.
    r.visible = p.invuln <= 0 || !p.alive || Math.floor(p.invuln * 14) % 2 === 0;

    this.fx = p.x + p.vx * 0.62; this.fz = p.z + p.vz * 0.62; this.farZ = FAR_Z * fit(window.innerWidth / window.innerHeight);
    for (const v of this.views.values()) v.used = false;
    for (const c of ctx.chasers) this.chaser(ctx, c, a, dt);
    for (const v of ctx.vehicles) this.vehicle(v, a, dt);
    for (const [k, v] of this.views) {
      if (v.used) continue;
      v.rig.root.removeFromParent(); // hidden is not enough: three.js still walks every bone of a hidden rig
      const key = this.keys.get(k)!;
      const list = this.pool.get(key) ?? [];
      list.push(v.rig); this.pool.set(key, list);
      this.views.delete(k); this.keys.delete(k);
    }
  }

  private keys = new Map<object, string>();
  private fx = 0; private fz = 0; private farZ = FAR_Z;
  /** Sleeping packs and distant traffic leave the scene until they matter: no pose, no bones, no matrices. */
  private far(v: View, b: { x: number; z: number }): boolean {
    const out = Math.abs(b.x - this.fx) > FAR_X || Math.abs(b.z - this.fz) > this.farZ, root = v.rig.root;
    if (out) { if (root.parent) root.removeFromParent(); } else if (!root.parent) this.group.add(root);
    return out;
  }
  private get(o: object, kind: RigKind, colour: number | undefined, h: number): View {
    let v = this.views.get(o);
    if (!v) {
      const key = `${kind}-${colour ?? ''}`;
      const rig = this.pool.get(key)?.pop() ?? makeRig(kind, colour);
      v = { rig, pose: { ...REST_POSE }, used: true, h };
      this.views.set(o, v); this.keys.set(o, key);
    }
    v.used = true;
    return v;
  }

  private chaser(ctx: GameCtx, c: Chaser, a: number, dt: number): void {
    if (c.dead) return;
    const v = this.get(c, CHASER_RIG[c.kind], undefined, c.h);
    if (this.far(v, c)) { v.h = c.h; return; }
    this.place(v, c, a); v.rig.root.position.y = Math.max(v.rig.root.position.y, ctx.map.groundY(c.x, c.z));
    const fx = Math.sin(c.h), fz = Math.cos(c.h), f = c.vx * fx + c.vz * fz, s = c.vx * -fz + c.vz * fx;
    const turn = dt > 0 ? -angleDelta(v.h, c.h) / dt : 0; v.h = c.h;
    const p = v.pose;
    p.speed = f; p.slip = s; p.steer = lerp(p.steer, clamp(turn / 3, -1, 1), clamp(dt * 10, 0, 1));
    p.lean = p.steer * 0.35 * clamp(f / 9, 0, 1); p.alert = c.alert;
    p.wreck = clamp(p.wreck + (c.state === 'wrecked' ? dt * 5 : -dt * 6), 0, 1);
    p.rest = c.state === 'sleep' || c.state === 'eating';
    v.rig.update(p, dt);
  }

  private vehicle(b: Vehicle, a: number, dt: number): void {
    const v = this.get(b, b.kind, b.colour, b.h);
    if (this.far(v, b)) { v.h = b.h; return; }
    this.place(v, b, a);
    const turn = dt > 0 ? -angleDelta(v.h, b.h) / dt : 0; v.h = b.h;
    v.pose.speed = b.speed; v.pose.steer = clamp(turn, -1, 1); v.pose.lean = v.pose.steer * 0.12;
    v.rig.update(v.pose, dt);
  }

  private place(v: View, b: { x: number; z: number; h: number; y: number; px: number; pz: number; ph: number; py: number }, a: number): void {
    v.rig.root.position.set(lerp(b.px, b.x, a), lerp(b.py, b.y, a), lerp(b.pz, b.z, a));
    v.rig.root.rotation.y = lerpAngle(b.ph, b.h, a);
  }
}
