import type { Beat, BeatName, BassSound, ChordSound, VoiceName } from '../kit';

/**
 * HOW TO WRITE A SONG
 *
 * 1. Copy the shape of theme.ts into a new file here, say `night-mail.ts`, that exports one `Song`.
 * 2. Register it with one line in index.ts: add it to the PLAYLIST array. Nothing else changes.
 * 3. `npx vitest run --dir src/audio` checks the notes, the lengths and that nothing repeats too soon.
 *    Its messages name the song, the section, the part and the bar.
 *
 * TIME. Every bar is sixteen steps. A line is a string: one token per step, bars split by `|`.
 *   `D5`  start this note (C4 is middle C; use F# or Gb, whichever reads better)
 *   `.`   the note goes on (or the rest does)
 *   `-`   silence from here: cuts a long note short
 *   `~E5` a passing note from outside the scale: keep it short and off the strong steps
 *   A note lasts until the next token that is not `.`, so leave dots after a note you want to sing. It sings on
 *   over a bar line only if the next bar's chord has that note too.
 *
 * SCALE AND CHORDS. List the notes of the scale by name, tonic first. Name your chords and give each one
 * its bass root (octave 2, from C2 to B2 or so) and then three notes for the band, between about A3 and C5.
 * `harmony` is two chords a bar, bars split by `|`. A section should be 4, 8, 12 or 16 bars.
 * The game's bells and delivery chimes are in D, so D, G, A or B minor as a key keeps them friends.
 *
 * SECTIONS. `lead` is the tune. Give two or three versions of it as an array and the band never plays the
 * same one twice running; it also adds small turns and echoes of its own, always from your scale.
 * `second` answers it: write it where the lead rests. `stops` makes the whole band hit together and leave
 * holes: { 7: 'x..x..x.x.......' } is the eighth bar (bars count from 0).
 *
 * BANDS. A band says who plays. Name a few (light, full, brass, thin) and use them on any section:
 *   drums   a pattern name from BEATS in kit.ts, or one of your own in `drums` below
 *   bass    [line, sound]. The line is a name from LINES in score.ts, or your own steps:
 *           R root, O octave, F fifth, T third, A leans into the next chord, `.` rest; bars split by `|`
 *   chords  [rhythm, sound]. The rhythm is a name from COMPS in score.ts, or your own steps:
 *           `x` short, `o` short and soft, `L` held until the next one
 *   lead, second   any VOICES name in kit.ts
 *   double  a second instrument on the tune, with semitones: ['horn', -12]
 *   under   an instrument that follows the tune on the chord note below it
 *   arp     [order, voice]: digits are chord notes, one a step: ['0121', 'chip'] or ['0.1.2.1.', 'santoor']
 *   echo    the lead repeats itself quietly three steps later
 *   mix     louder or quieter: { bass: 1.1, lead: 0.8 }. Leave it out until you have listened.
 *
 * PLAY. For each level, the order of the song as `section:band`, with `+2` to lift it two semitones.
 *   calm, chase and boil are needed: each at least 90 seconds, never the same `section:band` twice.
 *   A boil starts at once with the biggest thing you have. A calm may start with a short intro.
 *   night, title and mellow (the summary) are optional: night falls back to calm, and mellow to title, then calm.
 *   `out` is one entry, 4 bars or so, that ends the song before the next one comes in.
 *
 * WRITING GOOD PARTS
 *   - One idea a song, two bars long, that you could sing after one hearing. State it, answer it, lift it.
 *   - Rests are part of a tune. Never fill sixteen steps twice in a row, and leave the last beats for the second voice.
 *   - Put chord notes on steps 0 and 8. The ear forgives anything in between.
 *   - Lead between about A4 and D6, second between F4 and D5. A bass line plays itself; pick one that fits the drums.
 *   - Contrast is what stops a loop: change the drums and the lead between neighbours, and give every song
 *     one section with almost nothing in it.
 *   - Contrast also means other instruments: VOICES, CHORDS, BASSES and BEATS in kit.ts list everything, already
 *     balanced against each other. New sounds are welcome there too, if several songs could use them.
 *   - Render it and read the numbers: the peak must stay under -1.2 dBFS, a calm should come out near -19 LUFS, a
 *     chase near -18 and a boil near -17, with no section more than 3 away from its neighbours. Use `mix` to fix it.
 *   - The tests also refuse a second voice held a semitone against the tune, and more than about one in seven
 *     strong steps (0 and 8) that is not a chord note.
 */
export interface Song {
  /** lower case, unique */
  name: string;
  /** note names, tonic first: 'D Eb F# G A Bb C#' */
  scale: string;
  /** beats a minute; a level left out borrows calm's */
  bpm: Partial<Record<Level, number>> & { calm: number };
  /** how late every second step comes: 0 straight, 0.2 lazy, 0.33 a shuffle */
  swing: number | (Partial<Record<Level, number>> & { calm: number });
  /** 'A': 'A2 C#4 G4 A4' is the bass root, then the band's notes */
  chords: Record<string, string>;
  /** four low plucks a bar under any band with `drone`: the open strings. It rests where a chord sits a semitone off the tonic. */
  drone?: string;
  sections: Record<string, Section>;
  bands: Record<string, Band>;
  play: Partial<Record<Level, string>> & { out?: string };
  /** drum patterns of this song's own */
  drums?: Record<string, Beat>;
  /** one-bar answers for the second voice when a bar has a hole in it: silent up to step 8, and starting on a chord note */
  licks?: string[];
}
export type Level = 'calm' | 'chase' | 'boil' | 'night' | 'title' | 'mellow';

export interface Section {
  harmony: string;
  lead?: string | string[];
  second?: string | string[];
  stops?: Record<number, string>;
}

export interface Band {
  drums?: BeatName | (string & {});
  bass?: [line: string, sound: BassSound];
  chords?: [rhythm: string, sound: ChordSound];
  lead?: VoiceName; double?: [VoiceName, number]; under?: VoiceName; echo?: boolean;
  second?: VoiceName;
  arp?: [order: string, voice: VoiceName];
  drone?: boolean;
  mix?: Partial<Record<Layer, number>>;
}
export type Layer = 'drums' | 'bass' | 'perc' | 'chords' | 'lead' | 'second' | 'under' | 'arp' | 'drone' | 'colour';
