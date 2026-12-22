import type { Chaser, ChaserKind, ChaserState, GameCtx, Tactic, ZoneId } from '../types';
import { angleDelta, clamp, damp, hyp } from '../game/math';
import { collideWorld, type Hit } from '../world/collide';
import type { ChaserNav } from './chaser-nav';

export interface Spec {
  r: number; halfLen: number; mass: number;
  accel: number; brake: number;
  /** yaw rate limit in rad/s, and the sideways acceleration that caps it at speed */
  turn: number; lateral: number;
  grip: number;
  /** yaw inertia: how fast the body answers the bars */
  yaw: number;
  /** seconds behind the truth */
  delay: number;
  /** closing speed that wrecks it, against walls and vehicles */
  wreckAt: number;
}

export const SPECS: Record<ChaserKind, Spec> = {
  dogs: { r: 0.45, halfLen: 0, mass: 0.22, accel: 24, brake: 26, turn: 5.2, lateral: 32, grip: 6, yaw: 12, delay: 0.17, wreckAt: 11 },
  cop: { r: 0.65, halfLen: 0, mass: 1.1, accel: 15, brake: 24, turn: 3.0, lateral: 44, grip: 7, yaw: 9, delay: 0.22, wreckAt: 12.5 },
  uncle: { r: 0.95, halfLen: 0.95, mass: 3.6, accel: 13, brake: 17, turn: 1.9, lateral: 28, grip: 4.6, yaw: 6, delay: 0.28, wreckAt: 14.5 },
  rival: { r: 0.65, halfLen: 0, mass: 1, accel: 19, brake: 30, turn: 3.1, lateral: 50, grip: 9, yaw: 11, delay: 0.16, wreckAt: 11 },
};

/** Sub-steps of a chaser's own trick. */
export type Phase = 'none' | 'flash' | 'ram' | 'over' | 'pass' | 'slam' | 'flee' | 'leave';

const GRAVITY = 24;
/** rad/s in the air: half a turn in under an eighth of a second */
const LEAP_TURN = 26;

/** One chaser: the public Chaser contract plus everything its head needs. */
export class Agent implements Chaser {
  x = 0; z = 0; h = 0; y = 0; vy = 0; vx = 0; vz = 0;
  px = 0; pz = 0; ph = 0; py = 0;
  r: number; mass: number;
  state: ChaserState = 'chase';
  timer = 0; spin = 0; packId = -1;
  tactic: Tactic | null = null;
  hasOrder = false; alert = 0; dead = false;

  readonly spec: Spec;
  /** 0 is the nemesis, 1 is the helper */
  slot = 0;
  /** own route, for goals that are not the player */
  nav: ChaserNav | null = null;
  /** the point being steered at and the speed wanted, refreshed at 30 Hz */
  tx = 0; tz = 0; want = 0;
  boost = 1;
  private w = 0;

  seen = true; lostT = 0; lastX = 0; lastZ = 0; lostZone: ZoneId = 'street';
  pressing = false; ease = 0;
  /** seconds without catch-up help after a mistake */
  dazed = 0;
  hitCd = 0; oilCd = 0; baitCd = 0; biteCd = 0; stealT = 0;
  stuckT = 0; revT = 0; revSign = 1;
  anchorX = 0; anchorZ = 0; anchorT = 0;
  phase: Phase = 'none'; phaseT = 0; cool = 0; lockX = 0; lockZ = 0;
  parked = false;
  side = 1;
  stamina = 1; age = 0; farT = 0;
  homeX = 0; homeZ = 0;
  carryT = 0;
  /** what carryT started from */
  took = 0;
  /** closest this charge or leap has come, and whether it touched */
  missD = 1e9; missHp = 0;
  /** in the air on the way to somebody's ankle */
  pouncing = false;

  constructor(readonly id: number, readonly kind: ChaserKind, public name: string) {
    this.spec = SPECS[kind]; this.r = this.spec.r; this.mass = this.spec.mass;
  }

  place(x: number, z: number, h: number, speed = 0): void {
    this.x = this.px = this.tx = this.anchorX = x; this.z = this.pz = this.tz = this.anchorZ = z; this.h = this.ph = h;
    this.y = this.py = this.vy = 0;
    this.vx = Math.sin(h) * speed; this.vz = Math.cos(h) * speed;
  }

  get speed(): number { return hyp(this.vx, this.vz); }
  /** Awake and able to hurt somebody. */
  get active(): boolean { return !this.dead && (this.state === 'chase' || this.state === 'search'); }
  get limp(): boolean { return this.state === 'wrecked' || this.state === 'stunned'; }

  hold(): void { this.px = this.x; this.pz = this.z; this.ph = this.h; this.py = this.y; }

  setPhase(p: Phase, t: number): void { this.phase = p; this.phaseT = t; }

  stun(t: number, spin: number): void {
    if (this.state === 'wrecked' || this.parked) return;
    this.state = 'stunned'; this.timer = t; this.spin = spin; this.dazed = 2;
    if (this.phase !== 'flee' && this.phase !== 'leave') this.setPhase('none', 0);
  }

  hop(v: number): void { if (this.y <= 0) this.vy = v; }

  /** Leaves the ground at a moving target. Committed: a target that turns or slides away is missed. */
  pounce(p: { x: number; z: number; vx: number; vz: number }, closing: number, lift: number): void {
    const dx = p.x - this.x, dz = p.z - this.z, d = hyp(dx, dz) || 1;
    this.vx = p.vx + (dx / d) * closing; this.vz = p.vz + (dz / d) * closing;
    this.vy = lift; this.w = 0; this.pouncing = true;
  }

  /** Moves the body for one fixed step. Steering and throttle chase tx, tz and want. */
  move(ctx: GameCtx, dt: number): Hit | null {
    const s = this.spec, limp = this.limp;
    const surf = ctx.map.surface(this.x, this.z);
    const loose = surf === 'dust' ? 0.55 : surf === 'sand' ? 0.5 : 1;
    let fx = Math.sin(this.h), fz = Math.cos(this.h);
    let f = this.vx * fx + this.vz * fz;

    if (limp) {
      this.h += this.spin * dt; this.spin *= Math.exp(-(this.state === 'wrecked' ? 1.1 : 1.8) * dt);
      const drag = Math.exp(-(this.state === 'wrecked' ? 1.5 : 2.2) * dt);
      this.vx *= drag; this.vz *= drag; this.w = 0;
    } else if (!this.pouncing) {
      const reversing = this.revT > 0, still = this.want <= 0 && Math.abs(f) < 0.6;
      const d = angleDelta(this.h, Math.atan2(this.tx - this.x, this.tz - this.z));
      const sp = Math.abs(f), cap = Math.min(s.turn, s.lateral * (0.6 + 0.4 * loose) / Math.max(4, sp)) * (this.phase === 'ram' ? 0.6 : this.phase === 'over' ? 0.3 : 1);
      const bite = this.kind === 'dogs' ? clamp(sp / 1.5, 0.4, 1) : clamp(sp / 5, 0, 1);
      const yaw = still ? 0 : reversing ? this.revSign * s.turn * 0.75 * bite : clamp(d * 5, -cap, cap) * bite;
      this.w += (yaw - this.w) * damp(s.yaw, dt);
      this.h += this.w * dt;
      fx = Math.sin(this.h); fz = Math.cos(this.h);
      const rx = -fz, rz = fx;
      f = this.vx * fx + this.vz * fz;
      const side = (this.vx * rx + this.vz * rz) * Math.exp(-s.grip * loose * dt);
      // Tight corners need a lift of the throttle; the charge does not lift for anything.
      const corner = this.phase === 'ram' ? 1 : 1 - 0.55 * clamp((Math.abs(d) - 0.35) / 1.2, 0, 1);
      const want = reversing ? -5 : Math.max(this.want > 0 ? Math.min(this.want, 4.5) : 0, this.want * corner) * (surf === 'sand' ? 0.85 : 1);
      if (f < want) f = Math.min(want, f + s.accel * this.boost * (this.kind === 'uncle' && this.phase === 'ram' ? 2 : 1) * dt);
      else f = Math.max(want, f - s.brake * dt);
      const slide = Math.abs(side);
      if (slide > 3) f -= Math.sign(f) * slide * 0.45 * dt;
      this.vx = fx * f + rx * side; this.vz = fz * f + rz * side;
    } else { // comes round to face the way it leapt, well before it lands
      const d = angleDelta(this.h, Math.atan2(this.vx, this.vz)), most = LEAP_TURN * dt;
      this.h += clamp(d, -most, most);
    }

    this.x += this.vx * dt; this.z += this.vz * dt;
    if (this.vy !== 0 || this.y > 0) {
      this.vy -= GRAVITY * dt; this.y += this.vy * dt;
      if (this.y <= 0) {
        // Nothing there after all: chin first, legs everywhere.
        if (this.pouncing) { this.pouncing = false; this.biteCd = Math.max(this.biteCd, 0.9); if (this.state === 'chase') this.stun(0.75, 10 * this.side); }
        this.y = 0; this.vy = this.state === 'wrecked' && this.vy < -4 ? -this.vy * 0.35 : 0;
      }
    }
    return this.contain(ctx);
  }

  /** Keeps every circle of the body out of the buildings. */
  contain(ctx: GameCtx): Hit | null {
    const hl = this.spec.halfLen, bounce = this.limp ? 0.45 : 0.25;
    let hit: Hit | null;
    if (hl > 0) {
      const ox = Math.sin(this.h) * hl, oz = Math.cos(this.h) * hl;
      hit = collideWorld(ctx.map, this, bounce, 0.9, ox, oz);
      const b = collideWorld(ctx.map, this, bounce, 0.9, -ox, -oz);
      if (b && (!hit || b.speed > hit.speed)) hit = b;
    } else hit = collideWorld(ctx.map, this, bounce, 0.9);
    // The nose slides along the wall instead of grinding into it.
    if (hit && !this.limp && this.revT <= 0 && this.speed > 2) {
      const d = angleDelta(this.h, Math.atan2(this.vx, this.vz));
      if (Math.abs(d) < 2) this.h += d * (hl > 0 ? 0.08 : 0.25);
    }
    return hit;
  }
}
