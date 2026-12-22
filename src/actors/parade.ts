import type { Chaser, GameCtx, Spot } from '../types';
import { Agent } from './chaser-agent';

/** Who follows, how many seconds behind, how far to the side they sit and how wide they weave. */
const CAST: [Chaser['kind'], string, number, number, number, number][] = [
  ['dogs', 'The Fish Market Four', 0.55, -0.9, 0.35, 5.1], ['dogs', 'The Fish Market Four', 0.78, 0.8, 0.4, 4.3], ['dogs', 'The Fish Market Four', 1.0, -0.2, 0.55, 5.7],
  ['cop', 'SI Verghese', 1.45, 0.5, 0.75, 2.3], ['uncle', 'Uncle Mathew', 2.0, -0.2, 0.35, 1.5], ['rival', 'Fatafat Ravi', 2.5, 0.4, 1.0, 2.9],
];
const N = 360, HZ = 120;
/** Down to the sea, round by the north road, back through the market lane. */
const LOOP = ['d_beach_n', 'd_market_n', 'd_temple'];

/** The title's procession: the whole cast replays the rider's own line a beat late. For show only. */
export class Parade {
  private xs = new Float32Array(N); private zs = new Float32Array(N); private hs = new Float32Array(N);
  private n = 0; private leg = 0; private cast: Agent[] = []; private stops: Spot[] = [];

  start(ctx: GameCtx): void {
    const { map, player: p } = ctx, by = (id: string) => map.drops.find((d) => d.id === id);
    this.stops = LOOP.map(by).filter((s) => s !== undefined); if (!this.stops.length) this.stops = map.drops.slice(0, 3);
    const home = by('d_temple') ?? this.stops[0]; this.leg = 0;
    p.place(home.x, home.z, -Math.PI / 2, 10);
    // As if they had all come down the same street already.
    for (let i = 0; i < N; i++) { const back = ((N - 1 - i) / HZ) * 11; this.xs[i] = p.x + back; this.zs[i] = p.z; this.hs[i] = p.h; }
    this.n = N;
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
    const p = ctx.player, i = this.n++ % N;
    this.xs[i] = p.x; this.zs[i] = p.z; this.hs[i] = p.h;
    this.cast.forEach((a, k) => { a.hold(); this.pose(a, k, ctx.time); a.vx = (a.x - a.px) / dt; a.vz = (a.z - a.pz) / dt; if (a.y > 0 || a.vy > 0) { a.vy -= 24 * dt; a.y = Math.max(0, a.y + a.vy * dt); if (a.y === 0) a.vy = 0; } else if (a.kind === 'dogs' && Math.sin(ctx.time * 1.7 + k * 2.1) > 0.995) a.vy = 4; });
  }

  private pose(a: Agent, k: number, t: number): void {
    const [, , late, side, weave, rate] = CAST[k], i = (this.n - 1 - Math.round(late * HZ) + N * 8) % N, h = this.hs[i], off = side + Math.sin(t * rate + k) * weave;
    a.x = this.xs[i] - Math.cos(h) * off; a.z = this.zs[i] + Math.sin(h) * off; a.h = h - Math.cos(t * rate + k) * weave * rate * 0.07;
  }
}
