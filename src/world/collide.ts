import type { Body } from '../types';
import { COLS, ROWS, type WorldMap } from './map';

export interface Hit { nx: number; nz: number; speed: number; x: number; z: number }

/**
 * Pushes a circle out of the static world and reflects its velocity.
 * Returns the hardest contact, or null. Never zeroes a velocity and always
 * pushes fully out: those two rules are what stop bodies getting stuck.
 */
export function collideWorld(map: WorldMap, b: Body, bounce: number, keep: number, offX = 0, offZ = 0): Hit | null {
  let worst: Hit | null = null;
  const R = b.r, { boxes } = map;
  for (let pass = 0; pass < 3; pass++) {
    const x = b.x + offX, z = b.z + offZ;
    let depth = 0, nx = 0, nz = 0;
    const c0 = Math.max(0, map.col(x - R)), c1 = Math.min(COLS - 1, map.col(x + R)), r0 = Math.max(0, map.row(z - R)), r1 = Math.min(ROWS - 1, map.row(z + R));
    const extra = map.extrasNear(x, z, R);
    if (!extra.length) { // the usual case by far: nothing but street underneath
      let open = true;
      for (let r = r0; r <= r1 && open; r++) for (let c = c0; c <= c1; c++) if (boxes[r * COLS + c]) { open = false; break; }
      if (open) break;
    }
    const tiles = r1 < r0 || c1 < c0 ? 0 : (r1 - r0 + 1) * (c1 - c0 + 1), wide = c1 - c0 + 1;
    // The tiles under the circle first, then the odd shapes: plain loops, because this runs for every body on every step.
    for (let i = 0, n = tiles + extra.length; i < n; i++) {
      const box = i < tiles ? boxes[(r0 + ((i / wide) | 0)) * COLS + c0 + (i % wide)] : extra[i - tiles];
      if (!box || (box.low && b.y > 0.2)) continue; // open ground, or sailing over it
      const cx = x < box.x0 ? box.x0 : x > box.x1 ? box.x1 : x;
      const cz = z < box.z0 ? box.z0 : z > box.z1 ? box.z1 : z;
      const dx = x - cx, dz = z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 > R * R) continue;
      if (d2 > 1e-9) {
        const d = Math.sqrt(d2);
        if (R - d > depth) { depth = R - d; nx = dx / d; nz = dz / d; }
      } else {
        // Centre is inside the box: leave by the nearest face.
        const l = x - box.x0, r = box.x1 - x, t = z - box.z0, u = box.z1 - z;
        const m = Math.min(l, r, t, u);
        if (m + R > depth) {
          depth = m + R;
          nx = m === l ? -1 : m === r ? 1 : 0;
          nz = nx !== 0 ? 0 : m === t ? -1 : 1;
        }
      }
    }
    if (depth <= 0) break;
    b.x += nx * (depth + 1e-4);
    b.z += nz * (depth + 1e-4);
    const vn = b.vx * nx + b.vz * nz;
    if (vn < 0) {
      const tx = b.vx - vn * nx, tz = b.vz - vn * nz;
      b.vx = tx * keep - vn * bounce * nx;
      b.vz = tz * keep - vn * bounce * nz;
      if (!worst || -vn > worst.speed) worst = { nx, nz, speed: -vn, x: x - nx * b.r, z: z - nz * b.r };
    }
  }
  return worst;
}

/**
 * Circle against circle. Separates by inverse mass and applies an impulse.
 * The normal points from b to a. Offsets let long vehicles use several circles.
 */
export function collideBodies(a: Body, b: Body, restitution = 0.4, aox = 0, aoz = 0, box = 0, boz = 0): Hit | null {
  const ax = a.x + aox, az = a.z + aoz, bx = b.x + box, bz = b.z + boz;
  let dx = ax - bx, dz = az - bz;
  const rr = a.r + b.r;
  const d2 = dx * dx + dz * dz;
  if (d2 >= rr * rr) return null;
  let d = Math.sqrt(d2);
  if (d < 1e-5) { dx = 1; dz = 0; d = 1; }
  const nx = dx / d, nz = dz / d;
  const ia = 1 / a.mass, ib = 1 / b.mass, sum = ia + ib;
  const push = (rr - Math.min(d, rr)) / sum;
  a.x += nx * push * ia; a.z += nz * push * ia;
  b.x -= nx * push * ib; b.z -= nz * push * ib;
  const vn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  if (vn < 0) {
    const j = (-(1 + restitution) * vn) / sum;
    a.vx += j * ia * nx; a.vz += j * ia * nz;
    b.vx -= j * ib * nx; b.vz -= j * ib * nz;
  }
  return { nx, nz, speed: Math.max(0, -vn), x: bx + nx * b.r, z: bz + nz * b.r };
}
