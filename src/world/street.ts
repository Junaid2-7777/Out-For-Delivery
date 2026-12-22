import * as THREE from 'three';
import type { GameCtx, System } from '../types';

/** Street life: breakable furniture, pedestrians, the cow, the passing train. Simulation and view together. */
export class StreetLife implements System {
  readonly group = new THREE.Group();
  /** Built after loadModels() resolves. */
  build(_ctx: GameCtx): void {}
  reset(_ctx: GameCtx): void {}
  step(_ctx: GameCtx, _dt: number): void {}
  /** Once per rendered frame. */
  update(_ctx: GameCtx, _dt: number): void {}
}
