import type { Song } from './song';

/**
 * First Light: the coast road before the shops open. G major, a bamboo flute and plucked strings over brushes.
 * The hook is a wave that reaches a little higher each time it comes in: D E up to A, up to B, up to a high D.
 * The heat never rushes it; the brushes go to double time underneath and the same easy tune rides on top.
 */
const WAVE = 'D5 . E5 . A5 . . . G5 . . . . . . .', HIGHER = 'D5 . E5 . B5 . . . A5 . F#5 . . . . .', TOP = 'D5 . E5 . D6 . . . B5 . . A5 G5 . . .', SAND = 'C6 . . A5 E5 . . . F#5 . . E5 D5 . . .', REST = '. . . . . . . . . . . . . . . .';

export const FIRST_LIGHT: Song = {
  name: 'first-light',
  scale: 'G A B C D E F#',
  bpm: { calm: 98, chase: 104, boil: 108, night: 96, title: 98, mellow: 92 },
  swing: { calm: 0.22, chase: 0.16, boil: 0.08, night: 0.24, title: 0.22, mellow: 0.22 },
  chords: { G: 'G2 D4 G4 B4', C: 'C2 E4 G4 C5', D: 'D2 D4 F#4 A4', Em: 'E2 E4 G4 B4', Am: 'A2 C4 E4 A4', Bm: 'B2 D4 F#4 B4' },
  drone: 'G3 D4 G4 D4',
  sections: {
    intro: {
      harmony: 'G C | G D | Em C | Am D',
      lead: 'D5 . . B4 . . . . E5 . . . . . . . | D5 . . G5 . . . . F#5 . . . . . . . | G5 . . E5 . . . . G5 . . . . . . . | A5 . . . . . G5 . F#5 . . . . . . .',
      second: `${REST} | ${REST} | ${REST} | . . . . . . . . . . A4 . . . D5 .`,
    },
    hook: {
      harmony: 'G C | Bm D | G C | Em D | G C | Bm Em | Am D | G G',
      lead: [`${WAVE} | ${HIGHER} | ${WAVE} | E5 . G5 . B5 . . G5 A5 . . . . . . . | ${WAVE} | ${TOP} | ${SAND} | G5 . . . . . . . . . . . . . . .`,
        `${WAVE} | ${HIGHER} | D5 . E5 . G5 . A5 . G5 . . . E5 . . . | E5 . G5 . B5 . . . A5 . . B5 A5 . . . | ${WAVE} | ${TOP} | C6 . . B5 A5 . . . F#5 . . A5 D5 . . . | G5 . . . D5 . . . G5 . . . . . . .`],
      second: [`${REST} | . . . . . . . . . . . . F#4 . A4 . | ${REST} | . . . . . . . . . . F#4 . A4 . D5 . | . . . . . . . . . . . . E4 . G4 . | ${REST} | ${REST} | . . . . . . . . B4 . D5 . B4 . G4 .`,
        `. . . . . . . . . . E4 . G4 . . . | . . . . . . . . . . . . A4 . F#4 . | ${REST} | . . . . . . . . . . D5 . A4 . F#4 . | . . . . . . . . . . G4 . E4 . . . | ${REST} | ${REST} | . . . . . . . . . . G4 . B4 . D5 .`],
    },
    /** a boatman talking to himself: starts late, stops early */
    verse: {
      harmony: 'Em Em | Bm Bm | C G | D D | Em Em | Bm Bm | C Am | D D',
      lead: ['. . B4 D5 E5 . . . G5 . E5 . - . . . | . . D5 E5 F#5 . . . D5 . B4 . - . . . | . . G5 A5 C6 . . . B5 . . G5 . . . . | A5 . . . . . F#5 . D5 . . . - . . . | ' +
        '. . B4 D5 E5 . . . B5 . G5 . E5 . . . | . . F#5 G5 A5 . . . F#5 . D5 . - . . . | E5 . . G5 . . A5 . C6 . . B5 A5 . . . | A5 . . . G5 . F#5 . A5 . . . . . . .',
      '. . E5 . G5 . . E5 . . B4 . - . . . | . . D5 . F#5 . . D5 . . B4 . - . . . | . . E5 G5 C6 . . . D6 . . B5 . . . . | A5 . . F#5 . . . . D5 . . . - . . . | ' +
        '. . E5 . G5 . . A5 B5 . . . G5 . . . | . . F#5 . A5 . . F#5 . . D5 . - . . . | E5 . . . G5 . . . A5 . . C6 . . B5 . | A5 . . . . . B5 . A5 . . . . . . .'],
      second: `. . . . . . . . . . . . G4 . B4 . | . . . . . . . . . . . . F#4 . D4 . | ${REST} | . . . . . . . . . . F#4 . A4 . F#4 . | ${REST} | . . . . . . . . . . . . B4 . F#4 . | ${REST} | . . . . . . . . . . D4 . F#4 . A4 .`,
    },
    /** the line to hum */
    chorus: {
      harmony: 'C D | G Em | C D | G G | C D | Bm Em | Am D | G G',
      lead: ['G5 . . . . . E5 . F#5 . . . . . A5 . | B5 . . . . . A5 . G5 . . . . . . . | E5 . . . . . G5 . A5 . . . . . F#5 . | D5 . . . . . . . . . . . . . . . | ' +
        'G5 . . . . . E5 . F#5 . . . . . A5 . | D6 . . . . . B5 . G5 . . . . . . . | A5 . . B5 . . A5 . F#5 . . E5 . . D5 . | G5 . . . . . . . . . . . . . . .',
      'G5 . . . . . E5 . F#5 . . . . . A5 . | B5 . . . D6 . B5 . G5 . . . . . . . | E5 . . G5 . . C6 . A5 . . . . . F#5 . | D5 . . . . . . . . . . . . . . . | ' +
        'G5 . . . . . E5 . F#5 . . A5 . . D6 . | D6 . . . . . B5 . G5 . . . E5 . . . | A5 . . C6 . . B5 . A5 . . F#5 . . D5 . | G5 . . . . . . . . . . . . . . .'],
      second: `${REST} | . . . . . . . . . . B4 . G4 . E4 . | ${REST} | . . . . B4 . D5 . . . B4 . A4 . G4 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . E4 . G4 . B4 . | ${REST} | . . . . D4 . G4 . B4 . . . D5 . B4 .`,
    },
    /** cloud over the sun: the minor side, and a line that climbs out of it */
    bridge: {
      harmony: 'Am Am | Bm Bm | C C | D D | Am Am | Bm Em | C C | D D',
      lead: 'C6 . . . B5 . A5 . E5 . . . . . . . | D6 . . . . . B5 . F#5 . . . . . . . | E5 . . G5 . . B5 . C6 . . . G5 . . . | A5 . . . . . . . . . . . . . . . | ' +
        'C6 . . . B5 . A5 . E5 . . . A5 . . . | D6 . . . . . B5 . G5 . . . E5 . . . | E5 . G5 . A5 . . . G5 . E5 . . . . . | D5 . . E5 . . F#5 . A5 . . . . . . .',
      second: `. . . . . . . . . . C5 . A4 . . . | . . . . . . . . . . D5 . B4 . . . | ${REST} | . . . . F#4 . A4 . D5 . . . C5 . A4 . | ${REST} | ${REST} | . . . . . . . . . . . . G4 . C5 . | . . . . . . . . . . A4 . F#4 . D4 .`,
    },
    /** flute throws a stone, strings throw one back */
    call: {
      harmony: 'Em Em | C C | G G | D D | Em Em | C C | Am Am | D D',
      lead: `E5 . E5 . G5 . . A5 B5 . . . - . . . | ${REST} | G5 . G5 . B5 . . A5 D6 . . . - . . . | ${REST} | E5 . E5 . G5 . . B5 E6 . . . - . . . | ${REST} | C6 . C6 . B5 . . A5 E5 . . . . . . . | F#5 . . A5 . . B5 . D6 . . . - . . .`,
      second: `${REST} | E4 . E4 . G4 . . A4 C5 . . . . . . . | ${REST} | F#4 . F#4 . A4 . . B4 D5 . . . . . . . | ${REST} | G4 . G4 . C5 . . B4 G4 . . . E4 . . . | ${REST} | D4 . . F#4 . . G4 . A4 . . . . . . .`,
      stops: { 7: 'x..x..x.x.......' },
    },
    /** skimming: the strings run, and come up for air every other bar */
    solo: {
      harmony: 'G C | G D | Em C | G D | C G | C Bm | Am D | G G',
      lead: 'G5 A5 B5 . D6 . B5 . G5 . E5 . . . . . | D5 E5 G5 . B5 . G5 . A5 . . F#5 . . D5 . | E5 G5 B5 . . G5 B5 . C6 . B5 . G5 . . . | B5 . A5 . G5 . D5 . F#5 . . . . . . . | ' +
        'G5 . E5 G5 C6 . . . B5 . G5 B5 D6 . . . | E6 . D6 . C6 . G5 . B5 . . A5 F#5 . . . | A5 . C6 . B5 . A5 . F#5 . A5 . D5 . E5 F#5 | G5 . . . . . . . . . . . . . . .',
      second: `. . . . . . . . . . . . E4 . G4 . | - . . . . . . . . . . . . . . . | ${REST} | . . . . . . . . . . A4 . D5 . A4 . | ${REST} | ${REST} | ${REST} | . . . . B4 . D5 . . . B4 . G4 . D4 .`,
    },
    /** slack water: almost nothing */
    tide: {
      harmony: 'G G | C C | G G | C C | Em Em | C C | Am Am | D D',
      lead: `D5 . . . . . . . . . . . . . . . | . . . . . . . . G5 . . . E5 . . . | D5 . . . . . . . B4 . . . . . . . | ${REST} | E5 . . . . . G5 . B5 . . . . . . . | C6 . . . A5 . . . G5 . . . . . . . | A5 . . . . . . . . . . . E5 . . . | F#5 . . . . . . . - . . . . . . .`,
      second: `. . . . . . . . . . B4 . . . G4 . | ${REST} | ${REST} | E4 . . G4 . . C5 . . . . . G4 . . . | ${REST} | ${REST} | . . . . . . . . C5 . . . A4 . . . | . . . . . . . . D4 . F#4 . A4 . C5 .`,
    },
    home: {
      harmony: 'G C | Bm D | Am D | G G',
      lead: `${WAVE} | D5 . E5 . D6 . . B5 A5 . . . . . . . | C6 . . B5 . . A5 . F#5 . . A5 . . D5 . | G5 . . B5 . . D6 . G5 . . . - . . .`,
      second: `${REST} | . . . . . . . . . . F#4 . A4 . D5 . | ${REST} | B4 . . D5 . . B4 . G4 . . . - . . .`,
      stops: { 3: 'x..x..x.x.......' },
    },
    outro: {
      harmony: 'G C | Bm D | Am D | G G',
      lead: `${WAVE} | ${HIGHER} | ${SAND} | G5 . . . . . . . . . . . . . . .`,
      second: `${REST} | ${REST} | ${REST} | . . . . D4 . G4 . B4 . . . D5 . . .`,
      stops: { 3: 'x...............' },
    },
  },
  licks: ['. . . . . . . . . . D5 . B4 . G4 .', '. . . . . . . . . . E4 G4 A4 . G4 .', '. . . . . . . . . . A4 . F#4 . D4 .', '. . . . . . . . . . B4 A4 G4 . E4 .', '. . . . . . . . . . C5 . A4 . E4 .'],
  drums: {
    /** a wire brush drawn round, and nothing else to speak of */
    sand: { sweep: '6.......6.......', brush: '....5.......5..3', shaker: '1.2.1.2.1.2.1.2.' },
    /** the easy one: brushes with a lilt, a soft foot, a stick on the rim */
    stroll: { kick: '7.....4.6.....4.', brush: '5..38.3.5..38.35|5..38.3.5.338.4.', rim: '......4...4.....|...4......4...4.', shaker: '2.4.2.4.2.4.2.4.' },
    /** the same brushes over a knee drum */
    promenade: { dha: '8.....5.8..5....|8.....5.8..5..5.', tin: '..4..4....4..4.4', brush: '4...8...4...8..4', bells: '2...3...2...3...' },
    /** awake now: kick, clap and brushes in sixteenths */
    skiff: { kick: 'x.....7.x..6....|x.....7.x.6...5.', brush: '5353835353538353', clap: '....7.......7...', tin: '..4..5....4..5.6', hat: '..4...4...4...4.' },
    /** a hand drum circle with the tide coming in */
    jetty: { dha: 'x..6..x.x..6..6.', ring: '....8.......8...', brush: '4.6.4.6.4.6.4.6.', sticks: 'x..7..7...7.7...' },
    /** double time: brushes like a train, the back beat twice as often */
    spray: { fill: 'kit', kick: 'x...x...x...x.5.', snare: '..8...8...8...8.|..8...8...8..583', brush: '6464646464646464', dhol: 'x.....6.....6...', open: '..4...4...4...4.' },
    /** the big slow swell, for a boil that wants to sing */
    swell: { dhol: 'x..6..9.8.6...5.', kick: 'x.......x.6.....', snare: '....x.......x...|....x.......x.35', brush: '5353535353535353', clap: '....7.......7...', bells: '4.3.4.3.4.3.4.3.' },
  },
  bands: {
    dawn: { drums: 'sand', chords: ['long', 'guitar'], lead: 'softpluck', second: 'bansuri', mix: { drums: 1.2, chords: 1.4, lead: 1.4, second: 1.3 } },
    breeze: { drums: 'stroll', bass: ['R.....F.O...F.A.', 'upright'], chords: ['x..x..x...x..x..', 'guitar'], lead: 'bansuri', second: 'softpluck', mix: { chords: 0.6 } },
    porch: { drums: 'promenade', bass: ['two', 'upright'], chords: ['skank', 'guitar'], lead: 'softpluck', second: 'bansuri', mix: { lead: 1.1 } },
    sunup: { drums: 'stroll', bass: ['R..R..F.O...F.A.', 'upright'], chords: ['long', 'piano'], lead: 'bansuri', double: ['santoor', 0], second: 'softpluck', mix: { lead: 0.95 } },
    cloud: { drums: 'brush', bass: ['walk', 'upright'], chords: ['long', 'strings'], lead: 'bansuri', second: 'santoor', mix: { chords: 0.8 } },
    pier: { drums: 'garba', bass: ['two', 'growl'], chords: ['offbeat', 'guitar'], lead: 'flute', second: 'santoor', mix: { drums: 0.85 } },
    water: { drums: 'air', chords: ['long', 'piano'], lead: 'bansuri', second: 'softpluck', drone: true },
    sails: { drums: 'skiff', bass: ['film', 'upright'], chords: ['offbeat', 'guitar'], lead: 'flute', under: 'bansuri', second: 'pluck', mix: { drums: 0.85, bass: 0.88, lead: 0.92, under: 0.75 } },
    strum: { drums: 'jetty', bass: ['R..R..F.O.F.R.A.', 'growl'], chords: ['x..x..x...x..x..', 'guitar'], lead: 'santoor', second: 'flute', echo: true, mix: { chords: 0.8 } },
    chorus: { drums: 'skiff', bass: ['disco', 'upright'], chords: ['long', 'strings'], lead: 'bansuri', double: ['pluck', 0], under: 'strings', second: 'santoor' },
    skim: { drums: 'garba', bass: ['walk', 'upright'], chords: ['charleston', 'piano'], lead: 'banjo', second: 'flute', mix: { drums: 1.1, lead: 1.2, chords: 1.1 } },
    gulls: { drums: 'hands', bass: ['half', 'upright'], chords: ['long', 'harmonium'], lead: 'flute', second: 'santoor', drone: true },
    race: { drums: 'spray', bass: ['run', 'growl'], chords: ['offbeat', 'stab'], lead: 'flute', double: ['pluck', 0], under: 'strings', second: 'santoor', arp: ['0121', 'chip'] },
    crest: { drums: 'swell', bass: ['film', 'growl'], chords: ['long', 'strings'], lead: 'pluck', double: ['flute', 0], under: 'horn', second: 'reed', arp: ['0121', 'santoor'] },
    regatta: { drums: 'spray', bass: ['gallop', 'upright'], chords: ['x..x..x...x..x..', 'guitar'], lead: 'banjo', double: ['santoor', 0], second: 'flute', arp: ['0121', 'chip'] },
    gale: { drums: 'swell', bass: ['disco', 'slap'], chords: ['pump', 'guitar'], lead: 'santoor', double: ['strings', -12], second: 'flute', mix: { chords: 1.15, lead: 1.1 } },
    lantern: { drums: 'half', bass: ['half', 'upright'], chords: ['long', 'piano'], lead: 'bansuri', second: 'santoor', drone: true, mix: { drums: 0.8 } },
    hammock: { drums: 'sand', bass: ['half', 'upright'], chords: ['long', 'guitar'], lead: 'whistle', second: 'softpluck' },
    kettle: { drums: 'soft', bass: ['two', 'upright'], chords: ['long', 'piano'], lead: 'softpluck', second: 'bansuri', mix: { drums: 1.2, lead: 1.25, chords: 1.15 } },
  },
  play: {
    calm: 'intro:dawn hook:breeze verse:porch chorus:sunup tide:water call:pier bridge:cloud hook:porch solo:breeze chorus:pier',
    chase: 'hook:sails verse:strum chorus:chorus call:sails bridge:cloud solo:skim home:sails tide:gulls hook:strum chorus:sails',
    boil: 'chorus:race hook:crest solo:regatta call:race bridge:gale home:crest hook:race verse:regatta chorus:crest+2',
    night: 'intro:dawn chorus:lantern verse:hammock hook:lantern bridge:cloud tide:water chorus:hammock hook:kettle',
    title: 'intro:dawn hook:hammock chorus:sunup verse:kettle tide:water chorus:hammock bridge:kettle',
    mellow: 'hook:kettle verse:hammock tide:water chorus:kettle bridge:hammock',
    out: 'outro:breeze',
  },
};
