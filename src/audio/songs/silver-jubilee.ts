import type { Song } from './song';

/**
 * Silver Jubilee: the big dance number from a film that ran for twenty-five weeks. Four on the floor, a bass in
 * octaves and a string section that never sits down. The verse is B minor with a raised seventh; the chorus throws the doors open to D.
 */
const STAB = 'B5 . B5 . . . F#5 . . . G5 . F#5 . . .';
const REPLY = 'E5 . E5 . . . C#5 . . . D5 . C#5 . - .';
const DOORS = 'B5 . . . . . A5 . C#6 . . . B5 . A5 .';
const STEPS = 'A5 . . . C#6 . . . B5 . . . . . F#5 .';
const REST = '. . . . . . . . . . . . . . . .', HUSH = '- . . . . . . . . . . . . . . .';
/** octaves all night, with a way out of each bar */
const OCTAVES = 'R.O.R.O.R.O.F.O.|R.O.R.O.R.O.T.F.', HEELS = 'R.OOR.O.R.OOF.O.|R.OOR.O.R.O.T.F.', SLOW = 'R.....O.F.....O.', TIPTOE = 'R.....R...F...O.';

export const SILVER_JUBILEE: Song = {
  name: 'silver-jubilee',
  scale: 'B C# D E F# G A A#',
  bpm: { calm: 120, chase: 123, boil: 126, night: 120, title: 118, mellow: 108 },
  swing: { calm: 0.08, chase: 0.05, boil: 0 },
  chords: { Bm: 'B2 D4 F#4 B4', Em: 'E2 E4 G4 B4', G: 'G2 D4 G4 B4', A: 'A2 C#4 E4 A4', D: 'D2 D4 F#4 A4', 'F#': 'F#2 C#4 F#4 A#4', 'F#m': 'F#2 C#4 F#4 A4' },
  sections: {
    intro: {
      harmony: 'Bm Bm | Bm Bm | Em Em | F# F#',
      lead: [`${REST} | . . . . . . . . . . . . B4 . D5 . | E5 . . . . . . . G5 . . . B5 . . . | A#5 . . . . . . . - . . . . . . .`,
        `${REST} | . . . . . . . . . . . . F#5 . D5 . | G5 . . . . . . . E5 . . . G5 . . . | F#5 . . . . . . . - . . . . . . .`],
      second: `${REST} | ${REST} | ${REST} | . . . . . . . . . F#4 G4 A#4 B4 C#5 D5 E5`,
    },
    hook: {
      harmony: 'Bm Bm | Em F# | Bm G | F# F# | Bm Bm | Em F# | G Em | F# Bm',
      lead: [`${STAB} | ${REPLY} | B5 . B5 . . . D6 . . . C#6 . B5 . . . | A#5 . . . C#6 . . . F#5 . . - . . . . | ${STAB} | ${REPLY} | G5 . G5 . . . B5 . . . A5 . G5 . . . | F#5 . . E5 . . C#5 . B4 . . . . . . -`,
        `${STAB} | E5 . E5 . . . G5 . - . F#5 . C#5 . - . | D5 . D5 . . . F#5 . - . G5 . B5 . . . | A#5 . . B5 . . A#5 . F#5 . . - . . . . | ${STAB} | ${REPLY} | B5 . B5 . . . D6 . . . B5 . G5 . . . | A#5 . . C#6 . . A#5 . B5 . . . . . . -`],
      second: `${REST} | ${REST} | ${REST} | . . . . . . . . . . . . A#4 . C#5 . | ${HUSH} | ${REST} | ${REST} | . . . . . . . . . . F#4 . B4 . D5 .`,
    },
    /** down on the floor: each pair of bars climbs one stair */
    verse: {
      harmony: 'Bm Bm | Bm Bm | Em Em | Em Em | A A | A A | D D | F# F#',
      lead: ['B4 . . B4 D5 . B4 . F#5 . . . D5 . . . | . . E5 . D5 . C#5 . B4 . . - . . . . | E5 . . E5 G5 . E5 . B5 . . . G5 . . . | . . A5 . G5 . F#5 . E5 . . - . . . . | ' +
        'C#5 . . E5 A5 . E5 . C#6 . . . A5 . . . | . . B5 . A5 . G5 . E5 . . - . . . . | F#5 . . F#5 A5 . F#5 . D6 . . . A5 . . . | C#6 . . . A#5 . . . F#5 . . - . . . .',
      'F#5 . . . E5 . D5 . F#5 . . . B4 . . . | D5 . . E5 . . D5 . B4 . . - . . . . | G5 . . . F#5 . E5 . G5 . . . B4 . . . | E5 . . F#5 . . G5 . E5 . . - . . . . | ' +
        'A5 . . . G5 . E5 . A5 . . . C#5 . . . | E5 . . G5 . . A5 . E5 . . - . . . . | F#5 . A5 . D6 . . . A5 . . . F#5 . . . | C#6 . . B5 . . A#5 . F#5 . . - . . . .'],
      second: `${REST} | . . . . . . . . . . . . F#4 . B4 . | ${HUSH} | . . . . . . . . . . . . G4 . B4 . | ${HUSH} | . . . . . . . . . . . . A4 . C#5 . | ${HUSH} | . . . . . . . . . . . . C#5 . A#4 .`,
    },
    chorus: {
      harmony: 'G A | F#m Bm | G A | D F# | G A | F#m Bm | Em F# | Bm Bm',
      lead: [`${DOORS} | ${STEPS} | B5 . . . . . A5 . C#6 . . . D6 . E6 . | D6 . . . . . A5 . A#5 . . . . . . . | ${DOORS} | ${STEPS} | G5 . . . B5 . . . A#5 . . . C#6 . . . | B5 . . . . . . . . . . . - . . .`,
        `D6 . . . . . B5 . C#6 . . . A5 . . . | C#6 . . . A5 . . . B5 . . . . . F#5 . | D6 . . . . . B5 . E6 . . . C#6 . . . | D6 . . . A5 . . . A#5 . . . . . . . | ${DOORS} | ${STEPS} | G5 . . A5 . . B5 . C#6 . . B5 . . A#5 . | B5 . . . . . F#5 . B5 . . . - . . .`],
      second: `${REST} | . . . . . . . . . . D5 . F#5 . - . | ${REST} | . . . . . . . . . . C#5 . F#4 . A#4 . | ${HUSH} | . . . . . . . . . . F#5 . D5 . B4 . | ${HUSH} | . . . . . . . . F#4 . B4 . D5 . F#5 .`,
    },
    /** the lights go blue and the two of them stop dancing */
    bridge: {
      harmony: 'G G | F#m F#m | Em Em | Bm Bm | G G | D D | Em Em | F# F#',
      lead: 'D5 . . . . . . . G5 . . . . . B5 . | A5 . . . . . . . F#5 . . . . . . . | B5 . . . . . . . G5 . . . . . E5 . | F#5 . . . . . . . D5 . . . . . . . | ' +
        'D5 . . . . . . . G5 . . . . . B5 . | D6 . . . . . . . A5 . . . . . F#5 . | G5 . . . F#5 . . . E5 . . . G5 . . . | F#5 . . . . . . . - . . . . . . .',
      second: `${REST} | . . . . C#5 . A4 . . . C#5 . F#4 . . . | ${HUSH} | . . . . B4 . F#4 . . . B4 . D5 . . . | ${HUSH} | . . . . F#4 . A4 . . . D5 . A4 . . . | ${HUSH} | . . . . . . . . . F#4 G4 A#4 B4 C#5 D5 E5`,
    },
    /** half a bar each: the band says it, the strings say it back */
    floor: {
      harmony: 'Bm Bm | Bm Bm | Em Em | Em Em | Bm Bm | Bm Bm | F# F# | F# F#',
      lead: ['F#5 . F#5 . . . D5 . - . . . . . . . | D5 . D5 . . . B4 . - . . . . . . . | G5 . G5 . . . E5 . - . . . . . . . | E5 . E5 . . . B4 . - . . . . . . . | ' +
        'B5 . B5 . . . F#5 . - . . . . . . . | F#5 . F#5 . . . D5 . - . . . . . . . | A#5 . A#5 . . . F#5 . - . . . . . . . | C#5 . E5 . F#5 . A#5 . C#6 . . . - . . .',
      'B5 . B5 . . . F#5 . - . . . . . . . | F#5 . F#5 . . . B4 . - . . . . . . . | B5 . B5 . . . G5 . - . . . . . . . | G5 . G5 . . . E5 . - . . . . . . . | ' +
        'D6 . D6 . . . B5 . - . . . . . . . | B5 . B5 . . . F#5 . - . . . . . . . | C#6 . C#6 . . . A#5 . - . . . . . . . | C#5 . E5 . F#5 . A#5 . C#6 . . . - . . .'],
      second: '. . . . . . . . . . B4 . D5 . F#5 . | - . . . . . . . . . F#4 . B4 . D5 . | - . . . . . . . . . E4 . G4 . B4 . | - . . . . . . . . . B4 . G4 . E4 . | ' +
        '- . . . . . . . . . B4 . D5 . F#5 . | - . . . . . . . . . D5 . B4 . F#4 . | - . . . . . . . . . A#4 . C#5 . F#5 . | - . . . . . . . . . . . . . . .',
      stops: { 7: 'x.x.x.x.x.......' },
    },
    /** the spin: down four stairs and back up */
    spin: {
      harmony: 'Bm Bm | A A | G G | F# F# | Bm Bm | A A | G A | Bm Bm',
      lead: ['B5 . A5 B5 . . F#5 . D5 . F#5 . B5 . . . | C#6 . B5 C#6 . . A5 . E5 . A5 . - . . . | B5 . A5 B5 . . G5 . D5 . G5 . B5 . . . | A#5 . B5 A#5 . . F#5 . C#5 . F#5 . - . . . | ' +
        'D6 . C#6 D6 . . B5 . F#5 . B5 . D6 . . . | C#6 . B5 A5 . . E5 . A5 . . - . . . . | G5 . A5 B5 . . D6 . C#6 . . B5 . . A5 . | B5 . . . . . F#5 . B4 . . - . . . .',
      'F#5 . . F#5 B5 . F#5 . D5 . . . B4 . . . | E5 . . E5 A5 . E5 . C#5 . . - . . . . | D5 . . D5 G5 . D5 . B4 . . . G5 . . . | F#5 . E5 . C#5 . E5 . F#5 . . - . . . . | ' +
        'F#5 . B5 . D6 . B5 . F#5 . . . D5 . . . | E5 . A5 . C#6 . A5 . E5 . . - . . . . | B5 . . D6 . . B5 . A5 . . C#6 . . E6 . | D6 . . C#6 . . F#5 . B5 . . - . . . .'],
      second: `${REST} | . . . . . . . . . . . . A4 . C#5 . | ${HUSH} | . . . . . . . . . . . . A#4 . F#4 . | ${HUSH} | . . . . . . . . . . . . C#5 . E5 . | ${HUSH} | . . . . . . . . . . . . B4 . D5 .`,
    },
    /** outside the hall for a minute: the tune through a wall */
    air: {
      harmony: 'Bm Bm | Bm Bm | G G | G G | Em Em | Em Em | F# F# | F# F#',
      lead: 'F#5 . . . . . . . . . G5 . F#5 . . . | D5 . . . . . . . . . . . . . . . | D5 . . . . . . . . . E5 . D5 . . . | B4 . . . . . . . . . . . . . . . | ' +
        'E5 . . . . . . . . . F#5 . G5 . . . | B5 . . . . . . . . . G5 . E5 . . . | F#5 . . . . . . . . . E5 . C#5 . . . | A#4 . . . . . - . . . . . . . . .',
      second: `${REST} | . . . . . . F#4 . B4 . . . F#4 . . . | ${HUSH} | . . . . . . G4 . B4 . . . D5 . . . | ${HUSH} | ${REST} | ${REST} | . . . . . . . . F#4 . A#4 . C#5 . E5 .`,
    },
    outro: {
      harmony: 'Bm Bm | Em F# | G F# | Bm Bm',
      lead: `${STAB} | ${REPLY} | G5 . . . B5 . . . C#6 . . . A#5 . . . | B5 . . . . . - . . . . . . . . .`,
      second: `${REST} | ${REST} | ${REST} | . . . . . . . . F#4 . . B4 . . D5 .`,
      stops: { 3: 'x...............' },
    },
  },
  licks: ['. . . . . . . . . . B4 C#5 D5 . F#5 .', '. . . . . . . . . . F#4 . A#4 . C#5 .', '. . . . . . . . . . G4 . B4 . D5 .', '. . . . . . . . . . E5 . C#5 . A4 .', '. . . . . . . . . . D5 . A4 . F#4 .'],
  drums: {
    /** the floor before it fills: heel, clap, a shaker */
    rehearsal: { fill: 'kit', kick: 'x...x...x...x...', clap: '....7.......7...', shaker: '3.2.5.2.3.2.5.2.', tin: '......4..5....4.|......4..5..4.45' },
    /** the number itself */
    mirror: { fill: 'kit', kick: 'x...x...x...x...', snare: '....6.......6...', clap: '....x.......x...|....x.......x..5', open: '..6...6...6...6.', hat: '3...3...3...3...', dha: '......5...4.....|......5...4..5..' },
    /** and the last reel, with a dhol and a cowbell */
    finale: { fill: 'kit', kick: 'x...x...x...x...', dhol: '......7..7....6.|......7..7..6.6.', snare: '....8..2....8.23', clap: '....x.......x...', open: '..7...7...7...7.', hat: '3.1.3.1.3.1.3.1.', cow: '5...5...5...5.4.' },
  },
  bands: {
    foyer: { drums: 'rehearsal', bass: [TIPTOE, 'synth'], chords: ['long', 'strings'], lead: 'strings', second: 'santoor' },
    gloss: { drums: 'rehearsal', bass: [OCTAVES, 'slap'], chords: ['skank', 'guitar'], lead: 'strings', second: 'santoor' },
    seat: { drums: 'dholak', bass: [TIPTOE, 'synth'], chords: ['offbeat', 'piano'], lead: 'santoor', second: 'bansuri' },
    hall: { drums: 'mirror', bass: [OCTAVES, 'synth'], chords: ['skank', 'piano'], lead: 'whistle', double: ['strings', 0], second: 'strings', mix: { second: 0.8, drums: 0.85, lead: 0.85 } },
    blue: { drums: 'half', bass: [SLOW, 'synth'], chords: ['long', 'strings'], lead: 'bansuri', second: 'santoor' },
    clapping: { drums: 'hands', bass: [OCTAVES, 'slap'], lead: 'organ', second: 'strings', mix: { bass: 1.1 } },
    lobby: { drums: 'air', chords: ['pad', 'piano'], lead: 'whistle', second: 'santoor' },
    keys: { drums: 'disco', bass: ['disco', 'synth'], chords: ['offbeat', 'organ'], lead: 'synth', second: 'santoor', arp: ['0.1.2.1.', 'chip'] },
    number: { drums: 'mirror', bass: [OCTAVES, 'slap'], chords: ['offbeat', 'strings'], lead: 'strings', double: ['santoor', 0], second: 'horn', arp: ['0121', 'chip'] },
    strut: { drums: 'mirror', bass: [HEELS, 'slap'], chords: ['pump', 'guitar'], lead: 'synth', second: 'strings', mix: { chords: 0.8 } },
    chorus: { drums: 'mirror', bass: [OCTAVES, 'synth'], chords: ['offbeat', 'stab'], lead: 'horn', double: ['strings', 0], under: 'strings', second: 'santoor' },
    ring: { drums: 'garba', bass: [OCTAVES, 'slap'], chords: ['skank', 'stab'], lead: 'horn', second: 'strings', mix: { lead: 1.1 } },
    reel: { drums: 'disco', bass: [HEELS, 'synth'], chords: ['skank', 'strings'], lead: 'sitar', second: 'horn', arp: ['0121', 'chip'] },
    neon: { drums: 'neon', bass: [SLOW, 'synth'], chords: ['long', 'strings'], lead: 'synth', second: 'santoor', arp: ['0.1.2.1.', 'chip'] },
    finale: { drums: 'finale', bass: [HEELS, 'slap'], chords: ['offbeat', 'horns'], lead: 'strings', double: ['horn', -12], under: 'strings', second: 'santoor', arp: ['0121', 'chip'], mix: { drums: 0.85 } },
    stairs: { drums: 'finale', bass: [HEELS, 'synth'], chords: ['pump', 'strings'], lead: 'synth', double: ['strings', 0], second: 'horn', arp: ['0121', 'chip'], mix: { drums: 0.85, chords: 0.8 } },
    whirl: { drums: 'boil', bass: [OCTAVES, 'slap'], chords: ['skank', 'stab'], lead: 'santoor', double: ['strings', 0], second: 'horn', arp: ['0121', 'chip'], mix: { drums: 0.9 } },
    skyline: { drums: 'neon', bass: [HEELS, 'synth'], chords: ['long', 'strings'], lead: 'horn', double: ['synth', -12], second: 'santoor', arp: ['0121', 'chip'], mix: { drums: 0.95 } },
  },
  play: {
    calm: 'intro:foyer hook:gloss verse:seat chorus:hall floor:clapping verse:keys bridge:blue hook:seat air:lobby chorus:gloss spin:keys',
    chase: 'hook:number verse:strut chorus:chorus floor:ring spin:reel bridge:neon hook:keys air:clapping verse:number chorus:strut spin:ring',
    boil: 'chorus:finale hook:stairs floor:finale spin:whirl bridge:skyline verse:stairs chorus:whirl+2 hook:finale spin:stairs',
    night: 'intro:foyer chorus:blue verse:seat hook:keys air:lobby bridge:blue chorus:hall floor:clapping',
    title: 'chorus:blue verse:seat hook:foyer bridge:blue chorus:gloss air:lobby hook:seat',
    mellow: 'hook:blue verse:foyer air:lobby chorus:seat bridge:foyer verse:lobby',
    out: 'outro:gloss',
  },
};
