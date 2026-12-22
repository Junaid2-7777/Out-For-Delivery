import { COLS, ROWS, TILE, colX, rowZ, type WorldMap } from './map';

/**
 * A distance field over drivable tiles, flooded from one goal tile. Cost
 * depends on map size, not on how many chasers read it.
 */
export class FlowField {
  readonly dist = new Float32Array(COLS * ROWS);
  private queue = new Int32Array(COLS * ROWS);
  private goal = -1;

  constructor(private map: WorldMap) { this.dist.fill(1e9); }

  /** Recomputes only when the goal moves to another tile. */
  aim(x: number, z: number): void {
    const c = this.map.col(x), r = this.map.row(z);
    if (this.map.solid(c, r)) return;
    const g = r * COLS + c;
    if (g === this.goal) return;
    this.goal = g;
    const { dist, queue } = this;
    dist.fill(1e9);
    dist[g] = 0;
    let head = 0, tail = 0;
    queue[tail++] = g;
    while (head < tail) {
      const i = queue[head++], cc = i % COLS, rr = (i / COLS) | 0;
      for (let k = 0; k < 4; k++) {
        const nc = cc + (k === 0 ? 1 : k === 1 ? -1 : 0), nr = rr + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (this.map.solid(nc, nr)) continue;
        const j = nr * COLS + nc;
        if (dist[j] < 1e8) continue;
        dist[j] = dist[i] + 1;
        queue[tail++] = j;
      }
    }
  }

  /** Path distance in metres from a point to the goal. */
  metres(x: number, z: number): number {
    const c = this.map.col(x), r = this.map.row(z);
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return 1e9;
    return this.dist[r * COLS + c] * TILE;
  }

  /**
   * The point to steer at: walks up to `ahead` tiles down the field and returns
   * the furthest tile centre still in a clear corridor, so paths cut corners.
   */
  next(x: number, z: number, out: { x: number; z: number }, ahead = 4): boolean {
    let c = this.map.col(x), r = this.map.row(z);
    if (this.map.solid(c, r) || this.dist[r * COLS + c] > 1e8) return false;
    out.x = colX(c); out.z = rowZ(r);
    for (let n = 0; n < ahead; n++) {
      let best = this.dist[r * COLS + c], bc = c, br = r;
      for (let k = 0; k < 4; k++) {
        const nc = c + (k === 0 ? 1 : k === 1 ? -1 : 0), nr = r + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (this.map.solid(nc, nr)) continue;
        const d = this.dist[nr * COLS + nc];
        if (d < best) { best = d; bc = nc; br = nr; }
      }
      if (bc === c && br === r) break;
      const nx = colX(bc), nz = rowZ(br);
      if (n > 0 && !this.clear(x, z, nx, nz)) break;
      c = bc; r = br; out.x = nx; out.z = nz;
    }
    return true;
  }

  private clear(x0: number, z0: number, x1: number, z1: number): boolean {
    const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz) || 1;
    const ox = (-dz / len) * 1.6, oz = (dx / len) * 1.6;
    return this.map.sees(x0 + ox, z0 + oz, x1 + ox, z1 + oz) && this.map.sees(x0 - ox, z0 - oz, x1 - ox, z1 - oz);
  }
}
