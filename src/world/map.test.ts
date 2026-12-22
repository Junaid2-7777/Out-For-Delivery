import { describe, expect, it } from 'vitest';
import { Buildings } from '../render/city-buildings';
import { buildDistricts } from '../render/city-districts';
import { Layers, type SignAtlas } from '../render/city-geo';
import { buildProps } from '../render/city-props';
import { ALLEY, WorldMap, colX, rowZ } from './map';

/** The map with every solid the set dressing adds to it. Lettering needs a canvas, so the signs are blank. */
function dressed(): WorldMap {
  const map = new WorldMap(), L = new Layers(), signs = { sign: () => [0, 0, 1, 1] } as unknown as SignAtlas;
  buildProps(map, L, new Buildings(map, L, signs), signs); buildDistricts(map, L, signs);
  return map;
}

describe('dressed map', () => {
  it('keeps every solid two metres off the lines the route arrows follow', () => {
    const map = dressed(), bad: string[] = [];
    for (const b of map.extras) {
      // a low thing between two facing kickers is meant to be flown over
      const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, kick = map.ramps.filter((k) => Math.hypot(k.x - x, k.z - z) < 9);
      if (b.low && kick.some((k) => kick.some((q) => Math.cos(k.h - q.h) < -0.9))) continue;
      for (let r = map.row(b.z0) - 1; r <= map.row(b.z1) + 1; r++) for (let c = map.col(b.x0) - 1; c <= map.col(b.x1) + 1; c++) {
        if (map.solid(c, r) || 'pg'.includes(map.char(c, r))) continue; // a square or the maidan may have a centrepiece: there is room all round it
        for (const [dc, dr] of [[1, 0], [0, 1]]) {
          if (map.solid(c + dc, r + dr) || 'pg'.includes(map.char(c + dc, r + dr))) continue;
          const gx = Math.max(0, b.x0 - colX(c + dc), colX(c) - b.x1), gz = Math.max(0, b.z0 - rowZ(r + dr), rowZ(r) - b.z1);
          if (Math.hypot(gx, gz) < 1.85) bad.push(`${x.toFixed(1)},${z.toFixed(1)} on ${c},${r} by ${Math.hypot(gx, gz).toFixed(2)}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('keeps cars out of the alleys and lets a scooter through', () => {
    const map = new WorldMap();
    for (const { walls: [a, b], along } of map.alleys()) {
      const wide = along === 'z' ? b.x0 - a.x1 : b.z0 - a.z1;
      expect(wide).toBeCloseTo(2 * ALLEY); expect(wide).toBeLessThan(5); expect(wide).toBeGreaterThan(4);
    }
    expect(map.roads.some((r) => { for (let t = r.from; t <= r.to; t += 5) if (map.charAt(r.axis === 'x' ? t : r.at, r.axis === 'x' ? r.at : t) === 'n') return true; return false; })).toBe(false);
  });

  it('names the big roads and the southern lanes', () => {
    const map = new WorldMap(), at = (c: number, r: number) => map.districtName(colX(c), rowZ(r));
    expect([at(35, 30), at(8, 30), at(20, 13), at(35, 34), at(14, 20), at(7, 4), at(19, 4), at(27, 20)]).toEqual(['Mithai Lane', 'Fisher Lane', 'MG Road', 'Bandar Road', 'The Avenue', 'The Market', 'The Colony', null]);
  });
});
