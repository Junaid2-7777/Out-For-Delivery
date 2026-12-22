import * as THREE from 'three';
import type { GameCtx } from '../types';
import { lerp, smoothstep } from '../game/math';
import { FRAME } from '../world/frame';
import { COLS, HALF_H, HALF_W, ROWS, TILE, colX, rowZ, type WorldMap } from '../world/map';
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
  for (const [c, r] of [[9, 4], [6, 10], [12, 10], [19.5, 4.5], [18, 10], [9, 19], [6, 21],
    // the harbour front, the tank, the lawns, the bazaar and the fair
    [7, 35], [11.5, 36.5], [3, 38], [7, 38], [5, 40], [9, 40], [8, 30], [29, 7], [40, 7], [34, 4.5], [34, 9.5], [38, 10], [30, 4], [37, 5.5], [31, 18], [38, 18], [38, 20.5], [30, 25.7], [30, 30], [37, 30], [28.5, 35.5], [32.5, 35.4], [36, 35.4], [40.5, 37], [32.6, 37.5], [29, 38.7], [34.5, 39.3], [38, 38.6]]) out.push({ x: colX(c), z: rowZ(r), lx: colX(c), lz: rowZ(r) });
  return out;
}

/** How hard it is raining, 0 to 1, for anyone who wants to hear it. */
export const wetness = (): number => PRINT.uWet.value;
/** Seconds: when the monsoon burst starts and ends on the shift clock, and how long it takes to come and go. */
const RAIN = [92, 117, 2] as const;

/** Night falls during a shift. Lamps are a small baked map; headlights and beacons are uniforms. */
export class Night {
  level = 0;
  constructor(map: WorldMap) {
    // Whatever size the city is, and wherever its origin sits, plus a margin so no pool is cut off.
    const EDGE = 10, X0 = -HALF_W - EDGE, Z0 = -HALF_H - EDGE, W = COLS * TILE + 2 * EDGE, H = ROWS * TILE + 2 * EDGE, data = new Uint8Array(W * H);
    for (const l of lampPositions(map)) {
      const R = 8.5, cx = l.lx - X0, cz = l.lz - Z0;
      for (let z = Math.max(0, Math.floor(cz - R)); z < Math.min(H, cz + R); z++) for (let x = Math.max(0, Math.floor(cx - R)); x < Math.min(W, cx + R); x++) {
        const v = 255 * (1 - smoothstep(1.5, R, Math.hypot(x + 0.5 - cx, z + 0.5 - cz)));
        if (v > data[z * W + x]) data[z * W + x] = v;
      }
    }
    const t = new THREE.DataTexture(data, W, H, THREE.RedFormat); t.unpackAlignment = 1;
    t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    PRINT.uLamps.value = t; PRINT.uLampBox.value.set(X0, Z0, 1 / W, 1 / H);
  }

  /** Dusk comes half a minute in, once the first bag is home, hangs in warm magenta for a moment, and it is full night by 1:20. Rush hour starts at dusk. */
  update(ctx: GameCtx, x: number, z: number, h: number, dt: number, force?: number, rain = true, wet?: number): void {
    const r = ctx.run, t = r.time + (r.mode === 'rush' ? 45 : 0);
    const want = force ?? (r.phase === 'title' || r.mode === 'free' ? 0 : 0.36 * smoothstep(34, 45, t) + 0.64 * smoothstep(58, 80, t));
    this.level = want < this.level - 0.5 ? want : this.level + (want - this.level) * Math.min(1, dt * 2 + 0.002);
    PRINT.uNight.value = this.level;
    const pour = wet ?? (r.phase === 'title' || r.mode === 'free' ? 0 : smoothstep(RAIN[0], RAIN[0] + RAIN[2], t) * (1 - smoothstep(RAIN[1] - RAIN[2], RAIN[1], t)));
    PRINT.uWet.value = rain ? pour : 0;
    if (this.level < 0.01) return;
    const L = PRINT.uLights.value, a = FRAME.mix;
    L[0].set(x, z, h, 1);
    let i = 1;
    for (const c of ctx.chasers) {
      if (i >= 5) break;
      if (c.dead || c.kind === 'dogs' || Math.abs(c.x - x) > 60 || Math.abs(c.z - z) > 50) continue;
      if (c.kind === 'cop') L[i++].set(lerp(c.px, c.x, a), lerp(c.pz, c.z, a), c.h, Math.floor(ctx.time * 5) % 2 ? 2 : 3);
      else if (c.state !== 'wrecked') L[i++].set(lerp(c.px, c.x, a), lerp(c.pz, c.z, a), c.h, 1);
    }
    for (const v of ctx.vehicles) {
      if (i >= 8) break;
      if (Math.abs(v.x - x) > 48 || Math.abs(v.z - z) > 40) continue;
      L[i++].set(lerp(v.px, v.x, a) + Math.sin(v.h) * v.halfLen, lerp(v.pz, v.z, a) + Math.cos(v.h) * v.halfLen, v.h, 1);
    }
    while (i < 8) L[i++].w = 0;
    PRINT.uBeams.value.forEach((b, k) => b.set(Math.sin(L[k].z), Math.cos(L[k].z)));
  }
}
