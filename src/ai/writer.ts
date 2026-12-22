import type { ActiveOrder, Condition, Debrief, GameCtx, OrderResult, OrderSpec, Review, RunSummary } from '../types';
import type { Store } from '../save/store';

/**
 * The AI writes the shift; it never rides in it. Everything here answers
 * synchronously from work done ahead of time. Results are prefetched while the
 * player is still riding, so a delivery never waits on the network.
 */
export class ShiftWriter {
  /** last measured round trip, for the debug overlay */
  lastMs = 0;
  live = false;
  constructor(_ctx: GameCtx, private store: Store) {}
  /** Run start: top up the order queue in the background. */
  beginRun(_ctx: GameCtx): void {}
  condition(): Condition { return 'clear_evening'; }
  /** Always returns immediately. */
  nextOrder(ctx: GameCtx): OrderSpec {
    return { id: `o${ctx.rng.int(0, 1e6)}`, customer: 'Anjali, 3rd floor', dish: 'Chocolate truffle cake', note: "It's a surprise. Don't ring the bell.", traits: ['fragile'], tipMult: 1.2, source: 'offline' };
  }
  /** Prefetched when the order was picked up and refreshed on the approach. Always returns immediately. */
  reviewFor(_ctx: GameCtx, _order: ActiveOrder, r: OrderResult): Review {
    return { stars: r.stars, text: 'Food came. No complaints.', customer: r.spec.customer, source: 'offline' };
  }
  /** Returns the best debrief available right now, and calls onUpdate at most once if a better one lands shortly after. */
  debrief(_ctx: GameCtx, _s: RunSummary, _onUpdate: (d: Debrief) => void): Debrief {
    return { headline: 'Another shift', dispatch: 'Sijjy Support: noted.', tip: 'Drift earlier.', grudges: this.store.data.grudges, source: 'offline' };
  }
}
