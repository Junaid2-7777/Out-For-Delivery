import * as THREE from 'three';
import type { GameCtx } from '../types';
import type { FlowField } from '../world/flow';

/** Things painted on the ground for the player: target ring, route chevrons, bust ring, chaser warnings. */
export class Markers {
  readonly group = new THREE.Group();
  constructor(_ctx: GameCtx) {}
  reset(): void {}
  /** `route` is a flow field aimed at the current target. */
  update(_ctx: GameCtx, _route: FlowField, _px: number, _pz: number, _dt: number): void {}
}
