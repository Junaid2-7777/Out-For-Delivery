import type { Game } from '../src/game/game';
import type { Controls } from '../src/actors/scooter';
import { Rng } from '../src/game/rng';
import { angleDelta } from '../src/game/math';

const HIST = 32;

/**
 * Rides like a person: three keys, a fifth of a second late, sometimes looking at the wrong thing.
 * skill 0 is a first run, 1 is somebody on their tenth. Call once per 60 Hz frame.
 */
export class HumanPilot {
  readonly c: Controls = { steer: 0, drift: false, brake: false, horn: false, use: false };
  private rng: Rng; private hist: number[][] = []; private n = 0;
  private aim = { x: 0, z: 0 }; private lapse = 0; private hold = 0; private bias = 0; private biasT = 0;
  private stuck = 0; private stuckDir = 1; private hornT = 0; private late = 0; private driftHold = 0;
  constructor(private g: Game, seed: number, private skill = 0.5) { this.rng = new Rng(seed); }

  step(dt: number): Controls {
    const { ctx } = this.g, p = ctx.player, c = this.c, rng = this.rng;
    this.hist[this.n % HIST] = [p.x, p.z, p.h, p.speed]; this.n++;
    this.hold -= dt; this.lapse -= dt; this.biasT -= dt; this.hornT -= dt; this.late -= dt; this.driftHold -= dt;
    c.horn = false; c.use = false;
    if (this.lapse > 0 || this.hold > 0) return c; // looking elsewhere, or a finger still on its way
    this.hold = rng.range(0.03, 0.07);
    if (rng.chance(0.006 * (1.4 - this.skill))) this.lapse = rng.range(0.15, 0.4);
    if (this.biasT <= 0) { this.biasT = rng.range(0.6, 1.6); this.bias = rng.range(-1, 1) * (0.16 - 0.08 * this.skill); }
    const lag = Math.round((0.25 - 0.07 * this.skill) * 60), old = this.hist[(this.n - 1 - Math.min(this.n - 1, lag)) % HIST];
    const t = this.g.orders.target(ctx);
    // Everyone extrapolates their own motion, imperfectly.
    const k = (lag / 60) * 0.75, x = old[0] + Math.sin(old[2]) * old[3] * k, z = old[1] + Math.cos(old[2]) * old[3] * k;
    const h = old[2] - c.steer * (c.drift ? 3.4 : 2.4) * k;
    if (!this.g.route.next(x, z, this.aim, 3)) { this.aim.x = p.x; this.aim.z = p.z; }
    if (t && Math.hypot(t.x - x, t.z - z) < 16) { this.aim.x = t.x; this.aim.z = t.z; }
    let want = Math.atan2(this.aim.x - x, this.aim.z - z) + this.bias;
    // Swerve round whatever is dead ahead, if it was noticed.
    const fx = Math.sin(h), fz = Math.cos(h);
    let near = 8 + old[3] * 0.75, dodge = 0;
    const threat = (vx: number, vz: number, wide: number) => {
      const dx = vx - x, dz = vz - z, along = dx * fx + dz * fz, side = dx * fz - dz * fx;
      if (along > 0 && along < near && Math.abs(side) < wide) { near = along; dodge = (side > 0 ? -1 : 1) * Math.min(0.75, (wide - Math.abs(side) + 0.7) / along * 1.6); }
    };
    for (const v of ctx.vehicles) threat(v.x - v.vx * 0.1, v.z - v.vz * 0.1, v.r + v.halfLen * Math.abs(Math.sin(v.h - h)) + 1.1);
    for (const a of ctx.chasers) if (a.state === 'wrecked' || (a.kind === 'cop' && a.name === 'Police roadblock')) threat(a.x, a.z, a.r + 1.2);
    if (dodge) { const w = h + dodge; if (ctx.map.drivable(x + Math.sin(w) * 9, z + Math.cos(w) * 9)) want = w; }
    const d = angleDelta(h, want);
    c.steer = Math.abs(d) < 0.1 ? 0 : d > 0 ? -1 : 1;
    if (Math.abs(d) > 0.8 && old[3] > 9 && rng.chance(0.25 + 0.5 * this.skill)) { c.drift = true; this.driftHold = rng.range(0.15, 0.5); }
    else if (Math.abs(d) < 0.4 && this.driftHold <= 0) c.drift = false;
    // Brakes are for walls, and are remembered late or not at all.
    c.brake = false;
    const look = old[3] * (0.35 + 0.25 * this.skill);
    if (old[3] > 12 && Math.abs(d) > 0.9 && !ctx.map.drivable(x + fx * look, z + fz * look)) { if (this.late <= -1) this.late = rng.range(0, 0.2); if (this.late <= 0 && rng.chance(0.4)) c.brake = true; }
    const o = ctx.run.order;
    if (o?.spec.traits.includes('cash') && o.phase === 'toDrop' && t && Math.hypot(t.x - x, t.z - z) < 7) c.brake = true;
    if (old[3] < 2.5 && !c.brake) { if (++this.stuck === 5) this.stuckDir = d > 0 ? -1 : 1; if (this.stuck > 5) { c.steer = this.stuckDir; c.drift = false; } } else this.stuck = 0;
    let dogs = 0; for (const a of ctx.chasers) if (a.kind === 'dogs' && a.state === 'chase' && Math.hypot(a.x - x, a.z - z) < 7) dogs++;
    if (dogs > 1 && this.hornT <= 0) { this.hornT = rng.range(3, 6); c.horn = rng.chance(0.3 + 0.4 * this.skill); }
    c.use = !!ctx.run.active && ctx.run.active.charge >= 1 && rng.chance(0.04);
    return c;
  }
}
