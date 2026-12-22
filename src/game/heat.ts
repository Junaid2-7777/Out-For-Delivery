import type { RunState } from '../types';
import { clamp } from './math';

/** The only way heat changes. Free Ride has none, and a first shift is held at three flames until the third delivery. */
export function addHeat(run: RunState, v: number): void {
  if (run.mode !== 'free') run.heat = clamp(run.heat + v, 0, run.first && run.deliveries < 3 ? 3 : 5);
}
