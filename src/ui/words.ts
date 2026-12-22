/** Interface copy that is fixed by the code: plain words for every enum. */
import type { ChaserKind, EndCause, ModeId, OrderOutcome, RunSummary, Tactic, Trait, ZoneId } from '../types';
import type { ShiftProgress } from '../play/progress-run';
import type { DailyRun } from '../save/store';
import { isCoarse } from './dom';

export const TRAIT_WORDS: Record<Trait, [string, string]> = {
  fragile: ['Fragile', 'hits count double'], hot: ['Hot', 'speed is the tip'], cold: ['Cold', 'late means no tip'],
  spill: ['Spills', 'no long drifts'], heavy: ['Heavy', 'slow turns, hard rams'], smelly: ['Smelly', 'dogs wake early'],
  quiet: ['Quiet', "don't honk at the drop"], vip: ['VIP', 'triple tip, more heat'], cash: ['Cash', 'stop inside the ring'],
};

export const KIND_WORDS: Record<ChaserKind, string> = { dogs: 'Street dogs', cop: 'Traffic cop', uncle: 'Angry uncle', rival: 'Fatafat rider' };

export const KIND_SHORT: Record<ChaserKind, string> = { dogs: 'Dogs', cop: 'Cop', uncle: 'Uncle', rival: 'Rival' };
/** What they do, then how to beat them. */
export const KIND_LINE: Record<ChaserKind, string> = {
  dogs: 'They bite the food. <mark>Outrun them!</mark>', cop: 'Stop near him and it is over. <mark>Keep moving!</mark>',
  uncle: 'He rams you. <mark>Dodge, let him crash!</mark>', rival: 'He steals the bag. <mark>Ram him back!</mark>',
};
/** One word per lit flame. */
export const HEAT_WORDS = ['Calm', 'Noticed', 'Wanted', 'Hunted', 'Everyone', 'Even the cows'];
export const HIT_WORDS: Record<string, string> = { wall: 'Wall', vehicle: 'Traffic', cow: 'Cow' };
/** Reasons that shrink the multiplier are said as what they cost. */
export const BUMP_WORDS: Record<string, string> = { Ouch: 'Bump! Pay', Bitten: 'Bite! Pay', Wrecked: 'Crash! Pay' };

export const TACTIC_WORDS: Record<Tactic, string> = {
  roadblock_favourite: 'Will block your favourite road', wait_at_favourite: 'Will wait where you like to ride', early_backup: 'Will call backup sooner', cut_through_market: 'Will cut through the market',
  split_flank: 'Will come from both sides', ambush_lane: 'Will hide in the next lane', long_leash: 'Will chase you further from home', bigger_pack: 'Will bring friends',
  spawn_on_sight: 'Will start angry', take_shortcut: 'Has found a shortcut', brake_check: 'Will brake in front of you',
  faster_steal: 'Will grab your bag faster', block_drop: 'Will park on your drop', shadow_you: 'Will tail you from the start',
};

export const ZONE_WORDS: Record<ZoneId, string> = {
  main: 'the main road', market: 'the market lane', colony: 'the colony', underpass: 'the underpass', maidan: 'the maidan', beach: 'the beach road', hub: 'the Sijjy store', street: 'the back streets',
  harbour: 'the harbour', oldtown: 'the old town', techpark: 'the tech park', fair: 'the fairground',
};

export const MODE_WORDS: Record<ModeId, [string, string]> = {
  shift: ['Shift', 'Ride until they stop you'], daily: ['Daily Shift', 'Same city for everyone, today only'],
  rush: ['Rush Hour', 'Starts hot. Everything pays double'], free: ['Free Ride', 'No chasers. Just you and the road'],
};

export const STAMP_WORDS: Record<OrderOutcome, string> = { perfect: 'Delivered', good: 'Delivered', late: 'Late', damaged: 'Damaged', ruined: 'Ruined', stolen: 'Stolen' };
export const CAUSE_STAMP: Record<EndCause, string> = { busted: 'Busted', wrecked: 'Wrecked', deactivated: 'Deactivated', quit: 'Clocked out' };

export const money = (n: number): string => Math.round(n).toLocaleString('en-IN');
export const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const cap = (s: string): string => s[0].toUpperCase() + s.slice(1);

/** The slip that explains how the run ended. */
export function causeSlip(s: RunSummary): { form: string; title: string; body: string; rows: [string, string][]; tone: 'cop' | 'red' | 'pink' | 'plain' } {
  const at = cap(ZONE_WORDS[s.zone]), who = s.byName ?? (s.by ? KIND_WORDS[s.by] : null);
  if (s.cause === 'busted') return { form: 'Traffic challan', title: 'Busted', body: `${who ?? 'The traffic cop'} pulled alongside, and you had nowhere to go.`, rows: [['Place', at], ['Offence', s.stats.redLights > 1 ? `${s.stats.redLights} red lights` : 'Riding like that'], ['Fine', `Rs ${money(500 + s.stats.redLights * 100)}`]], tone: 'cop' };
  if (s.cause === 'wrecked') return { form: 'Damage report', title: 'Wrecked', body: who ? `${who} finished off your scooter.` : 'The city finished off your scooter. Nobody else to blame.', rows: [['Place', at], ['Top speed', `${Math.round(s.stats.topSpeed * 3.6)} km/h`], ['Repair', 'Hopeless']], tone: 'red' };
  if (s.cause === 'deactivated') {
    const n = (o: OrderOutcome) => s.results.filter((r) => r.outcome === o).length;
    return { form: 'Account notice', title: 'Deactivated', body: 'Three failed orders. Your Sijjy account has been switched off.', rows: [['Ruined', String(n('ruined'))], ['Stolen', String(n('stolen'))], ['Appeal', isCoarse() ? 'Ride again' : 'Press R']], tone: 'pink' };
  }
  return { form: 'Shift report', title: 'Clocked out', body: 'You ended the shift yourself. The city is almost disappointed.', rows: [['Place', at], ['Time', clock(s.time)]], tone: 'plain' };
}

const SQUARE: Record<string, string> = { g: '\u25a0', l: '\u25a8', s: '\u25a1' };
/** The daily shares the scored attempt, whatever happened in practice afterwards. */
export function shareCard(s: RunSummary, p: ShiftProgress | null = null, daily: DailyRun | null = null): string {
  const day = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const row = (m: string) => [...m].map((c) => SQUARE[c]).join(' ');
  if (s.mode === 'daily' && daily) return [
    `OUT FOR DELIVERY | Daily Shift, ${day}`, daily.row ? `${row(daily.row)}  Rs ${money(daily.earnings)}` : `Rs ${money(daily.earnings)}`,
    `${daily.deliveries} delivered on my one scored try${(p?.streak ?? 0) > 1 ? `, ${p!.streak} day streak` : ''}.`,
  ].join('\n');
  const r = [...s.results].reverse().find((x) => x.review)?.review;
  const end = s.cause === 'quit' ? 'Clocked out' : s.cause === 'deactivated' ? 'Account deactivated' : `${CAUSE_STAMP[s.cause]}${s.byName ? ` by ${s.byName}` : ''} near ${ZONE_WORDS[s.zone]}`;
  return [
    `OUT FOR DELIVERY | ${MODE_WORDS[s.mode][0]}, ${day}`,
    `${s.results.length ? `${row(s.results.map((x) => (x.outcome === 'perfect' || x.outcome === 'good' ? 'g' : x.delivered ? 'l' : 's')).join(''))}  ` : ''}Rs ${money(s.earnings)}${s.isBest ? ' (new best)' : ''}`,
    `${s.deliveries} delivered, ${s.stats.wrecks} wrecks, best multiplier x${s.stats.bestMultiplier.toFixed(1)}, ${clock(s.time)} on the road`,
    end + '.',
    ...(r ? [`${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)} "${r.text}" ${r.customer}`] : []),
  ].join('\n');
}
