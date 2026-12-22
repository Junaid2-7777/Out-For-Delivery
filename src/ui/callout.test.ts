import { describe, expect, it } from 'vitest';
import { Game } from '../game/game';
import type { Trait } from '../types';
import { worth } from './callout';

describe('the pay on the slip', () => {
  it('is what the order would really bank, whatever is in the bag', () => {
    const bags: Trait[][] = [[], ['hot'], ['cold'], ['quiet'], ['vip', 'fragile']];
    for (const mode of ['shift', 'rush'] as const) for (const traits of bags) for (const left of [20, -4]) {
      const g = new Game(); g.start(mode);
      const { run } = g.ctx, o = run.order!;
      Object.assign(o, { timeLeft: left, condition: 71, honkedAtDrop: traits.includes('quiet') }); o.spec.traits = traits; run.multiplier = 1.7;
      const said = worth(o, run);
      g.orders.finish(g.ctx, left < 0 ? 'late' : 'good');
      expect(run.results[0].pay).toBe(said);
    }
  });
});
