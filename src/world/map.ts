/**
 * The city as data: a 30 x 30 grid of 10 m tiles centred on the origin.
 * Rendering (city.ts), traffic, chasers and orders all read from here.
 *
 *   #  building block (solid)      =  main road, two tiles wide
 *   ~  sea (solid)                 .  street, one tile wide, two lanes
 *   s  beach sand                  m  market lane (narrow feel, stalls)
 *   v  railway viaduct (solid)     c  colony lane (speed breakers, dogs)
 *   u  underpass beneath the viaduct (drivable, roofed)
 *   g  maidan, open dusty ground   p  paved plaza or small park
 */
import type { Spot, Surface, ZoneId } from '../types';

export const TILE = 10;
export const COLS = 30;
export const ROWS = 30;
export const HALF_W = (COLS * TILE) / 2;
export const HALF_H = (ROWS * TILE) / 2;
/** Pavement width: solid boxes are inset by this much on sides facing open ground. */
export const KERB = 1;

export const LAYOUT: readonly string[] = [
  '~~s###########################', // 0
  '~~s..........==........u...###', // 1
  '~~s.####m#####==##c##c#v###.##', // 2
  '~~s.####m#####==##c##c#v###.##', // 3
  '~~s.mmmmmmmmmm==cccppc#v###.##', // 4
  '~~s.##m####m##==##cppc#v###.##', // 5
  '~~s.##m####m##==##c##c#v###.##', // 6
  '~~s...........==.......u....##', // 7
  '~~s.###m###m##==#c###c#v###.##', // 8
  '~~s.###m###m##==#c###c#v###.##', // 9
  '~~s.mmmmmmmmmm==cccccc#v###.##', // 10
  '~~s.####m#####==###c###v###.##', // 11
  '~~s.####m#####==###c###v###.##', // 12
  '~~s====================u======', // 13 (east end is capped below)
  '~~s====================u======', // 14
  '~~s.###g###g##==###.###v###.##', // 15
  '~~s.gggggggggg==###.###v###.##', // 16
  '~~s.gggggggggg==###.###v###.##', // 17
  '~~s.gggggggggg==.......u....##', // 18
  '~~s.gggggggggg==#pp.###v###.##', // 19
  '~~s.gggggggggg==#pp.###v###.##', // 20
  '~~s.gggggggggg==###.###v###.##', // 21
  '~~s.gggggggggg==.......u....##', // 22
  '~~s.##.####.##==##.##.#v###.##', // 23
  '~~s.##.####.##==##.##.#v###.##', // 24
  '~~s...........==##.##.#v###.##', // 25
  '~~s.####.#####==##.##.#v###.##', // 26
  '~~s...........==.......u....##', // 27
  '~~s###########################', // 28
  '~~s###########################', // 29
].map((row, r) => {
  let s = row.padEnd(COLS, '#').slice(0, COLS);
  if (r === 13 || r === 14) s = s.slice(0, 28) + '##';
  if (r === 1) s = '~~s...........==.......u....##';
  if (r === 0 || r >= 28) s = '~~~' + '#'.repeat(27);
  return s;
});

export interface Box { x0: number; z0: number; x1: number; z1: number }
export interface RoadSeg { id: string; axis: 'x' | 'z'; /** centre line */ at: number; from: number; to: number; width: number; main: boolean }
export interface SpeedBreaker { x: number; z: number; /** direction of travel it lies across */ axis: 'x' | 'z'; width: number }
export interface DogTerritory { id: string; name: string; x: number; z: number; r: number; beds: { x: number; z: number }[] }

const SOLID = new Set(['#', '~', 'v']);
export const isSolidChar = (c: string) => SOLID.has(c);

export const colX = (c: number) => (c + 0.5) * TILE - HALF_W;
export const rowZ = (r: number) => (r + 0.5) * TILE - HALF_H;

export class WorldMap {
  readonly layout = LAYOUT;
  readonly cols = COLS;
  readonly rows = ROWS;
  /** one box per solid tile, inset by KERB on sides facing open ground */
  readonly boxes: (Box | null)[] = [];
  /** extra solids added by set dressing (banyan trunk, monument); keep these few */
  readonly extras: Box[] = [];

  /** Straight roads for traffic and paint. Traffic keeps LEFT. */
  readonly roads: RoadSeg[] = [
    { id: 'beach', axis: 'z', at: colX(3), from: rowZ(1), to: rowZ(27), width: 10, main: false },
    { id: 'avenue', axis: 'z', at: colX(14) + 5, from: rowZ(1), to: rowZ(27), width: 20, main: true },
    { id: 'college', axis: 'z', at: colX(19), from: rowZ(15), to: rowZ(22), width: 10, main: false },
    { id: 'east', axis: 'z', at: colX(27), from: rowZ(1), to: rowZ(27), width: 10, main: false },
    { id: 'north', axis: 'x', at: rowZ(1), from: colX(3), to: colX(27), width: 10, main: false },
    { id: 'temple', axis: 'x', at: rowZ(7), from: colX(3), to: colX(27), width: 10, main: false },
    { id: 'mg', axis: 'x', at: rowZ(13) + 5, from: colX(3), to: colX(27), width: 20, main: true },
    { id: 'station', axis: 'x', at: rowZ(18), from: colX(16), to: colX(27), width: 10, main: false },
    { id: 'depot', axis: 'x', at: rowZ(22), from: colX(16), to: colX(27), width: 10, main: false },
    { id: 'club', axis: 'x', at: rowZ(25), from: colX(3), to: colX(13), width: 10, main: false },
    { id: 'south', axis: 'x', at: rowZ(27), from: colX(3), to: colX(27), width: 10, main: false },
  ];

  /** The one signalled junction: MG Road x the avenue. */
  readonly signal: { x: number; z: number; half: number } = { x: colX(14) + 5, z: rowZ(13) + 5, half: 10 };

  /** Spawn on the avenue outside the Sijjy store, facing north up the screen. */
  readonly spawn = { x: colX(14) + 2.5, z: rowZ(25), h: Math.PI };
  /** The Sijjy store occupies the block east of the avenue at rows 23-26, cols 16-17. */
  readonly hub = { x: colX(16), z: rowZ(24) };

  readonly pickups: Spot[] = [
    spot('p_sijjy', 'Sijjy Store', 'hub', 15, 24, 16, 24),
    spot('p_biryani', 'Biryani Bhavan', 'market', 6, 4, 6, 3),
    spot('p_bakery', 'Cloud Nine Bakery', 'street', 19, 20, 20, 20),
    spot('p_chai', 'Chai Junction', 'beach', 3, 10, 4, 9),
    spot('p_tiffin', 'Amma Tiffins', 'street', 11, 25, 11, 26),
  ];

  readonly drops: Spot[] = [
    spot('d_junction', 'MG Heights', 'main', 14, 9, 13, 9),
    spot('d_market_w', 'Bangle Bazaar', 'market', 5, 10, 5, 11),
    spot('d_market_e', 'Tailor Lane', 'market', 12, 4, 12, 3),
    spot('d_market_n', 'Spice House', 'market', 8, 2, 9, 2),
    spot('d_colony_w', 'Colony Gate 1', 'colony', 17, 10, 17, 11),
    spot('d_colony_park', 'Park View', 'colony', 21, 4, 22, 4),
    spot('d_colony_n', 'Anand Niwas', 'colony', 18, 2, 17, 2),
    spot('d_east_n', 'Lakeside Towers', 'street', 27, 4, 26, 4),
    spot('d_east_s', 'Tech Park', 'street', 27, 20, 26, 20),
    spot('d_beach_n', 'Sea Breeze', 'beach', 3, 3, 4, 3),
    spot('d_beach_s', 'Lighthouse Flats', 'beach', 3, 23, 4, 23),
    spot('d_pavilion', 'Cricket Pavilion', 'maidan', 9, 21, 9, 23),
    spot('d_college', 'Ladies Hostel', 'street', 19, 16, 20, 16),
    spot('d_depot', 'Depot Quarters', 'street', 21, 24, 22, 24),
    spot('d_south', 'Railway Colony', 'street', 25, 27, 25, 26),
    spot('d_temple', 'Temple Street', 'street', 9, 7, 9, 6),
  ];

  readonly breakers: SpeedBreaker[] = [
    { x: colX(18), z: rowZ(3), axis: 'z', width: 10 },
    { x: colX(21), z: rowZ(6), axis: 'z', width: 10 },
    { x: colX(17), z: rowZ(8.5), axis: 'z', width: 10 },
    { x: colX(21), z: rowZ(8.5), axis: 'z', width: 10 },
    { x: colX(19), z: rowZ(10), axis: 'x', width: 10 },
    { x: colX(19), z: rowZ(17), axis: 'z', width: 10 },
    { x: colX(8), z: rowZ(7), axis: 'x', width: 10 },
    { x: colX(27), z: rowZ(11), axis: 'z', width: 10 },
    { x: colX(3), z: rowZ(18), axis: 'z', width: 10 },
    { x: colX(8), z: rowZ(27), axis: 'x', width: 10 },
  ];

  readonly dogs: DogTerritory[] = [
    { id: 'colony', name: 'The Colony Gang', x: colX(19.5), z: rowZ(5.5), r: 48, beds: [{ x: colX(19), z: rowZ(4) }, { x: colX(20), z: rowZ(5) }] },
    { id: 'maidan', name: 'The Maidan Boys', x: colX(8.5), z: rowZ(19), r: 46, beds: [{ x: colX(6), z: rowZ(17) }, { x: colX(11), z: rowZ(20) }] },
    { id: 'depot', name: 'The Depot Pack', x: colX(19), z: rowZ(24.5), r: 36, beds: [{ x: colX(18), z: rowZ(25) }] },
    { id: 'market', name: 'The Fish Market Four', x: colX(8), z: rowZ(8), r: 40, beds: [{ x: colX(7), z: rowZ(9) }] },
  ];

  constructor() {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!this.solid(c, r)) { this.boxes.push(null); continue; }
        const x0 = c * TILE - HALF_W, z0 = r * TILE - HALF_H;
        this.boxes.push({
          x0: x0 + (this.solid(c - 1, r) ? 0 : KERB),
          x1: x0 + TILE - (this.solid(c + 1, r) ? 0 : KERB),
          z0: z0 + (this.solid(c, r - 1) ? 0 : KERB),
          z1: z0 + TILE - (this.solid(c, r + 1) ? 0 : KERB),
        });
      }
    }
  }

  char(c: number, r: number): string { return c < 0 || r < 0 || c >= COLS || r >= ROWS ? '#' : LAYOUT[r][c]; }
  solid(c: number, r: number): boolean { return SOLID.has(this.char(c, r)); }
  col(x: number): number { return Math.floor((x + HALF_W) / TILE); }
  row(z: number): number { return Math.floor((z + HALF_H) / TILE); }
  /**
   * Index of the open tile a point belongs to. Standing on a building's kerb
   * counts as the street beside it. Returns -1 deep inside a solid.
   */
  tileAt(x: number, z: number): number {
    const c = this.col(x), r = this.row(z);
    if (!this.solid(c, r)) return r * COLS + c;
    const lx = x + HALF_W - c * TILE, lz = z + HALF_H - r * TILE, k = KERB + 0.05;
    const w = lx < k ? -1 : lx > TILE - k ? 1 : 0, n = lz < k ? -1 : lz > TILE - k ? 1 : 0;
    if (w && !this.solid(c + w, r)) return r * COLS + c + w;
    if (n && !this.solid(c, r + n)) return (r + n) * COLS + c;
    if (w && n && !this.solid(c + w, r + n)) return (r + n) * COLS + c + w;
    return -1;
  }
  charAt(x: number, z: number): string { const i = this.tileAt(x, z); return i < 0 ? this.char(this.col(x), this.row(z)) : LAYOUT[(i / COLS) | 0][i % COLS]; }
  drivable(x: number, z: number): boolean { return !SOLID.has(this.charAt(x, z)); }

  surface(x: number, z: number): Surface {
    switch (this.charAt(x, z)) {
      case 'g': return 'dust';
      case 's': return 'sand';
      case 'p': return 'paving';
      default: return 'road';
    }
  }

  zone(x: number, z: number): ZoneId {
    const i = this.tileAt(x, z), c = i < 0 ? this.col(x) : i % COLS, r = i < 0 ? this.row(z) : (i / COLS) | 0;
    switch (this.char(c, r)) {
      case 'm': return 'market';
      case 'c': return 'colony';
      case 'u': return 'underpass';
      case 'g': return 'maidan';
      case 's': return 'beach';
      case '=': return r >= 23 && r <= 26 ? 'hub' : 'main';
      case 'p': return r < 10 ? 'colony' : 'street';
      default: return c === 3 ? 'beach' : 'street';
    }
  }

  /** Calls fn for every solid box that could touch a circle. */
  near(x: number, z: number, r: number, fn: (b: Box) => void): void {
    const c0 = this.col(x - r), c1 = this.col(x + r), r0 = this.row(z - r), r1 = this.row(z + r);
    for (let rr = Math.max(0, r0); rr <= Math.min(ROWS - 1, r1); rr++) {
      for (let cc = Math.max(0, c0); cc <= Math.min(COLS - 1, c1); cc++) {
        const b = this.boxes[rr * COLS + cc];
        if (b) fn(b);
      }
    }
    for (const b of this.extras) if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) fn(b);
  }

  /** True when no solid tile lies between the two points. Underpasses block sight. */
  sees(x0: number, z0: number, x1: number, z1: number): boolean {
    const dx = x1 - x0, dz = z1 - z0;
    const steps = Math.ceil(Math.hypot(dx, dz) / 3);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (SOLID.has(this.charAt(x0 + dx * t, z0 + dz * t))) return false;
    }
    return true;
  }
}

function spot(id: string, name: string, zone: ZoneId, c: number, r: number, doorC: number, doorR: number): Spot {
  const x = colX(c), z = rowZ(r);
  const dx = Math.sign(doorC - c), dz = Math.sign(doorR - r);
  return { id, name, zone, x, z, doorX: x + dx * 5.2, doorZ: z + dz * 5.2 };
}
