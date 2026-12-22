import type { Chaser, GameCtx, Spot } from '../types';
import { lerp, lerpAngle } from '../game/math';
import { Agent } from './chaser-agent';

/** Who follows, how many metres behind, how far to the side they sit and how wide they weave. */
const CAST: [Chaser['kind'], string, number, number, number, number][] = [
  ['dogs', 'The Fish Market Four', 6, -0.9, 0.35, 5.1], ['dogs', 'The Fish Market Four', 8.5, 0.8, 0.4, 4.3], ['dogs', 'The Fish Market Four', 11, -0.2, 0.55, 5.7],
  ['cop', 'SI Verghese', 16, 0.5, 0.75, 2.3], ['uncle', 'Uncle Mathew', 22, -0.2, 0.35, 1.5], ['rival', 'Fatafat Ravi', 28, 0.4, 1.0, 2.9],
];
const N = 360, EVERY = 0.1; // samples of the line, metres apart, so a rider stuck in traffic never gets run over by his own parade
/** Down to the sea, round by the north road, back through the market lane. */
const LOOP = ['d_beach_n', 'd_market_n', 'd_temple'];

/** The title's procession: the whole cast replays the rider's own line a few metres late. For show only. */
export class Parade {
  private xs = new Float32Array(N); private zs = new Float32Array(N); private hs = new Float32Array(N);
  /** a point near the middle of the line, for the camera */
  readonly middle = { x: 0, z: 0 };
  /** metres behind the rider that point sits */
  back = 20;
  /** metres ridden since the last sample */
  private odd = 0;
  private n = 0; private leg = 0; private cast: Agent[] = []; private stops: Spot[] = [];

  start(ctx: GameCtx): void {
    const { map, player: p } = ctx, by = (id: string) => map.drops.find((d) => d.id === id);
    this.stops = LOOP.map(by).filter((s) => s !== undefined); if (!this.stops.length) this.stops = map.drops.slice(0, 3);
    const home = by('d_temple') ?? this.stops[0]; this.leg = 0;
    p.place(home.x, home.z, -Math.PI / 2, 10);
    // As if they had all come down the same street already.
    for (let i = 0; i < N; i++) { const back = (N - 1 - i) * EVERY; this.xs[i] = p.x + back; this.zs[i] = p.z; this.hs[i] = p.h; }
    this.n = N; this.odd = 0; this.mid();
    this.cast = CAST.map(([kind, name], i) => { const a = new Agent(-1 - i, kind, name); a.alert = kind === 'uncle' ? 0.6 : 0.9; a.packId = kind === 'dogs' ? 900 : -1; return a; });
    ctx.chasers.push(...this.cast);
    this.cast.forEach((a, i) => { this.pose(a, i, 0); a.hold(); });
  }

  /** Where the rider is going next. */
  goal(ctx: GameCtx): Spot {
    const s = this.stops[this.leg % this.stops.length] ?? ctx.map.drops[0];
    if (Math.hypot(s.x - ctx.player.x, s.z - ctx.player.z) < 13) this.leg++;
    return s;
  }

  step(ctx: GameCtx, dt: number): void {
    const p = ctx.player, last = (this.n - 1) % N, lx = this.xs[last], lz = this.zs[last], d = Math.hypot(p.x - lx, p.z - lz);
    for (let k = 1; k <= Math.floor(d / EVERY); k++) { const i = this.n++ % N, t = (k * EVERY) / d; this.xs[i] = lx + (p.x - lx) * t; this.zs[i] = lz + (p.z - lz) * t; this.hs[i] = p.h; }
    this.odd = d % EVERY; this.mid();
    this.cast.forEach((a, k) => { a.hold(); this.pose(a, k, ctx.time); a.vx = (a.x - a.px) / dt; a.vz = (a.z - a.pz) / dt; if (a.y > 0 || a.vy > 0) { a.vy -= 24 * dt; a.y = Math.max(0, a.y + a.vy * dt); if (a.y === 0) a.vy = 0; } else if (a.kind === 'dogs' && Math.sin(ctx.time * 1.7 + k * 2.1) > 0.995) a.vy = 4; });
  }

  // Further back than the middle, because the camera leads the rider.
  private mid(): void { const j = this.n - 1 - Math.round(this.back / EVERY) + N, i = j % N, k = (j + 1) % N, f = this.odd / EVERY; this.middle.x = lerp(this.xs[i], this.xs[k], f); this.middle.z = lerp(this.zs[i], this.zs[k], f); }

  private pose(a: Agent, k: number, t: number): void {
    const [, , late, side, weave, rate] = CAST[k], j = this.n - 1 - Math.round(late / EVERY) + N, i = j % N, i2 = (j + 1) % N, f = this.odd / EVERY, h = lerpAngle(this.hs[i], this.hs[i2], f), off = side + Math.sin(t * rate + k) * weave;
    a.x = lerp(this.xs[i], this.xs[i2], f) - Math.cos(h) * off; a.z = lerp(this.zs[i], this.zs[i2], f) + Math.sin(h) * off; a.h = h - Math.cos(t * rate + k) * weave * rate * 0.07;
  }
}
