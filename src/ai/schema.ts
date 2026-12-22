/**
 * The contract between the game and the AI proxy: request shapes, output
 * shapes and the validators for both. Runs on the server and in the browser,
 * so nothing here may know a prompt, a key or a DOM.
 */
import { CHASER_KINDS, CONDITIONS, TACTICS, TRAITS } from '../types.js';
import type { ChaserKind, Condition, EndCause, OrderOutcome, Tactic, Trait, ZoneId } from '../types.js';

export const OUTCOMES = ['perfect', 'good', 'late', 'damaged', 'ruined', 'stolen'] as const satisfies readonly OrderOutcome[];
/** 'honked' is a delivered quiet order where the rider used the horn at the door. */
export const REVIEW_KEYS = [...OUTCOMES, 'honked'] as const;
export type ReviewKey = (typeof REVIEW_KEYS)[number];
const ZONES: readonly ZoneId[] = ['main', 'market', 'colony', 'underpass', 'maidan', 'beach', 'hub', 'street', 'harbour', 'oldtown', 'techpark', 'fair'];
const CAUSES: readonly EndCause[] = ['busted', 'wrecked', 'deactivated', 'quit'];

export const LIMITS = {
  body: 6000, customer: 30, dish: 36, note: 80, review: 100, headline: 28, dispatch: 100, line: 90, name: 28, place: 40,
  batch: 4, traits: 2, avoid: 16, tipMin: 0.6, tipMax: 2,
} as const;

// ------------------------------------------------------------------ requests

export interface OrdersReq { kind: 'orders'; count: number; maxTraits: number; condition: Condition; avoid: string[] }
export interface ReviewsReq {
  kind: 'reviews'; want: ReviewKey[];
  customer: string; dish: string; note: string; traits: Trait[]; drop: string;
  /** Only on the approach: what really happened on the way. */
  ride: null | {
    secondsLeft: number; condition: number; bites: number; hits: number; nearMisses: number;
    horns: number; driftSeconds: number; chasers: ChaserKind[];
  };
}
export interface DebriefReq {
  kind: 'debrief';
  /** null while the shift is still running */
  end: null | { cause: EndCause; by: ChaserKind | null; zone: ZoneId };
  earnings: number; deliveries: number; failures: number; seconds: number;
  orders: { dish: string; outcome: OrderOutcome; bites: number; honked: boolean }[];
  style: { side: 'left' | 'right' | null; sideShare: number; driftShare: number; favourite: ZoneId | null; hideout: ZoneId | null; topSpeed: number };
  stats: { nearMisses: number; wrecks: number; chaserOnChaser: number; redLights: number; bites: number };
  nemeses: { kind: ChaserKind; name: string; meetings: number; lastTactic: Tactic | null; lastOutcome: string }[];
}
export interface DailyReq { kind: 'daily'; condition: Condition; weekday: number }
export type AiRequest = OrdersReq | ReviewsReq | DebriefReq | DailyReq;
export type AiKind = AiRequest['kind'];

// ------------------------------------------------------------------- outputs

export type ReviewsOut = Partial<Record<ReviewKey, string>>;
export interface OrderOut { customer: string; dish: string; note: string; traits: Trait[]; tipMult: number; reviews: ReviewsOut }
export interface GrudgeOut { kind: ChaserKind; tactic: Tactic; line: string }
export interface DebriefOut { headline: string | null; dispatch: string | null; grudges: GrudgeOut[] }
export interface DailyOut { headline: string }

export type AiReply = { ok: true; source: 'live'; model: string; ms: number; data: unknown } | { fallback: true };

// ------------------------------------------------------------------- helpers

export type Obj = Record<string, unknown>;
export const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
export const num = (v: unknown, lo: number, hi: number, dflt = lo): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt;
const int = (v: unknown, lo: number, hi: number): number => Math.round(num(v, lo, hi));
export const oneOf = <T extends string>(v: unknown, list: readonly T[]): T | null =>
  typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : null;
const listOf = <T extends string>(v: unknown, list: readonly T[], max: number): T[] =>
  Array.isArray(v) ? [...new Set(v.map((x) => oneOf(x, list)).filter((x): x is T => x !== null))].slice(0, max) : [];

/** Strings going into a prompt: letters, numbers and plain punctuation on one line, nothing that can close a block. */
export function cleanInput(v: unknown, max: number): string {
  if (typeof v !== 'string') return '';
  return v.slice(0, max * 4).normalize('NFKC').replace(/[^\p{L}\p{M}\p{N} .,'?!:;&+%()/-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Real companies, public figures and crude words. A line that contains one is thrown away, not repaired. */
const BANNED = new RegExp(String.raw`\b(?:swiggy|zomato|blinkit|zepto|dunzo|instamart|bigbasket|uber|ola|rapido|amazon|flipkart|domino'?s|mcdonald'?s?|kfc|burger king|starbucks|subway|pizza hut|maggi|nestle|coke|coca|pepsi|lays|amul|haldiram'?s?|bisleri|nutella|oreo|cadbury|kitkat|whatsapp|instagram|facebook|google|youtube|netflix|twitter|linkedin|paytm|phonepe|gpay|iphone|jio|airtel|tata|honda|yamaha|hero moto\w*|bajaj|maruti|tesla|modi|gandhi|rahul gandhi|ambani|adani|kohli|dhoni|tendulkar|bachchan|shah rukh|srk|salman|deepika|rajinikanth|ipl|bjp|congress|fuck\w*|shit\w*|bitch\w*|bastard|asshole|sex\w*|porn\w*|nude|rape\w*|kill yourself|suicide|terroris\w*|caste|slum)\b`, 'i');

/** Strings coming from the model. Returns null when the line cannot be used. */
export function cleanText(v: unknown, max: number, min = 2): string | null {
  if (typeof v !== 'string' || v.length > max * 6) return null;
  let s = v.normalize('NFC')
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s*[\u2013\u2014]\s*/g, ', ').replace(/\u2026/g, '...')
    .replace(/[\p{Extended_Pictographic}\p{Cc}\p{Cf}\u2028\u2029]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (/[<>{}[\]`\\]|https?:|www\./i.test(s)) return null;
  if (/^".*"$/.test(s)) s = s.slice(1, -1).trim();
  if (s.length < min || !/\p{L}/u.test(s) || BANNED.test(s)) return null;
  if (s.length <= max) return s;
  // Too long: keep whole sentences, or give up. Half a joke is worse than a local one.
  const cut = Math.max(s.lastIndexOf('. ', max - 1), s.lastIndexOf('? ', max - 1), s.lastIndexOf('! ', max - 1));
  return cut >= Math.max(min, max * 0.35) ? s.slice(0, cut + 1) : null;
}

// -------------------------------------------------------- request validation

export function parseRequest(v: unknown): AiRequest | null {
  if (!isObj(v)) return null;
  switch (v.kind) {
    case 'orders': return {
      kind: 'orders', count: int(v.count, 1, LIMITS.batch), maxTraits: int(v.maxTraits, 0, LIMITS.traits), condition: oneOf(v.condition, CONDITIONS) ?? 'clear_evening',
      avoid: Array.isArray(v.avoid) ? v.avoid.slice(0, LIMITS.avoid).map((x) => cleanInput(x, LIMITS.dish)).filter(Boolean) : [],
    };
    case 'reviews': {
      const want = listOf(v.want, REVIEW_KEYS, 6), customer = cleanInput(v.customer, LIMITS.customer), dish = cleanInput(v.dish, LIMITS.dish), r = v.ride;
      if (!want.length || !customer || !dish) return null;
      return {
        kind: 'reviews', want, customer, dish, note: cleanInput(v.note, LIMITS.note), traits: listOf(v.traits, TRAITS, LIMITS.traits), drop: cleanInput(v.drop, LIMITS.place),
        ride: !isObj(r) ? null : {
          secondsLeft: int(r.secondsLeft, -60, 300), condition: int(r.condition, 0, 100), bites: int(r.bites, 0, 50), hits: int(r.hits, 0, 50),
          nearMisses: int(r.nearMisses, 0, 200), horns: int(r.horns, 0, 200), driftSeconds: int(r.driftSeconds, 0, 200), chasers: listOf(r.chasers, CHASER_KINDS, 4),
        },
      };
    }
    case 'debrief': {
      const e = v.end, st = isObj(v.style) ? v.style : {}, s = isObj(v.stats) ? v.stats : {};
      const cause = isObj(e) ? oneOf(e.cause, CAUSES) : null;
      const seen = new Set<ChaserKind>(), nemeses: DebriefReq['nemeses'] = [];
      for (const n of Array.isArray(v.nemeses) ? v.nemeses.slice(0, 8) : []) {
        const kind = isObj(n) ? oneOf(n.kind, CHASER_KINDS) : null;
        if (!isObj(n) || !kind || seen.has(kind)) continue;
        seen.add(kind);
        nemeses.push({ kind, name: cleanInput(n.name, LIMITS.name), meetings: int(n.meetings, 0, 9999), lastTactic: oneOf<Tactic>(n.lastTactic, TACTICS[kind]), lastOutcome: cleanInput(n.lastOutcome, 24) });
      }
      return {
        kind: 'debrief', end: isObj(e) && cause ? { cause, by: oneOf(e.by, CHASER_KINDS), zone: oneOf(e.zone, ZONES) ?? 'street' } : null,
        earnings: int(v.earnings, 0, 1e6), deliveries: int(v.deliveries, 0, 999), failures: int(v.failures, 0, 9), seconds: int(v.seconds, 0, 36000),
        orders: (Array.isArray(v.orders) ? v.orders.slice(-4) : []).filter(isObj).flatMap((o) => {
          const outcome = oneOf(o.outcome, OUTCOMES), dish = cleanInput(o.dish, LIMITS.dish);
          return outcome && dish ? [{ dish, outcome, bites: int(o.bites, 0, 50), honked: o.honked === true }] : [];
        }),
        style: {
          side: oneOf(st.side, ['left', 'right'] as const), sideShare: num(st.sideShare, 0, 1), driftShare: num(st.driftShare, 0, 1),
          favourite: oneOf(st.favourite, ZONES), hideout: oneOf(st.hideout, ZONES), topSpeed: num(st.topSpeed, 0, 60),
        },
        stats: { nearMisses: int(s.nearMisses, 0, 9999), wrecks: int(s.wrecks, 0, 999), chaserOnChaser: int(s.chaserOnChaser, 0, 999), redLights: int(s.redLights, 0, 999), bites: int(s.bites, 0, 999) },
        nemeses,
      };
    }
    case 'daily': return { kind: 'daily', condition: oneOf(v.condition, CONDITIONS) ?? 'clear_evening', weekday: int(v.weekday, 0, 6) };
    default: return null;
  }
}

// --------------------------------------------------------- output validation

export function checkOrders(v: unknown, maxTraits: number = LIMITS.traits): OrderOut[] {
  if (!isObj(v) || !Array.isArray(v.orders)) return [];
  const out: OrderOut[] = [], seen = new Set<string>();
  for (const o of v.orders.slice(0, LIMITS.batch * 2)) {
    if (!isObj(o)) continue;
    const customer = cleanText(o.customer, LIMITS.customer), dish = cleanText(o.dish, LIMITS.dish), note = cleanText(o.note, LIMITS.note, 4);
    if (!customer || !dish || !note || !Array.isArray(o.traits)) continue;
    const traits = listOf(o.traits, TRAITS, 9);
    // An order with too many traits is dropped, not trimmed: its note explains all of them.
    if (traits.length > maxTraits || (traits.includes('hot') && traits.includes('cold')) || seen.has(customer.toLowerCase())) continue;
    seen.add(customer.toLowerCase());
    out.push({ customer, dish, note, traits, tipMult: Math.round(num(o.tip_mult ?? o.tipMult, LIMITS.tipMin, LIMITS.tipMax, 1) * 10) / 10, reviews: checkReviews(o.reviews, OUTCOMES) });
  }
  return out.slice(0, LIMITS.batch);
}

export function checkReviews(v: unknown, want: readonly ReviewKey[]): ReviewsOut {
  const out: ReviewsOut = {};
  if (!isObj(v)) return out;
  for (const k of want) {
    const t = Object.hasOwn(v, k) ? cleanText(v[k], LIMITS.review, 6) : null;
    if (t) out[k] = t;
  }
  return out;
}

export function checkDebrief(v: unknown, met: readonly ChaserKind[]): DebriefOut {
  const out: DebriefOut = { headline: null, dispatch: null, grudges: [] };
  if (!isObj(v)) return out;
  out.headline = cleanText(v.headline, LIMITS.headline)?.replace(/[.!]+$/, '') || null;
  out.dispatch = cleanText(v.dispatch, LIMITS.dispatch, 8);
  // The proxy asks for an object keyed by kind and passes on a list. Both are accepted.
  const g = v.grudges;
  const rows: Obj[] = Array.isArray(g) ? g.slice(0, 8).filter(isObj) : isObj(g) ? CHASER_KINDS.flatMap((kind) => { const x = Object.hasOwn(g, kind) ? g[kind] : null; return isObj(x) ? [{ ...x, kind }] : []; }) : [];
  for (const r of rows) {
    const kind = oneOf(r.kind, met);
    if (!kind || out.grudges.some((x) => x.kind === kind)) continue;
    const tactic = oneOf<Tactic>(r.tactic, TACTICS[kind]), line = cleanText(r.line, LIMITS.line, 8);
    if (tactic && line) out.grudges.push({ kind, tactic, line });
  }
  return out;
}

export function checkDaily(v: unknown): DailyOut | null {
  const headline = isObj(v) ? cleanText(v.headline, 80, 8) : null;
  return headline ? { headline } : null;
}
