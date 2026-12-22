import type { Song } from './song';

/**
 * Night Bazaar: funk after the shutters come down. A muted trumpet, a slapped bass and a tabla, in A with a
 * raised sixth. The hook climbs in threes, then slides home through a note it should not. The chorus is the one place it smiles.
 */
const CLIMB = 'A4 . . C5 . . E5 . F#5 . . E5 . . . .';
const SLIDE = '. . G5 . E5 . ~Eb5 . D5 . C5 . A4 . . -';
const SMILE = 'E5 . . . G5 . . . B5 . . A5 . G5 . .';
const REST = '. . . . . . . . . . . . . . . .';
/** the slap: a long root, a pop, and a step into the next chord */
const SLY = 'R.....O.R..T..A.|R..O....R.O.F.A.', STRUT = 'R..R..O.R..O.FA.|R.O...R.R..T.OA.', CREEP = 'R.......F..R..A.';

export const NIGHT_BAZAAR: Song = {
  name: 'night-bazaar',
  scale: 'A B C D E F# G G#',
  bpm: { calm: 104, chase: 109, boil: 112, night: 104, title: 104, mellow: 96 },
  swing: { calm: 0.24, chase: 0.2, boil: 0.15 },
  chords: { Am: 'A2 A3 C4 E4 G4', D: 'D2 A3 C4 D4 F#4', Em: 'E2 B3 D4 E4 G4', E: 'E2 B3 D4 E4 G#4', G: 'G2 B3 D4 G4', C: 'C2 C4 E4 G4', Bm: 'B2 B3 D4 F#4' },
  sections: {
    /** bass and tabla, then somebody leans out of a doorway with a trumpet */
    intro: {
      harmony: 'Am D | Am D | Am D | Am D',
      lead: [`${REST} | . . . . . . . . . . . . C5 . D5 . | E5 . . . . . - . . . . . . . . . | ${SLIDE}`,
        `${REST} | . . . . . . . . . . . . E5 . G5 . | A5 . . . . . - . . . . . . . . . | ${SLIDE}`],
    },
    hook: {
      harmony: 'Am D | Am D | Am D | Em G | Am D | Am D | C G | Em Am',
      lead: [`${CLIMB} | ${SLIDE} | A4 . . C5 . . E5 . F#5 . . A5 . . . . | G5 . . E5 . . B4 . D5 . - . . . . . | ${CLIMB} | ${SLIDE} | C5 . . E5 . . G5 . B5 . . A5 . G5 . . | E5 . . D5 . . B4 . A4 . . . . . . -`,
        `${CLIMB} | . . G5 . E5 . C5 . A4 . . - . . . . | ${CLIMB} | . . G5 . E5 . B4 . D5 . - . . . . . | A4 . . C5 . . E5 . A5 . . F#5 . . . . | ${SLIDE} | G5 . . E5 . . C5 . D5 . . G5 . B5 . . | G5 . . E5 . . B4 . A4 . . . . . . -`],
      second: `${REST} | . . . . . . . . . . . . F#4 . A4 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . . G4 . B4 D5 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . . . D4 . F#4 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . E4 . G4 . A4 .`,
    },
    /** gossip at a stall: the same remark, a little higher each time */
    verse: {
      harmony: 'Am Am | D D | Am Am | D D | C C | G G | Bm Bm | Em E',
      lead: ['. . E5 E5 . D5 . E5 . . C5 . . - . . | . . F#5 F#5 . E5 . F#5 . . D5 . . - . . | . . G5 G5 . F#5 . G5 . . E5 . C5 . A4 . | F#5 . . . . . E5 . D5 . . - . . . . | ' +
        '. . G5 G5 . E5 . G5 . . C5 . . - . . | . . B5 B5 . A5 . B5 . . G5 . . - . . | F#5 . A5 . F#5 . D5 . B4 . . D5 . . . . | E5 . . . . . - . . . . . . . . .',
      'A4 . . . C5 . D5 . E5 . . - . . . . | F#5 . . E5 . . D5 . A4 . . - . . . . | A4 . . . C5 . D5 . E5 . . G5 . . . . | F#5 . . . D5 . . . - . . . . . . . | ' +
        'E5 . . . G5 . A5 . G5 . . - . . . . | B5 . . A5 . . G5 . D5 . . - . . . . | D5 . F#5 . A5 . F#5 . B5 . . . A5 . F#5 . | G5 . . F#5 . . E5 . - . . . . . . .'],
      second: `${REST} | . . . . . . . . . . . . . . A4 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . . . A4 . C5 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . D5 . | - . . . . . . . . . . . . . . . | . . . . . . . . E4 . G#4 . B4 . D5 .`,
    },
    chorus: {
      harmony: 'C G | D Am | C G | D Em | C G | D Am | Bm C | Em Am',
      lead: [`${SMILE} | A5 . . . . . F#5 . E5 . . . . . . . | E5 . . . G5 . . . B5 . . A5 . B5 . . | D6 . . . . . A5 . B5 . . . . . . . | ${SMILE} | A5 . . . . . F#5 . E5 . . . C5 . A4 . | B4 . . D5 . . F#5 . G5 . . E5 . . . . | G5 . . F#5 . . D5 . A4 . . . . . . .`,
        `G5 . . G5 . . A5 . B5 . . . G5 . . . | F#5 . . F#5 . . A5 . E5 . . . . . . . | G5 . . G5 . . A5 . B5 . . . D6 . . . | A5 . . . F#5 . . . G5 . . . . . . . | ${SMILE} | A5 . . . . . F#5 . E5 . . . C5 . A4 . | D5 . . F#5 . . B5 . G5 . . . E5 . . . | E5 . . G5 . . B5 . A5 . . . . . . .`],
      second: '. . . . . . . . . . . . . . . . | . . . . . . . . . . A4 . C5 . E5 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . E4 . G4 . B4 . | ' +
        '- . . . . . . . . . . . . . . . | . . . . . . . . . . A4 . . . . . | - . . . . . . . . . . . . . . . | . . . . . . . . . . E4 . G4 . A4 .',
    },
    /** the street empties for a moment and somebody means it */
    bridge: {
      harmony: 'C C | D D | Bm Bm | Em Em | C C | D D | E E | E E',
      lead: 'G5 . . . . . E5 . G5 . . . C6 . . . | A5 . . . . . . . F#5 . . . . . . . | F#5 . . . . . D5 . F#5 . . . B5 . . . | G5 . . . . . . . E5 . . . . . . . | ' +
        'E5 . . . . . D5 . E5 . . . G5 . . . | F#5 . . . A5 . . . D6 . . . C6 . . . | B5 . . . . . . . G#5 . . . . . . . | E5 . . . F#5 . . . G#5 . . . - . . .',
      second: `${REST} | . . . . D4 . F#4 . A4 . C5 . A4 . . . | - . . . . . . . . . . . . . . . | . . . . E4 . G4 . B4 . D5 . B4 . . . | - . . . . . . . . . . . . . . . | ${REST} | . . . . . . . . . . E4 . G#4 . B4 . | - . . . . . . . . . . . . . . .`,
      stops: { 7: 'x...x...x.......' },
    },
    /** one asks, one answers, and neither gives a price */
    haggle: {
      harmony: 'Am Am | Am Am | D D | D D | Am Am | Am Am | E E | E E',
      lead: [`A4 . A4 . . C5 . . E5 . . - . . . . | ${REST} | A4 . A4 . . D5 . . F#5 . . - . . . . | ${REST} | E5 . E5 . . G5 . . A5 . . - . . . . | ${REST} | G#5 . G#5 . . B5 . . E5 . . - . . . . | E5 . D5 . B4 . G#4 . E4 . . . - . . .`,
        `E5 . E5 . . G5 . . E5 . . - . . . . | ${REST} | F#5 . F#5 . . A5 . . D5 . . - . . . . | ${REST} | A5 . A5 . . C6 . . A5 . . - . . . . | ${REST} | B5 . B5 . . G#5 . . B5 . . - . . . . | E5 . D5 . B4 . G#4 . E4 . . . - . . .`],
      second: `${REST} | E4 . G4 . . A4 . . C5 . A4 . - . . . | ${REST} | F#4 . A4 . . C5 . . D5 . C5 . A4 . - . | ${REST} | A4 . C5 . . D5 . . E5 . D5 . C5 . - . | . . . . . . . . . . . . E4 . G#4 . | - . . . . . . . . . . . . . . .`,
      stops: { 7: 'x.......x.......' },
    },
    solo: {
      harmony: 'Am D | Am D | C G | D Em | Am D | Am D | C Bm | E Am',
      lead: ['E5 . G5 A5 . . G5 . F#5 . E5 F#5 . . D5 . | C5 . . E5 . . A4 . - . . . A5 . G5 . | G5 . E5 . C5 . E5 . D5 . G5 . B5 . . . | A5 . . F#5 . . D5 . E5 . . - . . . . | ' +
        'A5 . A5 C6 . . A5 . F#5 . A5 F#5 . . D5 . | E5 . . ~Eb5 . D5 . C5 A4 . . - . . . . | C5 . E5 . G5 . C6 . B5 . . F#5 . . D5 . | E5 . G#5 . B5 . D6 . C6 . . . A5 . . .',
      'A5 . . G5 A5 . E5 . F#5 . . . D5 . . . | E5 . C5 . A4 . C5 . D5 . . - . . . . | E5 . G5 . . A5 G5 . B5 . . G5 . . D5 . | F#5 . . A5 . . F#5 . G5 . . - . . . . | ' +
        'C6 . . A5 C6 . A5 . F#5 . . . A5 . . . | G5 . E5 . . ~Eb5 D5 . C5 . A4 . - . . . | G5 . . E5 G5 . C6 . D6 . . B5 . . F#5 . | G#5 . . B5 . . E5 . A5 . . . . . . .'],
      second: `${REST} | . . . . . . . . . . . . F#4 . A4 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . . E4 . G4 B4 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . . . D4 . F#4 . | - . . . . . . . . . . . . . . . | ${REST}`,
    },
    /** the whole street on one riff */
    riff: {
      harmony: 'Am Am | Am Am | D D | Am Am | C C | G G | D D | E E',
      lead: 'A5 . A5 . . . G5 . A5 . . - . . . . | . . . . E5 . G5 . A5 . G5 . E5 . - . | A5 . A5 . . . F#5 . A5 . . - . . . . | . . . . C6 . A5 . G5 . E5 . C5 . - . | ' +
        'G5 . G5 . . . E5 . G5 . . - . . . . | . . . . B5 . A5 . G5 . D5 . B4 . - . | F#5 . F#5 . . . A5 . D6 . . - . . . . | E5 . . E5 . . E5 . G#5 . . B5 . . D6 -',
      second: '. . . . . . . . . . . . C5 . D5 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . . . D5 . C5 . | - . . . . . . . . . . . . . . . | ' +
        '. . . . . . . . . . . . G4 . C5 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . . . A4 . F#4 . | - . . . . . . . . . . . . . . .',
      stops: { 7: 'x..x..x.x..x..x.' },
    },
    /** one lamp left on */
    air: {
      harmony: 'Am Am | Am Am | D D | D D | C C | G G | E E | E E',
      lead: `E5 . . . . . . . . . . . G5 . . . | E5 . . . . . C5 . A4 . . . . . . . | F#5 . . . . . . . . . . . A5 . . . | F#5 . . . . . D5 . . . . . . . . . | G5 . . . . . . . . . E5 . C5 . . . | D5 . . . . . . . . . B4 . G4 . . . | G#4 . . . B4 . . . E5 . . . . . . . | - . . . . . . . . . . . . . . .`,
      second: `${REST} | . . . . . . . . . . . . E4 . G4 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . A4 . F#4 . D4 . | - . . . . . . . . . . . . . . . | ${REST} | ${REST} | . . E4 . G#4 . B4 . D5 . . . - . . .`,
    },
    outro: {
      harmony: 'Am D | Am D | C G | Am Am',
      lead: `${CLIMB} | ${SLIDE} | C5 . . E5 . . G5 . B5 . . A5 . G5 . . | A5 . . . . . - . . . . . . . . .`,
      second: `${REST} | ${REST} | ${REST} | . . . . . . . . E4 . . G4 . . A4 .`,
      stops: { 3: 'x...............' },
    },
  },
  licks: ['. . . . . . . . . . E4 G4 A4 . C5 .', '. . . . . . . . . . D5 C5 A4 . F#4 .', '. . . . . . . . . . . C5 . A4 G4 .', '. . . . . . . . . . B4 . G#4 . E4 .', '. . . . . . . . . . G4 . B4 . D5 .'],
  drums: {
    /** a small kit that lets the tabla talk */
    bazaar: { kick: 'x.........7.....|x..6......7.....', snap: '....x.......x...', ge: '......7.......6.|......7...5.....', na: '..5....6..5....5|..5....6..5..6..', te: '.....3...3...4..', hat: '2.1.3.1.2.1.3.1.' },
    /** the same street, awake */
    chowk: { fill: 'kit', kick: 'x..7......x..6..|x..7..6...x.....', snare: '....x..2.2..x...|....x..2.2..x..3', hat: '3.2.4.2.3.2.4.2.', open: '..............4.', ge: '......8.......6.', na: '..6....6..6....6|..6....6..6..6.6', cow: '................|......5...5.....' },
    /** everybody is out of bed */
    crush: { dhol: 'x..6..8...x..6..|x..6..8.x...6.6.', kick: 'x...x...x...x...', snare: '....x..3.3..x...|....x..3.3..x..4', clap: '....9.......9...', hat: '4.2.4.2.4.2.4.2.', na: '..6....7..6....7', pot1: '5.....6....5..6.' },
  },
  bands: {
    door: { drums: 'tabla', bass: [SLY, 'slap'], lead: 'mute', second: 'santoor', mix: { bass: 1.2 } },
    sly: { drums: 'bazaar', bass: [SLY, 'slap'], chords: ['skank', 'piano'], lead: 'mute', second: 'santoor' },
    stall: { drums: 'tabla', bass: ['two', 'upright'], chords: ['charleston', 'guitar'], lead: 'sitar', second: 'mute', mix: { chords: 0.9, lead: 1.2, bass: 1.15 } },
    lamps: { drums: 'bazaar', bass: [SLY, 'slap'], chords: ['long', 'organ'], lead: 'mute', double: ['softpluck', 0], second: 'bansuri', mix: { lead: 0.8, chords: 0.7 } },
    talk: { drums: 'cabaret', bass: ['walk', 'upright'], chords: ['charleston', 'piano'], lead: 'mute', second: 'sitar', mix: { lead: 1.1, second: 1.25, bass: 1.1 } },
    moon: { drums: 'dub', bass: [CREEP, 'upright'], chords: ['long', 'strings'], lead: 'whistle', second: 'santoor' },
    lone: { drums: 'air', chords: ['long', 'piano'], lead: 'bansuri', second: 'santoor', mix: { chords: 1.2 } },
    box: { drums: 'garba', bass: [SLY, 'slap'], chords: ['skank', 'guitar'], lead: 'santoor', echo: true, second: 'mute' },
    prowl: { drums: 'chowk', bass: [STRUT, 'slap'], chords: ['skank', 'piano'], lead: 'mute', under: 'mute', second: 'santoor' },
    wah: { drums: 'chowk', bass: [STRUT, 'slap'], chords: ['pump', 'guitar'], lead: 'mute', double: ['horn', -12], second: 'sitar', mix: { chords: 0.75, lead: 0.92, drums: 0.95 } },
    crowd: { drums: 'chaal', bass: [STRUT, 'slap'], chords: ['offbeat', 'organ'], lead: 'horn', under: 'mute', second: 'santoor', mix: { lead: 1.1 } },
    dice: { drums: 'cabaret', bass: ['walk', 'slap'], chords: ['charleston', 'organ'], lead: 'sitar', second: 'mute', echo: true, mix: { lead: 1.2, bass: 1.1 } },
    wire: { drums: 'chowk', bass: ['funk', 'slap'], chords: ['long', 'strings'], lead: 'twang', second: 'bansuri' },
    palms: { drums: 'hands', bass: [CREEP, 'slap'], chords: ['long', 'piano'], lead: 'santoor', second: 'bansuri', mix: { bass: 1.1 } },
    blaze: { drums: 'crush', bass: [STRUT, 'slap'], chords: ['offbeat', 'horns'], lead: 'mute', double: ['horn', -12], under: 'horn', second: 'sitar', arp: ['0121', 'chip'], mix: { drums: 0.85, lead: 0.9, chords: 0.85, under: 0.85 } },
    stampede: { drums: 'crush', bass: ['gallop', 'slap'], chords: ['skank', 'stab'], lead: 'horn', double: ['mute', 0], second: 'santoor', mix: { drums: 0.88 } },
    rooftop: { drums: 'rush', bass: ['funk', 'slap'], chords: ['long', 'strings'], lead: 'twang', double: ['horn', -12], second: 'santoor', arp: ['0121', 'chip'], mix: { drums: 0.95, lead: 1.1 } },
    sparks: { drums: 'funk', bass: [STRUT, 'slap'], chords: ['pump', 'guitar'], lead: 'sitar', double: ['mute', 0], second: 'horn', mix: { lead: 1.15 } },
  },
  play: {
    calm: 'intro:door hook:sly verse:stall chorus:lamps haggle:talk bridge:moon hook:box air:lone verse:sly chorus:talk',
    chase: 'hook:prowl verse:dice riff:crowd chorus:wah haggle:wire solo:prowl bridge:wire hook:wah air:palms riff:prowl chorus:crowd',
    boil: 'riff:blaze chorus:stampede solo:sparks hook:blaze haggle:stampede bridge:rooftop verse:sparks chorus:blaze+2 hook:stampede',
    night: 'hook:lamps verse:stall bridge:moon chorus:sly air:lone haggle:talk hook:sly chorus:talk',
    title: 'hook:lamps verse:stall bridge:moon chorus:lamps air:lone verse:moon chorus:sly',
    mellow: 'hook:moon verse:palms air:lone chorus:lamps bridge:moon verse:stall',
    out: 'outro:sly',
  },
};
