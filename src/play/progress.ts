/** The loyalty card: lifetime earnings unlock paint and pocket items. No backend, no numbers that make you stronger. */
import type { UpgradeId } from '../types';

export interface Livery {
  /** scooter bodywork, its lower panels, the helmet with its stripe, the box lid's rim and top; the box mark, gloves and shoes always stay pink */
  body: number; dark: number; helmet: number; stripe: number; lid: number; top: number;
}
export interface Paint { kind: 'paint'; id: string; name: string; at: number; livery: Livery }
/** Something everybody can see, worn for as long as its pocket item is the one being carried. Render reads this and nothing else. */
export const TOYS = ['kite', 'rangoli', 'nodder', 'streamers'] as const;
export type ToyId = (typeof TOYS)[number];
export interface Pocket { kind: 'pocket'; id: UpgradeId; name: string; at: number; line: string; toy: ToyId }
export type Unlock = Paint | Pocket;

const PINK = 0xff2e74, WHITE = 0xfdf6ea;
const paint = (id: string, name: string, at: number, body: number, dark: number, helmet = body, stripe = PINK, lid = body, top = WHITE): Paint => ({ kind: 'paint', id, name, at, livery: { body, dark, helmet, stripe, lid, top } });

/** In the order they are won, paint and toys in turn. The first one takes a single decent shift. */
export const UNLOCKS: readonly Unlock[] = [
  paint('pink', 'Sijjy pink', 0, PINK, 0xc9175a, PINK, WHITE),
  paint('mint', 'Mint chutney', 400, 0x3fbf86, 0x1f7a63),
  { kind: 'pocket', id: 'biscuits', name: 'Paper kite and biscuits', at: 1500, line: 'A kite on a string behind you, and a packet to throw at dogs', toy: 'kite' },
  paint('coffee', 'Filter coffee', 3000, 0x7a4632, 0x4d2a26, 0x7a4632, 0xffe3c2, 0x7a4632, 0xf0d3a4),
  { kind: 'pocket', id: 'handbrake', name: 'Rangoli tyres', at: 5000, line: 'Drifts print a rangoli, and a loose handbrake spins you round', toy: 'rangoli' },
  paint('rose', 'Rose milk', 7500, 0xffb9c9, 0xe88aa6, 0xffb9c9, PINK, PINK, 0xffd9e0),
  { kind: 'pocket', id: 'decoy', name: 'Nodding dog', at: 10500, line: 'He nods on the box, and guards a fake order to drop', toy: 'nodder' },
  paint('jamun', 'Jamun', 14000, 0x7b3fa8, 0x4f2678, 0x7b3fa8, PINK, 0x7b3fa8, 0xe2d0f2),
  { kind: 'pocket', id: 'bone', name: 'Streamers and a bone', at: 18000, line: 'Ribbons off the box, and a bone to aim the pack', toy: 'streamers' },
  paint('coconut', 'Coconut', 23000, WHITE, 0xd9c3bd, WHITE, PINK, PINK, 0xfff1d8),
  paint('tide', 'High tide', 29000, 0x1fa3a3, 0x146b78, 0x1fa3a3, PINK, 0x1fa3a3, 0xc9efe6),
  paint('night', 'Night shift', 36000, 0x3a2d6b, 0x2a2050, 0x2a2050, PINK, PINK, 0x2a2050),
];

/** The colours a player rig should wear. Models read this and nothing else. */
export function liveryFor(id: string, lifetime = Infinity): Livery {
  const p = UNLOCKS.find((u) => u.kind === 'paint' && u.id === id && u.at <= lifetime) ?? UNLOCKS[0];
  return (p as Paint).livery;
}
/** The pocket item to start with, or null when none is chosen or it is not won yet. */
export const pocketFor = (id: string, lifetime: number): Pocket | null => (UNLOCKS.find((u) => u.kind === 'pocket' && u.id === id && u.at <= lifetime) as Pocket | undefined) ?? null;

/** The toy on show, from the pocket item in the save. */
export const toyFor = (id: string, lifetime: number): ToyId | null => pocketFor(id, lifetime)?.toy ?? null;

export const STAMPS = 10;
/** past the last unlock the card keeps turning over */
const LAP = 8000;

export interface CardState {
  level: number;
  next: Unlock | null;
  /** rupees still needed, always the true figure */
  short: number;
  /** 0..1 along the current card */
  fill: number;
  stamps: number;
}
export function cardState(lifetime: number): CardState {
  let i = 0;
  while (i + 1 < UNLOCKS.length && UNLOCKS[i + 1].at <= lifetime) i++;
  const next = UNLOCKS[i + 1] ?? null, last = UNLOCKS[UNLOCKS.length - 1].at;
  const laps = next ? 0 : Math.floor((lifetime - last) / LAP), from = next ? UNLOCKS[i].at : last + laps * LAP, to = next ? next.at : from + LAP;
  const fill = Math.max(0, Math.min(1, (lifetime - from) / (to - from)));
  return { level: i + 1 + laps, next, short: Math.max(1, Math.ceil(to - lifetime)), fill, stamps: Math.min(STAMPS - 1, Math.ceil(fill * STAMPS)) };
}
export const wonBetween = (before: number, after: number): Unlock[] => UNLOCKS.filter((u) => u.at > before && u.at <= after);
