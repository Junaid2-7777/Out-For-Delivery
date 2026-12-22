import type { Song } from './song';

/**
 * Wedding Wave: a surf guitarist has been hired by a wedding band and nobody will back down. A minor with a
 * raised sixth and seventh, straight time. The hook is one rude little rhythm (3 + 3 + 2, then a landing) that
 * falls a step each time the guitar plays it, and low brass that has something to say about it in every gap.
 */
const DIP = 'C6 . . C6 . . B5 . A5 . . . E5 . A5 .', SLIP = 'G#5 . . G#5 . . F#5 . E5 . . . - . . .', DROP = 'F#5 . . F#5 . . E5 . D5 . . . F#5 . A5 .', CHA = 'A5 . . A5 . . . . A5 . . . - . . .', REST = '. . . . . . . . . . . . . . . .';

export const WEDDING_WAVE: Song = {
  name: 'wedding-wave',
  scale: 'A B C D E F# G#',
  bpm: { calm: 132, chase: 136, boil: 140, night: 124, title: 128, mellow: 112 },
  swing: { calm: 0.08, chase: 0.04, boil: 0, night: 0.12, title: 0.1, mellow: 0.18 },
  chords: { Am: 'A2 C4 E4 A4', D: 'D2 D4 F#4 A4', E: 'E2 D4 G#4 B4', Bm: 'B2 D4 F#4 B4' },
  drone: 'A3 E4 A4 E4',
  sections: {
    /** the guitar tunes up; somebody drops a trombone */
    intro: {
      harmony: 'Am Am | E E | Am Am | D E',
      lead: `A4 . . A4 . . C5 . E5 . . . . . . . | . . . . . . . . . . . . G#4 . B4 . | A4 . . A4 . . C5 . A5 . . . . . . . | F#5 . . . . . A5 . G#5 . . . B5 . . .`,
      second: `${REST} | E4 . . E4 . . F#4 . G#4 . . . - . . . | ${REST} | ${REST}`,
    },
    hook: {
      harmony: 'Am Am | E E | D D | E E | Am Am | E E | D E | Am Am',
      lead: [`${DIP} | ${SLIP} | ${DROP} | B5 . . . . . G#5 . E5 . . . - . . . | ${DIP} | ${SLIP} | F#5 . . F#5 . . A5 . B5 . . G#5 . . E5 . | ${CHA}`,
        `${DIP} | ${SLIP} | F#5 . . F#5 . . A5 . D6 . . . A5 . F#5 . | G#5 . . . . . B5 . E5 . . . - . . . | C6 . . C6 . . D6 . C6 . . . B5 . A5 . | G#5 . . G#5 . . B5 . E5 . . . - . . . | F#5 . . A5 . . D6 . B5 . . G#5 . . B5 . | A5 . . E5 . . . . A5 . . . - . . .`],
      second: [`${REST} | . . . . . . . . . . E4 . G#4 . B4 . | ${REST} | . . . . . . . . . . B4 B4 . G#4 . E4 | ${REST} | . . . . . . . . . . B4 . G#4 . B4 . | ${REST} | . . . . . . . . . . E5 . C5 . A4 .`,
        `${REST} | . . . . . . . . . . B4 . B4 G#4 E4 . | ${REST} | . . . . . . . . . . E4 . F#4 . G#4 . | ${REST} | . . . . . . . . . . G#4 G#4 . B4 . D5 | ${REST} | . . . . . . . . . . A4 . C5 . E5 .`],
    },
    /** low and shifty: picked in pairs, every other bar left hanging for the brass */
    verse: {
      harmony: 'Am Am | Am Am | D D | Am Am | Bm Bm | E E | Am D | E E',
      lead: ['A4 A4 . A4 C5 . . A4 . . E5 . . . . . | . . E5 . D5 . C5 . A4 . . . - . . . | D5 D5 . D5 F#5 . . D5 . . A5 . . . . . | . . A5 . F#5 . E5 . C5 . . . - . . . | ' +
        'B4 B4 . B4 D5 . . B4 . . F#5 . . . . . | . . G#5 . F#5 . E5 . B4 . . . - . . . | C5 . . E5 . . A5 . F#5 . . . D5 . . . | E5 . . E5 . . G#5 . B5 . . . . . . .',
      'A4 . . A4 C5 . E5 . . . C5 . . . . . | . . A5 . E5 . D5 . C5 . . . - . . . | D5 . . D5 F#5 . A5 . . . F#5 . . . . . | . . A5 . E5 . C5 . A4 . . . - . . . | ' +
        'B4 . . B4 D5 . F#5 . . . D5 . . . . . | . . B5 . G#5 . F#5 . E5 . . . - . . . | A5 . . E5 . . C5 . D5 . . . F#5 . . . | G#5 . . G#5 . . F#5 . E5 . . . . . . .'],
      second: `${REST} | . . . . . . . . . . A4 . C5 . A4 . | ${REST} | . . . . . . . . . . E4 E4 . A4 . . | ${REST} | . . . . . . . . . . E4 . G#4 . B4 . | ${REST} | . . . . . . . . . . . . G#4 . E4 .`,
    },
    /** arms round shoulders: a long climb, and then the same climb a step higher */
    chorus: {
      harmony: 'D D | Am Am | E E | Am Am | D D | Am Am | Bm E | Am Am',
      lead: ['F#5 . . . . . A5 . D6 . . . C6 . A5 . | C6 . . . B5 . A5 . E5 . . . . . . . | G#5 . . . . . B5 . E6 . . . D6 . B5 . | C6 . . . B5 . A5 . . . . . . . . . | ' +
        'F#5 . . . . . A5 . D6 . . . C6 . A5 . | C6 . . . D6 . C6 . A5 . . . . . . . | B5 . . D6 . . B5 . G#5 . . F#5 . . E5 . | A5 . . . . . . . . . . . . . . .',
      'F#5 . . . . . A5 . D6 . . . C6 . A5 . | E6 . . . C6 . B5 . A5 . . . . . . . | G#5 . . . . . B5 . E6 . . . D6 . B5 . | A5 . . . C6 . A5 . . . . . . . . . | ' +
        'D6 . . . . . A5 . F#5 . . . A5 . D6 . | C6 . . . B5 . A5 . E5 . . . . . . . | F#5 . . B5 . . D6 . B5 . . G#5 . . B5 . | A5 . . . . . . . . . . . . . . .'],
      second: `${REST} | . . . . . . . . . . A4 . C5 . A4 . | ${REST} | . . . . . . . . E4 . . A4 . . C5 . | ${REST} | . . . . . . . . . . C5 C5 . A4 . E4 | ${REST} | . . . . E4 . A4 . C5 . . A4 . . E4 .`,
    },
    /** the groom has ridden into the sunset by mistake */
    bridge: {
      harmony: 'D D | Bm Bm | D D | E E | Am Am | Bm Bm | D D | E E',
      lead: 'A5 . . . . . . . D5 . . . F#5 . . . | B5 . . . . . . . F#5 . . . . . . . | A5 . . . . . B5 . D6 . . . A5 . . . | B5 . . . . . . . . . . . G#5 . . . | ' +
        'C6 . . . . . . . E5 . . . A5 . . . | B5 . . . . . . . D5 . . . F#5 . . . | A5 . . . F#5 . . . D5 . . . F#5 . . . | E5 . . . F#5 . . . G#5 . . . B5 . . .',
      second: `${REST} | . . . . . . . . . . D5 . B4 . F#4 . | ${REST} | . . . . E4 . G#4 . B4 . . . - . . . | ${REST} | . . . . F#4 . B4 . . . . . - . . . | ${REST} | ${REST}`,
    },
    /** the brass shouts, the guitar answers back */
    shout: {
      harmony: 'Am Am | Am Am | D D | D D | E E | E E | Am D | E E',
      lead: `A5 . A5 . . . A5 . C6 . . . - . . . | ${REST} | F#5 . F#5 . . . F#5 . A5 . . . - . . . | ${REST} | G#5 . G#5 . . . G#5 . B5 . . . - . . . | ${REST} | C6 . . C6 . . B5 . A5 . . F#5 . . D5 . | E5 . . F#5 . . G#5 . B5 . . . - . . .`,
      second: `${REST} | E5 . D5 . C5 . A4 . E4 . . . . . . . | ${REST} | D5 . C5 . B4 . A4 . F#4 . . . . . . . | ${REST} | B4 . A4 . G#4 . F#4 . E4 . . . G#4 . B4 . | ${REST} | ${REST}`,
      stops: { 7: 'x..x..x.x.......' },
    },
    solo: {
      harmony: 'Am Am | D D | E E | Am Am | D D | Am Am | Bm E | Am Am',
      lead: 'A5 A5 C6 . A5 . E5 . A5 . E5 . C5 . . . | F#5 F#5 A5 . F#5 . D5 . F#5 . A5 . . . . . | G#5 G#5 B5 . G#5 . E5 . G#5 . B5 . D6 . B5 . | C6 . B5 A5 . . . . E5 . . . - . . . | ' +
        `D6 . A5 . F#5 . A5 . D6 . C6 . A5 . . . | C6 . A5 . E5 . A5 . C6 . B5 . A5 . . . | B5 D6 B5 . F#5 . B5 . G#5 B5 G#5 . E5 . G#5 . | ${CHA}`,
      second: `${REST} | . . . . . . . . . . . . D5 . A4 . | ${REST} | . . . . . . . . . . E4 . A4 . C5 . | ${REST} | ${REST} | ${REST} | . . . . . . . . . . C5 . A4 . E4 .`,
    },
    /** everybody on tiptoe past the bride's father */
    tiptoe: {
      harmony: 'Am Am | Am Am | D D | E E | Am Am | Am Am | D E | Am Am',
      lead: `C5 . . C5 . . B4 . A4 . . . - . . . | ${REST} | D5 . . D5 . . F#5 . A5 . . . - . . . | . . . . . . . . G#5 . . . E5 . . . | C5 . . C5 . . E5 . A5 . . . - . . . | ${REST} | F#5 . . F#5 . . A5 . G#5 . . . B5 . . . | A5 . . . - . . . . . . . . . . .`,
      second: `${REST} | . . . . . . . . E4 . . . A4 . . . | ${REST} | ${REST} | ${REST} | . . . . . . . . C5 . . . E4 . . . | ${REST} | . . . . . . . . A4 . B4 . C5 . E5 .`,
    },
    home: {
      harmony: 'Am Am | E E | D E | Am Am',
      lead: `${DIP} | G#5 . . G#5 . . F#5 . E5 . . . G#5 . B5 . | D6 . . D6 . . A5 . B5 . . G#5 . . E5 . | A5 . . E5 . . A5 . C6 . . . - . . .`,
      second: `${REST} | ${REST} | F#4 . . F#4 . . F#4 . G#4 . . B4 . . G#4 . | A4 . . C5 . . E4 . A4 . . . - . . .`,
      stops: { 3: 'x..x..x.x.......' },
    },
    outro: {
      harmony: 'Am Am | E E | D E | Am Am',
      lead: `${DIP} | ${SLIP} | F#5 . . F#5 . . A5 . B5 . . G#5 . . E5 . | A5 . . . . . . . - . . . . . . .`,
      second: `${REST} | . . . . . . . . . . B4 B4 . G#4 . E4 | ${REST} | . . . . . . . . E4 . . . A4 . . .`,
      stops: { 3: 'x.......x...x...' },
    },
  },
  licks: ['. . . . . . . . . . E4 E4 . A4 . .', '. . . . . . . . . . C5 . B4 . A4 .', '. . . . . . . . . . B4 . G#4 . E4 .', '. . . . . . . . . . F#4 . A4 . D5 .', '. . . . . . . . . . A4 C5 A4 . E4 .'],
  drums: {
    /** the wave: a loud ride and toms that roll in under it */
    breaker: { fill: 'kit', kick: 'x.....x.x.....7.', snare: '....x..3....x...|....x..3..4.x...', ride: '7.4.7.4.7.4.7.4.', tom: '............5.6.|..........5.6.7.' },
    /** the procession: a dhol in three and three and two, with the back beat clapped by uncles */
    lane: { dhol: 'x..7..9.x..7..6.|x..7..9.x.6.9.7.', ring: '..5..5..7....5.7', kick: 'x.......x.......', clap: '....8.......8...', bells: '3.2.4.2.3.2.4.2.' },
    /** both at once, and nobody listening */
    collide: { dhol: 'x..8..9.x..8..7.', kick: 'x...x...x...x...', snare: '....x..3....x.34|....x..3..4.x446', ring: '..6..6....6..6..', ride: '6.4.6.4.6.4.6.4.', clap: '....7.......7...' },
    /** flat out: snare on every off beat */
    bolt: { fill: 'kit', kick: 'x.x...x.x.x...x.', snare: '3.3.x.3.3.3.x.34', open: '..6...6...6...6.', dhol: 'x..6..x.....6...', cow: '6...4...6...4...' },
  },
  bands: {
    amp: { drums: 'sneak', bass: ['tiptoe', 'upright'], lead: 'twang', second: 'horn', chords: ['long', 'organ'], mix: { chords: 0.6 } },
    board: { drums: 'surf', bass: ['surf', 'growl'], chords: ['skank', 'guitar'], lead: 'twang', second: 'horn', mix: { drums: 0.85 } },
    tuba: { drums: 'lane', bass: ['oompah', 'tuba'], chords: ['offbeat', 'guitar'], lead: 'mute', second: 'twang', mix: { lead: 0.88, bass: 0.9 } },
    veranda: { drums: 'dholak', bass: ['R...F...O...F.A.', 'upright'], chords: ['skank', 'organ'], lead: 'twang', double: ['whistle', 0], second: 'reed' },
    sunset: { drums: 'gallop', bass: ['pulse', 'upright'], chords: ['long', 'strings'], lead: 'whistle', second: 'twang', mix: { drums: 0.75, lead: 0.92 } },
    hush: { drums: 'sneak', bass: ['tiptoe', 'upright'], chords: ['..x.......x.....', 'guitar'], lead: 'pizz', second: 'mute', mix: { lead: 1.2, drums: 1.15, second: 1.15 } },
    procession: { drums: 'lane', bass: ['film', 'tuba'], chords: ['offbeat', 'stab'], lead: 'horn', under: 'horn', second: 'twang' },
    reef: { drums: 'breaker', bass: ['surf', 'growl'], chords: ['long', 'organ'], lead: 'twang', double: ['horn', -12], second: 'horn', mix: { lead: 0.9, under: 0.85, bass: 0.9 } },
    uncles: { drums: 'chaal', bass: ['oompah', 'tuba'], chords: ['offbeat', 'horns'], lead: 'reed', under: 'horn', second: 'twang', mix: { chords: 0.8 } },
    dune: { drums: 'gallop', bass: ['gallop', 'growl'], chords: ['long', 'strings'], lead: 'twang', under: 'strings', second: 'mute', mix: { lead: 0.92 } },
    garage: { drums: 'breaker', bass: ['run', 'growl'], chords: ['charleston', 'organ'], lead: 'organ', second: 'twang', mix: { lead: 0.92 } },
    both: { drums: 'collide', bass: ['film', 'growl'], chords: ['offbeat', 'horns'], lead: 'twang', double: ['horn', -12], under: 'horn', second: 'reed' },
    crash: { drums: 'bolt', bass: ['gallop', 'growl'], chords: ['pump', 'stab'], lead: 'twang', double: ['synth', 0], second: 'horn', arp: ['0121', 'chip'], mix: { lead: 0.78, chords: 0.85, bass: 0.9 } },
    brass: { drums: 'collide', bass: ['oompah', 'tuba'], chords: ['stabs', 'horns'], lead: 'horn', under: 'horn', second: 'twang', arp: ['0121', 'chip'] },
    stampede: { drums: 'rush', bass: ['run', 'slap'], chords: ['long', 'strings'], lead: 'reed', double: ['twang', 0], under: 'horn', second: 'mute', mix: { lead: 0.92 } },
    neon: { drums: 'dub', bass: ['dub', 'growl'], chords: ['skank', 'organ'], lead: 'twang', second: 'mute', drone: true },
    alley: { drums: 'cabaret', bass: ['walk', 'upright'], chords: ['charleston', 'piano'], lead: 'mute', second: 'twang', mix: { lead: 0.88 } },
    afterparty: { drums: 'brush', bass: ['two', 'upright'], chords: ['long', 'piano'], lead: 'mute', second: 'softpluck', mix: { drums: 0.7 } },
    chairs: { drums: 'soft', bass: ['half', 'upright'], chords: ['long', 'organ'], lead: 'twang', second: 'whistle', mix: { lead: 0.9, second: 1.1 } },
  },
  play: {
    calm: 'intro:amp hook:board verse:veranda chorus:tuba tiptoe:hush hook:veranda bridge:sunset shout:tuba verse:board chorus:veranda',
    chase: 'hook:reef verse:garage chorus:procession shout:uncles bridge:dune solo:reef tiptoe:hush hook:procession verse:dune home:reef chorus:uncles',
    boil: 'hook:both chorus:brass solo:crash shout:both bridge:stampede verse:crash home:brass hook:crash+2 chorus:both+2',
    night: 'hook:neon verse:alley chorus:neon tiptoe:hush bridge:sunset hook:alley chorus:veranda',
    title: 'hook:board tiptoe:hush verse:veranda chorus:alley bridge:sunset hook:veranda chorus:chairs',
    mellow: 'hook:afterparty chorus:chairs verse:afterparty bridge:chairs',
    out: 'outro:board',
  },
};
