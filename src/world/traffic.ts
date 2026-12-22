import type { GameCtx, System } from '../types';

export type Light = 'green' | 'amber' | 'red';

/** Ambient vehicles on left-hand lanes, the signal, player-vehicle contact and near misses. */
export class Traffic implements System {
  /** signal state for travel along each axis */
  readonly lights: { x: Light; z: Light } = { x: 'green', z: 'red' };
  reset(ctx: GameCtx): void { ctx.vehicles.length = 0; }
  step(_ctx: GameCtx, _dt: number): void {}
}
