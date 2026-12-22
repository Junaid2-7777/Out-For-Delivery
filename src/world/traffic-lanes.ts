import type { WorldMap, RoadSeg } from './map';
import { angleDelta } from '../game/math';

/** Extra gap between a junction box and the stop line, so turns have room to be round. */
const INSET = 2;
const SAMPLES = 14;

export type Turn = 'lane' | 'straight' | 'left' | 'right' | 'uturn';

/** A piece of rail: a straight lane between junctions, or a curve through one. */
export interface Edge {
  id: number;
  turn: Turn;
  main: boolean;
  /** the road this lane belongs to (lanes only) */
  road: RoadSeg | null;
  /** distance of the lane from the road's centre line */
  offset: number;
  node: number; // junction this edge leads into (lanes) or lies in (curves)
  signal: 'x' | 'z' | null; // lanes: which light governs the far end
  xs: number[]; zs: number[]; hs: number[]; at: number[];
  len: number;
  next: number[];
}

export interface RailPose { x: number; z: number; h: number }

interface Junction { x: number; z: number; hx: number; hz: number; signal: boolean }

export function railAt(e: Edge, s: number, out: RailPose): RailPose {
  const n = e.at.length;
  if (n === 2) { // a lane is one straight piece, and nearly every call is about a lane
    const t = (s - e.at[0]) / Math.max(1e-6, e.at[1] - e.at[0]);
    out.x = e.xs[0] + (e.xs[1] - e.xs[0]) * t; out.z = e.zs[0] + (e.zs[1] - e.zs[0]) * t; out.h = e.hs[0];
    return out;
  }
  let i = 1;
  while (i < n - 1 && e.at[i] < s) i++;
  const t = (s - e.at[i - 1]) / Math.max(1e-6, e.at[i] - e.at[i - 1]);
  out.x = e.xs[i - 1] + (e.xs[i] - e.xs[i - 1]) * t;
  out.z = e.zs[i - 1] + (e.zs[i] - e.zs[i - 1]) * t;
  out.h = e.hs[i - 1] + angleDelta(e.hs[i - 1], e.hs[i]) * (t < 0 ? 0 : t > 1 ? 1 : t);
  return out;
}

/** Fills e with a cubic curve between two posed points. */
export function curve(e: Edge, x0: number, z0: number, h0: number, x1: number, z1: number, h1: number, handle: number): Edge {
  const ax = x0 + Math.sin(h0) * handle, az = z0 + Math.cos(h0) * handle;
  const bx = x1 - Math.sin(h1) * handle, bz = z1 - Math.cos(h1) * handle;
  e.xs.length = e.zs.length = e.hs.length = e.at.length = 0;
  for (let i = 0; i <= SAMPLES; i++) {
    const t = i / SAMPLES, u = 1 - t;
    const p = u * u * u, q = 3 * u * u * t, r = 3 * u * t * t, w = t * t * t;
    e.xs.push(p * x0 + q * ax + r * bx + w * x1);
    e.zs.push(p * z0 + q * az + r * bz + w * z1);
    const dx = u * u * (ax - x0) + 2 * u * t * (bx - ax) + t * t * (x1 - bx);
    const dz = u * u * (az - z0) + 2 * u * t * (bz - az) + t * t * (z1 - bz);
    e.hs.push(Math.atan2(dx, dz));
    e.at.push(i === 0 ? 0 : e.at[i - 1] + Math.hypot(e.xs[i] - e.xs[i - 1], e.zs[i] - e.zs[i - 1]));
  }
  e.len = e.at[SAMPLES];
  return e;
}

export const blankEdge = (id: number, turn: Turn): Edge =>
  ({ id, turn, main: false, road: null, offset: 0, node: -1, signal: null, xs: [], zs: [], hs: [], at: [], len: 0, next: [] });

const laneOffsets = (r: RoadSeg) => (r.main ? [3, 7] : [2.6]);
const headingOf = (r: RoadSeg, dir: number) => (r.axis === 'x' ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : dir > 0 ? 0 : Math.PI);

/** Every lane and every legal way through every junction, built once from map.roads. */
export class LaneGraph {
  readonly edges: Edge[] = [];
  readonly lanes: Edge[] = [];
  readonly nodes: Junction[] = [];
  private clash: Uint8Array;
  /** middle of each lane and how near the player must be for it to be worth filling, by index in lanes */
  readonly mx: Float64Array; readonly mz: Float64Array; readonly reach: Float64Array;

  constructor(map: WorldMap) {
    const xr = map.roads.filter((r) => r.axis === 'x'), zr = map.roads.filter((r) => r.axis === 'z');
    const onRoad = new Map<RoadSeg, { node: number; at: number }[]>();
    for (const r of map.roads) onRoad.set(r, []);
    for (const a of xr) for (const b of zr) {
      const reach = 5.01;
      if (b.at + b.width / 2 < a.from - reach || b.at - b.width / 2 > a.to + reach || a.at + a.width / 2 < b.from - reach || a.at - a.width / 2 > b.to + reach) continue;
      const j: Junction = { x: b.at, z: a.at, hx: b.width / 2, hz: a.width / 2, signal: map.signals.some((s) => Math.abs(b.at - s.x) < 1 && Math.abs(a.at - s.z) < 1) };
      const id = this.nodes.push(j) - 1;
      onRoad.get(a)!.push({ node: id, at: j.x });
      onRoad.get(b)!.push({ node: id, at: j.z });
    }

    // Lanes, indexed by the junction they leave and the one they reach.
    const into: Edge[][] = this.nodes.map(() => []), outOf: Edge[][] = this.nodes.map(() => []);
    for (const [road, list] of onRoad) {
      list.sort((p, q) => p.at - q.at);
      for (let i = 0; i + 1 < list.length; i++) for (const dir of [1, -1] as const) for (const off of laneOffsets(road)) {
        const A = dir > 0 ? list[i] : list[i + 1], B = dir > 0 ? list[i + 1] : list[i];
        const na = this.nodes[A.node], nb = this.nodes[B.node];
        const half = (n: Junction) => (road.axis === 'x' ? n.hx : n.hz) + INSET;
        const s0 = A.at + dir * half(na), s1 = B.at - dir * half(nb), h = headingOf(road, dir);
        // left of travel is (cos h, -sin h) in (x, z)
        const lx = Math.cos(h) * off, lz = -Math.sin(h) * off;
        const e = blankEdge(this.edges.length, 'lane');
        const X = (s: number) => (road.axis === 'x' ? s : road.at) + lx, Z = (s: number) => (road.axis === 'x' ? road.at : s) + lz;
        e.xs = [X(s0), X(s1)]; e.zs = [Z(s0), Z(s1)]; e.hs = [h, h];
        e.len = Math.abs(s1 - s0); e.at = [0, e.len];
        e.main = road.main; e.road = road; e.offset = off; e.node = B.node;
        e.signal = nb.signal ? road.axis : null;
        this.edges.push(e); this.lanes.push(e); into[B.node].push(e); outOf[A.node].push(e);
      }
    }

    // Ways through each junction. Kerb lane goes straight or left, inner lane straight or right.
    this.nodes.forEach((_, n) => {
      for (const a of into[n]) {
        const through = outOf[n].some((b) => Math.abs(angleDelta(a.hs[1], b.hs[0])) < 0.1);
        for (const b of outOf[n]) {
          const d = angleDelta(a.hs[1], b.hs[0]);
          const turn: Turn = Math.abs(d) < 0.1 ? 'straight' : Math.abs(d) > 3 ? 'uturn' : d > 0 ? 'left' : 'right';
          if (turn === 'straight' && a.offset !== b.offset) continue;
          if (turn === 'left' && ((a.main && a.offset !== 7) || (b.main && b.offset !== 7))) continue;
          if (turn === 'right' && ((a.main && a.offset !== 3) || (b.main && b.offset !== 3))) continue;
          // Only where a main road ends; it is how buses and convoys turn back.
          if (turn === 'uturn' && !(a.main && b.main && a.offset === b.offset && !through)) continue;
          this.link(a, b, turn, n);
        }
        if (!a.next.length) throw new Error(`lane ${a.id} on ${a.road?.id} leads nowhere`);
      }
    });

    this.mx = Float64Array.from(this.lanes, (e) => (e.xs[0] + e.xs[1]) / 2); this.mz = Float64Array.from(this.lanes, (e) => (e.zs[0] + e.zs[1]) / 2); this.reach = Float64Array.from(this.lanes, (e) => e.len / 2 + 95);

    const N = this.edges.length;
    this.clash = new Uint8Array(N * N);
    const byNode = new Map<number, Edge[]>();
    for (const e of this.edges) if (e.turn !== 'lane') byNode.set(e.node, [...(byNode.get(e.node) ?? []), e]);
    for (const list of byNode.values()) for (const a of list) for (const b of list) {
      if (a === b || (a.xs[0] === b.xs[0] && a.zs[0] === b.zs[0])) continue; // same queue: ordinary following handles it
      let near = false;
      for (let i = 0; i < a.xs.length && !near; i++) for (let k = 0; k < b.xs.length; k++) if (Math.hypot(a.xs[i] - b.xs[k], a.zs[i] - b.zs[k]) < 2.7) { near = true; break; }
      if (near) this.clash[a.id * N + b.id] = 1;
    }
  }

  private link(a: Edge, b: Edge, turn: Turn, node: number): void {
    const e = blankEdge(this.edges.length, turn);
    const x0 = a.xs[1], z0 = a.zs[1], x1 = b.xs[0], z1 = b.zs[0], gap = Math.hypot(x1 - x0, z1 - z0);
    curve(e, x0, z0, a.hs[1], x1, z1, b.hs[0], turn === 'uturn' ? 10 : turn === 'straight' ? gap / 3 : gap * 0.7071 * 0.5523);
    e.node = node; e.main = a.main && b.main; e.next.push(b.id);
    this.edges.push(e); a.next.push(e.id);
  }

  clashes(a: number, b: number): boolean { return this.clash[a * this.edges.length + b] === 1; }

  /** The lane running the other way on the same road, and the matching distance along it. */
  opposite(e: Edge, x: number, z: number): { edge: Edge; s: number } | null {
    for (const o of this.lanes) {
      if (o.road !== e.road || o.offset !== e.offset || Math.abs(angleDelta(o.hs[0], e.hs[0])) < 3) continue;
      const s = (x - o.xs[0]) * Math.sin(o.hs[0]) + (z - o.zs[0]) * Math.cos(o.hs[0]);
      if (s > 2 && s < o.len - 6) return { edge: o, s };
    }
    return null;
  }
}

/** Things that sit in the road and must be driven round. street.ts fills this; traffic.ts reads it. */
export interface Hazard { x: number; z: number; r: number }
export const HAZARDS: Hazard[] = [];
