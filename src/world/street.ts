import * as THREE from 'three';
import type { Body, Condition, GameCtx, System } from '../types';
import { CFG, COLOURS } from '../game/config';
import { Rng } from '../game/rng';
import { across, downward } from '../game/view';
import { makeRig, REST_POSE, type Rig } from '../render/models';
import { inkMaterial } from '../render/print';
import { collideBodies } from './collide';
import { HALF_H, SOUTH, colX, rowZ } from './map';
import { Crowd, sendFirst } from './street-crowd';
import { AMBIENT, CUSTOMERS, People, type Person } from './street-people';
import { Furniture } from './street-props';
import { HAZARDS } from './traffic-lanes';
import type { RailVehicle } from './traffic';
import { hyp, lerp, lerpAngle } from '../game/math';
import { FRAME } from './frame';

/** Kerbside spots where a cow would plausibly decide to live. */
const COW_SPOTS: readonly (readonly [number, number, number])[] = [
  [colX(6), rowZ(7) + 3.5, 1.3], [colX(18), rowZ(7) - 3.5, -1.5], [colX(18.5), rowZ(18) + 3.5, 1.8], [colX(3) + 3.5, rowZ(9), 0.3], [colX(3) - 3.5, rowZ(20.5), 3], [colX(19) - 3.5, rowZ(20.4), 0.2],
  [colX(18), rowZ(22) - 3.5, 1.4], [colX(8), rowZ(25) + 3.5, -1.2], [colX(27) - 3.5, rowZ(5), 2.8], [colX(10.5), rowZ(1) + 3.5, 1.2], [colX(20), rowZ(27) - 3.5, -1.7],
  [colX(38), rowZ(22) - 3.5, 1.4], [colX(42) - 3.5, rowZ(7), 0.2], [colX(33), rowZ(1) + 3.5, 1.3], [colX(27) + 3.5, rowZ(36), 3], [colX(24.5), rowZ(37) - 3.5, -1.5], [colX(31), rowZ(40) + 3.5, 1.2],
];
const TRAIN = { x: colX(23), y: 7, speed: 24, coaches: 4, pitch: 18.7, reach: 215, mid: (SOUTH - HALF_H) / 2 };
/** where the lamps sit on each kind of vehicle: rear, front, half width, height */
const LAMPS: Record<string, readonly [number, number, number, number]> = {
  car: [-1.92, 1.88, 0.66, 0.78], auto: [-1.32, 1.1, 0.48, 0.72], bus: [-4.08, 4.05, 1.0, 1.0], tempo: [-2.35, 2.2, 0.75, 0.85], bike: [-1.0, 0.85, 0.12, 0.85], cyclist: [-0.95, 0.8, 0.05, 0.7],
};
const MAX_LAMPS = 220;

/** Street life: breakable furniture, pedestrians, the cow, the passing train. Simulation and view together. */
export class StreetLife implements System {
  readonly group = new THREE.Group();
  trainOn = false; trainX = TRAIN.x; trainZ = 0;
  private furniture: Furniture | null = null; private people: People | null = null; private crowd: Crowd | null = null;
  private cow: Body = { x: 0, z: 0, h: 0, y: 0, vy: 0, vx: 0, vz: 0, px: 0, pz: 0, ph: 0, py: 0, r: 0.95, mass: 1e6 };
  private cowRig: Rig | null = null; private cowAt = -9; private cowPose = { ...REST_POSE, rest: true };
  private coaches: Rig[] = []; private trainPose = { ...REST_POSE, speed: TRAIN.speed }; private trainDir = 1; private trainIn = 9;
  private lamps: THREE.InstancedMesh | null = null;
  private cond: Condition = 'clear_evening'; private rng = new Rng(3); private wired = false;
  private m = new THREE.Matrix4(); private col = new THREE.Color();
  private lampInk = { red: new THREE.Color(COLOURS.danger), amber: new THREE.Color(COLOURS.marigold), cream: new THREE.Color(COLOURS.cream), ball: new THREE.Color(COLOURS.terracotta) };

  /** Built after loadModels() resolves. */
  build(ctx: GameCtx): void {
    this.ready(ctx);
    this.furniture!.build(); this.group.add(this.furniture!.group);
    this.crowd = new Crowd(AMBIENT + CUSTOMERS); this.group.add(this.crowd.group);
    this.cowRig = makeRig('cow'); this.group.add(this.cowRig.root);
    for (let i = 0; i < TRAIN.coaches; i++) { const c = makeRig('train'); c.root.visible = false; this.coaches.push(c); this.group.add(c.root); }
    const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), inkMaterial(0xffffff), MAX_LAMPS);
    lamps.frustumCulled = false; lamps.count = 0; lamps.instanceMatrix.setUsage(THREE.DynamicDrawUsage); lamps.setColorAt(0, this.col); lamps.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    this.lamps = lamps; this.group.add(lamps);
  }

  private ready(ctx: GameCtx): void {
    this.furniture ??= new Furniture(ctx.map); this.people ??= new People(ctx.map);
    if (this.wired) return;
    this.wired = true;
    ctx.bus.on('horn', (e) => this.people!.horn(e.x, e.z, e.radius));
    ctx.bus.on('orderDone', (e) => this.people!.delivered(e.result.delivered));
  }

  reset(ctx: GameCtx): void {
    this.ready(ctx);
    this.rng = new Rng(ctx.run.seed ^ 0x77); this.cond = 'clear_evening';
    const old = this.cow.x, s = ctx.map.spawn;
    for (let i = 0; i < 20; i++) { const [x, z, h] = this.rng.pick(COW_SPOTS); this.cow.x = x; this.cow.z = z; this.cow.h = h; if (x !== old && hyp(x - s.x, z - s.z) > 25) break; }
    this.cowAt = -9;
    HAZARDS.length = 0; HAZARDS.push({ x: this.cow.x, z: this.cow.z, r: 1.0 });
    this.furniture!.reset(); this.people!.reset(ctx);
    this.trainOn = false; this.trainIn = this.rng.range(6, 14);
  }

  private condition(c: Condition): void {
    this.cond = c;
    if (c === 'road_work') { this.furniture!.roadwork(true); for (const z of [66, 60, 54, 48]) HAZARDS.push({ x: -7, z, r: 1.3 }); }
    if (c === 'wedding_season') this.people!.startWedding();
    if (c === 'match_day') this.people!.startMatch();
  }

  step(ctx: GameCtx, dt: number): void {
    if (!this.people) this.reset(ctx);
    if (ctx.run.condition !== this.cond) this.condition(ctx.run.condition);
    this.furniture!.step(ctx, dt); this.people!.step(ctx, dt);
    this.moo(ctx); this.train(dt);
  }

  private moo(ctx: GameCtx): void {
    const c = this.cow, p = ctx.player;
    if (Math.abs(p.x - c.x) < 3 && Math.abs(p.z - c.z) < 3) {
      const hit = collideBodies(p, c, 0.65);
      if (hit && hit.speed > 2 && ctx.time - this.cowAt > 0.4) {
        this.cowAt = ctx.time;
        ctx.bus.emit('impact', { x: hit.x, z: hit.z, strength: hit.speed, with: 'cow', nx: hit.nx, nz: hit.nz, heavy: hit.speed > CFG.scooter.heavyHit });
      }
    }
    for (let i = 0; i < ctx.chasers.length; i++) { const k = ctx.chasers[i]; if (Math.abs(k.x - c.x) < 3 && Math.abs(k.z - c.z) < 3 && !k.dead) collideBodies(k, c, 0.3); }
    c.vx = c.vz = 0;
  }

  private train(dt: number): void {
    const len = TRAIN.coaches * TRAIN.pitch;
    if (!this.trainOn) {
      if ((this.trainIn -= dt) > 0) return;
      this.trainOn = true; this.trainDir = this.rng.chance(0.5) ? 1 : -1; this.trainZ = TRAIN.mid - this.trainDir * (TRAIN.reach + len / 2);
    }
    this.trainZ += this.trainDir * TRAIN.speed * dt;
    if ((this.trainZ - TRAIN.mid) * this.trainDir > TRAIN.reach + len / 2) { this.trainOn = false; this.trainIn = this.rng.range(35, 50) - (TRAIN.reach * 2 + len) / TRAIN.speed; }
  }

  /** Once per rendered frame. */
  update(ctx: GameCtx, dt: number): void {
    if (!this.crowd || !this.people) return;
    const p = ctx.player, cx = p.x + p.vx * CFG.camera.lookAhead, cz = p.z + p.vz * CFG.camera.lookAhead, { held } = this;
    held.length = 0;
    if (this.people.wedding) for (const g of this.people.list) if (g.role === 'guest' && g.job % 4 === 0 && g.state === 'field') held.push(g);
    this.furniture!.draw(cx, cz, held); this.crowd.draw(this.people.list, cx, cz);
    const c = this.cowRig!.root; c.position.set(this.cow.x, 0, this.cow.z); c.rotation.y = this.cow.h;
    const mx = this.cow.x - cx, mz = this.cow.z - cz; c.visible = Math.abs(across(mx, mz)) < 60 && Math.abs(downward(mx, mz)) < 50 * FRAME.tall;
    this.cowPose.alert = ctx.time - this.cowAt < 1.2 ? 1 : 0;
    if (c.visible) this.cowRig!.update(this.cowPose, dt);
    const nose = this.trainZ - this.trainDir * TRAIN.speed * (1 - FRAME.mix) / CFG.sim.hz;
    for (let i = 0; i < this.coaches.length; i++) {
      const r = this.coaches[i], z = nose + (i - (TRAIN.coaches - 1) / 2) * TRAIN.pitch * -this.trainDir;
      r.root.visible = this.trainOn && Math.abs(z - TRAIN.mid) < TRAIN.reach - 9 && Math.abs(downward(TRAIN.x - cx, z - cz)) < 75 * FRAME.tall && Math.abs(across(TRAIN.x - cx, z - cz)) < 75;
      if (!r.root.visible) continue;
      r.root.position.set(TRAIN.x, TRAIN.y, z); r.root.rotation.y = this.trainDir > 0 ? 0 : Math.PI; r.update(this.trainPose, dt);
    }
    this.light(ctx, cx, cz);
  }

  private box(n: number, v: { x: number; y: number; z: number }, fx: number, fz: number, ahead: number, side: number, up: number, w: number, h: number, d: number, ink: THREE.Color, turn = 0): number {
    if (n >= MAX_LAMPS) return n;
    const a = Math.atan2(fx, fz) + turn, m = this.m.makeRotationY(a);
    // side: + is the vehicle's left
    m.scale(this.v3.set(w, h, d)).setPosition(v.x + fx * ahead + fz * side, v.y + up, v.z + fz * ahead - fx * side);
    this.lamps!.setMatrixAt(n, m); this.lamps!.setColorAt(n, ink);
    return n + 1;
  }
  private v3 = new THREE.Vector3(); private at = { x: 0, y: 0, z: 0 };
  /** the wedding guests who carry an umbrella */
  private held: Person[] = [];

  /** Brake lamps, indicators and horn marks for every vehicle in shot: one draw call. */
  private light(ctx: GameCtx, cx: number, cz: number): void {
    let n = 0;
    const flash = (ctx.time * 2.6) % 1 < 0.55, ink = this.lampInk, at = this.at, a = FRAME.mix;
    for (let i = 0; i < ctx.vehicles.length; i++) {
      const v = ctx.vehicles[i] as RailVehicle; if (!v.brake && !v.blink && v.honk <= 0) continue;
      const down = downward(v.x - cx, v.z - cz);
      if (Math.abs(across(v.x - cx, v.z - cz)) > 60 || down > 32 * FRAME.tall || down < -48 * FRAME.tall) continue;
      const lamp = LAMPS[v.kind], rear = lamp[0], front = lamp[1], half = lamp[2], up = lamp[3], h = lerpAngle(v.ph, v.h, a), fx = Math.sin(h), fz = Math.cos(h), two = half > 0.2;
      at.x = lerp(v.px, v.x, a); at.y = lerp(v.py, v.y, a); at.z = lerp(v.pz, v.z, a); // bolted to the body as it is drawn
      if (v.brake && v.kind !== 'cyclist') for (let s = two ? -1 : 1; s <= 1; s += 2) n = this.box(n, at, fx, fz, rear, two ? s * half : 0, up, two ? 0.34 : 0.22, 0.2, 0.12, ink.red);
      if (v.blink && flash && v.kind !== 'cyclist') for (let s = -1; s <= 1; s += 2) {
        if (v.blink !== 2 && s !== v.blink) continue;
        const o = s * (half + (two ? 0.2 : 0.3));
        n = this.box(n, at, fx, fz, rear + 0.1, o, up + 0.12, 0.2, 0.2, 0.2, ink.amber); n = this.box(n, at, fx, fz, front - 0.1, o, up + 0.12, 0.2, 0.2, 0.2, ink.amber);
      }
      if (v.honk > 0) { const k = 1 - v.honk / 0.35; for (let s = -1; s <= 1; s++) n = this.box(n, at, fx, fz, front + 0.7 + k * 0.7, s * (0.45 + k * 0.35), up + 0.5, 0.11, 0.11, 0.75 * (1 - k * 0.6), ink.cream, s * 0.55); }
    }
    const b = this.people!.ball;
    if (this.people!.match) {
      at.x = lerp(b.px, b.x, a); at.y = lerp(b.py, b.y, a); at.z = lerp(b.pz, b.z, a);
      if (b.live) n = this.box(n, at, 0, 1, 0, 0, 0.1, 0.24, 0.24, 0.24, ink.ball);
      const bat = this.people!.list[AMBIENT - 1]; if (bat.state === 'field') { // in the batter's hands, as he is drawn
        const h = lerpAngle(bat.was[0], bat.h, a), arm = lerp(bat.was[5], bat.armR, a);
        at.x = lerp(bat.px, bat.x, a); at.y = lerp(bat.py, bat.y, a); at.z = lerp(bat.pz, bat.z, a);
        n = this.box(n, at, Math.sin(h), Math.cos(h), 0.55, -0.2, 0.75 - arm * 0.12, 0.16, 0.16, 1.0, ink.cream, arm * 0.7);
      }
    }
    const l = this.lamps!; l.count = n; l.visible = n > 0; if (n) { sendFirst(l.instanceMatrix, n); sendFirst(l.instanceColor!, n); }
  }
}
