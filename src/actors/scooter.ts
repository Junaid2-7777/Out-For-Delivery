import type { Body, GameCtx } from '../types';
import { CFG } from '../game/config';
import { angleDelta, clamp, damp, hyp } from '../game/math';
import { collideWorld } from '../world/collide';

export interface Controls { steer: number; drift: boolean; brake: boolean; horn: boolean; use: boolean }

const S = CFG.scooter;

/** How fast the nose comes round without the drift, rad/s. The faster the ride, the wider the bend. */
export function plainTurn(speed: number): number {
  const [slow, ride, fast] = S.turn;
  return speed < ride[0] ? slow[1] + (ride[1] - slow[1]) * clamp((speed - slow[0]) / (ride[0] - slow[0]), 0, 1)
    : ride[1] + (fast[1] - ride[1]) * clamp((speed - ride[0]) / (fast[0] - ride[0]), 0, 1);
}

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
  /** 1 while drifting, easing to 0 after: how much of the drift's sharp steering is in the bars */
  private bite = 0;
  /** in the air off a kicker rather than a speed breaker: floats longer and lands softer */
  private kicked = false; private airT = 0;
  /** seconds left after a big landing in which a wall is only a bump: nobody can steer out of that in time */
  private landT = 0;
  /** last dry ground before a jump, for whoever falls short of the far bank */
  private dryX = 0; private dryZ = 0; private dryH = 0;
  /** seconds left of being led along whatever is in the way, and the heading that gets out */
  private leadT = 0; private leadH = 0;
  /** yaw while sliding on its side after the last hit */
  private spin = 0;

  get speed(): number { return hyp(this.vx, this.vz); }

  place(x: number, z: number, h: number, speed: number): void {
    this.x = this.px = x; this.z = this.pz = z; this.h = this.ph = h;
    this.y = this.py = this.vy = 0;
    this.vx = Math.sin(h) * speed; this.vz = Math.cos(h) * speed;
    this.steer = this.slip = this.lean = this.nitro = this.invuln = this.slowed = this.driftTime = this.gripT = this.bite = this.boost = this.boostAdd = this.charge = this.leadT = this.spin = this.landT = 0;
    this.turnMul = this.ramMul = 1;
    this.drifting = false; this.alive = true; this.grounded = true; this.kicked = false;
    this.dryX = x; this.dryZ = z; this.dryH = h;
  }

  step(ctx: GameCtx, c: Controls, dt: number): void {
    this.px = this.x; this.pz = this.z; this.ph = this.h; this.py = this.y;
    this.invuln = Math.max(0, this.invuln - dt);
    this.nitro = Math.max(0, this.nitro - dt);
    this.slowed = Math.max(0, this.slowed - dt);
    this.boost = Math.max(0, this.boost - dt);
    this.landT = Math.max(0, this.landT - dt);

    const surface = ctx.map.surface(this.x, this.z);
    const loose = surface === 'dust' ? S.dustGrip : surface === 'sand' ? S.sandGrip : 1;

    // Steering ramps in so taps on digital keys do not make the scooter weave.
    const target = this.alive ? c.steer : 0;
    const rate = dt / (target * this.steer <= 0 ? S.steerRelease : c.drift ? S.driftRamp : S.steerRamp);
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

    // Right is right even while bouncing backwards off a wall.
    const authority = clamp(Math.abs(this.forward) / S.steerFullAt, S.pivot, 1);
    // Plain steering is a wide bend and the drift is a sharp one. The drift bites at once and lets go gently, so the nose never snaps.
    this.bite = wantDrift ? 1 : Math.max(0, this.bite - dt / S.driftEase);
    const plain = plainTurn(this.speed);
    let turn = (plain + (S.driftTurn - plain) * this.bite) * this.turnMul;
    // The nose may only run so far ahead of the slide: a drift held too long keeps circling instead of spinning out.
    if (wantDrift && this.steer * this.slip < 0 && this.speed > 4) turn *= 1 - S.spinGuard[2] * clamp((Math.atan2(Math.abs(this.slip), this.forward) - S.spinGuard[0]) / (S.spinGuard[1] - S.spinGuard[0]), 0, 1);
    if (!this.alive) { this.h += this.spin * dt; this.spin *= Math.exp(-1.6 * dt); }
    else if (this.grounded) this.h -= this.steer * turn * authority * dt;
    if (this.leadT > 0 && this.alive) {
      this.leadT -= dt;
      const d = angleDelta(this.h, this.leadH), m = S.wallTurn * dt;
      this.h += clamp(d, -m, m);
      if (Math.abs(d) < 0.05) this.leadT = 0;
    }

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
        // On its side it scrapes along; pulled over, it rolls to a stop on its stand.
        const stop = Math.exp(-(ctx.run?.ended === 'wrecked' ? 1.5 : 4) * dt); f *= stop; s *= stop;
      }
      // Sliding bleeds speed: a tighter line for a slower exit.
      const slide = Math.abs(s);
      if (slide > S.skidAt) f -= Math.sign(f) * slide * (S.slideBleed[0] + (S.slideBleed[1] - S.slideBleed[0]) * Math.abs(this.steer)) * dt;
    }

    this.vx = fx * f + rx * s; this.vz = fz * f + rz * s;
    this.forward = f; this.slip = s;

    this.x += this.vx * dt; this.z += this.vz * dt;

    // Speed-breaker hops, kickers and landings.
    const floor = ctx.map.groundY(this.x, this.z);
    if (!this.grounded) {
      this.airT += dt;
      this.vy -= (this.kicked ? S.floatGravity : S.gravity) * dt; this.y += this.vy * dt;
      // Down among the waves, with more water still ahead: not going to make it. (The low edge box starts at 0.2 m.)
      if (this.kicked && floor <= 0 && this.vy < 0 && this.y < 0.35 && ctx.map.charAt(this.x, this.z) === 'w' && ctx.map.charAt(this.x + Math.sin(this.h) * 1.6, this.z + Math.cos(this.h) * 1.6) === 'w') { this.splash(ctx); return; }
      if (this.y <= floor) {
        const strength = -this.vy * (this.kicked ? S.softLanding : 1), air = this.kicked ? this.airT : 0;
        this.y = floor; this.vy = 0; this.grounded = true; this.kicked = false;
        ctx.bus.emit('land', { x: this.x, z: this.z, strength });
        if (air > 0.6) this.landT = 0.8;
        if (air > 0.6 && this.alive) ctx.bus.emit('bigAir', { seconds: air, x: this.x, z: this.z });
      }
    } else if (floor > 0 || this.y > 0) {
      // Riding a kicker: stick to it on the way up, leave it when it falls away.
      if (floor > this.y || this.y - floor < 0.03) {
        const up = (floor - this.y) / dt; this.y = floor;
        if (up > 0) { this.vy = Math.min(S.kickMax, S.kickMin + up * 1.15); if (this.kickT <= 0) { this.dryX = this.px; this.dryZ = this.pz; this.dryH = this.h; } this.kickT = 0.1; }
      } else if (this.kickT > 0 && f > 6) { this.grounded = false; this.kicked = true; this.airT = 0; this.kickT = 0; }
      else { this.y = Math.max(floor, this.y - 6 * dt); this.vy = 0; }
      this.kickT -= dt;
    } else if (f > 9) {
      for (const b of ctx.map.breakers) {
        const along = b.axis === 'x' ? this.x - b.x : this.z - b.z;
        const before = b.axis === 'x' ? this.px - b.x : this.pz - b.z;
        const across = b.axis === 'x' ? this.z - b.z : this.x - b.x;
        if (Math.abs(across) < b.width / 2 && along * before <= 0 && along !== before) {
          this.vy = 2.2 + f * 0.17; this.grounded = false; this.kicked = false; this.airT = 0;
          break;
        }
      }
    }

    const hit = collideWorld(ctx.map, this, S.wallBounce, S.wallKeep);
    if (hit) {
      if (hit.speed > 3.5) {
        const strength = this.landT > 0 ? Math.min(hit.speed, 6) : hit.speed;
        ctx.bus.emit('impact', { x: hit.x, z: hit.z, strength, with: 'wall', nx: hit.nx, nz: hit.nz, heavy: strength > S.heavyHit });
      } else if (this.speed > 5) ctx.bus.emit('scrape', { x: hit.x, z: hit.z, strength: this.speed });
      this.deflect(ctx, hit.nx, hit.nz, hit.speed);
    }
    if (this.alive && this.speed < 6 && ctx.vehicles) this.squeeze(ctx);

    const leanTarget = clamp(this.steer * 0.8 + s * 0.035, -1, 1) * S.leanMax * clamp(f / 9, 0, 1);
    this.lean += (leanTarget - this.lean) * damp(12, dt);
  }

  private kickT = 0;
  /** Short of the far bank: a soaking, a dent in the parcel, and back to the last dry spot already rolling. */
  private splash(ctx: GameCtx): void {
    const x = this.x, z = this.z, turn = this.turnMul, ram = this.ramMul;
    const alive = this.alive; this.place(this.dryX, this.dryZ, this.dryH + Math.PI, 5);
    this.alive = alive; this.turnMul = turn; this.ramMul = ram; this.invuln = S.invuln;
    ctx.bus.emit('splash', { x, z });
  }

  /** Falls over and slides, turning the way it was leaning. */
  tumble(): void { this.spin = (this.lean < 0 ? 1 : -1) * clamp(3 + this.speed * 0.35, 3, 9); }

  /**
   * Something solid with normal n is in the way: lead the nose along it, never into it.
   * The held key picks the side, then the way it was already going, then the more open side.
   */
  private deflect(ctx: GameCtx, nx: number, nz: number, speed: number): void {
    if (!this.alive) return;
    const fx = Math.sin(this.h), fz = Math.cos(this.h), into = -(fx * nx + fz * nz);
    if (into < 0.05) return;
    // The tangent that lies to the right of the nose.
    let tx = -nz, tz = nx;
    if (tx * -fz + tz * fx < 0) { tx = -tx; tz = -tz; }
    const along = fx * tx + fz * tz;
    let side = along >= 0 ? 1 : -1;
    if (into > 0.75) {
      if (this.leadT > 0) side = Math.sin(this.leadH) * tx + Math.cos(this.leadH) * tz > 0 ? 1 : -1;
      else if (Math.abs(this.steer) > 0.3) side = Math.sign(this.steer);
      else if (Math.abs(along) < 0.25) side = this.open(ctx, tx, tz) >= this.open(ctx, -tx, -tz) ? 1 : -1;
    }
    tx *= side; tz *= side;
    // Aim a touch away from the surface so it peels off instead of scraping.
    this.leadH = Math.atan2(tx + nx * 0.22, tz + nz * 0.22); this.leadT = 0.45;
    const run = this.vx * tx + this.vz * tz, least = speed * S.wallCarry;
    if (run < least) { this.vx += tx * (least - run); this.vz += tz * (least - run); }
  }

  /** Metres of clear ground in a direction, up to 16. */
  private open(ctx: GameCtx, dx: number, dz: number): number {
    for (let d = 4; d <= 16; d += 4) if (!ctx.map.drivable(this.x + dx * d, this.z + dz * d)) return d;
    return 20;
  }

  /** Nose against a stopped vehicle: slide round it rather than push. */
  private squeeze(ctx: GameCtx): void {
    const fx = Math.sin(this.h), fz = Math.cos(this.h);
    for (const v of ctx.vehicles) {
      const dx = this.x - v.x, dz = this.z - v.z, reach = v.halfLen + v.r + this.r + 0.4;
      if (dx * dx + dz * dz > reach * reach) continue;
      const vfx = Math.sin(v.h), vfz = Math.cos(v.h), t = clamp(dx * vfx + dz * vfz, -v.halfLen, v.halfLen);
      const ox = dx - vfx * t, oz = dz - vfz * t, d = hyp(ox, oz) || 1;
      if (d < v.r + this.r + 0.3 && -(fx * ox + fz * oz) / d > 0.3) { this.deflect(ctx, ox / d, oz / d, 0); return; }
    }
  }

  get skidding(): boolean { return this.grounded && Math.abs(this.slip) > S.skidAt; }
}
