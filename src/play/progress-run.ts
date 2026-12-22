/** Ties one run to the save: goals, lifetime earnings, unlocks, the daily attempt and its streak. */
import type { GameCtx, OrderOutcome, RunSummary } from '../types';
import { dayKey, type Store } from '../save/store';
import { Rng, daySeed } from '../game/rng';
import { UPGRADE_INFO } from './upgrades';
import { cardState, pocketFor, wonBetween, type CardState, type Unlock } from './progress';
import { drawGoals, liveGoal, watchFacts, type LiveGoal } from './progress-goals';

/** Everything the summary needs to know beyond the run itself. */
export interface ShiftProgress {
  goals: readonly LiveGoal[];
  goalPay: number;
  before: CardState; after: CardState;
  won: Unlock[];
  practice: boolean;
  streak: number;
  /** one true sentence that asks for one more run */
  reason: string;
}

const MARK: Record<OrderOutcome, string> = { perfect: 'g', good: 'g', late: 'l', damaged: 'l', ruined: 's', stolen: 's' };
const rs = (n: number): string => `Rs ${Math.ceil(n).toLocaleString('en-IN')}`;
const yesterday = (): string => { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); };

/** The streak as it stands: it survives until a whole day is missed. */
export function streakNow(store: Store): number { const s = store.data.streak; return s.last === dayKey() || s.last === yesterday() ? s.count : 0; }
export const riddenToday = (store: Store): boolean => store.data.dailyRun?.date === dayKey();

export class Progress {
  goals: LiveGoal[] = [];
  last: ShiftProgress | null = null;
  onGoal: (g: LiveGoal) => void = () => {};
  onPaint: () => void = () => {};
  private watch: ReturnType<typeof watchFacts>;
  private t = 0; private unpaid = 0; private paid = 0; private goalPay = 0; private tries: number[] = [];

  constructor(private ctx: GameCtx, private store: Store) {
    const { bus } = ctx;
    this.watch = watchFacts(ctx);
    bus.on('runStart', () => this.begin());
    bus.on('phase', (e) => { if (e.phase === 'title') this.abandon(); });
    bus.on('orderDone', (e) => {
      const r = ctx.run;
      if (r.phase === 'title' || r.mode !== 'daily' || store.practice) return;
      this.logDaily(MARK[e.result.outcome], false);
    });
    bus.on('runEnd', (s) => this.finish(s));
    // Closing the tab pays out so far; if the page comes back, only the rest is still owed.
    store.leaving.push(() => { if (this.unpaid > 0) { this.paid += this.unpaid; this.credit(this.unpaid); this.unpaid = 0; } });
  }

  private begin(): void {
    const { ctx, store } = this, d = store.data, mode = ctx.run.mode, daily = mode === 'daily';
    this.abandon();
    store.practice = daily && riddenToday(store);
    this.watch.reset(); this.t = this.goalPay = this.paid = 0; this.last = null;
    // The daily deals everyone the same three; other modes keep what you have not finished.
    const card = mode === 'free' ? [] : drawGoals(new Rng(daily ? daySeed() * 7 + 3 : (Math.random() * 2 ** 31) | 0), daily ? [] : d.goals);
    if (!daily && mode !== 'free') { d.goals = card; store.save(); }
    this.goals = card.map((c) => liveGoal(c.id)!); this.tries = card.map((c) => c.tries);
    const p = daily ? null : pocketFor(d.pocket, d.lifetime);
    if (p) { if (UPGRADE_INFO[p.id].type === 'active') ctx.run.active = { id: p.id, charge: 1, uses: 0 }; else ctx.run.upgrades.push(p.id); }
  }

  /** Restarting or quitting still keeps what was earned. */
  private abandon(): void {
    if (this.unpaid > 0) this.credit(this.unpaid);
    if (this.store.data.dailyRun && !this.store.practice) this.store.data.dailyRun.done = true;
    this.unpaid = 0;
  }

  /** Adds to the card and puts on whatever was won, so the prize is on the very next run. */
  private credit(n: number): Unlock[] {
    const d = this.store.data, was = d.lifetime;
    d.lifetime += Math.round(n); this.store.save();
    const won = wonBetween(was, d.lifetime);
    for (const u of won) if (u.kind === 'paint') d.paint = u.id; else d.pocket = u.id;
    if (won.some((u) => u.kind === 'paint')) this.onPaint();
    return won;
  }

  private logDaily(mark: string, done: boolean): void {
    const d = this.store.data, r = this.ctx.run, date = dayKey();
    if (d.dailyRun?.date !== date) {
      d.dailyRun = { date, earnings: 0, deliveries: 0, row: '', done: false };
      d.streak = { count: streakNow(this.store) + 1, last: date };
    }
    const t = d.dailyRun; t.earnings = r.earnings; t.deliveries = r.deliveries; t.row += mark; t.done = done;
    this.store.save();
  }

  /** Called every rendered frame; does its work five times a second. */
  step(dt: number): void {
    const { ctx } = this, r = ctx.run;
    if (r.phase !== 'playing' || (this.t += dt) < 0.2) return;
    this.t = 0; this.watch.sample();
    for (let i = 0; i < this.goals.length; i++) {
      const g = this.goals[i];
      if (g.done) continue;
      g.got = Math.min(g.def.need, g.def.value(this.watch.facts, ctx));
      if (g.got < g.def.need) continue;
      g.done = true; r.earnings += g.pay; this.goalPay += g.pay; this.onGoal(g);
    }
    if (r.mode !== 'free') this.unpaid = r.earnings - this.paid;
  }

  private finish(s: RunSummary): void {
    const { store } = this, d = store.data, before = cardState(d.lifetime);
    this.unpaid = 0;
    const won = s.mode === 'free' ? [] : this.credit(s.earnings - this.paid), after = cardState(d.lifetime);
    if (s.mode === 'daily' && !store.practice) this.logDaily('', true);
    if (s.mode === 'shift' || s.mode === 'rush') d.goals = this.goals.map((g, i) => ({ id: g.def.id, tries: g.done ? 99 : this.tries[i] + 1 }));
    store.save();
    this.last = { goals: this.goals, goalPay: this.goalPay, before, after, won, practice: s.mode === 'daily' && store.practice, streak: streakNow(store), reason: nearest(s, after, this.goals) };
  }
}

/** Picks whichever goal is closest and says exactly how far off it is. */
export function nearest(s: RunSummary, card: CardState, goals: readonly LiveGoal[]): string {
  if (s.mode === 'free') return 'That was the easy way. Now try it with the dogs awake.';
  let best = Infinity, line = '';
  const offer = (gap: number, text: string) => { if (gap < best) { best = gap; line = text; } };
  if (!s.isBest && s.best > s.earnings) offer((s.best - s.earnings) / s.best, `${rs(s.best - s.earnings)} short of your best`);
  offer(card.short / Math.max(800, s.earnings * 1.5), card.next ? (s.earnings >= card.short ? `Another run like that wins ${card.next.name}` : `${rs(card.short)} more wins ${card.next.name}`) : `${rs(card.short)} to rider level ${card.level + 1}`);
  for (const g of goals) {
    if (g.done || g.got <= 0) continue;
    const need = g.def.need, got = Math.floor(g.got);
    offer(1 - g.got / need, `${need > 100 ? `${rs(need - g.got)} off` : `${got} of ${need} on`} \u201c${g.def.text}\u201d`);
  }
  // Nothing is close: name the easiest goal still open.
  if (best > 0.75) { const g = goals.find((x) => !x.done); if (g) return `Still open: ${g.def.text}. Pays Rs ${g.pay}`; }
  return line;
}
