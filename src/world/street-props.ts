import * as THREE from 'three';
import type { GameCtx } from '../types';
import { propGeometry, type PropKind } from '../render/models';
import { castCoarse, withCoarse } from '../render/models-lod';
import { FRAME } from './frame';
import { VIEW, across, downward, turnTo } from '../game/view';
import { printMaterial } from '../render/print';
import { Rng } from '../game/rng';
import { clamp, hyp, lerp } from '../game/math';
import { COLS, ROWS, colX, rowZ, type WorldMap } from './map';
import { sendFirst, type Walker } from './street-crowd';
import type { RailVehicle } from './traffic';

const KINDS = ['crate', 'cone', 'chair', 'drum', 'pot', 'barrier', 'fruitcart', 'umbrella', 'bench'] as const;
export type Breakable = (typeof KINDS)[number];

interface Shape { r: number; hh: number; hw: number; /** how far a hit throws it */ fly: number; bounce: number }
const SHAPES: Record<Breakable, Shape> = {
  crate: { r: 0.42, hh: 0.33, hw: 0.36, fly: 1, bounce: 0.35 },
  cone: { r: 0.3, hh: 0.36, hw: 0.24, fly: 1.15, bounce: 0.5 },
  chair: { r: 0.36, hh: 0.46, hw: 0.33, fly: 1.2, bounce: 0.45 },
  drum: { r: 0.4, hh: 0.47, hw: 0.38, fly: 0.85, bounce: 0.4 },
  pot: { r: 0.4, hh: 0.36, hw: 0.4, fly: 0.7, bounce: 0.2 },
  barrier: { r: 0.6, hh: 0.5, hw: 0.32, fly: 0.8, bounce: 0.3 },
  fruitcart: { r: 0.95, hh: 0.85, hw: 0.75, fly: 0.5, bounce: 0.15 },
  umbrella: { r: 0.4, hh: 1.35, hw: 1.0, fly: 0.95, bounce: 0.3 },
  bench: { r: 0.7, hh: 0.5, hw: 0.38, fly: 0.6, bounce: 0.2 },
};

const WIDEST = Math.max(...Object.values(SHAPES).map((s) => s.r));
const REST = 0, FUSE = 1, FLYING = 2, DEBRIS = 3;

interface Prop {
  kind: Breakable; shape: Shape;
  x0: number; y0: number; z0: number; h0: number;
  x: number; y: number; z: number; rx: number; ry: number; rz: number;
  vx: number; vy: number; vz: number; wx: number; wy: number; wz: number;
  state: number; fuse: number; stack: number; on: boolean; roadwork: boolean; age: number;
  m: THREE.Matrix4;
  /** x, y, z and the three turns one step ago, while it flies: it is drawn in between */
  was: Float64Array;
  /** place in the list, and the tile it is filed under */
  n: number; cell: number;
}

const G = 22;

/** Everything on the pavement that is more fun broken. */
export class Furniture {
  readonly group = new THREE.Group();
  private props: Prop[] = [];
  private live: Prop[] = [];
  private meshes = new Map<Breakable, THREE.InstancedMesh>();
  private stacks = 0;
  private rng = new Rng(77);
  private e = new THREE.Euler(0, 0, 0, 'YXZ'); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private one = new THREE.Vector3(1, 1, 1); private c = new THREE.Vector3(); private held = new THREE.Matrix4();
  private beat = 0;

  constructor(private map: WorldMap) { this.furnish(); }

  build(): void {
    for (const k of KINDS) {
      const n = this.props.filter((p) => p.kind === k).length + (k === 'umbrella' ? 8 : 0);
      const geo = withCoarse(propGeometry(k as PropKind), 0.15), mesh = new THREE.InstancedMesh(geo, printMaterial(), Math.max(1, n));
      castCoarse(mesh, geo.drawRange.count, geo.userData.cast as number);
      mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.meshes.set(k, mesh); this.group.add(mesh);
    }
  }

  // ------------------------------------------------------------ placing

  private put(kind: Breakable, x: number, z: number, h: number, y = 0, stack = 0, roadwork = false): void {
    const p: Prop = { kind, shape: SHAPES[kind], x0: x, y0: y, z0: z, h0: h, x, y, z, rx: 0, ry: h, rz: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, state: REST, fuse: 0, stack, on: !roadwork, roadwork, age: 0, m: new THREE.Matrix4(), was: new Float64Array(6), n: this.props.length, cell: -1 };
    this.pose(p); this.props.push(p); this.file(p);
  }

  /** Standing props by tile, so a chaser only asks about the ones beside it. Things in the air are refiled as they are needed. */
  private cells: Prop[][] = Array.from({ length: COLS * ROWS }, () => []);
  private cellOf(x: number, z: number): number { return clamp(this.map.row(z), 0, ROWS - 1) * COLS + clamp(this.map.col(x), 0, COLS - 1); }
  private file(p: Prop): void {
    const c = this.cellOf(p.x, p.z); if (c === p.cell) return;
    if (p.cell >= 0) { const old = this.cells[p.cell]; old.splice(old.indexOf(p), 1); }
    p.cell = c; this.cells[c].push(p);
  }

  private clear(x: number, z: number, r: number): boolean {
    const m = this.map;
    for (const k of m.ramps) if (hyp(k.x - x, k.z - z) < 9 + r) return false;
    for (const b of m.extras) if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) return false;
    for (const s of [...m.pickups, ...m.drops]) if (hyp(s.x - x, s.z - z) < 4.5 + r || hyp(s.doorX - x, s.doorZ - z) < 3.2 + r) return false;
    for (const b of m.breakers) if (Math.abs(b.x - x) < 5.6 && Math.abs(b.z - z) < 5.6 && Math.abs(b.axis === 'x' ? b.x - x : b.z - z) < 2 + r) return false;
    return hyp(m.spawn.x - x, m.spawn.z - z) > 9;
  }

  /** A crate pyramid. There is no reason to ride through it, and everyone does. */
  private pyramid(x: number, z: number, h: number, base = 3): void {
    const id = ++this.stacks, c = Math.cos(h), s = -Math.sin(h);
    for (let row = 0; row < base; row++) for (let i = 0; i < base - row; i++) {
      const o = (i - (base - row - 1) / 2) * 0.86;
      this.put('crate', x + c * o, z + s * o, h + this.rng.range(-0.12, 0.12), row * 0.65, id);
    }
  }

  private cluster(kinds: string, x: number, z: number, ax: number, az: number, inX: number, inZ: number): void {
    // (ax, az) runs along the kerb, (inX, inZ) points into the road, h faces the road.
    const r = this.rng, h = Math.atan2(inX, inZ), at = (k: Breakable, along: number, out: number, turn = 0, y = 0, stack = 0) => this.put(k, x + ax * along + inX * out, z + az * along + inZ * out, h + turn, y, stack);
    switch (kinds) {
      case 'pots': { const n = r.int(2, 3); for (let i = 0; i < n; i++) at('pot', (i - (n - 1) / 2) * 1.35, 0, r.range(0, 6)); break; }
      case 'chairs': at('chair', -0.6, 0, 0.3); at('chair', 0.5, 0.05, -0.35); if (r.chance(0.5)) at('chair', 1.4, 0.2, -0.7); break;
      case 'drums': at('drum', -0.45, 0); at('drum', 0.45, 0.1); if (r.chance(0.4)) at('drum', 0, 0.05, 0, 0.95, 0); break;
      case 'bench': at('bench', 0, 0); break;
      case 'cones': at('cone', -0.8, 0.2); at('cone', 0.1, 0.35); at('cone', 1, 0.2); break;
      case 'crates': this.pyramid(x, z, h, 2); break;
      case 'fruit': at('fruitcart', 0, 0.35, r.range(-0.12, 0.12)); at('crate', 1.75, 0.1, 0.2); if (r.chance(0.6)) at('pot', -1.8, 0.1); break;
      case 'shade': at('umbrella', 0, 0.3); at('crate', -0.75, 0.35, 0.3); at('crate', 0.8, 0.2, -0.2); at('chair', 0.1, -0.35, 0.1); break;
    }
  }

  private furnish(): void {
    const m = this.map, r = this.rng, dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const menu: Record<string, string[]> = {
      '.': ['pots', 'chairs', 'drums', 'bench', 'crates', 'cones', 'pots', 'fruit'], c: ['pots', 'pots', 'chairs', 'bench', 'drums'],
      m: ['fruit', 'shade', 'crates', 'fruit', 'shade', 'pots', 'drums'], '=': ['bench', 'cones', 'drums', 'pots', 'crates'],
      o: ['pots', 'pots', 'chairs', 'crates', 'fruit', 'bench'], q: ['crates', 'drums', 'crates', 'drums', 'bench'],
    };
    const odds: Record<string, number> = { '.': 0.46, c: 0.6, m: 0.85, '=': 0.4, o: 0.6, q: 0.7 };
    for (let row = 1; row < ROWS - 1; row++) for (let col = 3; col < COLS; col++) {
      const ch = m.char(col, row);
      if (!(ch in menu)) continue;
      for (const [dx, dz] of dirs) {
        if (!m.solid(col + dx, row + dz) || 'v~wka'.includes(m.char(col + dx, row + dz)) || !r.chance(odds[ch])) continue;
        const ax = dz ? 1 : 0, az = dx ? 1 : 0, along = r.range(-2.6, 2.6), out = ch === 'm' ? 4.75 : 5.25;
        const x = colX(col) + dx * out + ax * along, z = rowZ(row) + dz * out + az * along;
        if (!this.clear(x, z, 1)) continue;
        this.cluster(r.pick(menu[ch]), x, z, ax, az, -dx, -dz);
      }
    }
    // Stacks set where a rider has to choose to hit them.
    for (const [c, w, h, n] of [[12.6, 16.6, 0, 3], [5, 17.6, 1.2, 3], [10.5, 21.4, 0.5, 3], [4.5, 20.6, 0, 3], [13, 9.2, Math.PI / 2, 3], [17.5, 19.6, 0, 3], [19, 4.6, 0.8, 3], [2, 11.4, 0, 3], [2, 20.4, 0, 3], [26.6, 13.1, Math.PI / 2, 2], [4.6, 13.05, 0, 2], [11, 37.4, 0.4, 3], [8.5, 35.6, 0, 3], [36.6, 37.4, 1, 3], [29.4, 25.6, 0.3, 3], [41, 9.9, 1.57, 3], [33.4, 4.2, 0, 3], [30, 37.9, 0.5, 3]] as const) {
      const x = colX(c), z = rowZ(w); if (this.clear(x, z, 1.5)) this.pyramid(x, z, h, n);
    }
    // Road works on the northbound kerb lane of the avenue.
    for (const z of [66, 48]) for (const o of [-1.15, 1.15]) this.put('barrier', -7 + o, z, 0, 0, 0, true);
    for (let i = 0; i < 6; i++) this.put('cone', -4.9, 63.5 - i * 2.6, 0, 0, 0, true);
    for (const z of [60, 54]) this.put('drum', -7.4, z, 0, 0, 0, true);
  }

  // ------------------------------------------------------------ run

  private close: Prop[] = []; private look = 0;

  reset(roadwork = false): void {
    this.live.length = 0; this.look = 0; this.moved = true;
    for (const p of this.props) {
      p.x = p.x0; p.y = p.y0; p.z = p.z0; p.rx = p.rz = 0; p.ry = p.h0; p.vx = p.vy = p.vz = p.wx = p.wy = p.wz = 0; p.state = REST; p.on = !p.roadwork || roadwork; this.pose(p); this.file(p);
    }
  }
  roadwork(on: boolean): void { for (const p of this.props) if (p.roadwork) p.on = on; this.moved = true; }

  step(ctx: GameCtx, dt: number): void {
    const pl = ctx.player;
    // Only what the rider could reach before the next look round: a tenth of a second at full nitro is three metres.
    if (this.look-- <= 0) { this.look = 11; this.gather(pl.x, pl.z); }
    if (pl.y < 1.2) for (let i = 0; i < this.close.length; i++) {
      const p = this.close[i], dx = p.x - pl.x, dz = p.z - pl.z, rr = p.shape.r + pl.r;
      if (dx * dx + dz * dz > rr * rr || !p.on || p.state === FLYING || p.y > 1.2) continue;
      const sp = pl.speed;
      if (sp > 4) {
        if (p.state === DEBRIS) { this.launch(ctx, p, dx, dz, pl.vx * 0.7, pl.vz * 0.7, 0.6, false); continue; }
        pl.vx *= 0.94; pl.vz *= 0.94;
        this.launch(ctx, p, dx, dz, pl.vx, pl.vz, 1, true);
      } else { // too slow to break it: shove it along
        const d = hyp(dx, dz) || 1, k = (rr - d) / d;
        this.slideTo(p, p.x + dx * k, p.z + dz * k);
      }
    }
    // Chasers and sliding vehicles smash things too; a few looks a second is plenty.
    if (++this.beat % 5 === 0) {
      const { chasers, vehicles } = ctx;
      for (let i = 0; i < chasers.length; i++) { const c = chasers[i]; if (!c.dead && c.kind !== 'dogs' && c.vx * c.vx + c.vz * c.vz > 16) this.strike(ctx, c.x, c.z, c.r, c.vx, c.vz); }
      for (let i = 0; i < vehicles.length; i++) { const v = vehicles[i]; if ((v as RailVehicle).loose && v.vx * v.vx + v.vz * v.vz > 12) {
        const ox = Math.sin(v.h) * v.halfLen, oz = Math.cos(v.h) * v.halfLen;
        this.strike(ctx, v.x + ox, v.z + oz, v.r, v.vx, v.vz); this.strike(ctx, v.x - ox, v.z - oz, v.r, v.vx, v.vz);
      } }
    }
    if (this.live.length) this.moved = true;
    for (let i = this.live.length - 1; i >= 0; i--) if (!this.fly(ctx, this.live[i], dt)) { this.live[i] = this.live[this.live.length - 1]; this.live.pop(); }
  }

  /** Everything within nine metres, on its feet or not, in the order it was put out. */
  private gather(x: number, z: number): void {
    const { close } = this; close.length = 0;
    for (const p of this.live) this.file(p);
    const a = this.cellOf(x - 9, z - 9), b = this.cellOf(x + 9, z + 9), wide = (b % COLS) - (a % COLS);
    for (let row = a; row <= b; row += COLS) for (let c = row; c <= row + wide; c++) for (const p of this.cells[c]) if (Math.abs(p.x - x) < 9 && Math.abs(p.z - z) < 9) close.push(p);
    close.sort((p, q) => p.n - q.n);
  }

  private strike(ctx: GameCtx, x: number, z: number, r: number, vx: number, vz: number): void {
    const { struck } = this, far = WIDEST + r + 0.15, a = this.cellOf(x - far, z - far), b = this.cellOf(x + far, z + far), wide = (b % COLS) - (a % COLS);
    struck.length = 0;
    for (let row = a; row <= b; row += COLS) for (let c = row; c <= row + wide; c++) {
      const cell = this.cells[c];
      for (let i = 0; i < cell.length; i++) {
        const p = cell[i]; if (p.state !== REST || !p.on || p.y > 1.4) continue;
        const dx = p.x - x, dz = p.z - z, rr = p.shape.r + r + 0.15;
        if (dx * dx + dz * dz < rr * rr) struck.push(p);
      }
    }
    if (!struck.length) return;
    if (struck.length > 1) struck.sort((p, q) => p.n - q.n);
    for (const p of struck) if (p.state === REST) this.launch(ctx, p, p.x - x, p.z - z, vx, vz, 0.9, true); // one may have set off the next
  }

  private struck: Prop[] = [];

  private slideTo(p: Prop, x: number, z: number): void {
    if (this.map.tileAt(x, z) < 0) return;
    p.x = x; p.z = z; this.pose(p); this.file(p); this.moved = true;
  }

  private launch(ctx: GameCtx, p: Prop, dx: number, dz: number, vx: number, vz: number, k: number, loud: boolean): void {
    const r = this.rng, d = hyp(dx, dz) || 1, sp = hyp(vx, vz), f = p.shape.fly * k;
    p.vx = (vx * r.range(0.75, 1.15) + (dx / d) * sp * 0.35) * f; p.vz = (vz * r.range(0.75, 1.15) + (dz / d) * sp * 0.35) * f;
    p.vy = (2.2 + sp * r.range(0.16, 0.34)) * f;
    // Tumble about the axis across the direction of travel, plus a bit of nonsense.
    const spin = clamp(sp * 0.7, 3, 13) * f;
    const c = Math.cos(p.ry), s = Math.sin(p.ry), fx = (vx * c - vz * s) / (sp || 1), fz = (vx * s + vz * c) / (sp || 1);
    p.wx = fz * spin * r.range(0.7, 1.2); p.wz = -fx * spin * r.range(0.7, 1.2); p.wy = r.range(-6, 6) * f;
    const fresh = p.state === REST || p.state === FUSE;
    if (p.state !== FLYING && !this.live.includes(p)) this.live.push(p);
    p.state = FLYING; p.age = 0; this.moved = true;
    const w = p.was; w[0] = p.x; w[1] = p.y; w[2] = p.z; w[3] = p.rx; w[4] = p.ry; w[5] = p.rz;
    if (!loud || !fresh) return;
    ctx.bus.emit('propBreak', { x: p.x, z: p.z, vx, vz, kind: p.kind });
    if (!p.stack) return;
    // The rest of the stack goes a beat later, one after another: pop, pop, pop.
    let n = 0;
    for (const o of this.props) if (o.stack === p.stack && o.state === REST) { o.state = FUSE; o.fuse = 0.02 + n++ * 0.035; o.vx = vx * 0.75; o.vz = vz * 0.75; this.live.push(o); }
  }

  /** Returns false once it has come to rest. */
  private fly(ctx: GameCtx, p: Prop, dt: number): boolean {
    if (p.state === FUSE) {
      p.fuse -= dt;
      if (p.fuse <= 0) { const { vx, vz } = p; const s = p.stack; p.stack = 0; this.launch(ctx, p, this.rng.range(-1, 1), this.rng.range(-1, 1), vx, vz, 0.8, true); p.stack = s; }
      return true;
    }
    if (p.state !== FLYING) return false;
    const w = p.was; w[0] = p.x; w[1] = p.y; w[2] = p.z; w[3] = p.rx; w[4] = p.ry; w[5] = p.rz;
    p.age += dt;
    p.vy -= G * dt;
    const nx = p.x + p.vx * dt, nz = p.z + p.vz * dt;
    if (this.map.tileAt(nx, p.z) < 0) { p.vx *= -0.45; p.wz *= -0.7; } else p.x = nx;
    if (this.map.tileAt(p.x, nz) < 0) { p.vz *= -0.45; p.wx *= -0.7; } else p.z = nz;
    p.y += p.vy * dt;
    p.rx += p.wx * dt; p.ry += p.wy * dt; p.rz += p.wz * dt;
    if (p.y <= 0) {
      p.y = 0;
      if (p.vy < -2.4) { p.vy *= -p.shape.bounce; p.vx *= 0.72; p.vz *= 0.72; p.wx *= 0.65; p.wz *= 0.65; p.wy *= 0.7; }
      else {
        // On the ground: scrape to a stop and fall onto the nearest face.
        p.vy = 0;
        const drag = Math.exp(-4.5 * dt); p.vx *= drag; p.vz *= drag; p.wy *= Math.exp(-5 * dt);
        const flat = Math.PI / 2, tx = Math.round(p.rx / flat) * flat, tz = Math.round(p.rz / flat) * flat, k = 1 - Math.exp(-13 * dt);
        p.wx = p.wz = 0; p.rx += (tx - p.rx) * k; p.rz += (tz - p.rz) * k;
        if (p.vx * p.vx + p.vz * p.vz < 0.05 && Math.abs(tx - p.rx) + Math.abs(tz - p.rz) < 0.02) { p.state = DEBRIS; this.pose(p); this.file(p); return false; }
      }
    }
    return true;
  }

  /** back: how far towards the step before, for what is in the air. */
  private pose(p: Prop, back = 0): void {
    // Turns about its middle; how high the middle sits depends on which way up it is.
    const w = p.was, rx = lerp(p.rx, w[3], back), ry = lerp(p.ry, w[4], back), rz = lerp(p.rz, w[5], back);
    const { hh, hw } = p.shape, up = Math.abs(Math.cos(rx) * Math.cos(rz));
    this.e.set(rx, ry, rz); this.q.setFromEuler(this.e);
    this.c.set(0, -hh, 0).applyQuaternion(this.q);
    this.p.set(lerp(p.x, w[0], back) + this.c.x, lerp(p.y, w[1], back) + hh * up + hw * (1 - up) + this.c.y, lerp(p.z, w[2], back) + this.c.z);
    p.m.compose(this.p, this.q, this.one);
  }

  /** Something has been knocked, or the drawn set is stale for another reason. */
  private moved = true;
  /** Where the picture was, and how it was turned, when the drawn set was last chosen. */
  private drawnX = 1e9; private drawnZ = 0; private drawnYaw = 0; private drawnTall = 0;

  /**
   * Furniture stands still, so the set in the picture is chosen with a few metres to spare and only chosen again, and only
   * sent to the graphics chip again, once the picture has used those up or something has been knocked. `band` carries umbrellas.
   */
  draw(cx: number, cz: number, band: readonly Walker[]): void {
    const { tall } = FRAME, slack = 4, yaw = VIEW.yaw;
    if (this.moved || this.live.length || tall !== this.drawnTall || hyp(cx - this.drawnX, cz - this.drawnZ) + Math.abs(turnTo(this.drawnYaw, yaw)) * hyp(60, 46 * tall) > slack) {
      this.moved = false; this.drawnX = cx; this.drawnZ = cz; this.drawnYaw = yaw; this.drawnTall = tall;
      for (const m of this.meshes.values()) m.count = 0;
      const { props } = this;
      for (let i = 0; i < props.length; i++) {
        const p = props[i]; if (!p.on) continue;
        const dx = p.x - cx, dz = p.z - cz, down = downward(dx, dz);
        if (down > 30 * tall + slack || down < -46 * tall - slack || Math.abs(across(dx, dz)) > 60 + slack) continue;
        if (p.state === FLYING) this.pose(p, 1 - FRAME.mix);
        const m = this.meshes.get(p.kind)!; p.m.toArray(m.instanceMatrix.array as Float32Array, m.count++ * 16);
      }
      this.standing = this.meshes.get('umbrella')!.count;
      for (const m of this.meshes.values()) if (m.count) sendFirst(m.instanceMatrix, m.count);
    }
    const u = this.meshes.get('umbrella')!; u.count = this.standing;
    for (let i = 0; i < band.length && u.count < this.standing + 8; i++) {
      const g = band[i]; if (Math.abs(across(g.x - cx, g.z - cz)) > 62) continue;
      // Held by somebody who is drawn between two steps, so the shade is too.
      const dx = g.px - g.x, dz = g.pz - g.z, back = dx * dx + dz * dz > 0.25 ? 0 : 1 - FRAME.mix;
      this.held.makeRotationZ(lerp(g.roll, g.was[2], back) * 0.8).setPosition(g.x + dx * back + 0.35, 0.55 + lerp(g.y, g.py, back), g.z + dz * back); this.held.toArray(u.instanceMatrix.array as Float32Array, u.count++ * 16);
    }
    if (u.count > this.standing) sendFirst(u.instanceMatrix, u.count);
    for (const m of this.meshes.values()) m.visible = m.count > 0;
  }
  /** umbrellas on the pavement in the drawn set; the ones in people's hands come after them */
  private standing = 0;
  get count(): number { return this.props.length; }
}
