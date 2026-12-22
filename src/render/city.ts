import * as THREE from 'three';
import type { GameCtx } from '../types';
import type { WorldMap } from '../world/map';
import { Buildings } from './city-buildings';
import { Rides, buildDistricts, waterPatches } from './city-districts';
import { Layers, SignAtlas, WordAtlas, glowMaterial, leafMaterial, type Geo } from './city-geo';
import { buildGround } from './city-ground';
import { Beam, Birds, makeClouds, makeSea } from './city-life';
import { LIGHT, Signals, buildProps } from './city-props';
import { printMaterial } from './print';

/** Builds the whole static city once, and animates the few parts that move. */
export class City {
  readonly group = new THREE.Group();
  /** Poured scenery: never moves, so three.js need not walk its matrices every frame. */
  private still = new THREE.Group();
  private birds = new Birds();
  private beam = new Beam(LIGHT.x, LIGHT.z);
  private signals: Signals; private rides = new Rides();
  constructor(map: WorldMap) {
    const L = new Layers(), signs = new SignAtlas(), words = new WordAtlas();
    const b = new Buildings(map, L, signs);
    buildGround(map, L, words); buildProps(map, L, b, signs); buildDistricts(map, L, signs); this.signals = new Signals(map, L);
    // A hair off white, so the ground never shares a material with instanced props: every swap between the two makes three.js look its program up again.
    this.bake(L.ground.split(110), printMaterial({ color: 0xfffffd }), false);
    this.blocks(L);
    this.bake(L.leaf, leafMaterial(), true);
    this.bake(L.glow, glowMaterial(signs.texture), false);
    this.bake([L.decal], printMaterial({ map: words.texture, transparent: true }), false);
    this.still.updateMatrixWorld = () => {};
    this.group.add(this.still, makeSea(), makeSea(waterPatches(map)), this.rides.group, makeClouds(), this.birds.mesh, this.signals.mesh, this.beam.mesh);
  }
  /** Solid and detail share one mesh a chunk, solid first; the sun is shown only that first part. */
  private blocks(L: Layers): void {
    L.solid.forEach((s, i) => {
      const cast = s.tris * 3; if (!s.append(L.detail[i]).tris) return;
      const g = s.build(), mesh = new THREE.Mesh(g, printMaterial({ cutout: true })); mesh.castShadow = cast > 0; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
      mesh.onBeforeShadow = () => g.setDrawRange(0, cast); mesh.onAfterShadow = () => g.setDrawRange(0, Infinity);
      this.group.add(mesh);
    });
  }
  private bake(list: Geo[], m: THREE.Material, cast: boolean): void {
    for (const g of list) {
      if (!g.tris) continue;
      const mesh = new THREE.Mesh(g.build(), m); mesh.castShadow = cast; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; this.still.add(mesh);
    }
  }
  /** Shows the state of the signals: pass Traffic.lights whenever convenient. */
  setSignal(lights: { x: string; z: string }): void { this.signals.set(lights); }
  /** Called once per rendered frame. Sea, cloth, leaves and clouds run on the shared shader clock. */
  update(ctx: GameCtx, dt: number): void { this.birds.update(dt, ctx.player.x, ctx.player.z); this.signals.idle(dt); this.beam.update(ctx.player.x); this.rides.update(dt, ctx.player.x, ctx.player.z); }
}
