import * as THREE from 'three';
import type { Chaser, GameCtx, Vehicle } from '../types';
import { angleDelta, clamp, lerp, lerpAngle } from '../game/math';
import { VIEW, across, downward, turnTo } from '../game/view';
import { CFG } from '../game/config';
import { fit } from './camera';
import { SUN_DIR } from './print';
import { makeRig, REST_POSE, rigKey, spareRigs, type Rig, type RigKind, type RigPose } from './models';

interface View {
  rig: Rig; pose: RigPose; used: boolean; h: number;
  /** metres of body and shadow round the root */
  reach: number;
  /** seconds this rig still has to catch up on */
  owed: number; tick: number;
}

/** Metres from the point the camera leads to, beyond which nobody can see a body or its shadow. An upright screen looks farther up and down the street. */
const FAR_X = 75, FAR_Z = 66;
/** Out of frame a rig only keeps its springs and wheels going, one frame in this many. */
const REST = 6;
/** Metres a shadow runs along the ground for each metre of height, and spare room for what the camera does in a frame. */
const CAST = Math.hypot(SUN_DIR.x, SUN_DIR.z) / SUN_DIR.y, SPARE = 2;

/** Where the rider is drawn this frame, between two steps of the simulation. Labels that hang on him follow this, or they shake against him. */
export const RIDER = new THREE.Vector3();

const FREE = (v: View): void => { v.used = false; };
const CHASER_RIG: Record<Chaser['kind'], RigKind> = { dogs: 'dog', cop: 'cop', uncle: 'uncle', rival: 'rival' };

/** Matches simulation bodies to rigs, pools them, and interpolates between fixed steps. */
export class ActorViews {
  readonly group = new THREE.Group();
  readonly player: Rig;
  private pose: RigPose = { ...REST_POSE };
  private views = new Map<object, View>();
  private pool = new Map<string, Rig[]>();
  private wreckT = 0; private stocked = false;

  constructor() { this.player = makeRig('player'); this.group.add(this.player.root);
    // The rider is always in the picture, so his mesh is the one that knows which camera takes it.
    this.player.root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) o.onBeforeRender = (_r, _s, cam) => { this.cam = cam; }; });
  }

  update(ctx: GameCtx, a: number, dt: number): void {
    if (!this.stocked) this.stock();
    const p = ctx.player, r = this.player.root;
    r.position.set(lerp(p.px, p.x, a), lerp(p.py, p.y, a), lerp(p.pz, p.z, a));
    r.rotation.y = lerpAngle(p.ph, p.h, a); RIDER.copy(r.position);
    this.wreckT = ctx.run.ended !== 'wrecked' ? 0 : Math.min(1, this.wreckT + dt * 4);
    const q = this.pose; q.speed = p.forward; q.steer = p.steer; q.lean = p.lean; q.slip = p.slip; q.wreck = this.wreckT; q.alert = p.nitro > 0 ? 1 : 0;
    this.player.update(q, dt);
    // Blink through the grace period after a hit.
    r.visible = p.invuln <= 0 || !p.alive || Math.floor(p.invuln * 14) % 2 === 0;

    this.fx = p.x + p.vx * 0.62; this.fz = p.z + p.vz * 0.62; this.farZ = FAR_Z * fit(window.innerWidth / window.innerHeight);
    // The camera still stands where the last frame left it. After a jump cut that is no guide, so draw everybody once.
    const cut = Math.hypot(r.position.x - this.wasX, r.position.z - this.wasZ) > 4; this.wasX = r.position.x; this.wasZ = r.position.z;
    this.framed = !!this.cam && !cut;
    if (this.framed) this.frame.setFromProjectionMatrix(this.m.multiplyMatrices(this.cam!.projectionMatrix, this.cam!.matrixWorldInverse));
    // Turning sweeps the far edge of the picture along quickest: allow for the last frame's turn again, and for what the turn can gain in this one.
    this.swing = Math.abs(turnTo(this.wasYaw, VIEW.yaw)) + Math.abs(turnTo(VIEW.yaw, p.h + Math.PI)) * (CFG.camera.turnRate * dt) ** 2; this.wasYaw = VIEW.yaw;
    this.views.forEach(FREE);
    for (const c of ctx.chasers) this.chaser(ctx, c, a, dt);
    for (const v of ctx.vehicles) this.vehicle(v, a, dt);
    this.views.forEach(this.drop);
  }

  private drop = (v: View, k: object): void => {
    if (v.used) return;
    v.rig.root.removeFromParent(); // hidden is not enough: three.js still walks every bone of a hidden rig
    const key = this.keys.get(k)!, list = this.pool.get(key);
    if (list) list.push(v.rig); else this.pool.set(key, [v.rig]);
    this.views.delete(k); this.keys.delete(k);
  };

  /** The warm-up's cast joins the pool, so the first cop, uncle or bus of a ride is one the driver has met. */
  private stock(): void {
    this.stocked = true;
    for (const { rig, key } of spareRigs()) { rig.root.removeFromParent(); const list = this.pool.get(key); if (list) list.push(rig); else this.pool.set(key, [rig]); }
  }

  private keys = new Map<object, string>();
  private fx = 0; private fz = 0; private farZ = FAR_Z;
  private cam: THREE.Camera | null = null; private framed = false; private wasX = 1e9; private wasZ = 0; private wasYaw = 0; private swing = 0;
  private frame = new THREE.Frustum(); private m = new THREE.Matrix4(); private ball = new THREE.Sphere();
  /**
   * Sleeping packs, distant traffic and anybody out of frame leave the scene until they matter: no bones, no matrices.
   * Returns the seconds to move the rig on by, or -1 to leave it alone.
   */
  private due(v: View, b: { x: number; y: number; z: number }, dt: number): number {
    const root = v.rig.root;
    const dx = b.x - this.fx, dz = b.z - this.fz, side = Math.abs(across(dx, dz)), down = Math.abs(downward(dx, dz));
    if (side > FAR_X || down > this.farZ) { if (root.parent) root.removeFromParent(); v.owed = 0; return -1; }
    v.owed += dt;
    this.ball.center.set(b.x, b.y, b.z); this.ball.radius = v.reach + (side + down) * this.swing;
    if (this.framed && !this.frame.intersectsSphere(this.ball)) {
      if (root.parent) root.removeFromParent();
      if (++v.tick % REST) return -1;
    } else if (!root.parent) this.group.add(root);
    const t = v.owed; v.owed = 0; return t;
  }
  private get(o: object, kind: RigKind, colour: number | undefined, h: number): View {
    let v = this.views.get(o);
    if (!v) {
      const key = rigKey(kind, colour);
      const rig = this.pool.get(key)?.pop() ?? makeRig(kind, colour);
      let reach = 0;
      rig.root.traverse((q) => { const mesh = q as THREE.SkinnedMesh; if (mesh.isSkinnedMesh && mesh.boundingSphere) reach = Math.max(reach, (mesh.boundingSphere.center.length() + mesh.boundingSphere.radius) * mesh.scale.x); });
      v = { rig, pose: { ...REST_POSE }, used: true, h, reach: reach * (1 + CAST) + SPARE, owed: 0, tick: this.views.size };
      this.views.set(o, v); this.keys.set(o, key);
    }
    v.used = true;
    return v;
  }

  private chaser(ctx: GameCtx, c: Chaser, a: number, dt: number): void {
    if (c.dead) return;
    const v = this.get(c, CHASER_RIG[c.kind], undefined, c.h);
    if ((dt = this.due(v, c, dt)) < 0) { if (!v.owed) v.h = c.h; return; }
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
    if ((dt = this.due(v, b, dt)) < 0) { if (!v.owed) v.h = b.h; return; }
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
