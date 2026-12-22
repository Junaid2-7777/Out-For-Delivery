import type { Song } from './song';
import { FIRST_LIGHT } from './first-light';
import { NIGHT_BAZAAR } from './night-bazaar';
import { SILVER_JUBILEE } from './silver-jubilee';
import { THEME } from './theme';
import { TIN_ROOF } from './tin-roof';
import { DRUM_LANE } from './drum-lane';
import { WEDDING_WAVE } from './wedding-wave';

/** Every song a ride can play. Add yours here: song.ts says how to write one. The theme stays first, for the title. */
export const PLAYLIST: readonly Song[] = [
  THEME,
  FIRST_LIGHT,
  WEDDING_WAVE,
  TIN_ROOF,
  DRUM_LANE,
  NIGHT_BAZAAR,
  SILVER_JUBILEE,
];
