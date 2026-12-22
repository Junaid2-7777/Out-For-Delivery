import * as THREE from 'three';
import type { GameCtx } from '../types';
import { smoothstep } from '../game/math';
import { colX, rowZ, type WorldMap } from '../world/map';
import { PRINT } from './print';

/** Street lamps: position of the pole and the point it lights. Shared with the city so poles match pools. */
export interface Lamp { x: number; z: number; lx: number; lz: number }

export function lampPositions(map: WorldMap): Lamp[] {
  const out: Lamp[] = [];
  for (const r of map.roads) {
    const len = r.to - r.from, n = Math.floor(len / 26), side = r.width / 2 + 0.6;
    for (let i = 0; i <= n; i++) {
      const t = r.from + (len * (i + 0.5)) / (n + 1), s = i % 2 ? 1 : -1;
      const x = r.axis === 'x' ? t : r.at + side * s, z = r.axis === 'x' ? r.at + side * s : t;
      const lx = r.axis === 'x' ? t : r.at + (side - 3) * s, lz = r.axis === 'x' ? r.at + (side - 3) * s : t;
      if (map.drivable(lx, lz)) out.push({ x, z, lx, lz });
    }
  }
  // Warm pools where people are: every shop door, the market and the colony park.
  for (const s of [...map.pickups, ...map.drops]) out.push({ x: s.doorX, z: s.doorZ, lx: s.x, lz: s.z });
  for (const [c, r] of [[9, 4], [6, 10], [12, 10], [19.5, 4.5], [18, 10], [9, 19], [6, 21]]) out.push({ x: colX(c), z: rowZ(r), lx: colX(c), lz: rowZ(r) });
  return out;
}

/** Night falls during a shift. Lamps are a small baked map; headlights and beacons are uniforms. */
export class Night {
  level = 0;
  constructor(map: WorldMap) {
    const N = 320, data = new Uint8Array(N * N);
    for (const l of lampPositions(map)) {
      const R = 8.5, cx = l.lx + N / 2, cz = l.lz + N / 2;
      for (let z = Math.max(0, Math.floor(cz - R)); z < Math.min(N, cz + R); z++) for (let x = Math.max(0, Math.floor(cx - R)); x < Math.min(N, cx + R); x++) {
        const v = 255 * (1 - smoothstep(1.5, R, Math.hypot(x + 0.5 - cx, z + 0.5 - cz)));
        if (v > data[z * N + x]) data[z * N + x] = v;
      }
    }
    const t = new THREE.DataTexture(data, N, N, THREE.RedFormat);
    t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    PRINT.uLamps.value = t;
  }

  /** Dusk begins about a minute in, hangs in warm magenta for a moment, and is full night by two. Rush hour starts at dusk. */
  update(ctx: GameCtx, x: number, z: number, h: number, dt: number, force?: number): void {
    const r = ctx.run, t = r.time + (r.mode === 'rush' ? 75 : 0);
    const want = force ?? (r.phase === 'title' || r.mode === 'free' ? 0 : 0.36 * smoothstep(65, 78, t) + 0.64 * smoothstep(88, 115, t));
    this.level = want < this.level - 0.5 ? want : this.level + (want - this.level) * Math.min(1, dt * 2 + 0.002);
    PRINT.uNight.value = this.level;
    if (this.level < 0.01) return;
    const L = PRINT.uLights.value;
    L[0].set(x, z, h, 1);
    let i = 1;
    for (const c of ctx.chasers) {
      if (i >= 5) break;
      if (c.dead || c.kind === 'dogs' || Math.abs(c.x - x) > 60 || Math.abs(c.z - z) > 50) continue;
      if (c.kind === 'cop') L[i++].set(c.x, c.z, c.h, Math.floor(ctx.time * 5) % 2 ? 2 : 3);
      else if (c.state !== 'wrecked') L[i++].set(c.x, c.z, c.h, 1);
    }
    for (const v of ctx.vehicles) {
      if (i >= 8) break;
      if (Math.abs(v.x - x) > 48 || Math.abs(v.z - z) > 40) continue;
      L[i++].set(v.x + Math.sin(v.h) * v.halfLen, v.z + Math.cos(v.h) * v.halfLen, v.h, 1);
    }
    while (i < 8) L[i++].w = 0;
  }
}
