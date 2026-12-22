import * as THREE from 'three';
import { pack, type Geo, type Packed } from './city-geo';

/** Metres from the focus (or from where the ride is heading) at which a block is fetched, and at which it is let go. The gap stops thrashing. */
const NEAR = 62, FAR = 105;
/** Seconds of travel to look ahead. */
const AHEAD = 1.6;
/** Metres round the view that count as seen: a roof just out of frame still drops its shadow into it. */
const RIM = 14, ROOF = 22;
/** Milliseconds a frame for packing blocks nobody can see yet. */
const SLICE = 4;

interface Block { parts: Geo[] | null; made: Packed | null; mesh: THREE.Mesh | null; material: THREE.Material; cast: boolean; on: boolean; box: THREE.Box3; wide: THREE.Box3; d: number }

/**
 * Keeps only the town round the rider on the graphics card. Every block waits in main memory as compact arrays,
 * so a block that comes into view can always be hung in the same frame: there is no way to see a hole.
 */
export class CityStream {
  private blocks: Block[] = []; private view = new THREE.Frustum(); private m = new THREE.Matrix4();
  /** what is on the card now, and how often blocks came, went, or had to come at the last moment */
  readonly stats = { on: 0, total: 0, bytes: 0, allBytes: 0, came: 0, went: 0, late: 0, unpacked: 0 };
  constructor(private readonly home: THREE.Object3D) {}

  /** The first part throws the shadow; the rest only receives it. */
  add(parts: Geo[], material: THREE.Material, cast: boolean): void {
    const box = new THREE.Box3(); for (const g of parts) g.bounds(box);
    if (box.isEmpty()) return;
    const wide = box.clone().expandByScalar(RIM); wide.max.y += ROOF;
    this.blocks.push({ parts, made: null, mesh: null, material, cast, on: false, box, wide, d: 0 });
    this.stats.total++; this.stats.unpacked++;
  }

  private make(b: Block): void {
    if (b.made) return;
    const { geometry: g, first } = (b.made = pack(b.parts!)); b.parts = null; this.stats.unpacked--; this.stats.allBytes += b.made.bytes;
    const mesh = (b.mesh = new THREE.Mesh(g, b.material)); mesh.receiveShadow = true; mesh.castShadow = b.cast && first > 0; mesh.matrixAutoUpdate = false;
    if (first < g.index!.count) { mesh.onBeforeShadow = () => g.setDrawRange(0, first); mesh.onAfterShadow = () => g.setDrawRange(0, Infinity); }
    mesh.onAfterRender = () => { mesh.frustumCulled = true; };
  }
  /** Drawn once out of sight so its buffers are uploaded before anyone looks. */
  private hang(b: Block): void {
    this.make(b); b.on = true; b.mesh!.frustumCulled = false; this.home.add(b.mesh!);
    this.stats.on++; this.stats.came++; this.stats.bytes += b.made!.bytes;
  }
  private drop(b: Block): void {
    b.on = false; this.home.remove(b.mesh!); b.made!.geometry.dispose();
    this.stats.on--; this.stats.went++; this.stats.bytes -= b.made!.bytes;
  }

  /** Call once a frame before drawing, with the camera already in place. all: finish everything needed here now. */
  stream(focus: { x: number; z: number }, cam: THREE.Camera, vx = 0, vz = 0, all = false): void {
    const t0 = performance.now(), ax = focus.x + vx * AHEAD, az = focus.z + vz * AHEAD; let next: Block | null = null, raw: Block | null = null;
    cam.updateMatrixWorld(); this.view.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const b of this.blocks) {
      b.d = Math.min(away(b.box, focus.x, focus.z), away(b.box, ax, az));
      if (b.on) { if (b.d > FAR && !this.view.intersectsBox(b.wide)) this.drop(b); continue; }
      if ((all && b.d < NEAR) || this.view.intersectsBox(b.wide)) { this.hang(b); if (!all) this.stats.late++; continue; }
      if (b.d < NEAR) { if (!next || b.d < next.d) next = b; } else if (!b.made && (!raw || b.d < raw.d)) raw = b;
    }
    if (next) { this.hang(next); return; }
    while (raw && performance.now() - t0 < SLICE) {
      this.make(raw); raw = null;
      for (const b of this.blocks) if (!b.made && (!raw || b.d < raw.d)) raw = b;
    }
  }
}

function away(b: THREE.Box3, x: number, z: number): number {
  return Math.hypot(Math.max(b.min.x - x, 0, x - b.max.x), Math.max(b.min.z - z, 0, z - b.max.z));
}
