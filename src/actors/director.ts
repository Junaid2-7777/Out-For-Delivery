import type { GameCtx, Grudge, System } from '../types';

/** Owns every chaser: heat-driven spawning, pacing, behaviour, collisions, wrecks and the bust ring. */
export class Director implements System {
  /** Grudges from earlier runs: each nemesis uses its tactic this run and announces it. */
  grudges: Grudge[] = [];
  reset(ctx: GameCtx): void { ctx.chasers.length = 0; }
  step(_ctx: GameCtx, _dt: number): void {}
}
