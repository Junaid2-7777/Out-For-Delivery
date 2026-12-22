import type { ActiveOrder, ChaserKind, Condition, Debrief, GameCtx, Grudge, OrderResult, OrderSpec, Review, RunSummary, Tactic, Trait, ZoneId } from '../types';
import { CHASER_KINDS, CONDITIONS } from '../types';
import type { NemesisOutcome, Store } from '../save/store';
import { dayKey } from '../save/store';
import { Rng, daySeed } from '../game/rng';
import { AiClient } from './client';
import { DAILY_HEADLINES, LOCAL_ORDERS, NEMESIS_NAMES, localDispatch, localGrudge, localHeadline, localReview, localTactic, localTip } from './fallback';
import type { Habits, LocalOrder } from './fallback';
import { Ledger, debriefFacts, noticeFacts, orderFacts, reviewFacts } from './ledger';
import type { Stamp } from './ledger';
import { LIMITS, checkDaily, checkDebrief, checkOrders, checkReviews } from './schema';
import type { DailyReq, DebriefOut, DebriefReq, OrdersReq, ReviewKey, ReviewsOut, ReviewsReq } from './schema';

const READY = 6, DEBRIEF_GAP = 22_000, FINAL_WAIT = 2500, OPENER_WAIT = 2500;

/** Everything known about the order in the bag right now. */
interface ReviewSlot { order: ActiveOrder; ac: AbortController; early: ReviewsOut; late: ReviewsOut; horns: number; drift: number; met: Set<ChaserKind> }

/**
 * The AI writes the shift; it never rides in it. Everything here answers
 * synchronously from work done ahead of time. Results are prefetched while the
 * player is still riding, so a delivery never waits on the network.
 */
export class ShiftWriter {
  /** one line about today's city, for the title screen */
  dailyHeadline = '';
  /** how each live line was written, for the proof sheet */
  readonly ledger = new Ledger();
  private readonly client = new AiClient();
  private readonly rng = new Rng((Math.random() * 2 ** 31) | 0);
  private readonly rand = (): number => this.rng.next();
  /** Bumped by every new run. Work started under an older number is ignored. */
  private gen = 0;
  private runAc = new AbortController();
  private ids = 0;

  private queue: OrderSpec[] = [];
  private seen = new Set<string>();
  private recent: string[] = [];
  private filling = false;
  private served = 0;
  private sinceSpecial = 9;
  private dailyRng: Rng | null = null;

  private slot: ReviewSlot | null = null;
  private usedReviews = new Set<string>();
  /** The opening orders repeat, so their reviews are asked for once per visit. */
  private readonly openers = new Map<string, ReviewsOut>();

  private warm: DebriefOut | null = null;
  private warmBusy = false;
  private warmAt = -1e9;
  private warmTimer: ReturnType<typeof setTimeout> | null = null;
  private final: Promise<DebriefOut | null> | null = null;
  private finalDone: DebriefOut | null = null;
  private met = new Map<ChaserKind, string>();
  private fate = new Map<ChaserKind, NemesisOutcome>();

  constructor(private readonly ctx: GameCtx, private readonly store: Store) {
    this.topUp(); this.refill(); this.today();
    const { bus } = ctx, playing = (): boolean => ctx.run.phase === 'playing';
    bus.on('orderPickup', (e) => this.prefetch(e.order));
    bus.on('orderNear', (e) => this.approach(e.order));
    bus.on('horn', () => { if (this.slot) this.slot.horns++; });
    bus.on('drift', (e) => { if (this.slot) this.slot.drift += e.seconds; });
    bus.on('chaserWake', (e) => this.meet(e.chaser.kind, e.chaser.name));
    bus.on('chaserSpawn', (e) => { if (e.chaser.kind !== 'dogs') this.meet(e.chaser.kind, e.chaser.name); });
    bus.on('chaserLost', (e) => { this.fate.set(e.chaser.kind, 'lost you'); });
    bus.on('chaserWreck', (e) => { this.fate.set(e.chaser.kind, 'got wrecked'); });
    bus.on('orderDone', () => { if (playing()) this.warmUp(); });
    bus.on('playerHurt', (e) => { if (e.hp === 1) this.warmUp(); });
    bus.on('bustTick', (e) => { if (e.fill > 0.35 && !this.warm) this.warmUp(); });
    bus.on('runEnd', (s) => this.finish(s));
  }

  /** last measured round trip, for the debug overlay */
  get lastMs(): number { return this.client.lastMs; }
  get live(): boolean { return this.client.live; }
  /** hits are lines served from the AI, misses are lines served from the local tables */
  get stats(): Readonly<AiClient['stats']> { return this.client.stats; }
  private count(live: boolean): void { if (live) this.client.stats.hits++; else this.client.stats.misses++; }

  /** Run start: drop everything from the last run and top up the order queue in the background. */
  beginRun(ctx: GameCtx): void {
    this.gen++; this.ledger.begin(); this.runAc.abort(); this.runAc = new AbortController();
    this.slot?.ac.abort(); this.slot = null; this.warm = null; this.warmBusy = false; this.final = null; this.finalDone = null;
    if (this.warmTimer) clearTimeout(this.warmTimer);
    this.warmTimer = null;
    this.met.clear(); this.fate.clear(); this.served = 0; this.sinceSpecial = 9;
    this.dailyRng = ctx.run.mode === 'daily' ? new Rng(daySeed() ^ 0x51a7) : null;
    // The director holds this very array. The summary lists only the chasers met last time; the memory has all of them.
    const g = this.store.data.grudges;
    g.length = 0;
    for (const n of this.store.data.nemeses) g.push({ kind: n.kind, name: n.name, tactic: n.tactic, line: n.line, source: n.source });
    this.topUp(); this.refill();
  }

  // ---------------------------------------------------------------- the day

  /** The date picks the condition, so the daily shift is the same for everyone. The AI only writes the notice. */
  condition(): Condition { return this.today(); }

  private today(): Condition {
    const date = dayKey(), saved = this.store.data.daily;
    const condition = new Rng(daySeed() * 7 + 3).pick(CONDITIONS);
    if (saved?.date === date && saved.condition === condition) { this.dailyHeadline = saved.headline; if (saved.source === 'live') return condition; }
    else {
      this.dailyHeadline = new Rng(daySeed()).pick(DAILY_HEADLINES[condition]);
      this.store.data.daily = { date, condition, headline: this.dailyHeadline, source: 'offline' };
    }
    if (this.askedFor === date) return condition;
    this.askedFor = date;
    const req: DailyReq = { kind: 'daily', condition, weekday: new Date().getDay() };
    let stamp: Stamp | null = null;
    void this.client.call(req, new AbortController().signal, undefined, (s) => { stamp = s; }).then((v) => {
      const d = checkDaily(v);
      if (!d || dayKey() !== date) return;
      this.dailyHeadline = d.headline;
      if (stamp) this.ledger.record('notice', d.headline, 'Notice board', noticeFacts(req), stamp);
      this.store.data.daily = { date, condition, headline: d.headline, source: 'live' }; this.store.save();
    });
    return condition;
  }
  private askedFor = '';

  // ----------------------------------------------------------------- orders

  /** Always returns immediately. */
  nextOrder(ctx: GameCtx): OrderSpec {
    const n = this.served++, early = n < 2 && ctx.run.deliveries < 3;
    let spec: OrderSpec | undefined;
    if (!this.dailyRng) {
      const i = this.queue.findIndex((o) => this.fits(o.traits, early));
      if (i >= 0) spec = this.queue.splice(i, 1)[0];
    }
    spec ??= this.localOrder(this.dailyRng ?? this.rng, early);
    this.sinceSpecial = isSpecial(spec.traits) ? 0 : this.sinceSpecial + 1;
    this.remember(spec); this.count(spec.source === 'live');
    if (spec.source === 'live') this.ledger.use(spec.note, 'the order came in'); else this.ledger.local();
    this.topUp(); this.refill();
    return spec;
  }

  /** The first two orders teach one rule at a time. Cash and VIP stay rare enough to feel like events. */
  private fits(t: readonly Trait[], early: boolean): boolean {
    return early ? t.length <= 1 && !isSpecial(t) : !isSpecial(t) || this.sinceSpecial >= 3;
  }

  private remember(o: OrderSpec): void {
    this.seen.add(o.customer.toLowerCase()); this.seen.add(o.dish.toLowerCase());
    this.recent.push(o.dish, o.customer);
    if (this.recent.length > LIMITS.avoid) this.recent.splice(0, this.recent.length - LIMITS.avoid);
  }

  private localOrder(rng: Rng, early: boolean): OrderSpec {
    const fresh = (o: LocalOrder): boolean => !this.seen.has(o[0].toLowerCase()) && !this.queue.some((q) => q.customer === o[0]);
    // The daily sequence must not depend on what this browser has already seen.
    const daily = rng === this.dailyRng;
    let pool = LOCAL_ORDERS.filter((o) => this.fits(o[3], early) && (daily || fresh(o)));
    if (!pool.length) { this.seen.clear(); pool = LOCAL_ORDERS.filter((o) => this.fits(o[3], early)); }
    const [customer, dish, note, traits, tipMult] = rng.pick(pool);
    return { id: `o${++this.ids}`, customer, dish, note, traits: [...traits], tipMult, source: 'offline' };
  }

  private topUp(): void { while (this.queue.length < READY) this.queue.push(this.localOrder(this.rng, this.queue.length < 2)); }

  /** Live orders go to the front of the queue and push the local ones out. */
  private refill(): void {
    const live = this.queue.filter((o) => o.source === 'live').length;
    if (this.filling || live >= 3 || this.dailyRng) return;
    this.filling = true;
    const maxTraits = this.served + live < 2 ? 1 : 2;
    const avoid = [...this.queue.filter((o) => o.source === 'live').map((o) => o.dish), ...this.recent].slice(0, LIMITS.avoid);
    const req: OrdersReq = { kind: 'orders', count: LIMITS.batch, maxTraits, condition: this.ctx.run.condition, avoid };
    let stamp: Stamp | null = null;
    void this.client.call(req, new AbortController().signal, 17_000, (s) => { stamp = s; }).then((v) => {
      this.filling = false;
      const got = checkOrders(v, maxTraits).filter((o) => !this.seen.has(o.customer.toLowerCase()) && !this.seen.has(o.dish.toLowerCase())
        && !this.queue.some((q) => q.customer === o.customer || q.dish === o.dish));
      if (!got.length) return;
      if (stamp) for (const o of got) {
        this.ledger.record('order', o.note, o.customer, orderFacts(req), stamp);
        for (const [k, t] of Object.entries(o.reviews) as [ReviewKey, string][]) this.ledger.record('review', t, o.customer, reviewFacts({ ...o, drop: '', ride: null }, k), stamp, true);
      }
      const liveNow = this.queue.filter((o) => o.source === 'live');
      liveNow.push(...got.map((o): OrderSpec => ({ id: `o${++this.ids}`, ...o, source: 'live' })));
      this.queue = [...liveNow, ...this.queue.filter((o) => o.source !== 'live')].slice(0, Math.max(READY, liveNow.length));
    });
  }

  // ---------------------------------------------------------------- reviews

  private prefetch(order: ActiveOrder): void {
    this.slot?.ac.abort();
    const slot: ReviewSlot = this.slot = { order, ac: new AbortController(), early: {}, late: {}, horns: 0, drift: 0, met: new Set() };
    // Live orders arrive with their reviews already written; only a local order still needs to ask.
    if (Object.keys(order.spec.reviews ?? {}).length >= 5) { slot.early = order.spec.reviews!; return; }
    const want: ReviewKey[] = ['perfect', 'good', 'late', 'damaged', 'ruined', 'stolen'];
    const first = order.spec.id === 'first', known = this.openers.get(order.spec.customer);
    if (first && known) { slot.early = known; return; }
    const ask = (): void => void this.reviews(slot, want, null).then((r) => { if (first && Object.keys(r).length) this.openers.set(order.spec.customer, r); if (this.slot === slot) slot.early = r; });
    // The opener waits a moment, so tapping R costs nothing.
    if (first) setTimeout(() => { if (this.slot === slot) ask(); }, OPENER_WAIT); else ask();
  }

  private approach(order: ActiveOrder): void {
    const slot = this.slot;
    if (!slot || slot.order !== order) return;
    for (const c of this.ctx.chasers) if (!c.dead && (c.state === 'chase' || c.state === 'search')) slot.met.add(c.kind);
    const want = likely(order);
    void this.reviews(slot, want, {
      secondsLeft: Math.round(order.timeLeft), condition: Math.round(order.condition), bites: order.bites, hits: order.hits, nearMisses: order.nearMisses,
      horns: slot.horns, driftSeconds: Math.round(slot.drift), chasers: [...slot.met],
    }).then((r) => { if (this.slot === slot) slot.late = r; });
  }

  private async reviews(slot: ReviewSlot, want: ReviewKey[], ride: ReviewsReq['ride']): Promise<ReviewsOut> {
    const s = slot.order.spec, req: ReviewsReq = { kind: 'reviews', want, customer: s.customer, dish: s.dish, note: s.note, traits: s.traits, drop: slot.order.drop.name, ride };
    let stamp: Stamp | null = null;
    const out = checkReviews(await this.client.call(req, slot.ac.signal, undefined, (x) => { stamp = x; }), want);
    if (stamp) for (const [k, t] of Object.entries(out) as [ReviewKey, string][]) this.ledger.record('review', t, s.customer, reviewFacts(req, k), stamp);
    return out;
  }

  /** Prefetched when the order was picked up and refreshed on the approach. Always returns immediately. */
  reviewFor(_ctx: GameCtx, order: ActiveOrder, r: OrderResult): Review {
    const slot = this.slot?.order === order ? this.slot : null;
    const honked = r.delivered && r.honkedAtDrop && r.spec.traits.includes('quiet'), key: ReviewKey = honked ? 'honked' : r.outcome;
    const text = slot && (slot.late[key] ?? slot.early[key]);
    if (slot) { slot.ac.abort(); this.slot = null; }
    this.count(!!text);
    if (text) this.ledger.use(text, r.delivered ? 'you reached the door' : 'the order was lost'); else this.ledger.local();
    return { stars: r.stars, text: text || localReview(order, r, this.rand, this.usedReviews), customer: r.spec.customer, source: text ? 'live' : 'offline' };
  }

  // ---------------------------------------------------------------- debrief

  private meet(kind: ChaserKind, name: string): void {
    this.slot?.met.add(kind);
    if (this.met.has(kind)) return;
    this.met.set(kind, name); this.warmUp();
  }

  /** Keeps a recent debrief ready: one call at a time, never closer than 22 seconds apart, because the provider's rate limit is shared, and none in the first 12 seconds, when there is nothing true to say yet. */
  private warmUp(): void {
    if (this.warmTimer || this.final || this.ctx.run.phase !== 'playing') return;
    const wait = Math.max(this.warmAt + DEBRIEF_GAP - Date.now(), (12 - this.ctx.run.time) * 1000), gen = this.gen;
    if (this.warmBusy || wait > 0) {
      this.warmTimer = setTimeout(() => { this.warmTimer = null; if (gen === this.gen) this.warmUp(); }, Math.max(wait, 500));
      return;
    }
    this.warmBusy = true; this.warmAt = Date.now();
    void this.askDebrief(null).then((d) => { if (gen !== this.gen) return; this.warmBusy = false; if (d) this.warm = d; });
  }

  private async askDebrief(s: RunSummary | null): Promise<DebriefOut | null> {
    const r = this.ctx.run, st = r.stats, h = habitsOf(r), kinds = this.kinds(s?.metKinds ?? r.metKinds);
    const req: DebriefReq = {
      kind: 'debrief', end: s && { cause: s.cause, by: s.by, zone: s.zone },
      earnings: Math.round(r.earnings), deliveries: r.deliveries, failures: r.failures, seconds: Math.round(r.time),
      orders: r.results.slice(-4).map((o) => ({ dish: o.spec.dish, outcome: o.outcome, bites: o.bites, honked: o.honkedAtDrop })), style: h,
      stats: { nearMisses: st.nearMisses, wrecks: st.wrecks, chaserOnChaser: st.chaserOnChaser, redLights: st.redLights, bites: st.bites },
      nemeses: kinds.map((kind) => { const n = this.store.nemesis(kind); return { kind, name: this.nameOf(kind), meetings: (n?.meetings ?? 0) + 1, lastTactic: n?.tactic ?? null, lastOutcome: n?.lastOutcome ?? '' }; }),
    };
    let stamp: Stamp | null = null;
    const v = await this.client.call(req, this.runAc.signal, undefined, (x) => { stamp = x; });
    if (!v) return null;
    const d = checkDebrief(v, kinds);
    if (stamp && d.headline) this.ledger.record('title', d.headline, 'this shift', debriefFacts(req, null), stamp);
    if (stamp && d.dispatch) this.ledger.record('dispatch', d.dispatch, 'Sijjy Support', debriefFacts(req, null), stamp);
    if (stamp) for (const g of d.grudges) this.ledger.record('grudge', g.line, this.nameOf(g.kind), debriefFacts(req, g.kind), stamp);
    return d.headline || d.dispatch || d.grudges.length ? d : null;
  }

  private kinds(met: readonly ChaserKind[]): ChaserKind[] { return CHASER_KINDS.filter((k) => this.met.has(k) || met.includes(k)); }
  /** A nemesis keeps the name you first knew it by. */
  private nameOf(kind: ChaserKind): string { return this.store.nemesis(kind)?.name ?? (this.met.get(kind) || NEMESIS_NAMES[kind]); }

  /** The run just ended and the summary is over a second away: ask for the true ending now. */
  private finish(s: RunSummary): void {
    if (this.warmTimer) clearTimeout(this.warmTimer);
    this.warmTimer = null;
    const gen = this.gen;
    this.final = this.askDebrief(s).then((d) => { if (gen !== this.gen) return null; this.finalDone = d; return d; });
  }

  /** Returns the best debrief available right now, and calls onUpdate at most once if a better one lands shortly after. */
  debrief(ctx: GameCtx, s: RunSummary, onUpdate: (d: Debrief) => void): Debrief {
    if (!this.final) this.finish(s);
    const asked = performance.now();
    const gen = this.gen, h = habitsOf(ctx.run), kinds = this.kinds(s.metKinds), stolen = s.results.some((r) => r.outcome === 'stolen');
    const before = new Map(kinds.map((k) => [k, this.store.nemesis(k)] as const));
    const names = new Map(kinds.map((k) => [k, this.nameOf(k)] as const));
    const local: Debrief = {
      headline: localHeadline(s, this.rand), dispatch: localDispatch(s, this.rand), tip: localTip(s, h), source: 'offline',
      grudges: kinds.map((kind): Grudge => {
        const was = before.get(kind), tactic = localTactic(kind, h, { wrecks: s.stats.wrecks, nearMisses: s.stats.nearMisses, stolen }, was?.tactic ?? null);
        return { kind, name: names.get(kind)!, tactic, line: localGrudge(kind, tactic, h, this.rand, was?.line), source: 'offline' };
      }),
    };
    const blend = (d: DebriefOut | null): Debrief => !d ? local : {
      headline: d.headline ?? local.headline, dispatch: d.dispatch ?? local.dispatch, source: 'live',
      // Coaching stays rule-based: a model that has not read the code invents rules.
      tip: local.tip,
      grudges: local.grudges.map((g) => { const a = d.grudges.find((x) => x.kind === g.kind); return a ? { ...g, tactic: a.tactic as Tactic, line: a.line, source: 'live' } : g; }),
    };
    const keep = (d: Debrief): Debrief => {
      const list = this.store.data.nemeses;
      for (const g of d.grudges) {
        const lastOutcome: NemesisOutcome = s.by === g.kind ? 'caught you' : this.fate.get(g.kind) ?? 'still looking';
        const next = { kind: g.kind, name: g.name, tactic: g.tactic, line: g.line, source: g.source, meetings: (before.get(g.kind)?.meetings ?? 0) + 1, lastOutcome };
        const i = list.findIndex((n) => n.kind === g.kind);
        if (i >= 0) list[i] = next; else list.push(next);
      }
      return d;
    };
    const first = keep(blend(this.finalDone ?? this.warm)), said = (d: Debrief): string[] => [d.headline, d.dispatch, ...d.grudges.map((g) => g.line)];
    for (const t of said(first)) if (this.ledger.find(t)) this.ledger.use(t, 'the shift report', asked); else this.ledger.local();
    this.count(first.source === 'live');
    if (!this.finalDone) {
      const deadline = Date.now() + FINAL_WAIT;
      void this.final!.then((d) => { 
        if (!d || gen !== this.gen || Date.now() > deadline) return;
        const better = keep(blend(d)), old = said(first), now = said(better);
        // What it replaces is off the page, so it is off the count too.
        now.forEach((t, i) => { if (t === old[i]) return; if (this.ledger.find(old[i])) this.ledger.drop(old[i]); else this.ledger.local(-1); this.ledger.use(t, 'the shift report', asked); });
        onUpdate(better);
      });
    }
    return first;
  }
}

function isSpecial(t: readonly Trait[]): boolean { return t.includes('cash') || t.includes('vip'); }

/** The three endings most likely from here, about five seconds out. */
export function likely(o: Pick<ActiveOrder, 'spec' | 'timeLeft' | 'timeLimit' | 'condition'>): ReviewKey[] {
  const out: ReviewKey[] = [], add = (k: ReviewKey): void => { if (!out.includes(k)) out.push(k); };
  if (o.spec.traits.includes('quiet')) add('honked');
  if (o.timeLeft < 6) add('late');
  if (o.condition < 45) add('damaged');
  if (o.condition > 92 && o.timeLeft > o.timeLimit * 0.25) add('perfect');
  add('good');
  if (o.condition < 70) add('damaged');
  if (o.condition < 35) add('ruined');
  add('late'); add('damaged');
  return out.slice(0, 3);
}

/** What the chasers could have noticed about this rider. */
export function habitsOf(r: GameCtx['run']): Habits {
  const s = r.style, turns = s.leftTurns + s.rightTurns, left = turns > 0 ? s.leftTurns / turns : 0.5, share = Math.max(left, 1 - left);
  const top = (m: Partial<Record<ZoneId, number>>, skip: readonly ZoneId[], min: number): ZoneId | null => {
    let best: ZoneId | null = null, n = min;
    for (const [z, v] of Object.entries(m) as [ZoneId, number][]) if (!skip.includes(z) && v >= n) { best = z; n = v; }
    return best;
  };
  return {
    side: turns > 4 && share > 0.58 ? (left > 0.5 ? 'left' : 'right') : null, sideShare: share, driftShare: Math.min(1, s.driftTime / Math.max(20, r.time)),
    favourite: top(s.zoneTime, ['main', 'street'], 6), hideout: top(s.lostChasersAt, [], 1), topSpeed: r.stats.topSpeed,
  };
}
