import * as THREE from 'three';
import type { GameCtx } from '../types';

/** Skid marks, smoke, dust, sparks, debris, ground items and wreck smoke. Listens to the bus. */
export class Fx {
  readonly group = new THREE.Group();
  constructor(_ctx: GameCtx) {}
  reset(): void {}
  /** Once per rendered frame. px, pz, ph are the interpolated player pose. dt is scaled by slow motion. */
  update(_ctx: GameCtx, _px: number, _pz: number, _ph: number, _dt: number): void {}
}
