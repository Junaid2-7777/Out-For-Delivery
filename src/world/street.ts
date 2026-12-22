import * as THREE from 'three';
import type { Body, Condition, GameCtx, System } from '../types';
import { CFG, COLOURS } from '../game/config';
import { Rng } from '../game/rng';
import { makeRig, REST_POSE, type Rig } from '../render/models';
import { inkMaterial, printMaterial } from '../render/print';
import { collideBodies } from './collide';
import { colX, rowZ } from './map';
import { Crowd } from './street-crowd';
import { AMBIENT, CUSTOMERS, People, PITCH } from './street-people';
import { Furniture } from './street-props';
import { HAZARDS } from './traffic-lanes';
import type { RailVehicle } from './traffic';

/** Kerbside spots where a cow would plausibly decide to live. */
const COW_SPOTS: readonly (readonly [number, number, number])[] = [
  [colX(6), rowZ(7) + 3.5, 1.3], [colX(18), rowZ(7) - 3.5, -1.5], [colX(18.5), rowZ(18) + 3.5, 1.8], [colX(3) + 3.5, rowZ(9), 0.3], [colX(3) - 3.5, rowZ(20.5), 3], [colX(19) - 3.5, rowZ(20.4), 0.2],
  [colX(18), rowZ(22) - 3.5, 1.4], [colX(8), rowZ(25) + 3.5, -1.2], [colX(27) - 3.5, rowZ(5), 2.8], [colX(10.5), rowZ(1) + 3.5, 1.2], [colX(20), rowZ(27) - 3.5, -1.7],
];
const TRAIN = { x: colX(23), y: 7, speed: 24, coaches: 4, pitch: 18.7, reach: 150 };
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
  private lamps: THREE.InstancedMesh | null = null; private pitch = new THREE.Group();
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
    // The cricket strip and two sets of stumps, laid out only on match day.
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(3, PITCH.half * 2 + 3).rotateX(-Math.PI / 2), printMaterial({ vertexColors: false, color: COLOURS.sand }));
    strip.position.set(PITCH.x, 0.03, PITCH.z); strip.receiveShadow = true; this.pitch.add(strip);
    this.pitch.visible = false; this.group.add(this.pitch);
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
    this.rng = new Rng(ctx.run.seed ^ 0x77); this.cond = 'clear_evening'; this.pitch.visible = false;
    const old = this.cow.x, s = ctx.map.spawn;
    for (let i = 0; i < 20; i++) { const [x, z, h] = this.rng.pick(COW_SPOTS); this.cow.x = x; this.cow.z = z; this.cow.h = h; if (x !== old && Math.hypot(x - s.x, z - s.z) > 25) break; }
    this.cowAt = -9;
    HAZARDS.length = 0; HAZARDS.push({ x: this.cow.x, z: this.cow.z, r: 1.0 });
    this.furniture!.reset(); this.people!.reset(ctx);
    this.trainOn = false; this.trainIn = this.rng.range(6, 14);
  }

  private condition(c: Condition): void {
    this.cond = c;
    if (c === 'road_work') { this.furniture!.roadwork(true); for (const z of [66, 60, 54, 48]) HAZARDS.push({ x: -7, z, r: 1.3 }); }
    if (c === 'wedding_season') this.people!.startWedding();
    if (c === 'match_day') { this.people!.startMatch(); this.pitch.visible = true; }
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
    for (const k of ctx.chasers) if (!k.dead && Math.abs(k.x - c.x) < 3 && Math.abs(k.z - c.z) < 3) collideBodies(k, c, 0.3);
    c.vx = c.vz = 0;
  }

  private train(dt: number): void {
    const len = TRAIN.coaches * TRAIN.pitch;
    if (!this.trainOn) {
      if ((this.trainIn -= dt) > 0) return;
      this.trainOn = true; this.trainDir = this.rng.chance(0.5) ? 1 : -1; this.trainZ = -this.trainDir * (TRAIN.reach + len / 2);
    }
    this.trainZ += this.trainDir * TRAIN.speed * dt;
    if (this.trainZ * this.trainDir > TRAIN.reach + len / 2) { this.trainOn = false; this.trainIn = this.rng.range(35, 50) - (TRAIN.reach * 2 + len) / TRAIN.speed; }
  }

  /** Once per rendered frame. */
  update(ctx: GameCtx, dt: number): void {
    if (!this.crowd || !this.people) return;
    const p = ctx.player, cx = p.x + p.vx * CFG.camera.lookAhead, cz = p.z + p.vz * CFG.camera.lookAhead, held = this.people.carried;
    held.length = 0;
    if (this.people.wedding) for (const g of this.people.list) if (g.role === 'guest' && g.job % 4 === 0 && g.state === 'field') held.push({ x: g.x + 0.35, y: 0.55 + g.y, z: g.z, roll: g.roll * 0.8 });
    this.furniture!.draw(cx, cz, held); this.crowd.draw(this.people.list, cx, cz);
    const c = this.cowRig!.root; c.position.set(this.cow.x, 0, this.cow.z); c.rotation.y = this.cow.h;
    c.visible = Math.abs(this.cow.x - cx) < 60 && Math.abs(this.cow.z - cz) < 50;
    this.cowPose.alert = ctx.time - this.cowAt < 1.2 ? 1 : 0;
    if (c.visible) this.cowRig!.update(this.cowPose, dt);
    for (let i = 0; i < this.coaches.length; i++) {
      const r = this.coaches[i], z = this.trainZ + (i - (TRAIN.coaches - 1) / 2) * TRAIN.pitch * -this.trainDir;
      r.root.visible = this.trainOn && Math.abs(z) < TRAIN.reach - 9 && Math.abs(z - cz) < 75 && Math.abs(TRAIN.x - cx) < 75;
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
  private v3 = new THREE.Vector3();

  /** Brake lamps, indicators and horn marks for every vehicle in shot: one draw call. */
  private light(ctx: GameCtx, cx: number, cz: number): void {
    let n = 0;
    const flash = (ctx.time * 2.6) % 1 < 0.55, ink = this.lampInk;
    for (const v of ctx.vehicles as RailVehicle[]) {
      if (Math.abs(v.x - cx) > 60 || v.z - cz > 32 || v.z - cz < -48) continue;
      const [rear, front, half, up] = LAMPS[v.kind], fx = Math.sin(v.h), fz = Math.cos(v.h), two = half > 0.2;
      if (v.brake && v.kind !== 'cyclist') for (let s = two ? -1 : 1; s <= 1; s += 2) n = this.box(n, v, fx, fz, rear, two ? s * half : 0, up, two ? 0.34 : 0.22, 0.2, 0.12, ink.red);
      if (v.blink && flash && v.kind !== 'cyclist') for (let s = -1; s <= 1; s += 2) {
        if (v.blink !== 2 && s !== v.blink) continue;
        const o = s * (half + (two ? 0.2 : 0.3));
        n = this.box(n, v, fx, fz, rear + 0.1, o, up + 0.12, 0.26, 0.26, 0.26, ink.amber); n = this.box(n, v, fx, fz, front - 0.1, o, up + 0.12, 0.26, 0.26, 0.26, ink.amber);
      }
      if (v.honk > 0) { const k = 1 - v.honk / 0.35; for (let s = -1; s <= 1; s++) n = this.box(n, v, fx, fz, front + 0.7 + k * 0.7, s * (0.45 + k * 0.35), up + 0.5, 0.11, 0.11, 0.75 * (1 - k * 0.6), ink.cream, s * 0.55); }
    }
    const b = this.people!.ball;
    if (this.people!.match) {
      if (b.live) n = this.box(n, b, 0, 1, 0, 0, 0.1, 0.24, 0.24, 0.24, ink.ball);
      for (const e of [-1, 1]) for (let i = -1; i <= 1; i++) { this.v3.set(PITCH.x + i * 0.22, 0.5, PITCH.z + e * PITCH.half); n = this.stump(n, this.v3.x, this.v3.z, ink.cream); }
      const bat = this.people!.list[AMBIENT - 1]; if (bat.state === 'field') n = this.box(n, bat, Math.sin(bat.h), Math.cos(bat.h), 0.55, -0.2, 0.75 - bat.armR * 0.12, 0.16, 0.16, 1.0, ink.cream, bat.armR * 0.7);
    }
    const l = this.lamps!; l.count = n; l.visible = n > 0; l.instanceMatrix.needsUpdate = true; if (l.instanceColor) l.instanceColor.needsUpdate = true;
  }
  private stump(n: number, x: number, z: number, ink: THREE.Color): number {
    if (n >= MAX_LAMPS) return n;
    this.m.makeScale(0.09, 1, 0.09).setPosition(x, 0.5, z); this.lamps!.setMatrixAt(n, this.m); this.lamps!.setColorAt(n, ink);
    return n + 1;
  }
}
