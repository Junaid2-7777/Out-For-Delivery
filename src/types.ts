/**
 * Shared contracts. Every module talks to the others only through these types,
 * the event bus and the GameCtx object.
 *
 * Coordinates: metres, Y up. North is -Z (up the screen), east is +X.
 * Heading `h` in radians: forward = (sin h, cos h) in (x, z), so an Object3D
 * whose nose points down +Z is posed with rotation.y = h.
 * Facing north is h = PI. Turning right DEcreases h.
 */
import type { Bus } from './game/bus';
import type { Rng } from './game/rng';
import type { WorldMap } from './world/map';
import type { Scooter } from './actors/scooter';

// ---------------------------------------------------------------- fixed lists

export const TRAITS = ['fragile', 'hot', 'cold', 'spill', 'heavy', 'smelly', 'quiet', 'vip', 'cash'] as const;
export type Trait = (typeof TRAITS)[number];

export const CHASER_KINDS = ['dogs', 'cop', 'uncle', 'rival'] as const;
export type ChaserKind = (typeof CHASER_KINDS)[number];

export const TACTICS = {
  cop: ['roadblock_favourite', 'wait_at_favourite', 'early_backup', 'cut_through_market'],
  dogs: ['split_flank', 'ambush_lane', 'long_leash', 'bigger_pack'],
  uncle: ['spawn_on_sight', 'take_shortcut', 'brake_check'],
  rival: ['faster_steal', 'block_drop', 'shadow_you'],
} as const satisfies Record<ChaserKind, readonly string[]>;
export type Tactic = (typeof TACTICS)[ChaserKind][number];

export const CONDITIONS = ['clear_evening', 'evening_rush', 'wedding_season', 'dog_day', 'vip_movement', 'road_work', 'match_day'] as const;
export type Condition = (typeof CONDITIONS)[number];

export const UPGRADES = ['nitro', 'biscuits', 'oil', 'airhorn', 'decoy', 'handbrake', 'longarm', 'thermal', 'bone', 'helmet', 'tatkal'] as const;
export type UpgradeId = (typeof UPGRADES)[number];

export type ZoneId = 'main' | 'market' | 'colony' | 'underpass' | 'maidan' | 'beach' | 'hub' | 'street' | 'harbour' | 'oldtown' | 'techpark' | 'fair';
export type ModeId = 'shift' | 'daily' | 'rush' | 'free';
export type Surface = 'road' | 'dust' | 'paving' | 'sand';
export type EndCause = 'busted' | 'wrecked' | 'deactivated' | 'quit';

// ---------------------------------------------------------------- simulation

/** Anything that moves. p* fields hold the previous fixed step for interpolation. */
export interface Body {
  x: number; z: number; h: number;
  y: number; vy: number;
  vx: number; vz: number;
  px: number; pz: number; ph: number; py: number;
  r: number;
  mass: number;
}

export type ChaserState = 'sleep' | 'chase' | 'search' | 'stunned' | 'eating' | 'return' | 'wrecked';

export interface Chaser extends Body {
  id: number;
  kind: ChaserKind;
  /** display name, for example "SI Verghese" or "The Colony Gang" */
  name: string;
  state: ChaserState;
  /** seconds left in a timed state (stunned, eating, search) */
  timer: number;
  /** visual yaw spin when wrecked or spun out, rad/s */
  spin: number;
  packId: number;
  tactic: Tactic | null;
  hasOrder: boolean;
  /** 0..1, used by views for bob and by audio for closeness */
  alert: number;
  dead: boolean;
  /** standing still on purpose: a police naka, or an ambush. Not worth an edge arrow */
  parked: boolean;
}

export type VehicleKind = 'car' | 'auto' | 'bus' | 'tempo' | 'cyclist' | 'bike';

export interface Vehicle extends Body {
  id: number;
  kind: VehicleKind;
  /** body is approximated by circles of radius r at +/- halfLen along the heading */
  halfLen: number;
  colour: number;
  speed: number;
  /** seconds of being knocked off its rail */
  shunted: number;
  honk: number;
  /** last sim time a near miss was awarded on this vehicle */
  nearMissAt: number;
}

export type Impact = 'wall' | 'vehicle' | 'chaser' | 'prop' | 'cow';

// ---------------------------------------------------------------- orders

export interface OrderSpec {
  id: string;
  customer: string;
  dish: string;
  note: string;
  traits: Trait[];
  tipMult: number;
  source: 'live' | 'offline' | 'handmade';
  /** what this customer will say, for each way it could end; written together with the order */
  reviews?: Partial<Record<OrderOutcome, string>>;
}

export interface Spot { id: string; name: string; zone: ZoneId; x: number; z: number; doorX: number; doorZ: number }

export interface ActiveOrder {
  spec: OrderSpec;
  pickup: Spot;
  drop: Spot;
  phase: 'toPickup' | 'toDrop';
  /** seconds */
  timeLimit: number;
  timeLeft: number;
  condition: number; // 0..100
  baseFare: number;
  stopTimer: number; // cash orders: seconds stopped inside the ring
  stolenBy: number | null; // chaser id
  /** the thief got away with it; the order ends as stolen on the next step */
  lost?: boolean;
  honkedAtDrop: boolean;
  bites: number;
  hits: number;
  nearMisses: number;
}

export type OrderOutcome = 'perfect' | 'good' | 'late' | 'damaged' | 'ruined' | 'stolen';

export interface OrderResult {
  spec: OrderSpec;
  drop: Spot;
  outcome: OrderOutcome;
  delivered: boolean;
  lateBy: number;
  condition: number;
  pay: number;
  tip: number;
  multiplier: number;
  stars: number;
  honkedAtDrop: boolean;
  bites: number;
  hits: number;
  review: Review | null;
}

export interface Review { stars: number; text: string; customer: string; source: 'live' | 'offline' }

export interface Grudge { kind: ChaserKind; name: string; tactic: Tactic; line: string; source: 'live' | 'offline' }

export interface Debrief {
  headline: string; // two to four word title for the shift
  dispatch: string; // one line from Sijjy Support
  tip: string;      // one sentence of coaching
  grudges: Grudge[];
  source: 'live' | 'offline';
}

// ---------------------------------------------------------------- run

export interface RidingStyle {
  leftTurns: number; rightTurns: number;
  driftTime: number;
  zoneTime: Partial<Record<ZoneId, number>>;
  lostChasersAt: Partial<Record<ZoneId, number>>;
}

export interface RunStats {
  nearMisses: number; wrecks: number; chaserOnChaser: number; redLights: number;
  bites: number; topSpeed: number; bestMultiplier: number; bestDrift: number; propsBroken: number; distance: number;
}

export interface RunState {
  mode: ModeId;
  seed: number;
  phase: 'title' | 'playing' | 'picking' | 'ending' | 'summary' | 'paused';
  time: number;
  earnings: number;
  multiplier: number;
  /** 0..1 how much of the multiplier decay window is left */
  multiplierHold: number;
  heat: number; // 0..5 continuous; Math.floor gives the pips
  scooterHp: number; // 3..0
  maxHp: number;
  bust: number; // 0..1 fill of the bust ring
  /** why the run is over; null while it is on */
  ended: EndCause | null;
  order: ActiveOrder | null;
  deliveries: number;
  failures: number;
  results: OrderResult[];
  upgrades: UpgradeId[];
  active: { id: UpgradeId; charge: number; uses: number } | null; // charge 0..1
  stats: RunStats;
  style: RidingStyle;
  metKinds: ChaserKind[];
  condition: Condition;
  /** set while a relax window blocks spawns */
  calm: number;
  /** the very first shift on this device: one new kind of chaser per delivery, heat held at 3 until the third */
  first: boolean;
  /** cash from late-shift groups, already inside earnings */
  specialPay: number;
  /** the one time per run the police let go has been used */
  rescued: boolean;
}

export interface RunSummary {
  mode: ModeId;
  cause: EndCause;
  by: ChaserKind | null;
  byName: string | null;
  zone: ZoneId;
  earnings: number;
  best: number;
  isBest: boolean;
  time: number;
  deliveries: number;
  results: OrderResult[];
  stats: RunStats;
  style: RidingStyle;
  metKinds: ChaserKind[];
  specialPay: number;
  ratingBefore: number;
  ratingAfter: number;
}

/** The one object every system receives. */
export interface GameCtx {
  map: WorldMap;
  bus: Bus;
  rng: Rng;
  /** simulation seconds since the run began; stops while paused */
  time: number;
  run: RunState;
  player: Scooter;
  chasers: Chaser[];
  vehicles: Vehicle[];
  settings: Settings;
  /** world-space ground items such as biscuits, oil and decoys */
  items: GroundItem[];
}

export interface GroundItem {
  id: number;
  kind: 'biscuits' | 'oil' | 'decoy' | 'bone';
  x: number; z: number; r: number;
  ttl: number;
  /** vertical offset for thrown items, purely visual */
  y: number;
}

export interface Settings {
  volume: number; // 0..1
  music: number;  // 0..1
  shake: boolean;
  slowmo: boolean;
  reducedMotion: boolean;
  quality: 'auto' | 'low' | 'medium' | 'high';
}

/** Lifecycle shared by simulation systems. step runs at a fixed 120 Hz. */
export interface System {
  reset(ctx: GameCtx): void;
  step(ctx: GameCtx, dt: number): void;
}

// ---------------------------------------------------------------- events

export interface GameEvents {
  runStart: { mode: ModeId };
  runEnd: RunSummary;
  phase: { phase: RunState['phase'] };
  /** strength is the closing speed in m/s */
  impact: { x: number; z: number; strength: number; with: Impact; nx: number; nz: number; heavy: boolean };
  scrape: { x: number; z: number; strength: number };
  playerHurt: { hp: number; by: ChaserKind | null; byName: string | null };
  bite: { x: number; z: number };
  nearMiss: { x: number; z: number; count: number };
  drift: { seconds: number }; // fires when a scoring drift ends
  /** a held drift released into a kick of speed; tier 1 or 2 */
  driftBoost: { tier: 1 | 2; x: number; z: number };
  land: { x: number; z: number; strength: number };
  /** a jump off a ramp that came down safely */
  bigAir: { seconds: number; x: number; z: number };
  /** fell short of the far bank and was fished out */
  splash: { x: number; z: number };
  propBreak: { x: number; z: number; vx: number; vz: number; kind: string };
  horn: { x: number; z: number; radius: number };
  redLight: { x: number; z: number };
  heat: { level: number; up: boolean };
  chaserSpawn: { chaser: Chaser; announced: string | null };
  chaserWake: { chaser: Chaser };
  chaserLost: { chaser: Chaser; zone: ZoneId };
  chaserWreck: { chaser: Chaser; by: 'player' | 'chaser' | 'traffic' | 'wall' | 'item'; x: number; z: number };
  vehicleHit: { vehicle: Vehicle; strength: number };
  bustTick: { fill: number };
  orderNew: { order: ActiveOrder };
  orderPickup: { order: ActiveOrder };
  orderNear: { order: ActiveOrder; distance: number }; // once, about 90 m before the drop
  orderDamage: { amount: number; condition: number };
  orderStolen: { chaser: Chaser };
  orderRecovered: Record<string, never>;
  orderDone: { result: OrderResult };
  upgradeOffer: { choices: UpgradeId[] };
  upgradePicked: { id: UpgradeId };
  upgradeUsed: { id: UpgradeId; x: number; z: number };
  multiplier: { value: number; delta: number; reason: string };
  /** a delivery banked a high multiplier: extra cash, a nitro refill or a repair */
  bank: { tier: 1 | 2 | 3; bonus: number };
  popup: { text: string; tone: 'good' | 'bad' | 'info'; x?: number; z?: number };
  /** a named late-shift group sets off after the rider, and how it ended */
  special: { kind: ChaserKind; name: string; call: string; seconds: number; reward: number };
  specialEnd: { kind: ChaserKind; name: string; wiped: boolean; pay: number };
  /** the rider crossed into another part of the city; first is true once per run and place */
  district: { name: string; zone: ZoneId; first: boolean };
  /** a first-run lesson was shown or learned */
  lesson: { id: string; done: boolean };
  /** loyalty stamps landing on the summary, and whether the run won something */
  tally: { stamps: number; prize: boolean };
  uiBlip: { kind: 'move' | 'ok' | 'back' };
  settings: Settings;
}
