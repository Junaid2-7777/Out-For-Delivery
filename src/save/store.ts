import { CHASER_KINDS, CONDITIONS, TACTICS } from '../types';
import type { ChaserKind, Condition, Grudge, ModeId, Settings, Tactic } from '../types';
import { cleanText, isObj, num, oneOf } from '../ai/schema';

export type NemesisOutcome = 'caught you' | 'got wrecked' | 'lost you' | 'still looking';

/** What one chaser remembers between runs. */
export interface Nemesis {
  kind: ChaserKind;
  name: string;
  meetings: number;
  lastOutcome: NemesisOutcome;
  tactic: Tactic;
  line: string;
  source: 'live' | 'offline';
}

export interface DailyNote { date: string; condition: Condition; headline: string; source: 'live' | 'offline' }

/** Today's one scored Daily Shift. It counts from the first finished order, so a restart cannot wipe a bad start. */
export interface DailyRun { date: string; earnings: number; deliveries: number; row: string; done: boolean }
/** An unfinished shift goal and how many runs it has been on the card. */
export interface CardGoal { id: string; tries: number }

/** Every rider starts with this much on the loyalty card. */
export const JOINING_BONUS = 100;

export interface SaveData {
  v: 2;
  best: Record<string, number>;
  rating: number;
  deliveries: number;
  runs: number;
  /** what the summary showed last; the director's list is rebuilt from nemeses when a run begins */
  grudges: Grudge[];
  nemeses: Nemesis[];
  daily: DailyNote | null;
  settings: Settings;
  seenIntro: boolean;
  /** everything ever earned, which is what unlocks paint and pocket items */
  lifetime: number;
  paint: string;
  pocket: string;
  goals: CardGoal[];
  dailyRun: DailyRun | null;
  streak: { count: number; last: string };
}

const KEY = 'out-for-delivery';
const OUTCOMES: readonly NemesisOutcome[] = ['caught you', 'got wrecked', 'lost you', 'still looking'];
const DAILIES_KEPT = 14, ID = /^[a-z0-9]{1,16}$/, DATE = /^\d{4}-\d\d-\d\d$/;

/** Local calendar date, matching daySeed(). */
export function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function freshSave(): SaveData {
  return {
    v: 2, best: {}, rating: 5, deliveries: 0, runs: 0, grudges: [], nemeses: [], daily: null, seenIntro: false,
    lifetime: JOINING_BONUS, paint: '', pocket: '', goals: [], dailyRun: null, streak: { count: 0, last: '' },
    settings: { volume: 0.8, music: 0.6, shake: true, slowmo: true, reducedMotion: false, quality: 'auto' },
  };
}

function readGrudge(v: unknown): Grudge | null {
  if (!isObj(v)) return null;
  const kind = oneOf(v.kind, CHASER_KINDS);
  if (!kind) return null;
  const tactic = oneOf<Tactic>(v.tactic, TACTICS[kind]), name = cleanText(v.name, 40), line = cleanText(v.line, 90);
  return tactic && name && line ? { kind, name, tactic, line, source: v.source === 'live' ? 'live' : 'offline' } : null;
}

/** Turns anything into a valid save. Bad fields fall back one by one, so one broken value never costs a personal best. */
export function readSave(raw: string | null): SaveData {
  const d = freshSave();
  let v: unknown = null;
  try { v = raw ? JSON.parse(raw) : null; } catch { return d; }
  if (!isObj(v)) return d;
  if (isObj(v.best)) for (const [k, n] of Object.entries(v.best)) if (/^[\w -]{1,32}$/.test(k) && k !== '__proto__' && typeof n === 'number' && Number.isFinite(n) && n > 0) d.best[k] = n;
  for (const pre of ['daily-', 'practice-']) {
    const days = Object.keys(d.best).filter((k) => k.startsWith(pre)).sort();
    for (const k of days.slice(0, Math.max(0, days.length - DAILIES_KEPT))) delete d.best[k];
  }
  d.rating = num(v.rating, 1, 5, 5);
  d.deliveries = Math.floor(num(v.deliveries, 0, 1e9));
  d.runs = Math.floor(num(v.runs, 0, 1e9));
  d.seenIntro = v.seenIntro === true;
  if (Array.isArray(v.grudges)) d.grudges = v.grudges.slice(0, 8).map(readGrudge).filter((g) => g !== null);
  if (Array.isArray(v.nemeses)) {
    for (const n of v.nemeses.slice(0, 8)) {
      const g = readGrudge(n);
      if (!g || !isObj(n) || d.nemeses.some((x) => x.kind === g.kind)) continue;
      d.nemeses.push({ ...g, meetings: Math.max(1, Math.floor(num(n.meetings, 1, 1e6))), lastOutcome: oneOf(n.lastOutcome, OUTCOMES) ?? 'still looking' });
    }
  } else {
    // v1 kept only the last grudges. Each one becomes a nemesis met once.
    for (const g of d.grudges) if (!d.nemeses.some((x) => x.kind === g.kind)) d.nemeses.push({ ...g, meetings: 1, lastOutcome: 'still looking' });
  }
  if (isObj(v.daily)) {
    const condition = oneOf(v.daily.condition, CONDITIONS), headline = cleanText(v.daily.headline, 80);
    if (condition && headline && typeof v.daily.date === 'string') d.daily = { date: v.daily.date.slice(0, 10), condition, headline, source: v.daily.source === 'live' ? 'live' : 'offline' };
  }
  // Saves from before the loyalty card are credited with the best shift they can prove.
  d.lifetime = Math.floor(num(v.lifetime, 0, 1e9, JOINING_BONUS + (d.best.shift ?? 0)));
  if (typeof v.paint === 'string' && ID.test(v.paint)) d.paint = v.paint;
  if (typeof v.pocket === 'string' && ID.test(v.pocket)) d.pocket = v.pocket;
  if (Array.isArray(v.goals)) for (const g of v.goals.slice(0, 3)) if (isObj(g) && typeof g.id === 'string' && ID.test(g.id)) d.goals.push({ id: g.id, tries: Math.floor(num(g.tries, 0, 99)) });
  if (isObj(v.dailyRun) && typeof v.dailyRun.date === 'string' && DATE.test(v.dailyRun.date)) {
    const r = v.dailyRun;
    d.dailyRun = { date: r.date as string, earnings: num(r.earnings, 0, 1e9), deliveries: Math.floor(num(r.deliveries, 0, 1e6)), row: typeof r.row === 'string' ? r.row.replace(/[^gls]/g, '').slice(0, 60) : '', done: r.done === true };
  }
  if (isObj(v.streak) && typeof v.streak.last === 'string' && DATE.test(v.streak.last)) d.streak = { count: Math.floor(num(v.streak.count, 0, 1e5)), last: v.streak.last };
  if (isObj(v.settings)) {
    const s = v.settings, o = d.settings;
    o.volume = num(s.volume, 0, 1, o.volume); o.music = num(s.music, 0, 1, o.music);
    if (typeof s.shake === 'boolean') o.shake = s.shake;
    if (typeof s.slowmo === 'boolean') o.slowmo = s.slowmo;
    if (typeof s.reducedMotion === 'boolean') o.reducedMotion = s.reducedMotion;
    o.quality = oneOf(s.quality, ['auto', 'low', 'medium', 'high'] as const) ?? o.quality;
  }
  return d;
}

/** Takes over whatever another tab has earned, so two open tabs never wipe each other's records. */
export function absorb(mine: SaveData, theirs: SaveData): void {
  // Whoever has earned more has the garage, the goals and the grudges that go with it.
  if (theirs.lifetime > mine.lifetime || (theirs.lifetime === mine.lifetime && theirs.runs > mine.runs)) {
    mine.paint = theirs.paint; mine.pocket = theirs.pocket; mine.goals = theirs.goals; mine.nemeses = theirs.nemeses; mine.rating = theirs.rating;
  }
  for (const [k, n] of Object.entries(theirs.best)) mine.best[k] = Math.max(mine.best[k] ?? 0, n);
  mine.lifetime = Math.max(mine.lifetime, theirs.lifetime);
  mine.deliveries = Math.max(mine.deliveries, theirs.deliveries); mine.runs = Math.max(mine.runs, theirs.runs);
  mine.seenIntro ||= theirs.seenIntro;
  const a = mine.dailyRun, b = theirs.dailyRun;
  if (b && (!a || b.date > a.date || (b.date === a.date && !a.done))) mine.dailyRun = b;
  if (theirs.streak.last > mine.streak.last) mine.streak = theirs.streak;
}

/** One versioned localStorage blob. A corrupt or missing save starts fresh instead of crashing. */
export class Store {
  data: SaveData;
  /** true while the current Daily Shift is a practice ride */
  practice = false;
  /** run before the last write when the page goes away, so a run in progress is banked */
  readonly leaving: (() => void)[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    let raw: string | null = null, first = true;
    // Storage can throw outright when cookies are blocked.
    try { raw = localStorage.getItem(KEY); first = raw === null; } catch { /* play without a save */ }
    this.data = readSave(raw);
    if (typeof window === 'undefined') return;
    if (first && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { this.data.settings.reducedMotion = true; this.data.settings.shake = false; }
    window.addEventListener('pagehide', () => { for (const f of this.leaving) f(); this.flush(); });
    window.addEventListener('storage', (e) => { if (e.key === KEY && e.newValue) absorb(this.data, readSave(e.newValue)); });
  }

  /** Cheap to call often: writes once things settle, and always before the page goes away. */
  save(): void { this.timer ??= setTimeout(() => this.flush(), 200); }

  flush(): void {
    if (this.timer === null) return;
    clearTimeout(this.timer); this.timer = null;
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* full or blocked: keep playing */ }
  }

  /** Key for a personal best: the mode, plus the date for the daily. */
  bestKey(mode: ModeId): string { return mode === 'daily' ? `${this.practice ? 'practice' : 'daily'}-${dayKey()}` : mode; }
  nemesis(kind: ChaserKind): Nemesis | null { return this.data.nemeses.find((n) => n.kind === kind) ?? null; }
}
