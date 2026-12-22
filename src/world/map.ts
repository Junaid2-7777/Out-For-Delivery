/**
 * The city as data: a 45 x 43 grid of 10 m tiles. The origin sits in the middle
 * of the old town centre (columns and rows 0-29); the city grew east and south
 * from there, so the west and north edges are nearer than the others.
 * Rendering (city.ts), traffic, chasers and orders all read from here.
 *
 *   #  building block (solid)      =  main road, two tiles wide
 *   ~  sea (solid)                 .  street, one tile wide, two lanes
 *   s  beach sand                  m  market lane (narrow feel, stalls)
 *   v  railway viaduct (solid)     c  colony lane (speed breakers, dogs)
 *   u  underpass beneath the viaduct (drivable, roofed)
 *   g  maidan, open dusty ground   p  paved plaza or small park
 *   o  old-town flagstones         n  alley too narrow for a car
 *   q  harbour quay                j  timber jetty
 *   w  water a scooter can jump    k  the temple tank (solid)
 *   l  tech-park lawn              x  building site, bare earth
 *   f  fairground dirt             a  a fairground ride (solid)
 */
import type { Spot, Surface, ZoneId } from '../types';
import { hyp } from '../game/math';

export const TILE = 10;
export const COLS = 45;
export const ROWS = 43;
/** Distance from the origin to the west and north edges. Not half the size: the city is not centred. */
export const HALF_W = 150;
export const HALF_H = 150;
/** World coordinates of the far edges. */
export const EAST = COLS * TILE - HALF_W;
export const SOUTH = ROWS * TILE - HALF_H;
/** Pavement width: solid boxes are inset by this much on sides facing open ground. */
export const KERB = 1;

export const LAYOUT: readonly string[] = [
  // the old centre is columns 0-27, rows 0-27
  '~~~##########################################', // 0
  '~~s...........==.......u...................##', // 1
  '~~s.####m#####==##c##c#v###.#o####o###o###.##', // 2
  '~~s.####m#####==##c##c#v###.#o####o###o###.##', // 3
  '~~s.mmmmmmmmmm==cccppc#v###.oooooooooooooo.##', // 4
  '~~s.##m####m##==##cppc#v###.##n#oooooo#o##.##', // 5
  '~~s.##m####m##==##c##c#v###.##n#okkkko#o##.##', // 6
  '~~s...........==.......u....oooookkkkooooo.##', // 7
  '~~s.###m###m##==#c###c#v###.##o#okkkko#n##.##', // 8
  '~~s.###m###m##==#c###c#v###.##o#oooooo#n##.##', // 9
  '~~s.mmmmmmmmmm==cccccc#v###.oooooooooooooo.##', // 10
  '~~s.####m#####==###c###v###.#o###n####o###.##', // 11
  '~~s.####m#####==###c###v###.#o###n####o###.##', // 12
  '~~s====================u==================.##', // 13
  '~~s====================u==================.##', // 14
  '~~s.###g###g##==###.###v###.lllllll.llllll.##', // 15
  '~~s.gggggggggg==###.###v###.l##l##l.##ll##.##', // 16
  '~~s.gggggggggg==###.###v###.l##l##l.##ll##.##', // 17
  '~~s.gggggggggg==.......u....lllllll.llllll.##', // 18
  '~~s.gggggggggg==#pp.###v###.l##l##l.lwwwwl.##', // 19
  '~~s.gggggggggg==#pp.###v###.l##l##l.llllll.##', // 20
  '~~s.gggggggggg==###.###v###.lllllll.##ll##.##', // 21
  '~~s.gggggggggg==.......u...................##', // 22
  '~~s.##.####.##==##.##.#v###.xxxxxxx.l####l.##', // 23
  '~~s.##.####.##==##.##.#v###.xx##xxx.l####l.##', // 24
  '~~s...........==##.##.#v###.xx##xxx.llllll.##', // 25
  '~~s.####.#####==##.##.#v###.xxxxxxx.l####l.##', // 26
  '~~s...........==.......u...................##', // 27
  '~~s.##c####c##==##.##.#v###.###.####.#####.##', // 28
  '~~s.##c####c##==##.##.#v###.###.####.#####.##', // 29
  '~~s.cccccccccc==.......u....mmmmmmmmmmmmmm.##', // 30
  '~~s.##c####c##==###n###v###.###.####.#####.##', // 31
  '~~s.##c####c##==###n###v###.###.####.#####.##', // 32
  '~~s====================u===================##', // 33
  '~~~====================u===================##', // 34
  '~~~q##qqqqqqq#==###n###v#n#.ffffffffffffff.##', // 35
  '~~~q~~~j~~~qq#==###n###v#n#.ffaaffffffaaff.##', // 36
  '~~~q~~~j~~~qq.==.......u....ffaaffaaffaaff.##', // 37
  '~~jjjwjjjwjqq#==#n####nv###.ffffffaaffffff.##', // 38
  '~~~q~~~j~~~qq#==#n####nv###.ffffffffffffff.##', // 39
  '~~~qqqqqqqqqq.==.......u...................##', // 40
  '~~~~~~~~~~~~~################################', // 41
  '~~~~~~~~~~~~~################################', // 42
];

/** low: something a scooter in the air passes over. */
export interface Box { x0: number; z0: number; x1: number; z1: number; low?: boolean }
/** A kicker: climbs along heading h for `len` metres to `rise`, then drops away over `back`. x, z is the crest. */
export interface Ramp { x: number; z: number; h: number; width: number; len: number; rise: number; back: number }
/** Traffic lights. All of them share one clock. */
export interface SignalSpot { x: number; z: number; half: number }
export interface RoadSeg { id: string; axis: 'x' | 'z'; /** centre line */ at: number; from: number; to: number; width: number; main: boolean }
export interface SpeedBreaker { x: number; z: number; /** direction of travel it lies across */ axis: 'x' | 'z'; width: number }
export interface DogTerritory { id: string; name: string; x: number; z: number; r: number; beds: { x: number; z: number }[] }

/** What the rider is told when he crosses into a part of the city. Plain streets have no name worth saying. */
const PLACE: Partial<Record<ZoneId, string>> = { market: 'The Market', colony: 'The Colony', underpass: 'The Underpass', maidan: 'The Maidan', beach: 'The Beach', main: 'The Avenue', hub: 'Sijjy Depot', harbour: 'Jhinga Bandar', oldtown: 'Chandan Pol', techpark: 'Baadal Park', fair: 'Chakkar Maidan' };

const SOLID = new Set(['#', '~', 'v', 'w', 'k', 'a']);
/** Half the clear width of an alley: a scooter or a police bike fits, a car does not. */
export const ALLEY = 2.35;
export const isSolidChar = (c: string) => SOLID.has(c);
/** 1 for every solid tile. Asked thousands of times a second by routes, sight lines and collisions, so it is a flat array. */
const WALL = Uint8Array.from({ length: COLS * ROWS }, (_, i) => (SOLID.has(LAYOUT[(i / COLS) | 0][i % COLS]) ? 1 : 0));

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
    { id: 'beach', axis: 'z', at: colX(3), from: rowZ(1), to: rowZ(34), width: 10, main: false },
    { id: 'avenue', axis: 'z', at: colX(14) + 5, from: rowZ(1), to: rowZ(40), width: 20, main: true },
    { id: 'college', axis: 'z', at: colX(19), from: rowZ(15), to: rowZ(22), width: 10, main: false },
    { id: 'east', axis: 'z', at: colX(27), from: rowZ(1), to: rowZ(40), width: 10, main: false },
    { id: 'north', axis: 'x', at: rowZ(1), from: colX(3), to: colX(42), width: 10, main: false },
    { id: 'temple', axis: 'x', at: rowZ(7), from: colX(3), to: colX(27), width: 10, main: false },
    { id: 'mg', axis: 'x', at: rowZ(13) + 5, from: colX(3), to: colX(42), width: 20, main: true },
    { id: 'station', axis: 'x', at: rowZ(18), from: colX(16), to: colX(27), width: 10, main: false },
    { id: 'depot', axis: 'x', at: rowZ(22), from: colX(16), to: colX(42), width: 10, main: false },
    { id: 'club', axis: 'x', at: rowZ(25), from: colX(3), to: colX(13), width: 10, main: false },
    { id: 'south', axis: 'x', at: rowZ(27), from: colX(3), to: colX(42), width: 10, main: false },
    { id: 'ring', axis: 'z', at: colX(42), from: rowZ(1), to: rowZ(40), width: 10, main: false },
    { id: 'cloud', axis: 'z', at: colX(35), from: rowZ(15), to: rowZ(26), width: 10, main: false },
    { id: 'mill', axis: 'x', at: rowZ(30), from: colX(16), to: colX(27), width: 10, main: false },
    { id: 'bandar', axis: 'x', at: rowZ(33) + 5, from: colX(3), to: colX(42), width: 20, main: true },
    { id: 'godown', axis: 'x', at: rowZ(37), from: colX(16), to: colX(27), width: 10, main: false },
    { id: 'ferry', axis: 'x', at: rowZ(40), from: colX(16), to: colX(42), width: 10, main: false },
  ];

  /** The signalled junctions: MG Road x the avenue, and Bandar Road x the avenue. */
  readonly signals: readonly SignalSpot[] = [{ x: colX(14) + 5, z: rowZ(13) + 5, half: 10 }, { x: colX(14) + 5, z: rowZ(33) + 5, half: 10 }];
  readonly signal: SignalSpot = this.signals[0];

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
    spot('p_crab', 'Captain Crab', 'harbour', 12, 36, 13, 36),
    spot('p_jalebi', 'Pol Jalebi House', 'oldtown', 31, 10, 31, 11),
    spot('p_bytes', 'Byte Bites', 'techpark', 35, 17, 36, 17),
    spot('p_chaat', 'Mela Chaat Corner', 'market', 34, 30, 34, 29),
    spot('p_mill', 'Mill Canteen', 'street', 18, 37, 18, 38),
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
    spot('d_east_s', 'Junction Lodge', 'street', 27, 20, 26, 20),
    spot('d_beach_n', 'Sea Breeze', 'beach', 3, 3, 4, 3),
    spot('d_beach_s', 'Lighthouse Flats', 'beach', 3, 23, 4, 23),
    spot('d_pavilion', 'Cricket Pavilion', 'maidan', 9, 21, 9, 23),
    spot('d_college', 'Ladies Hostel', 'street', 19, 16, 20, 16),
    spot('d_depot', 'Depot Quarters', 'street', 21, 24, 22, 24),
    spot('d_south', 'Railway Colony', 'street', 25, 27, 25, 26),
    spot('d_temple', 'Temple Street', 'street', 9, 7, 9, 6),
    spot('d_wadi', 'Fisher Lane', 'colony', 8, 30, 8, 29),
    spot('d_ice', 'Ice Factory', 'harbour', 12, 39, 13, 39),
    spot('d_mole', 'Net Menders', 'harbour', 6, 35, 5, 35),
    spot('d_mill', 'Mill Chawl', 'street', 20, 30, 20, 29),
    spot('d_ferry', 'Ferry Office', 'street', 18, 40, 18, 41),
    spot('d_kund', 'Kund View', 'oldtown', 32, 8, 31, 8),
    spot('d_haveli', 'Peacock Haveli', 'oldtown', 39, 6, 40, 6),
    spot('d_pol', 'Brass Lane', 'oldtown', 29, 3, 28, 3),
    spot('d_gate', 'Old Gate', 'oldtown', 38, 12, 39, 12),
    spot('d_cloud_a', 'Cloud One', 'techpark', 31, 16, 30, 16),
    spot('d_cloud_b', 'Unicorn Tower', 'techpark', 41, 23, 40, 23),
    spot('d_site', 'Site Office', 'techpark', 32, 24, 31, 24),
    spot('d_mela', 'Bangle Tent', 'fair', 37, 36, 38, 36),
    spot('d_wheel', 'The Big Wheel', 'fair', 33, 37, 34, 37),
    spot('d_bazaar', 'Mithai Lane', 'market', 40, 30, 40, 31),
    spot('d_ringroad', 'Ring Road Flats', 'street', 42, 32, 41, 32),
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
    { x: colX(9), z: rowZ(30), axis: 'x', width: 10 },
    { x: colX(27), z: rowZ(31), axis: 'z', width: 10 },
    { x: colX(29), z: rowZ(10), axis: 'x', width: 10 },
    { x: colX(39), z: rowZ(4), axis: 'x', width: 10 },
    { x: colX(35), z: rowZ(20), axis: 'z', width: 10 },
    { x: colX(38), z: rowZ(27), axis: 'x', width: 10 },
    { x: colX(42), z: rowZ(18), axis: 'z', width: 10 },
    { x: colX(33), z: rowZ(40), axis: 'x', width: 10 },
  ];

  /** Kickers. Crests over water face each other across it. */
  readonly ramps: readonly Ramp[] = [
    ramp(colX(4) + 3.6, rowZ(38), 1, 0), ramp(colX(6) - 3.6, rowZ(38), -1, 0), ramp(colX(8) + 3.6, rowZ(38), 1, 0), ramp(colX(10) - 3.6, rowZ(38), -1, 0),
    ramp(colX(39) - 5, rowZ(18) + 3.6, 0, 1), ramp(colX(39) - 5, rowZ(20) - 3.6, 0, -1),
    ramp(colX(33) - 4, rowZ(26), 1, 0, 1.9), ramp(177, rowZ(39), 1, 0), ramp(191, rowZ(39), -1, 0), ramp(colX(2), rowZ(31), 0, -1, 1.1), ramp(190, rowZ(26), -1, 0, 1.9),
  ];

  readonly dogs: DogTerritory[] = [
    { id: 'colony', name: 'The Colony Gang', x: colX(19.5), z: rowZ(5.5), r: 48, beds: [{ x: colX(19), z: rowZ(4) }, { x: colX(20), z: rowZ(5) }] },
    { id: 'maidan', name: 'The Maidan Boys', x: colX(8.5), z: rowZ(19), r: 46, beds: [{ x: colX(6), z: rowZ(17) }, { x: colX(11), z: rowZ(20) }] },
    { id: 'depot', name: 'The Depot Pack', x: colX(19), z: rowZ(24.5), r: 36, beds: [{ x: colX(18), z: rowZ(25) }] },
    { id: 'market', name: 'The Fish Market Four', x: colX(8), z: rowZ(8), r: 40, beds: [{ x: colX(7), z: rowZ(9) }] },
    { id: 'harbour', name: 'The Prawn Patrol', x: colX(9), z: rowZ(36), r: 44, beds: [{ x: colX(9), z: rowZ(35) }, { x: colX(12), z: rowZ(38) }] },
    { id: 'kund', name: 'The Kund Committee', x: colX(34), z: rowZ(7.5), r: 44, beds: [{ x: colX(33), z: rowZ(9) }, { x: colX(37), z: rowZ(5) }] },
    { id: 'cloud', name: 'The Server Room Strays', x: colX(33), z: rowZ(20), r: 42, beds: [{ x: colX(31), z: rowZ(18) }] },
    { id: 'mela', name: 'The Candyfloss Crew', x: colX(35), z: rowZ(36), r: 42, beds: [{ x: colX(36), z: rowZ(38) }, { x: colX(32), z: rowZ(35) }] },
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
          low: LAYOUT[r][c] === 'w',
        });
      }
    }
    // three autos parked nose to tail at the fair, and pipes at the building site: ride round, or fly over
    this.extras.push({ x0: 179, z0: rowZ(39) - 2.2, x1: 189, z1: rowZ(39) + 2.2, low: true }, { x0: 183.5, z0: rowZ(26) - 2.6, x1: 187.5, z1: rowZ(26) + 2.6, low: true });
    for (const s of this.alleys()) this.extras.push(...s.walls);
  }

  /** The buildings that squeeze each alley tile, one on either side of the way through. */
  alleys(): { c: number; r: number; along: 'x' | 'z'; walls: Box[] }[] {
    const out: { c: number; r: number; along: 'x' | 'z'; walls: Box[] }[] = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (this.char(c, r) !== 'n') continue;
      const along = this.solid(c - 1, r) ? 'z' : 'x', x = colX(c), z = rowZ(r), i0 = this.end(c, r, along, -1), i1 = this.end(c, r, along, 1), w = 5 + KERB;
      out.push({ c, r, along, walls: along === 'z'
        ? [{ x0: x - w, z0: z - 5 + i0, x1: x - ALLEY, z1: z + 5 - i1 }, { x0: x + ALLEY, z0: z - 5 + i0, x1: x + w, z1: z + 5 - i1 }]
        : [{ x0: x - 5 + i0, z0: z - w, x1: x + 5 - i1, z1: z - ALLEY }, { x0: x - 5 + i0, z0: z + ALLEY, x1: x + 5 - i1, z1: z + w }] });
    }
    return out;
  }
  /** Alley walls stop a pavement short of the street they open on. */
  private end(c: number, r: number, along: 'x' | 'z', s: number): number { return this.char(c + (along === 'x' ? s : 0), r + (along === 'z' ? s : 0)) === 'n' ? 0 : KERB; }

  /** Height of the ground: 0 everywhere but on a ramp. */
  groundY(x: number, z: number): number {
    for (const k of this.ramps) {
      const dx = x - k.x, dz = z - k.z;
      if (dx * dx + dz * dz > 90) continue;
      const s = Math.sin(k.h), c = Math.cos(k.h), t = dx * s + dz * c;
      if (t < -k.len || t > k.back ) continue;
      const edge = (k.width / 2 - Math.abs(dx * c - dz * s)) / 0.8; // the sides fall away rather than stand up
      if (edge > 0) return Math.min(1, edge) * k.rise * (t <= 0 ? 1 + t / k.len : 1 - t / k.back);
    }
    return 0;
  }

  char(c: number, r: number): string { return c < 0 || r < 0 || c >= COLS || r >= ROWS ? '#' : LAYOUT[r][c]; }
  solid(c: number, r: number): boolean { return c < 0 || r < 0 || c >= COLS || r >= ROWS || WALL[r * COLS + c] === 1; }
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
  drivable(x: number, z: number): boolean { return this.tileAt(x, z) >= 0; }

  surface(x: number, z: number): Surface { const i = this.tileAt(x, z); return i < 0 ? this.ground(this.charAt(x, z)) : this.grounds[i]; }
  private ground(ch: string): Surface {
    switch (ch) {
      case 'g': case 'f': case 'x': case 'l': return 'dust';
      case 's': return 'sand';
      case 'p': case 'o': case 'n': return 'paving';
      default: return 'road';
    }
  }

  zone(x: number, z: number): ZoneId { const i = this.tileAt(x, z); return i < 0 ? this.quarter(this.col(x), this.row(z)) : this.zones[i]; }
  private quarter(c: number, r: number): ZoneId {
    switch (this.char(c, r)) {
      case 'm': return 'market';
      case 'c': return 'colony';
      case 'u': return 'underpass';
      case 'q': case 'j': return 'harbour';
      case 'o': return 'oldtown';
      case 'n': return r < 13 ? 'oldtown' : 'street';
      case 'l': case 'x': return 'techpark';
      case 'f': return 'fair';
      case 'g': return 'maidan';
      case 's': return 'beach';
      case '=': return r >= 23 && r <= 26 ? 'hub' : 'main';
      case 'p': return r < 10 ? 'colony' : 'street';
      default: return c === 3 ? 'beach' : c === 35 && r > 14 && r < 27 ? 'techpark' : 'street';
    }
  }

  /** The name of the place, or null on a plain street. The big roads and the southern lanes have their own. */
  districtName(x: number, z: number): string | null {
    const i = this.tileAt(x, z), c = i % COLS, r = (i / COLS) | 0, ch = i < 0 ? '' : this.char(c, r);
    if (ch === 'm' && r === 30 && c >= 28) return 'Mithai Lane';
    if (ch === 'c' && r >= 28 && r <= 32) return 'Fisher Lane';
    if (ch === '=' && (r === 13 || r === 14)) return 'MG Road';
    if (ch === '=' && (r === 33 || r === 34)) return 'Bandar Road';
    return PLACE[this.zone(x, z)] ?? null;
  }

  /** Every open tile's surface and zone, worked out once: each body asks on each step. */
  private readonly grounds = Array.from({ length: COLS * ROWS }, (_, i) => this.ground(this.char(i % COLS, (i / COLS) | 0)));
  private readonly zones = Array.from({ length: COLS * ROWS }, (_, i) => this.quarter(i % COLS, (i / COLS) | 0));

  private extraAt: Box[][] = []; private extraN = -1; private extraLast: Box | undefined;
  /** The odd-shaped solids that could touch a circle of up to REACH metres about a point, in the order they were added. */
  extrasNear(x: number, z: number, r: number): readonly Box[] {
    const { extras } = this, n = extras.length;
    if (n !== this.extraN || extras[n - 1] !== this.extraLast) { // the city adds its own while it is being built
      this.extraN = n; this.extraLast = extras[n - 1]; this.extraAt = [];
      for (const b of extras) {
        const c0 = Math.max(0, this.col(b.x0 - REACH)), c1 = Math.min(COLS - 1, this.col(b.x1 + REACH)), r0 = Math.max(0, this.row(b.z0 - REACH)), r1 = Math.min(ROWS - 1, this.row(b.z1 + REACH));
        for (let i = r0; i <= r1; i++) for (let k = c0; k <= c1; k++) (this.extraAt[i * COLS + k] ??= []).push(b);
      }
    }
    const c = this.col(x), q = this.row(z);
    return r > REACH || c < 0 || q < 0 || c >= COLS || q >= ROWS ? extras : this.extraAt[q * COLS + c] ?? NONE;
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
    for (const b of this.extrasNear(x, z, r)) if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) fn(b);
  }

  /** True when no solid tile lies between the two points. Underpasses block sight. */
  sees(x0: number, z0: number, x1: number, z1: number): boolean {
    const dx = x1 - x0, dz = z1 - z0;
    const steps = Math.ceil(hyp(dx, dz) / 3);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (this.tileAt(x0 + dx * t, z0 + dz * t) < 0) return false;
    }
    return true;
  }
}

const REACH = 2, NONE: readonly Box[] = [];

function spot(id: string, name: string, zone: ZoneId, c: number, r: number, doorC: number, doorR: number): Spot {
  const x = colX(c), z = rowZ(r);
  const dx = Math.sign(doorC - c), dz = Math.sign(doorR - r);
  return { id, name, zone, x, z, doorX: x + dx * 5.2, doorZ: z + dz * 5.2 };
}

function ramp(x: number, z: number, dx: number, dz: number, rise = 1.5): Ramp { return { x, z, h: Math.atan2(dx, dz), width: 5, len: 6, rise, back: 1.1 }; }
