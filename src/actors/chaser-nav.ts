import { FlowField } from '../world/flow';
import { COLS, ROWS, type WorldMap } from '../world/map';

/** open: shortest way. road: avoids lanes and dust. lanes: loves the market. dust: loves the maidan. */
export type NavStyle = 'open' | 'road' | 'lanes' | 'dust';

function tileCost(ch: string, style: NavStyle): number {
  if (style === 'open') return 2;
  if (ch === 'm') return style === 'lanes' ? 1 : 7;
  if (ch === 'n') return style === 'lanes' ? 2 : 7; // bollards: a car only tries it when desperate
  if (ch === 'f' || ch === 'x' || ch === 'l' || ch === 'j') return style === 'dust' ? 1 : 4;
  if (ch === 'g') return style === 'dust' ? 1 : 6;
  return ch === 'p' || ch === 'c' || ch === 'o' || ch === 'q' ? 3 : 2;
}

const MAX_COST = 8, KEEP = 6;

/** A flow field that knows which streets its owner prefers. Same reader as FlowField, weighted flood. */
export class ChaserNav extends FlowField {
  private cost = new Uint8Array(COLS * ROWS);
  private target = -1;
  /** The last few floods. Several chasers share a field and each asks for its own spot, turn and turn about. */
  private kept: { target: number; dist: Float32Array; used: number }[] = []; private clock = 0;
  /** Dial's buckets: one small stack per cost remainder */
  private buckets: number[][] = Array.from({ length: MAX_COST }, () => []);
  style: NavStyle = 'open';

  constructor(private world: WorldMap, style: NavStyle) { super(world); this.restyle(style); }

  restyle(style: NavStyle): void {
    this.style = style; this.target = -1; for (const k of this.kept) k.target = -1;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) this.cost[r * COLS + c] = this.world.solid(c, r) ? 0 : tileCost(this.world.char(c, r), style);
  }

  override aim(x: number, z: number): void {
    const g = this.world.tileAt(x, z);
    if (g < 0 || g === this.target) return;
    this.target = g; this.clock++;
    let slot = this.kept[0];
    for (const k of this.kept) { if (k.target === g) { k.used = this.clock; this.dist = k.dist; return; } if (k.used < slot.used) slot = k; }
    if (this.kept.length < KEEP) this.kept.push(slot = { target: g, dist: this.kept.length ? new Float32Array(COLS * ROWS) : this.dist, used: 0 });
    slot.target = g; slot.used = this.clock; this.dist = slot.dist;
    const { dist, cost, buckets } = this;
    dist.fill(1e9);
    for (const b of buckets) b.length = 0;
    dist[g] = 0; buckets[0].push(g);
    let open = 1;
    for (let d = 0; open > 0; d++) {
      const b = buckets[d % MAX_COST];
      while (b.length) {
        const i = b.pop()!; open--;
        if (dist[i] !== d) continue;
        for (let k = 0; k < 4; k++) {
          const j = i + (k === 0 ? 1 : k === 1 ? -1 : k === 2 ? COLS : -COLS);
          if (j < 0 || j >= COLS * ROWS || cost[j] === 0) continue;
          const nd = d + cost[j];
          if (nd < dist[j]) { dist[j] = nd; buckets[nd % MAX_COST].push(j); open++; }
        }
      }
    }
  }
}
