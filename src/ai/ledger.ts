/**
 * The proof ledger: how every AI-written line came to be. Only measured values
 * go in: the facts that were in the request, the round trip on the clock, the
 * model name the proxy sent back. A line that is not in here has no proof.
 */
import type { ChaserKind, Condition, OrderOutcome, Trait, ZoneId } from '../types';
import type { AiRequest, DebriefReq, ReviewKey, ReviewsReq } from './schema';

export type LineKind = 'order' | 'review' | 'grudge' | 'dispatch' | 'notice' | 'title';
/** One thing the model was told. `words` are the only words that may be tied to it. `detail` is what the game measured behind it. */
export interface Fact { label: string; detail?: string; words: string[] }
/** Times are performance.now() values taken in this browser. */
export interface Stamp { ms: number; at: number; model: string }
export interface Line {
  id: number; kind: LineKind; text: string; by: string; facts: Fact[];
  /** Full round trip of the call that wrote it, and when it landed. */
  ms: number; readyAt: number; model: string;
  /** When the game first needed it. Null until then. */
  neededAt: number | null;
  /** What that moment was, to follow 'before': 'the slip printed'. */
  moment: string;
  /** True when the review came in the same reply as its order, before the ride. */
  withOrder: boolean;
}
/** Characters start to end of the line, tied to facts[fact]. */
export interface Link { start: number; end: number; fact: number }
export interface Tally { lines: number; local: number; calls: number; avgMs: number; late: number; lateMs: number }

const KEEP = 240;

export class Ledger {
  private readonly lines = new Map<string, Line>();
  private used: Line[] = [];
  private localLines = 0;
  private ids = 0;
  private readonly listeners = new Set<() => void>();

  /** Called when a line lands or is put in front of the player. */
  on(fn: () => void): () => void { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  private tell(): void { for (const f of this.listeners) f(); }

  record(kind: LineKind, text: string, by: string, facts: Fact[], s: Stamp, withOrder = false): void {
    this.lines.delete(text);
    this.lines.set(text, { id: ++this.ids, kind, text, by, facts, ms: s.ms, readyAt: s.at, model: s.model, neededAt: null, moment: '', withOrder });
    if (this.lines.size > KEEP) for (const [k, l] of this.lines) { if (!this.used.includes(l) && l.kind !== 'notice') { this.lines.delete(k); break; } }
    this.tell();
  }

  /** A new shift: nothing has been used in it yet. */
  begin(): void { this.used = []; this.localLines = 0; }

  /** The game put this line in front of the player, and first needed it at `at`. */
  use(text: string, moment: string, at = performance.now()): void {
    const l = this.lines.get(text);
    if (!l || this.used.includes(l)) return;
    l.neededAt = at; l.moment = moment; this.used.push(l); this.tell();
  }
  /** A better line took its place on the page. */
  drop(text: string): void { this.used = this.used.filter((l) => l.text !== text); }
  /** The game used one of its own lines instead. */
  local(n = 1): void { this.localLines += n; }

  find(text: string): Line | null { return this.lines.get(text) ?? null; }
  byId(id: number): Line | null { for (const l of this.lines.values()) if (l.id === id) return l; return null; }
  /** The newest line of a kind. */
  lastOf(kind: LineKind): Line | null { let out: Line | null = null; for (const l of this.lines.values()) if (l.kind === kind) out = l; return out; }
  /** Live lines of this shift, in the order they were used. */
  get shift(): readonly Line[] { return this.used; }

  /** Latency is averaged over calls, not lines: one call can write several. */
  tally(): Tally {
    const calls = new Map(this.used.map((l) => [l.readyAt, l.ms])), late = this.used.filter((l) => l.readyAt > l.neededAt!);
    let sum = 0;
    for (const ms of calls.values()) sum += ms;
    return { lines: this.used.length, local: this.localLines, calls: calls.size, avgMs: calls.size ? sum / calls.size : 0, late: late.length, lateMs: Math.max(0, ...late.map((l) => l.readyAt - l.neededAt!)) };
  }
}

// ------------------------------------------------------------ words to facts

const SMALL = new Set(('a an and are as at be been but by can did do does for from had has have he her him his i if in into is it its just me my never no not now of off on one or our out rider she so than that the their them then there they this to too two up us was we were what when which who will with you your '
  + 'about after again all also any back because before being both come could each even every get give got here how keep know left less like make more most much need only order over please really right said same some still such sure take tell very want way well would').split(' '));
/** Endings only, so bite, bites and biting meet but horn and corner do not. */
export function stem(w: string): string {
  let s = w.toLowerCase().replace(/'s$|'/g, '');
  if (s.length > 5) s = s.replace(/ing$/, ''); if (s.length > 4) s = s.replace(/ed$/, ''); if (s.length > 3) s = s.replace(/([^s])s$/, '$1');
  if (s.length > 3) s = s.replace(/e$/, '');
  return s;
}
const split = (t: string): string[] => t.match(/[\p{L}\p{M}\p{N}']+/gu) ?? [];
/** The words of a name or note that mean something on their own. */
export const telling = (t: string): string[] => split(t).filter((w) => w.length > 2 && !SMALL.has(w.toLowerCase()) && !/^\d+$/.test(w));

/** Ties words of the line to facts by the word itself. No match, no link. One link a fact, one fact a word. */
export function link(text: string, facts: readonly Fact[], max = 4): Link[] {
  const keys = facts.map((f) => new Set(f.words.map(stem))), taken = new Set<number>(), out: Link[] = [];
  for (const m of text.matchAll(/[\p{L}\p{M}\p{N}']+/gu)) {
    const s = stem(m[0]), i = keys.findIndex((k, n) => !taken.has(n) && k.has(s));
    if (i < 0 || out.length >= max) continue;
    taken.add(i); out.push({ start: m.index, end: m.index + m[0].length, fact: i });
  }
  return out;
}

// ---------------------------------------------------------- facts from requests
// These say what the proxy tells the model, in the same steps: a count it only hints at goes in `detail`.

const CITY: Record<Condition, [string, string[]]> = {
  clear_evening: ['Clear, calm evening', ['clear', 'calm', 'evening']], evening_rush: ['Evening rush hour', ['rush', 'traffic', 'evening']], wedding_season: ['Wedding season', ['wedding', 'band', 'procession']],
  dog_day: ['Street dogs awake', ['dog', 'dogs', 'restless']], vip_movement: ['Roads closed for a VIP', ['vip', 'closed', 'road', 'roads']], road_work: ['Roads dug up', ['road', 'roads', 'dug', 'digging', 'work']], match_day: ['Cricket match tonight', ['cricket', 'match']],
};
const TRAIT: Record<Trait, [string, string[]]> = {
  fragile: ['Breaks easily', ['fragile', 'break', 'breaks', 'broke', 'broken', 'cracked']], hot: ['Must arrive hot', ['hot', 'warm', 'cold', 'steam']], cold: ['Melts', ['melt', 'melted', 'melting', 'cold', 'frozen']],
  spill: ['Liquid that spills', ['spill', 'spilled', 'spilt', 'leak', 'leaked', 'leaking']], heavy: ['Very heavy', ['heavy', 'weight']], smelly: ['Smell that dogs follow', ['smell', 'smells', 'smelly']],
  quiet: ['Asked for no horn', ['quiet', 'silence', 'silent', 'horn', 'honk', 'honked', 'honking']], vip: ['Important customer', ['vip', 'important']], cash: ['Pays cash', ['cash', 'change', 'coins']],
};
const ENDING: Record<ReviewKey, [string, string[]]> = {
  perfect: ['Early and untouched', ['early', 'untouched', 'perfect', 'intact']], good: ['On time and fine', ['time']], late: ['Arrived late', ['late', 'delay', 'delayed']],
  damaged: ['Arrived battered', ['battered', 'damaged', 'dented', 'squashed', 'crushed', 'broken']], ruined: ['Destroyed on the way', ['destroyed', 'ruined']], stolen: ['Stolen by a rival', ['stole', 'stolen', 'thief', 'rival']], honked: ['Honked at the door', ['honk', 'honked', 'honking', 'horn', 'door']],
};
const CHASER: Record<ChaserKind, [string, string[]]> = {
  cop: ['Followed by a police jeep', ['police', 'jeep', 'siren', 'cop']], dogs: ['Followed by a pack of dogs', ['dog', 'dogs', 'pack', 'barking']], uncle: ['Followed by an angry man in a car', ['angry', 'car']], rival: ['Followed by a rider from another app', ['rival', 'app']],
};
// Everyday words such as 'old', 'fair' and 'park' stay out: they would tie a line to a place it never meant.
const ZONE: Record<ZoneId | 'harbour' | 'oldtown' | 'techpark' | 'fair', [string, string[]]> = {
  main: ['the main road', ['road']], market: ['the market', ['market']], colony: ['the colony', ['colony']], underpass: ['the underpass', ['underpass']], maidan: ['the maidan', ['maidan']], beach: ['the beach road', ['beach']], hub: ['the depot', ['depot']], street: ['the back streets', ['street', 'streets']],
  harbour: ['the harbour', ['harbour', 'jetty', 'quay']], oldtown: ['the old town', ['town']], techpark: ['the tech park', ['tech']], fair: ['the fairground', ['fairground']],
};
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const fact = (label: string, words: readonly string[], detail?: string): Fact => ({ label, words: [...words], ...(detail ? { detail } : {}) });

/** `ending` is the one outcome this very line was written for. */
export function reviewFacts(r: Pick<ReviewsReq, 'customer' | 'dish' | 'note' | 'traits' | 'drop' | 'ride'>, ending: ReviewKey): Fact[] {
  const f: Fact[] = [], d = r.ride;
  if (d) {
    if (d.bites) f.push(fact(`Bitten by dogs ${times(d.bites)}`, ['bite', 'bites', 'bitten', 'biting', 'teeth', ...(d.chasers.includes('dogs') ? [] : ['dog', 'dogs'])]));
    if (d.hits) f.push(fact(`Crashed ${times(d.hits)}`, ['crash', 'crashed', 'crashes', 'crashing', 'bump', 'bumps']));
    if (d.horns > 3) f.push(fact('Honked the whole way', ['horn', 'honk', 'honked', 'honking'], plural(d.horns, 'horn')));
    if (d.secondsLeft < 0) f.push(fact('Already late', ['late', 'delay', 'delayed'], `${-d.secondsLeft} s over`));
    else if (d.secondsLeft < 8) f.push(fact('Cutting it very fine', ['late', 'seconds'], `${d.secondsLeft} s left`));
    if (d.driftSeconds > 4) f.push(fact('Skidded round corners', ['skid', 'skidded', 'skidding', 'corner', 'corners', 'tyre', 'tyres', 'drift', 'drifted'], `${d.driftSeconds} s of drift`));
    if (d.nearMisses > 2) f.push(fact('Squeezed past traffic', ['traffic', 'squeezed', 'squeezing'], plural(d.nearMisses, 'close call')));
    for (const k of d.chasers) f.push(fact(...CHASER[k]));
    f.push(fact(d.condition > 92 ? 'Bag still perfect' : d.condition > 60 ? 'Bag a little shaken' : d.condition > 30 ? 'Bag badly knocked about' : 'Bag nearly destroyed', ['bag', ...(d.condition > 92 ? ['perfect'] : ['shaken', 'shake'])], `${d.condition}% intact`));
  }
  f.push(fact(`Ending: ${ENDING[ending][0].toLowerCase()}`, ENDING[ending][1]), fact(r.dish, telling(r.dish)));
  if (r.note) f.push(fact(`\u201c${r.note}\u201d`, telling(r.note)));
  for (const t of r.traits) f.push(fact(...TRAIT[t]));
  if (r.drop) f.push(fact(r.drop, telling(r.drop)));
  f.push(fact(r.customer, telling(r.customer)));
  return f;
}

export function orderFacts(r: Extract<AiRequest, { kind: 'orders' }>): Fact[] {
  const f = [fact(...CITY[r.condition]), fact(`Write ${r.count} different orders`, []), fact(`At most ${plural(r.maxTraits, 'complication')} each`, [])];
  if (r.avoid.length) f.push(fact(`Repeat none of ${plural(r.avoid.length, 'recent name', 'recent names and dishes')}`, []));
  return f;
}

export function noticeFacts(r: Extract<AiRequest, { kind: 'daily' }>): Fact[] {
  return [fact(...CITY[r.condition]), fact(DAYS[r.weekday], [DAYS[r.weekday]])];
}

const DID: Record<OrderOutcome, [string, string[]]> = { perfect: ['perfect', ['perfect', 'perfectly']], good: ['delivered', []], late: ['late', ['late']], damaged: ['damaged', ['damaged']], ruined: ['destroyed', ['destroyed', 'ruined']], stolen: ['stolen', ['stolen', 'stole']] };
const CAUSE: Record<NonNullable<DebriefReq['end']>['cause'], [string, string[]]> = {
  busted: ['Caught by the police', ['caught', 'police']], wrecked: ['Scooter wrecked', ['scooter', 'wreck', 'wrecked']], deactivated: ['Account deactivated', ['account', 'deactivated']], quit: ['Went home early', ['home', 'early']],
};

/** For a grudge the chaser's own history comes first; for the office, the ending and the orders do. */
export function debriefFacts(r: DebriefReq, who: ChaserKind | null): Fact[] {
  const s = r.stats, h = r.style, n = r.nemeses.find((x) => x.kind === who);
  const own: Fact[] = [], habit: Fact[] = [], shift: Fact[] = [];
  if (n) {
    own.push(fact(`${n.name} has met you ${times(n.meetings)}`, ['met', 'meet', 'meeting']));
    if (n.lastTactic) own.push(fact('Told not to repeat its last plan', []));
    if (n.lastOutcome) own.push(fact(`Last time: ${n.lastOutcome}`, telling(n.lastOutcome)));
  }
  if (h.hideout) habit.push(fact(`Shakes off chasers at ${ZONE[h.hideout][0]}`, ZONE[h.hideout][1]));
  if (h.favourite && h.favourite !== h.hideout) habit.push(fact(`Spends time in ${ZONE[h.favourite][0]}`, ZONE[h.favourite][1]));
  if (h.side) habit.push(fact(`Turns ${h.side} ${Math.round(h.sideShare * 100)}% of the time`, [h.side, 'turn', 'turns', 'turning']));
  if (h.driftShare > 0.2) habit.push(fact('Drifts round everything', ['drift', 'drifts', 'drifting'], `${Math.round(h.driftShare * 100)}% of the ride`));
  else if (h.driftShare < 0.05 && r.seconds >= 30) habit.push(fact('Almost never drifts', ['drift', 'drifts', 'drifting']));
  if (r.end) shift.push(fact(`${CAUSE[r.end.cause][0]}, at ${ZONE[r.end.zone][0]}`, [...CAUSE[r.end.cause][1], ...ZONE[r.end.zone][1]]));
  if (s.bites) shift.push(fact(plural(s.bites, 'dog bite'), ['bite', 'bites', 'bitten', 'dog', 'dogs']));
  if (s.redLights) shift.push(fact(plural(s.redLights, 'red light') + ' run', ['light', 'lights', 'signal', 'signals', 'red']));
  if (s.nearMisses) shift.push(fact(plural(s.nearMisses, 'near miss', 'near misses'), ['miss', 'misses', 'missed']));
  if (s.wrecks) shift.push(fact(plural(s.wrecks, 'chaser') + ' wrecked', ['wreck', 'wrecks', 'wrecked']));
  for (const o of r.orders) shift.push(fact(`${o.dish}: ${DID[o.outcome][0]}`, [...telling(o.dish), ...DID[o.outcome][1]]));
  shift.push(fact(`${r.deliveries} delivered, Rs ${r.earnings}`, ['delivered', 'deliveries', 'delivery', 'rupees']));
  return who ? [...own, ...habit, ...shift] : [...shift, ...habit];
}
