import type { GameCtx } from '../types';

/** Everything you hear, synthesised with WebAudio. Listens to the bus. */
export class GameAudio {
  constructor(_ctx: GameCtx) {}
  /** Call from a user gesture. Safe to call repeatedly. */
  unlock(): void {}
  /** Once per rendered frame. timeScale lets slow motion bend the pitch. */
  update(_ctx: GameCtx, _dt: number, _timeScale: number): void {}
}
