import type { Song } from './song';

/**
 * Six drummers, one narrow lane. B minor, fast, every beat cut in three: the odd steps come a third late, so a
 * pick-up skips into its beat. A dholak leads and does not stop; brass shouts in threes; a tiny keyboard always
 * answers with the same five blips.
 */
const SKIP = 'F#5 . . G5 F#5 . D5 . B4 . . B4 D5 . . .', LAND = 'E5 . . F#5 E5 . C#5 . B4 . . . . . . .';
/** the five blips, at the end of a bar */
const BLIP = '. . . . . . . . . . F#5 F#5 . D5 F#5 .';
const REST = '. . . . . . . . . . . . . . . .';

export const DRUM_LANE: Song = {
  name: 'drum-lane',
  scale: 'B C# D E F# G A',
  bpm: { calm: 128, chase: 132, boil: 136, night: 128, title: 128, mellow: 128 },
  swing: 0.33,
  chords: { Bm: 'B2 B3 D4 F#4', G: 'G2 B3 D4 G4', A: 'A2 C#4 E4 A4', Em: 'E2 B3 E4 G4', D: 'D2 A3 D4 F#4', 'F#m': 'F#2 A3 C#4 F#4' },
  drone: 'D4 B3 B3 B2',
  sections: {
    /** the drums walk in, then the keyboard */
    intro: {
      harmony: 'Bm Bm | Bm Bm | Bm Bm | A A',
      lead: `${REST} | ${BLIP} | ${REST} | A4 . . . C#5 . . . E5 . . . - . . .`,
      second: `${REST} | ${REST} | F#4 . . . . . . . B4 . . . A4 . . . | ${REST}`,
    },
    hook: {
      harmony: 'Bm Bm | A Bm | Bm Bm | G A | Bm Bm | A Bm | G Em | A Bm',
      lead: [`${SKIP} | ${LAND} | ${SKIP} | D5 . . B4 D5 . G5 . E5 . . C#5 E5 . A5 . | ${SKIP} | ${LAND} | G5 . . A5 B5 . G5 . E5 . . G5 B5 . . . | A5 . . G5 E5 . C#5 . B4 . . . . . . .`,
        `${SKIP} | ${LAND} | F#5 . . G5 F#5 . D5 . F#5 . . A5 B5 . . . | B5 . . A5 G5 . D5 . E5 . . C#5 A4 . . . | ${SKIP} | ${LAND} | B5 . . A5 G5 . D5 . E5 . . F#5 G5 . . . | E5 . . C#5 A4 . C#5 . B4 . . B4 . . . .`],
      second: `${REST} | ${BLIP} | ${REST} | ${REST} | ${REST} | ${BLIP} | ${REST} | ${BLIP}`,
    },
    /** gossip on one note, then a staircase down */
    verse: {
      harmony: 'Bm Bm | Bm Bm | Em Em | Bm Bm | G G | D D | Em Em | F#m A',
      lead: ['B4 . B4 . . B4 . D5 . . B4 . . . . . | . . . . B4 . D5 E5 F#5 . D5 . B4 . . . | E5 . E5 . . E5 . G5 . . E5 . . . . . | . . . . F#5 . E5 D5 F#5 . D5 . B4 . . . | G5 . . . D5 . . G5 B5 . . A5 G5 . . . | F#5 . . . D5 . . F#5 A5 . . G5 F#5 . . . | E5 . . . B4 . . E5 G5 . . F#5 E5 . . . | C#5 . . . F#5 . . . E5 . . C#5 A4 . . .',
        'F#5 . F#5 . . F#5 . D5 . . B4 . . . . . | . . . . D5 . E5 F#5 B5 . F#5 . D5 . . . | G5 . G5 . . G5 . E5 . . B4 . . . . . | . . . . B4 . D5 E5 F#5 . E5 . D5 . . . | B5 . . . G5 . . D5 G5 . . A5 B5 . . . | A5 . . . F#5 . . D5 F#5 . . G5 A5 . . . | G5 . . . E5 . . B4 E5 . . F#5 G5 . . . | F#5 . . . C#5 . . . A5 . . G5 E5 . . .'],
      second: `. . . . . . . . . . . . F#4 F#4 . D4 | ${REST} | . . . . . . . . . . . . G4 G4 . E4 | ${REST} | ${REST} | ${REST} | ${REST} | ${REST}`,
    },
    /** the line the whole lane shouts */
    chorus: {
      harmony: 'Bm Bm | G G | D D | A A | Bm Bm | G G | Em A | Bm Bm',
      lead: ['B5 . . . . . . A5 F#5 . . . D5 . . . | G5 . . F#5 G5 . . . D5 . . . . . . . | A5 . . . . . . G5 F#5 . . . D5 . . . | E5 . . D5 E5 . . . C#5 . . . . . . . | B5 . . . . . . A5 B5 . . . D6 . . . | B5 . . A5 B5 . . . G5 . . . . . . . | G5 . . F#5 E5 . G5 . A5 . . G5 E5 . C#5 . | D5 . . C#5 D5 . . . B4 . . . . . . .',
        'B5 . . . . . . A5 F#5 . . . D5 . . . | G5 . . A5 B5 . . . G5 . . . . . . . | F#5 . . . . . . G5 A5 . . . F#5 . . . | E5 . . F#5 E5 . . . A4 . . . . . . . | D6 . . . . . . C#6 B5 . . . F#5 . . . | G5 . . F#5 G5 . . . B5 . . . . . . . | B5 . . A5 G5 . E5 . C#5 . . E5 A5 . G5 . | F#5 . . E5 D5 . . . B4 . . . . . . .'],
      second: `${REST} | . . . . . . . . . . D5 D5 . B4 D5 . | ${REST} | . . . . . . . . . . E5 E5 . C#5 E5 . | ${REST} | . . . . . . . . . . D5 D5 . B4 D5 . | ${REST} | ${BLIP}`,
    },
    /** brass in threes, and the keyboard talks back */
    shout: {
      harmony: 'Bm Bm | Bm Bm | G G | G G | Em Em | Em Em | A A | A A',
      lead: `F#5 . . F#5 . . F#5 . B5 . . - . . . . | ${REST} | G5 . . G5 . . G5 . B5 . . - . . . . | ${REST} | E5 . . E5 . . E5 . B5 . . - . . . . | ${REST} | E5 . . E5 . . E5 . A5 . . - . . . . | A4 . . C#5 . . E5 . A5 . . C#6 - . . .`,
      second: `${REST} | F#5 F#5 . D5 F#5 . B4 . D5 D5 . B4 D5 . . . | ${REST} | G5 G5 . D5 G5 . B4 . D5 D5 . B4 D5 . . . | ${REST} | G5 G5 . E5 G5 . B4 . E5 E5 . B4 E5 . . . | . . . . . . . . . . . . E5 E5 . C#5 | ${REST}`,
      stops: { 0: 'x..x..x.x.......', 4: 'x..x..x.x.......', 7: 'x..x..x.x..x....' },
    },
    /** round the corner the lane opens on the sea: half the drums, long notes */
    bridge: {
      harmony: 'Em Em | Bm Bm | G G | D D | Em Em | G G | F#m F#m | A A',
      lead: 'E5 . . . . . . . G5 . . . B5 . . . | F#5 . . . . . . . . . . . D5 . . . | D5 . . . . . . . G5 . . . A5 . . . | F#5 . . . . . . . . . . . A5 . . . | B5 . . . . . A5 . G5 . . . E5 . . . | D6 . . . . . B5 . G5 . . . B5 . . . | A5 . . . . . F#5 . C#5 . . . F#5 . . . | E5 . . . . . . . . . . . - . . .',
      second: `${REST} | . . . . . . . . B4 . A4 . F#4 . . . | ${REST} | . . . . . . . . A4 . B4 . D5 . . . | ${REST} | ${REST} | ${REST} | . . . . A4 . C#5 . E5 . C#5 . A4 . . .`,
    },
    /** down the stairs three at a time */
    stairs: {
      harmony: 'Bm Bm | A A | G G | F#m F#m | Bm Bm | D D | Em A | Bm Bm',
      lead: 'B4 . D5 E5 F#5 . F#5 G5 F#5 . E5 D5 B4 . . . | A4 . C#5 D5 E5 . E5 F#5 E5 . D5 C#5 A4 . . . | B4 . D5 E5 G5 . G5 A5 G5 . F#5 . D5 . . . | C#5 . E5 F#5 A5 . A5 B5 A5 . F#5 . C#5 . . . | B5 . A5 F#5 D5 . F#5 . B5 . . B5 A5 . F#5 . | A5 . F#5 D5 A4 . D5 . F#5 . . A5 F#5 . D5 . | E5 . G5 . B5 . G5 . A5 . G5 . E5 . C#5 . | B4 . . B4 . . D5 . B4 . . . . . . .',
      second: `${REST} | ${REST} | ${REST} | ${REST} | ${REST} | ${REST} | ${REST} | ${BLIP}`,
    },
    /** almost nothing: hands, the five blips, and somebody far off */
    corner: {
      harmony: 'Bm Bm | Bm Bm | G G | G G | Em Em | Em Em | A A | A A',
      lead: `F#5 F#5 . D5 F#5 . - . . . . . . . . . | ${REST} | G5 G5 . D5 G5 . - . . . . . . . . . | ${REST} | E5 E5 . B4 E5 . - . . . . . . . . . | . . . . . . . . E5 . . F#5 G5 . . . | A5 . . . . . . . E5 . . . . . . . | C#5 . . . E5 . . . A5 . . . . . - .`,
      second: `${REST} | . . . . F#4 . . . B4 . A4 . F#4 . . . | ${REST} | . . . . G4 . . . B4 . A4 . G4 . . . | ${REST} | ${REST} | ${REST} | ${REST}`,
    },
    /** the hook, and the whole street stops on it */
    home: {
      harmony: 'Bm Bm | A Bm | G A | Bm Bm',
      lead: `${SKIP} | ${LAND} | B5 . . A5 G5 . B5 . A5 . . G5 E5 . C#5 . | B4 . . B4 . . D5 . B4 . . . B5 . . .`,
      second: `${REST} | ${BLIP} | ${REST} | ${REST}`,
      stops: { 3: 'x..x..x.x...x...' },
    },
    outro: {
      harmony: 'Bm Bm | A Bm | G A | Bm Bm',
      lead: `${SKIP} | ${LAND} | G5 . . F#5 G5 . B5 . A5 . . G5 E5 . . . | B4 . . . . . . . . . . . . . . .`,
      second: `${REST} | ${BLIP} | ${REST} | . . . . F#5 F#5 . D5 F#5 . . . B4 . . .`,
      stops: { 3: 'x...............' },
    },
  },
  licks: ['. . . . . . . . . . F#4 F#4 . D4 F#4 .', '. . . . . . . . . . E5 . C#5 . A4 .', '. . . . . . . . . . B4 . D5 . B4 .', '. . . . . . . . . . D5 D5 . B4 D5 .', '. . . . . . . . . . G4 . B4 . E5 .'],
  drums: {
    /** the lane's own walk, light: bass skin on one, then twice before the turn, with skips between */
    amble: { dha: 'x.........7.8...|x.........7.8..5', tin: '..5.6.46.44...63|..5.6.46.44..56.', ring: '....7...........', shaker: '4.234.234.234.23', clap: '....4.......4...' },
    /** the same walk with sticks and a kit behind it */
    lane: { dhol: 'x..5......8.x...|x..5......8.x..6', tin: '..7374.574.4..74|..7374.574.4..7.', ring: '....9.......8...', kick: 'x.....7...x.....', clap: '....8.......8...', hat: '3.243.243.243.24' },
    /** a circle dance: sticks on every beat and its pick-up */
    skip: { dha: 'x..6..7.x..6....|x..6..7.x..6..75', sticks: 'x..5x..5x..5x..5', tin: '..6...6...6..5.6', bells: '..4...4...4...4.', clap: '............7...' },
    /** everybody */
    dash: { dhol: 'x..7..8.x..7x..6|x..7..8.x.8.x.86', kick: 'x...x...x...x...', snare: '...4x..3...4x..3|...4x..3..44x.44', tin: '..6.65.6..6.65.6', clap: '....x.......x...', hat: '4.344.344.344.34', open: '..4...4...4...4.' },
    /** four on the floor for the keyboard's turn */
    glow: { fill: 'kit', kick: 'x...x...x...x...', clap: '....x.......x...', open: '..6...6...6...6.', hat: '3..23..23..23..2', dha: '.......5..6....5|.......5..6..7..', cow: '..........4....3' },
    /** half the speed, all the weight */
    sea: { dhol: 'x.........6.....|x.........6..5..', ring: '........8.......', clap: '........x.......', tin: '...4..4....4..4.', shaker: '3.123.123.123.12' },
  },
  bands: {
    walk: { drums: 'amble', bass: ['two', 'upright'], chords: ['skank', 'guitar'], lead: 'banjo', second: 'chip', mix: { second: 1.3 } },
    ring: { drums: 'skip', bass: ['oompah', 'upright'], chords: ['offbeat', 'harmonium'], lead: 'reed', second: 'santoor' },
    lean: { drums: 'amble', bass: ['film', 'growl'], chords: ['charleston', 'horns'], lead: 'pluck', second: 'chip', mix: { second: 1.3 } },
    flute: { drums: 'sea', bass: ['half', 'growl'], chords: ['long', 'piano'], lead: 'bansuri', second: 'santoor' },
    corner: { drums: 'hands', lead: 'synth', second: 'bansuri', drone: true, mix: { drums: 1.2, second: 1.2, drone: 1.3 } },
    tight: { drums: 'lane', bass: ['two', 'growl'], chords: ['charleston', 'guitar'], lead: 'mute', second: 'synth' },
    street: { drums: 'lane', bass: ['film', 'growl'], chords: ['x..x..x.........|..........x...x.', 'horns'], lead: 'pluck', under: 'pluck', second: 'synth' },
    brass: { drums: 'dash', bass: ['film', 'tuba'], chords: ['offbeat', 'stab'], lead: 'horn', under: 'horn', second: 'synth', mix: { drums: 0.92, lead: 0.92 } },
    keys: { drums: 'glow', bass: ['disco', 'synth'], chords: ['stabs', 'horns'], lead: 'synth', second: 'santoor', arp: ['0.2.1.2.', 'chip'] },
    sticks: { drums: 'skip', bass: ['film', 'growl'], chords: ['offbeat', 'guitar'], lead: 'santoor', double: ['pluck', 0], second: 'synth' },
    wide: { drums: 'sea', bass: ['pulse', 'growl'], chords: ['long', 'strings'], lead: 'strings', under: 'horn', second: 'pluck' },
    fire: { drums: 'dash', bass: ['gallop', 'growl'], chords: ['x..x..x.........|..........x...x.', 'horns'], lead: 'horn', double: ['pluck', 0], under: 'horn', second: 'synth', arp: ['0121', 'chip'], mix: { drums: 0.92, lead: 0.88, chords: 0.8 } },
    sparks: { drums: 'dash', bass: ['disco', 'slap'], chords: ['pump', 'stab'], lead: 'synth', double: ['horn', -12], second: 'santoor', arp: ['0121', 'chip'], mix: { drums: 0.92 } },
    reeds: { drums: 'dash', bass: ['gallop', 'synth'], chords: ['stabs', 'horns'], lead: 'reed', double: ['horn', -12], second: 'synth', mix: { drums: 0.92, chords: 0.8 } },
    tide: { drums: 'glow', bass: ['gallop', 'growl'], chords: ['long', 'strings'], lead: 'twang', double: ['horn', -12], second: 'synth', arp: ['0121', 'chip'], mix: { lead: 0.9, chords: 0.9 } },
    lamp: { drums: 'sea', bass: ['half', 'growl'], chords: ['skank', 'organ'], lead: 'mute', second: 'chip', drone: true, mix: { lead: 0.75, second: 1.2, chords: 0.8, drums: 0.9 } },
    far: { drums: 'hands', bass: ['two', 'upright'], chords: ['long', 'harmonium'], lead: 'softpluck', second: 'bansuri', drone: true, mix: { chords: 0.85 } },
    slow: { drums: 'soft', bass: ['half', 'upright'], chords: ['long', 'piano'], lead: 'softpluck', second: 'santoor', drone: true },
  },
  play: {
    calm: 'intro:walk hook:walk verse:ring chorus:lean bridge:flute hook:ring corner:corner verse:walk stairs:lean chorus:ring',
    chase: 'hook:street shout:brass verse:tight chorus:keys corner:corner stairs:sticks home:street bridge:wide chorus:brass hook:keys verse:sticks',
    boil: 'chorus:fire shout:brass hook:sparks stairs:reeds bridge:tide home:fire verse:sparks chorus:reeds+2 shout:fire hook:tide',
    night: 'hook:lamp verse:far chorus:lamp bridge:flute corner:corner hook:far chorus:flute',
    title: 'chorus:lean hook:lamp verse:ring bridge:flute hook:walk corner:far',
    mellow: 'hook:slow chorus:far bridge:slow verse:far corner:slow',
    out: 'outro:lean',
  },
};
