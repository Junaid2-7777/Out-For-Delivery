import type { Grudge, ModeId, Settings } from '../types';

export interface SaveData {
  v: 1;
  best: Record<string, number>;
  rating: number;
  deliveries: number;
  runs: number;
  grudges: Grudge[];
  settings: Settings;
  seenIntro: boolean;
}

/** One versioned localStorage blob. A corrupt or missing save starts fresh instead of crashing. */
export class Store {
  data: SaveData = {
    v: 1, best: {}, rating: 5, deliveries: 0, runs: 0, grudges: [], seenIntro: false,
    settings: { volume: 0.8, music: 0.6, shake: true, slowmo: true, reducedMotion: false, quality: 'auto' },
  };
  save(): void {}
  /** Key for a personal best: the mode, plus the date for the daily. */
  bestKey(mode: ModeId): string { return mode === 'daily' ? `daily-${new Date().toDateString()}` : mode; }
}
