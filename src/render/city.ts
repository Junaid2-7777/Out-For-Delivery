import * as THREE from 'three';
import type { GameCtx } from '../types';
import type { WorldMap } from '../world/map';
import { Buildings } from './city-buildings';
import { Rides, districtSteps, waterPatches } from './city-districts';
import { Layers, SignAtlas, WordAtlas, glowMaterial, leafMaterial, type Geo } from './city-geo';
import { buildGround } from './city-ground';
import { Beam, Birds, makeClouds, makeSea } from './city-life';
import { LIGHT, Signals, propSteps } from './city-props';
import { CityStream } from './city-stream';
import { printMaterial } from './print';

/** Milliseconds of drawing-up between two breaths while loading, so the loader keeps moving. */
const BREATH = 10;
const breathe = (): Promise<void> => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });

/** Draws the static city up in small slices, hangs only the blocks round the rider, and animates the few parts that move. */
export class City {
  readonly group = new THREE.Group();
  /** Poured scenery: never moves, so three.js need not walk its matrices every frame. */
  private still = new THREE.Group();
  readonly blocks = new CityStream(this.still);
  private birds = new Birds();
  private beam = new Beam(LIGHT.x, LIGHT.z);
  private rides = new Rides();
  private constructor(private signals: Signals, map: WorldMap) {
    this.still.updateMatrixWorld = () => {};
    this.group.add(this.still, makeSea(), makeSea(waterPatches(map)), this.rides.group, makeClouds(), this.birds.mesh, this.signals.mesh, this.beam.mesh);
  }
  /**
   * The town is drawn up whole, since one lot leans on the next and on the same roll of the dice, and the obstacles it adds must exist before a run.
   * That is only lists of numbers; packing, uploading and letting go happen a block at a time in stream().
   */
  static async build(map: WorldMap, progress: (share: number) => void = () => {}): Promise<City> {
    const L = new Layers(), signs = new SignAtlas(), words = new WordAtlas(), b = new Buildings(map, L, signs, true);
    let t = performance.now(); const floor = new Map<number, Geo>();
    for (const [steps, share] of [[b.raise(), 0.5], [buildGround(map, L, words), 0.65], [propSteps(map, L, b, signs), 0.8], [districtSteps(map, L, signs), 0.93], [L.ground.split(110, floor), 0.97]] as const) {
      for (const _ of steps) if (performance.now() - t > BREATH) { await breathe(); t = performance.now(); }
      progress(share);
    }
    const city = new City(new Signals(map, L), map), { blocks } = city, solid = printMaterial({ cutout: true }), leaf = leafMaterial(), glow = glowMaterial(signs.texture);
    // A hair off white, so the ground never shares a material with instanced props: every swap between the two makes three.js look its program up again.
    const ground = printMaterial({ color: 0xfffffd });
    await breathe();
    for (const g of floor.values()) blocks.add([g], ground, false);
    await breathe();
    L.solid.forEach((s, i) => blocks.add([s, L.detail[i]], solid, true)); // one mesh a block; the sun is shown only the solid part
    for (const g of L.leaf) blocks.add([g], leaf, true);
    for (const g of L.glow) blocks.add([g], glow, false);
    // Forty triangles of lettering in all: always there, and the title looks for it before the first block is hung.
    const lettering = new THREE.Mesh(L.decal.build(), printMaterial({ map: words.texture, transparent: true })); lettering.receiveShadow = true; lettering.matrixAutoUpdate = false; city.still.add(lettering);
    progress(1);
    return city;
  }
  /** Brings in the blocks ahead and lets go of the far ones. Once a frame, after the camera has moved. */
  stream(focus: { x: number; z: number }, cam: THREE.Camera, vx = 0, vz = 0): void { this.blocks.stream(focus, cam, vx, vz); }
  /** Finishes everything needed round a point now: behind the loader, or before a jump. */
  settle(focus: { x: number; z: number }, cam: THREE.Camera): void { this.blocks.stream(focus, cam, 0, 0, true); }
  /** Shows the state of the signals: pass Traffic.lights whenever convenient. */
  setSignal(lights: { x: string; z: string }): void { this.signals.set(lights); }
  /** Called once per rendered frame. Sea, cloth, leaves and clouds run on the shared shader clock. */
  update(ctx: GameCtx, dt: number): void { this.birds.update(dt, ctx.player.x, ctx.player.z); this.signals.idle(dt); this.beam.update(ctx.player.x); this.rides.update(dt, ctx.player.x, ctx.player.z); }
}
