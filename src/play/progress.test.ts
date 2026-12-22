import { describe, expect, it } from 'vitest';
import { Bus } from '../game/bus';
import { freshRun } from '../game/game';
import { Rng } from '../game/rng';
import { Store, dayKey, readSave } from '../save/store';
import type { GameCtx, ModeId, OrderResult, RunSummary } from '../types';
import { UNLOCKS, cardState, liveryFor } from './progress';
import { GOALS, drawGoals } from './progress-goals';
import { Progress, nearest } from './progress-run';

function setup() {
  const ctx = { bus: new Bus(), rng: new Rng(1), run: freshRun('shift', 1), chasers: [], vehicles: [], time: 0, player: { x: 0, z: 0 } } as unknown as GameCtx, store = new Store(), p = new Progress(ctx, store);
  const start = (mode: ModeId) => { ctx.run = freshRun(mode, 1); ctx.run.phase = 'playing'; ctx.bus.emit('runStart', { mode }); };
  const end = () => { const r = ctx.run, s = { ...r, cause: 'quit', best: r.earnings, isBest: false } as unknown as RunSummary; r.phase = 'ending'; ctx.bus.emit('runEnd', s); return s; };
  const drop = (outcome: OrderResult['outcome']) => ctx.bus.emit('orderDone', { result: { outcome, delivered: outcome !== 'ruined', bites: 0 } as OrderResult });
  return { ctx, store, p, start, end, drop };
}

describe('loyalty card', () => {
  it('opens each unlock at exactly its price', () => {
    for (const [i, u] of UNLOCKS.entries()) {
      expect(cardState(u.at).level).toBe(i + 1);
      if (i) { const c = cardState(u.at - 7); expect(c.next).toBe(u); expect(c.short).toBe(7); }
    }
    expect(cardState(1e6).next).toBeNull();
    expect(new Set(UNLOCKS.map((u) => u.at)).size).toBe(UNLOCKS.length);
  });
  it('never wears paint that is not won', () => { expect(liveryFor('night', 500)).toBe(liveryFor('pink')); expect(liveryFor('junk')).toBe(liveryFor('pink')); });
});

describe('goals', () => {
  it('deals one of each size and keeps unfinished ones for a while', () => {
    expect(new Set(GOALS.map((g) => g.id)).size).toBe(GOALS.length);
    const a = drawGoals(new Rng(5)), b = drawGoals(new Rng(9), a.map((g) => ({ ...g, tries: 1 })));
    expect(a.map((g) => GOALS.find((d) => d.id === g.id)!.tier)).toEqual([1, 2, 3]);
    expect(b.map((g) => g.id)).toEqual(a.map((g) => g.id));
    drawGoals(new Rng(9), a.map((g) => ({ ...g, tries: 99 }))).forEach((g, i) => expect(g.id).not.toBe(a[i].id));
  });
  it('pays once', () => {
    const { ctx, store, p, start } = setup();
    store.data.goals = [{ id: 'horn6', tries: 0 }]; start('shift');
    for (let i = 0; i < 9; i++) ctx.bus.emit('horn', { x: 0, z: 0, radius: 1 });
    p.step(1); p.step(1);
    expect(p.goals[0].done).toBe(true); expect(ctx.run.earnings).toBe(75);
  });
});

describe('a run and the save', () => {
  it('credits earnings, puts on what was won and survives a round trip', () => {
    const { ctx, store, p, start, end } = setup();
    start('shift'); ctx.run.earnings = 500; end();
    expect(store.data.lifetime).toBe(600); expect(store.data.paint).toBe('mint'); expect(p.last!.won.length).toBe(1); expect(p.last!.reason).toBeTruthy();
    expect(readSave(JSON.stringify(store.data))).toEqual(store.data);
  });
  it('keeps the money when a run is restarted', () => {
    const { ctx, store, p, start } = setup();
    start('shift'); p.goals = []; ctx.run.earnings = 250; p.step(1); start('shift');
    expect(store.data.lifetime).toBe(350);
  });
  it('scores one daily attempt, then practice', () => {
    const { ctx, store, p, start, end, drop } = setup();
    start('daily'); const first = p.goals.map((g) => g.def.id); ctx.run.earnings = 200; drop('good'); ctx.run.earnings = 300; drop('ruined');
    expect(store.data.dailyRun).toMatchObject({ date: dayKey(), earnings: 300, row: 'gs' });
    start('daily'); expect(store.practice).toBe(true); expect(p.goals.map((g) => g.def.id)).toEqual(first);
    ctx.run.earnings = 9000; drop('good'); end();
    expect(store.data.dailyRun!.earnings).toBe(300); expect(store.data.streak.count).toBe(1); expect(store.bestKey('daily')).toMatch(/^practice/);
  });
  it('always has a reason to ride again', () => {
    const s = { mode: 'shift', earnings: 0, best: 0, isBest: false } as RunSummary;
    expect(nearest(s, cardState(100), [])).toContain('Mint chutney');
    expect(nearest({ ...s, best: 1000, earnings: 960 }, cardState(5000), [])).toBe('Rs 40 short of your best');
  });
});
