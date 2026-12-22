import * as THREE from 'three';
import type { GameCtx } from '../types';
import { CFG, COLOURS } from '../game/config';
import { angleDelta, clamp, damp, hyp } from '../game/math';
import { Rng } from '../game/rng';
import { across, downward } from '../game/view';
import { FRAME } from './frame';
import type { Walker } from './street-crowd';
import type { RailVehicle } from './traffic';
import { COLS, ROWS, colX, rowZ, type WorldMap } from './map';

type Role = 'walk' | 'customer' | 'guest' | 'cricket';
type State = 'walk' | 'idle' | 'dive' | 'down' | 'fist' | 'flee' | 'wave' | 'cheer' | 'field';

/** A straight stretch of pavement or market lane to stroll along. */
interface Run { axis: 'x' | 'z'; line: number; from: number; to: number; market: boolean }

export interface Person extends Walker {
  id: number; role: Role; state: State; t: number;
  vy: number; vx: number; vz: number;
  run: Run | null; dir: number; pace: number; phase: number;
  /** where this one wants to stand when not strolling */
  homeX: number; homeZ: number; job: number;
  aimH: number;
}

const SHIRTS = [COLOURS.mint, COLOURS.lilac, COLOURS.mustard, COLOURS.peach, COLOURS.sky, COLOURS.terracotta, COLOURS.offwhite, 0x7a5aa8, COLOURS.sea].map((c) => new THREE.Color(c));
const FINERY = [COLOURS.marigold, COLOURS.terracotta, 0x7a5aa8, COLOURS.mustard, COLOURS.sea].map((c) => new THREE.Color(c));
const WHITES = new THREE.Color(COLOURS.offwhite), INKED = new THREE.Color(0x7a5aa8);
const GRAVITY = 17;
export const AMBIENT = 23, CUSTOMERS = 3;
/** centre of the cricket strip painted by the city (city-ground.ts) */
const PITCH = { x: -58, z: 42 };
const FIELD: readonly (readonly [number, number])[] = [[-1, 9.5], [1.2, -20], [0, -11], [-2.4, 8], [-13, -7], [14, -4], [-15, 9], [16, 10], [-7, 17], [8, 17], [3, 12.2]]; // batter, bowler, umpire, runner, fielders, keeper

/** Everybody on foot. Nobody can be run over: they are far too experienced for that. */
export class People {
  readonly list: Person[] = [];
  /** the cricket ball, and whether there is a match on */
  readonly ball = { x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0, live: false };
  match = false; wedding = false;
  private runs: Run[] = [];
  private rng = new Rng(5);
  private tick = 0; private slot = 0; private waiting: { job: string | number | null; phase: string | null; door: string | null } = { job: null, phase: null, door: null }; private over = 0; private chaser = 4; private bat = 0; private march = 0;

  constructor(private map: WorldMap) {
    for (const axis of ['x', 'z'] as const) {
      const lines = axis === 'x' ? ROWS : COLS, along = axis === 'x' ? COLS : ROWS;
      const ch = (l: number, a: number) => (axis === 'x' ? map.char(a, l) : map.char(l, a));
      for (let l = 1; l < lines; l++) for (const side of [-1, 1]) {
        let start = -1, market = false;
        for (let a = 0; a <= along; a++) {
          const c = a < along ? ch(l, a) : '#', open = '.cm=oq'.includes(c), wall = open && ch(l + side, a) === '#';
          if (wall && start < 0) { start = a; market = c === 'm'; }
          if (!wall && start >= 0) {
            const at = axis === 'x' ? colX : rowZ, centre = (axis === 'x' ? rowZ : colX)(l);
            if (a - start >= 2) this.runs.push({ axis, line: centre + side * (market ? 3.2 : 5.55), from: at(start) - 4.2, to: at(a - 1) + 4.2, market });
            start = -1;
          }
        }
      }
    }
    // the fair and the quay are open ground, so their crowds get lines of their own
    for (const [axis, line, from, to] of [['x', 206.6, 137, 162], ['x', 206.6, 166, 198], ['x', 206.6, 213, 262], ['x', 231.5, 138, 188], ['x', 232.5, 219, 238], ['z', 169.5, 208, 239], ['z', 228, 208, 243], ['z', 259.5, 208, 246], ['x', 253.5, -104, -52], ['x', 203, -82, -54], ['z', -28, 206, 230], ['x', 62, 226, 262], ['x', 38, 136, 192]] as const) this.runs.push({ axis, line, from, to, market: true });
    for (let i = 0; i < AMBIENT + CUSTOMERS; i++) {
      this.list.push({
        id: i, role: i < AMBIENT ? 'walk' : 'customer', state: 'walk', t: 0, x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, h: 0, was: new Float64Array(7), tilt: 0, roll: 0, legs: 0, armL: 0, armR: 0, headYaw: 0,
        look: i % 3, tint: SHIRTS[i % SHIRTS.length], shown: false, vy: 0, vx: 0, vz: 0, run: null, dir: 1, pace: 1, phase: i, homeX: 0, homeZ: 0, job: 0, aimH: 0,
      });
    }
  }

  reset(ctx: GameCtx): void {
    this.rng = new Rng(ctx.run.seed ^ 0x3c3c); this.match = this.wedding = false; this.waiting.job = this.waiting.phase = this.waiting.door = null; this.over = 2; this.ball.live = false;
    for (const p of this.list) {
      p.role = p.id < AMBIENT ? 'walk' : 'customer'; p.state = 'walk'; p.y = p.vy = p.tilt = p.roll = 0; p.shown = false; p.look = this.rng.int(0, 2); p.tint = this.rng.pick(SHIRTS);
      if (p.role === 'walk') this.stroll(ctx, p, true);
    }
  }

  private hidden(ctx: GameCtx, x: number, z: number): boolean {
    const p = ctx.player, dx = x - p.x - p.vx * CFG.camera.lookAhead, dz = z - p.z - p.vz * CFG.camera.lookAhead, down = downward(dx, dz);
    return Math.abs(across(dx, dz)) > 50 || down < -38 * FRAME.tall || down > 26 * FRAME.tall;
  }

  /** Out of shot, and either far off or left behind. */
  private spent(ctx: GameCtx, p: Person): boolean {
    const pl = ctx.player, dx = p.x - pl.x, dz = p.z - pl.z;
    return this.hidden(ctx, p.x, p.z) && (Math.abs(across(dx, dz)) > 80 || Math.abs(downward(dx, dz)) > 66 * FRAME.tall || (pl.speed > 5 && dx * pl.vx + dz * pl.vz < 0));
  }

  private stroll(ctx: GameCtx, p: Person, first: boolean): void {
    const pl = ctx.player, r = this.rng, sp = pl.speed || 1;
    let best = -1e9;
    for (let i = 0, n = 0; i < 60 && n < 16; i++) {
      const run = r.pick(this.runs), a = r.range(run.from, run.to), line = run.line + (run.market ? r.range(-1.6, 0.6) : 0);
      const x = run.axis === 'x' ? a : line, z = run.axis === 'x' ? line : a, dx = x - pl.x, dz = z - pl.z, near = Math.abs(across(dx, dz)) <= 78 && Math.abs(downward(dx, dz)) <= 64 * FRAME.tall;
      if (!near || (!first && !this.hidden(ctx, x, z)) || (first && hyp(dx, dz) < 8)) { if (near) n++; continue; }
      n++;
      // The market is where the crowd is, and a crowd is no use behind you.
      const score = r.next() + (run.market ? 0.7 : 0) + (first ? 0 : clamp((dx * pl.vx + dz * pl.vz) / sp / 40, -1.2, 1.2));
      if (score <= best) continue;
      best = score;
      p.run = run; p.x = x; p.z = z; p.dir = r.chance(0.5) ? 1 : -1; p.pace = r.range(0.9, 1.5); p.state = 'walk'; p.shown = true; p.y = p.vy = p.tilt = 0; p.homeX = x; p.homeZ = z;
      p.h = p.aimH = run.axis === 'x' ? (p.dir * Math.PI) / 2 : p.dir > 0 ? 0 : Math.PI;
    }
  }

  // ------------------------------------------------------------ set pieces

  startWedding(): void {
    this.wedding = true; this.march = 0;
    for (let i = 0; i < 12; i++) { const p = this.list[i]; p.role = 'guest'; p.job = i; p.state = 'field'; p.shown = true; p.tint = FINERY[i % FINERY.length]; p.look = i % 4 === 0 ? 1 : i % 3; this.guestHome(p); p.x = p.homeX; p.z = p.homeZ; p.y = 0; p.tilt = 0; }
  }
  private guestHome(p: Person): void {
    // Up and down the lower market lane, two abreast, at the speed of a brass band.
    const a = colX(4.3) + 14, b = colX(12.6) - 2, span = b - a, k = (this.march * 0.55) % (span * 2), head = k < span ? k : span * 2 - k, d = k < span ? 1 : -1;
    p.homeX = a + head - d * Math.floor(p.job / 2) * 1.9; p.homeZ = rowZ(10) + (p.job % 2 ? 1 : -1) * 0.95; p.aimH = (d * Math.PI) / 2;
  }
  startMatch(): void {
    this.match = true; this.over = 1.5;
    for (let i = 0; i < FIELD.length; i++) {
      const p = this.list[AMBIENT - 1 - i], [x, z] = FIELD[i]; p.role = 'cricket'; p.job = i; p.state = 'field'; p.shown = true; p.look = 0; p.tint = i === 2 ? INKED : WHITES;
      p.x = p.homeX = PITCH.x + x; p.z = p.homeZ = PITCH.z + z; p.y = 0; p.tilt = 0;
    }
  }

  private cricket(ctx: GameCtx, dt: number): void {
    const b = this.ball; b.px = b.x; b.py = b.y; b.pz = b.z;
    const t0 = this.over, bowler = this.list[AMBIENT - 2], batter = this.list[AMBIENT - 1];
    this.over += dt; this.bat = Math.max(0, this.bat - dt * 3);
    const T = this.over % 9;
    if (T < t0 % 9) { b.live = false; this.chaser = 0; bowler.homeZ = PITCH.z - 20; } // back to his mark
    if (T > 2 && T < 4) bowler.homeZ = PITCH.z - 20 + (T - 2) * 5.5;
    if (T >= 4 && t0 % 9 < 4) { b.live = true; b.x = b.px = bowler.x; b.y = b.py = 2; b.z = b.pz = bowler.z; b.vx = (batter.x - b.x) / 1.05; b.vz = (PITCH.z + 8.8 - b.z) / 1.05; b.vy = 1.4; bowler.t = 0.5; }
    if (T >= 5.05 && t0 % 9 < 5.05 && b.live) {
      const a = this.rng.range(-1.3, 1.3), v = this.rng.range(9, 15); this.bat = 1;
      b.vx = Math.sin(a) * v; b.vz = -Math.cos(a) * v * (this.rng.chance(0.25) ? -0.4 : 1); b.vy = this.rng.range(3, 9);
      let bd = 1e9; for (let i = 4; i < FIELD.length - 1; i++) { const p = this.list[AMBIENT - 1 - i], d = hyp(p.homeX - b.x - b.vx * 1.6, p.homeZ - b.z - b.vz * 1.6); if (d < bd) { bd = d; this.chaser = i; } }
    }
    if (b.live) {
      b.vy -= 14 * dt; b.y += b.vy * dt; if (b.y < 0.12) { b.y = 0.12; b.vy *= -0.55; b.vx *= 0.8; b.vz *= 0.8; }
      if (T > 5.1) { const k = Math.exp(-0.7 * dt); b.vx *= k; b.vz *= k; }
      b.x = clamp(b.x + b.vx * dt, colX(4) - 4, colX(13) + 4); b.z = clamp(b.z + b.vz * dt, rowZ(16) - 4, rowZ(22) + 4);
      const f = this.list[AMBIENT - 1 - this.chaser];
      if (this.chaser && T > 5.2 && hyp(f.x - b.x, f.z - b.z) < 0.9 && b.y < 2) { b.live = false; f.state = 'cheer'; f.t = 1; this.chaser = 0; }
    }
    void ctx;
  }

  horn(x: number, z: number, radius: number): void {
    for (const p of this.list) {
      const dx = p.x - x, dz = p.z - z, d = hyp(dx, dz) || 1;
      if (d > radius || !p.shown || p.state === 'dive' || p.state === 'down' || p.role === 'customer') continue;
      p.state = 'flee'; p.t = 1 + this.rng.next() * 0.5; p.vy = 3; p.vx = (dx / d) * 5; p.vz = (dz / d) * 5;
    }
  }

  delivered(ok: boolean): void { const c = this.list[AMBIENT + this.slot]; if (c.shown) { c.state = ok ? 'cheer' : 'fist'; c.t = ok ? 3.4 : 2.5; } }

  /** Somebody waits at whichever door matters next. */
  private customer(ctx: GameCtx): void {
    const o = ctx.run.order, job = o ? o.spec.id : null, phase = o ? o.phase : null, door = o ? o.drop.id : null, k = this.waiting;
    if (job === k.job && phase === k.phase && door === k.door) return;
    k.job = job; k.phase = phase; k.door = door;
    const old = this.list[AMBIENT + this.slot];
    if (old.state === 'wave') { old.state = 'cheer'; old.t = 1.2; }
    if (!o) return;
    this.slot = (this.slot + 1) % CUSTOMERS;
    const s = o.phase === 'toPickup' ? o.pickup : o.drop, p = this.list[AMBIENT + this.slot];
    // A step out from under the awning, where a rider can see them.
    p.x = p.homeX = s.doorX + (s.x - s.doorX) * 0.2; p.z = p.homeZ = s.doorZ + (s.z - s.doorZ) * 0.2; p.y = p.vy = p.tilt = p.roll = 0; p.shown = true; p.state = 'wave'; p.t = 0;
    p.h = p.aimH = Math.atan2(s.x - s.doorX, s.z - s.doorZ); p.look = this.rng.int(0, 2); p.tint = this.rng.pick(FINERY);
  }

  // ------------------------------------------------------------ step

  step(ctx: GameCtx, dt: number): void {
    const { list } = this;
    for (let i = 0; i < list.length; i++) { const p = list[i]; p.px = p.x; p.py = p.y; p.pz = p.z; const w = p.was; w[0] = p.h; w[1] = p.tilt; w[2] = p.roll; w[3] = p.legs; w[4] = p.armL; w[5] = p.armR; w[6] = p.headYaw; }
    this.tick++; this.customer(ctx);
    if (this.wedding) this.march += dt;
    if (this.match) this.cricket(ctx, dt);
    if (dt !== this.dt) { this.dt = dt; this.k7 = damp(7, dt); this.k9 = damp(9, dt); this.k12 = damp(12, dt); this.k14 = damp(14, dt); this.k30 = damp(30, dt); }
    this.lookout(ctx);
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p.role === 'walk' && (this.tick + p.id * 7) % 90 === 0 && (!p.shown || this.spent(ctx, p))) this.stroll(ctx, p, false);
      if (!p.shown) continue;
      if (p.state !== 'dive' && (this.tick + p.id) % 3 === 0) this.watch(p);
      this.act(ctx, p, dt);
    }
  }

  private dt = 0; private k7 = 0; private k9 = 0; private k12 = 0; private k14 = 0; private k30 = 0;
  /** Everything moving fast enough to be worth jumping out of the way of, once per step for the whole crowd. */
  private foes: { x: number; z: number; vx: number; vz: number; r: number; sp: number }[] = []; private foeN = 0;
  private lookout(ctx: GameCtx): void {
    const pl = ctx.player; this.foeN = 0;
    this.foe(pl.x, pl.z, pl.vx, pl.vz, 0.65);
    const { chasers, vehicles } = ctx;
    for (let i = 0; i < chasers.length; i++) { const c = chasers[i]; if (!c.dead) this.foe(c.x, c.z, c.vx, c.vz, c.r); }
    for (let i = 0; i < vehicles.length; i++) { const v = vehicles[i] as RailVehicle; if (v.loose) this.foe(v.x, v.z, v.vx, v.vz, v.r + v.halfLen * 0.6); }
  }
  private foe(x: number, z: number, vx: number, vz: number, r: number): void {
    const sp = hyp(vx, vz); if (sp < 2.2) return;
    const f = (this.foes[this.foeN++] ??= { x: 0.5, z: 0.5, vx: 0.5, vz: 0.5, r: 0.5, sp: 0.5 });
    f.x = x; f.z = z; f.vx = vx; f.vz = vz; f.r = r; f.sp = sp;
  }

  private watch(p: Person): void {
    for (let i = 0; i < this.foeN; i++) {
      const f = this.foes[i], dx = p.x - f.x, dz = p.z - f.z;
      if (dx * dx + dz * dz <= 260 && this.danger(p, dx, dz, f.vx, f.vz, f.r, f.sp)) return;
    }
  }

  private danger(p: Person, dx: number, dz: number, vx: number, vz: number, r: number, sp: number): boolean {
    const along = (dx * vx + dz * vz) / sp, side = (dx * vz - dz * vx) / sp, when = along / sp;
    if (when < -0.03 || when > 0.55 || Math.abs(side) > r + 0.75) return false;
    // Away from the line of travel; if a wall is there, across it when there is time, otherwise straight up.
    let s = side >= 0 ? 1 : -1;
    const lx = vz / sp, lz = -vx / sp;
    let up = false;
    if (this.map.tileAt(p.x + lx * s * 1.9, p.z + lz * s * 1.9) < 0) {
      if (when > 0.3 && this.map.tileAt(p.x - lx * s * 2.4, p.z - lz * s * 2.4) >= 0) s = -s; else up = true;
    }
    p.state = 'dive'; p.t = 0;
    if (up) { p.vx = p.vz = 0; p.vy = Math.max(7.6, p.vy); p.aimH = Math.atan2(-vx, -vz); }
    else { p.vx = lx * s * 6.4; p.vz = lz * s * 6.4; p.vy = 3.9; p.aimH = Math.atan2(p.vx, p.vz); p.h = p.aimH; }
    return true;
  }

  private act(ctx: GameCtx, p: Person, dt: number): void {
    const pl = ctx.player, k = this.k12, T = ctx.time + p.id * 1.7;
    let speed = 0, tilt = 0, armL = 0, armR = 0, roll = 0;
    switch (p.state) {
      case 'dive': {
        p.t += dt; const flat = p.vx !== 0 || p.vz !== 0;
        this.move(p, p.vx * dt, p.vz * dt);
        tilt = flat ? 1.35 : -0.12; armL = armR = -2.9; p.legs += ((flat ? 0.5 : 0.95) - p.legs) * k;
        p.vy -= GRAVITY * dt; p.y += p.vy * dt;
        if (p.y <= 0) { p.y = 0; p.vy = 0; p.state = flat ? 'down' : 'fist'; p.t = flat ? 0.4 : 1.7; }
        break;
      }
      case 'down': p.t -= dt; p.vx *= Math.exp(-9 * dt); p.vz *= Math.exp(-9 * dt); this.move(p, p.vx * dt, p.vz * dt); tilt = 1.45; armL = armR = -2.7; if (p.t <= 0) { p.state = 'fist'; p.t = 1.9; } break;
      case 'fist': p.t -= dt; p.aimH = Math.atan2(pl.x - p.x, pl.z - p.z); armR = -2.45 + Math.sin(T * 19) * 0.5; armL = 0.5; tilt = 0.12; roll = Math.sin(T * 9.5) * 0.06; if (p.t <= 0) p.state = p.role === 'walk' ? 'walk' : p.role === 'customer' ? 'wave' : 'field'; break;
      case 'flee': {
        p.t -= dt; this.move(p, p.vx * dt, p.vz * dt); p.aimH = Math.atan2(p.vx, p.vz); speed = 5; tilt = 0.2; armL = -2.7 + Math.sin(T * 24) * 0.3; armR = -2.7 - Math.sin(T * 24) * 0.3;
        if (p.t <= 0) p.state = p.role === 'walk' ? 'walk' : 'field';
        break;
      }
      case 'wave': { p.aimH = Math.atan2(pl.x - p.x, pl.z - p.z); const near = hyp(pl.x - p.x, pl.z - p.z) < 32; armR = -2.75 + Math.sin(T * 9) * 0.35; armL = near ? -2.75 - Math.sin(T * 9) * 0.35 : 0.05; roll = Math.sin(T * 9) * 0.07; if (near && p.y <= 0 && Math.sin(T * 3) > 0.9) p.vy = 2.6; break; }
      case 'cheer': p.t -= dt; armL = -2.8 + Math.sin(T * 16) * 0.25; armR = -2.8 - Math.sin(T * 16) * 0.25; if (p.y <= 0) p.vy = 4.4; if (p.role === 'customer') p.aimH += dt * 7; if (p.t <= 0) p.state = p.role === 'customer' ? 'idle' : 'field'; break;
      case 'idle': armR = Math.sin(T) * 0.06; break;
      case 'field': speed = this.stand(p, dt, pl.x, pl.z); if (p.role === 'guest') { const beat = Math.sin(ctx.time * 7 + p.job); roll = beat * 0.12; armL = p.job % 3 === 1 ? -2.6 + beat * 0.4 : -0.3; armR = p.job % 4 === 0 ? -1.5 : beat * 0.5 - 1.2; p.y = Math.max(p.y, Math.abs(beat) * 0.09); }
        else if (p.job === 0) { armL = armR = -0.6 - this.bat * 1.9; tilt = 0.22; } else if (p.job === 1 && p.t > 0) { p.t -= dt; armR = -3 + (0.5 - p.t) * 5; } else if (speed < 0.5) { tilt = 0.16; armL = armR = -0.45; } break;
      case 'walk': this.saunter(p, dt); speed = this.went; break;
    }
    if (p.state !== 'dive' && (p.y > 0 || p.vy > 0)) { p.vy -= GRAVITY * dt; p.y += p.vy * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; } }
    if (p.off) return; // far outside the picture: where they are matters, how they stand does not
    if (p.state !== 'dive') { const amp = clamp(speed / 1.4, 0, 1) * (speed > 3 ? 0.95 : 0.55); p.phase += speed * (speed > 3 ? 2.6 : 3.5) * dt; const sw = Math.sin(p.phase) * amp; p.legs += (sw - p.legs) * this.k30; if (!armL && !armR) { armL = -sw * 0.9; armR = sw * 0.9; } }
    p.h += angleDelta(p.h, p.aimH) * (p.state === 'dive' ? 1 - Math.exp(-25 * dt) : this.k9);
    p.tilt += (tilt - p.tilt) * (p.state === 'dive' ? this.k14 : k); p.roll += (roll - p.roll) * k; p.armL += (armL - p.armL) * k; p.armR += (armR - p.armR) * k;
    // Heads follow the scooter.
    const dx = pl.x - p.x, dz = pl.z - p.z, look = dx * dx + dz * dz < 150 ? clamp(angleDelta(p.h, Math.atan2(dx, dz)), -1.1, 1.1) : Math.sin(T * 0.6) * 0.4;
    p.headYaw += (look - p.headYaw) * this.k7;
    // Last word on never being hit: slip aside at arm's length.
    if (dx * dx + dz * dz > 1.01 || p.y >= 1.1) return;
    const d = hyp(dx, dz), min = 1.0;
    if (d < min) { const q = (min - d) / (d || 1); if (!this.move(p, -dx * q, -dz * q)) { p.y = Math.max(p.y, 0.7); if (p.state !== 'dive') { p.state = 'dive'; p.t = 0; p.vx = p.vz = 0; p.vy = 6.5; } } }
  }

  /** Moves unless a building is in the way. */
  private move(p: Person, dx: number, dz: number): boolean {
    let ok = true;
    if (this.map.tileAt(p.x + dx, p.z) >= 0) p.x += dx; else ok = false;
    if (this.map.tileAt(p.x, p.z + dz) >= 0) p.z += dz; else ok = false;
    return ok;
  }

  private walkTo(p: Person, x: number, z: number, pace: number, dt: number): number { this.toX = x; this.toZ = z; this.walk(p, pace, dt); return this.went; }
  /** Where walk() is bound, and the speed it managed. Fields, because two dozen people walk on every step and numbers passed between functions are garbage. */
  private toX = 0.5; private toZ = 0.5; private went = 0.5;
  private walk(p: Person, pace: number, dt: number): void {
    const dx = this.toX - p.x, dz = this.toZ - p.z, d = hyp(dx, dz);
    if (d < 0.12) { this.went = 0; return; }
    const s = Math.min(pace, d / dt), mx = (dx / d) * s * dt, mz = (dz / d) * s * dt;
    if (this.map.tileAt(p.x + mx, p.z) >= 0) p.x += mx;
    if (this.map.tileAt(p.x, p.z + mz) >= 0) p.z += mz;
    p.aimH = Math.atan2(dx, dz); this.went = s;
  }

  private stand(p: Person, dt: number, px: number, pz: number): number {
    if (p.role === 'guest') { this.guestHome(p); const h = p.aimH, far = hyp(p.homeX - p.x, p.homeZ - p.z), s = this.walkTo(p, p.homeX, p.homeZ, far > 1 ? 2.6 : 0.8, dt); if (far < 1) p.aimH = h; return Math.max(s, 0.8); }
    const b = this.ball;
    if (this.chaser && p.job === this.chaser && b.live) return this.walkTo(p, b.x, b.z, 6, dt);
    const s = this.walkTo(p, p.homeX, p.homeZ, p.job === 1 ? 5.6 : 2.4, dt);
    if (s < 0.2) p.aimH = p.job === 0 ? Math.PI : Math.atan2((b.live ? b.x : PITCH.x) - p.x, (b.live ? b.z : PITCH.z + 8) - p.z);
    void px; void pz;
    return s;
  }

  private saunter(p: Person, dt: number): void {
    const r = p.run; if (!r) { this.went = 0; return; }
    const a = r.axis === 'x' ? p.x : p.z, line = r.axis === 'x' ? p.homeZ : p.homeX;
    if ((a > r.to - 0.3 && p.dir > 0) || (a < r.from + 0.3 && p.dir < 0)) p.dir = -p.dir;
    // Aim a few steps ahead on the line, so anyone knocked off it wanders back.
    const t = clamp(a + p.dir * 2.5, r.from, r.to);
    if (r.axis === 'x') { this.toX = t; this.toZ = line; } else { this.toX = line; this.toZ = t; }
    this.walk(p, p.pace, dt);
  }
}
