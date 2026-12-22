import * as THREE from 'three';
import type { GameCtx } from '../types';
import { WorldMap, TILE, HALF_W, HALF_H } from '../world/map';
import { COLOURS } from '../game/config';
import { printMaterial } from './print';

/** Builds the whole static city once, and animates the few parts that move. */
export class City {
  readonly group = new THREE.Group();
  constructor(map: WorldMap) {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(HALF_W * 2, HALF_H * 2).rotateX(-Math.PI / 2), printMaterial({ vertexColors: false, color: COLOURS.asphalt }));
    ground.receiveShadow = true;
    this.group.add(ground);
    for (const b of map.boxes) {
      if (!b) continue;
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0, 6, b.z1 - b.z0), printMaterial({ vertexColors: false, color: COLOURS.peach, cutout: true }));
      m.position.set((b.x0 + b.x1) / 2, 3, (b.z0 + b.z1) / 2);
      m.castShadow = m.receiveShadow = true;
      this.group.add(m);
    }
    void TILE;
  }
  /** Called once per rendered frame. */
  update(_ctx: GameCtx, _dt: number): void {}
}
