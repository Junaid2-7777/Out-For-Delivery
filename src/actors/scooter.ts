import type { Body, GameCtx } from '../types';
import { CFG } from '../game/config';
import { clamp, damp } from '../game/math';
import { collideWorld } from '../world/collide';

export interface Controls { steer: number; drift: boolean; brake: boolean; horn: boolean; use: boolean }

const S = CFG.scooter;

/** The player's scooter: a point with a heading and a velocity, split into forward and sideways grip. */
export class Scooter implements Body {
  x = 0; z = 0; h = Math.PI; y = 0; vx = 0; vz = 0; vy = 0;
  px = 0; pz = 0; ph = Math.PI; py = 0;
  r: number = S.radius;
  mass: number = S.mass;

  /** smoothed steering, -1 (left) to 1 (right) */
  steer = 0;
  drifting = false;
  /** seconds of continuous scoring slide */
  driftTime = 0;
  slip = 0; // sideways speed, signed, m/s
  forward = 0; // forward speed, m/s
  lean = 0;
  nitro = 0; // seconds left
  /** drift-release kick: seconds left and added top speed */
  boost = 0;
  boostAdd = 0;
  /** seconds of slide stored for the next release */
  charge = 0;
  invuln = 0;
  /** seconds of bite slowdown left */
  slowed = 0;
  /** multipliers set by orders and upgrades */
  turnMul = 1;
  ramMul = 1;
  alive = true;
  grounded = true;
  private gripT = 0;

  get speed(): number { return Math.hypot(this.vx, this.vz); }

  place(x: number, z: number, h: number, speed: number): void {
    this.x = this.px = x; this.z = this.pz = z; this.h = this.ph = h;
    this.y = this.py = this.vy = 0;
    this.vx = Math.sin(h) * speed; this.vz = Math.cos(h) * speed;
    this.steer = this.slip = this.lean = this.nitro = this.invuln = this.slowed = this.driftTime = this.gripT = this.boost = this.boostAdd = this.charge = 0;
    this.turnMul = this.ramMul = 1;
    this.drifting = false; this.alive = true; this.grounded = true;
  }

  step(ctx: GameCtx, c: Controls, dt: number): void {
    this.px = this.x; this.pz = this.z; this.ph = this.h; this.py = this.y;
    this.invuln = Math.max(0, this.invuln - dt);
    this.nitro = Math.max(0, this.nitro - dt);
    this.slowed = Math.max(0, this.slowed - dt);
    this.boost = Math.max(0, this.boost - dt);

    const surface = ctx.map.surface(this.x, this.z);
    const loose = surface === 'dust' ? S.dustGrip : surface === 'sand' ? S.sandGrip : 1;

    // Steering ramps in so taps on digital keys do not make the scooter weave.
    const target = this.alive ? c.steer : 0;
    const rate = dt / S.steerRamp;
    this.steer += clamp(target - this.steer, -rate, rate);

    let fx = Math.sin(this.h), fz = Math.cos(this.h);
    this.forward = this.vx * fx + this.vz * fz;
    const wantDrift = this.alive && c.drift && this.grounded;
    if (wantDrift && Math.abs(this.slip) > S.skidAt && this.forward > 5) this.charge += dt;
    else if (!wantDrift && this.charge > 0) {
      // Letting go of a held slide kicks the scooter forward: the reward for a clean corner.
      const tier = this.charge >= S.boostAt[1] ? 2 : this.charge >= S.boostAt[0] ? 1 : 0;
      this.charge = 0;
      if (tier) {
        this.boost = S.boostTime[tier - 1]; this.boostAdd = S.boostAdd[tier - 1];
        const k = this.boostAdd * 0.7; this.vx += Math.sin(this.h) * k; this.vz += Math.cos(this.h) * k;
        ctx.bus.emit('driftBoost', { tier: tier as 1 | 2, x: this.x, z: this.z });
      }
    }
    this.drifting = wantDrift;

    const authority = clamp(this.forward / S.steerFullAt, -0.6, 1);
    // A little less steering at top speed keeps straights calm; drifting ignores it.
    const calm = wantDrift ? 1 : 1 - 0.16 * clamp((this.forward - 10) / 14, 0, 1);
    const turn = (wantDrift ? S.driftTurn : S.turn) * this.turnMul * calm;
    if (this.grounded) this.h -= this.steer * turn * authority * dt;

    fx = Math.sin(this.h); fz = Math.cos(this.h);
    // Right-hand vector for heading h (forward x up).
    const rx = -fz, rz = fx;
    let f = this.vx * fx + this.vz * fz;
    let s = this.vx * rx + this.vz * rz;

    if (this.grounded) {
      this.gripT = wantDrift ? 0 : Math.min(1, this.gripT + dt / S.gripRecover);
      const grip = (S.driftGrip + (S.grip - S.driftGrip) * this.gripT * this.gripT) * loose;
      s *= Math.exp(-grip * dt);

      let top: number = this.nitro > 0 ? S.nitroSpeed : S.topSpeed;
      if (this.boost > 0) top += this.boostAdd;
      if (surface === 'sand') top *= S.sandDrag;
      if (this.slowed > 0) top *= 0.55;
      if (this.alive) {
        if (c.brake) f -= Math.sign(f) * Math.min(Math.abs(f), S.brake * dt);
        else if (f < top) f = Math.min(top, f + S.accel * (this.nitro > 0 ? 2 : 1) * (1 - 0.55 * clamp(f / top, 0, 1)) * dt);
        else f += (top - f) * damp(1.6, dt);
      } else {
        f *= Math.exp(-1.8 * dt); s *= Math.exp(-1.8 * dt);
      }
      // Sliding bleeds speed: a tighter line for a slower exit.
      const slide = Math.abs(s);
      if (slide > S.skidAt) f -= Math.sign(f) * slide * S.slideBleed * dt;
    }

    this.vx = fx * f + rx * s; this.vz = fz * f + rz * s;
    this.forward = f; this.slip = s;

    this.x += this.vx * dt; this.z += this.vz * dt;

    // Speed-breaker hops.
    if (!this.grounded) {
      this.vy -= S.gravity * dt; this.y += this.vy * dt;
      if (this.y <= 0) {
        const strength = -this.vy;
        this.y = 0; this.vy = 0; this.grounded = true;
        ctx.bus.emit('land', { x: this.x, z: this.z, strength });
      }
    } else if (f > 9) {
      for (const b of ctx.map.breakers) {
        const along = b.axis === 'x' ? this.x - b.x : this.z - b.z;
        const before = b.axis === 'x' ? this.px - b.x : this.pz - b.z;
        const across = b.axis === 'x' ? this.z - b.z : this.x - b.x;
        if (Math.abs(across) < b.width / 2 && along * before <= 0 && along !== before) {
          this.vy = 2.2 + f * 0.17; this.grounded = false;
          break;
        }
      }
    }

    const hit = collideWorld(ctx.map, this, S.wallBounce, S.wallKeep);
    if (hit) {
      if (hit.speed > 3.5) {
        ctx.bus.emit('impact', { x: hit.x, z: hit.z, strength: hit.speed, with: 'wall', nx: hit.nx, nz: hit.nz, heavy: hit.speed > S.heavyHit });
      } else if (this.speed > 5) ctx.bus.emit('scrape', { x: hit.x, z: hit.z, strength: this.speed });
      // Nose slides round the wall instead of grinding into it.
      const want = Math.atan2(this.vx, this.vz);
      if (this.speed > 2) {
        let d = want - this.h; d = Math.atan2(Math.sin(d), Math.cos(d));
        if (Math.abs(d) < 2.2) this.h += d * 0.35;
      }
    }

    const leanTarget = clamp(this.steer * 0.8 + s * 0.035, -1, 1) * S.leanMax * clamp(f / 9, 0, 1);
    this.lean += (leanTarget - this.lean) * damp(12, dt);
  }

  get skidding(): boolean { return this.grounded && Math.abs(this.slip) > S.skidAt; }
}
