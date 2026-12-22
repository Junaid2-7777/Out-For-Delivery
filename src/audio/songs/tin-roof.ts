import type { Song } from './song';

/**
 * Rain on a tin roof, and somebody at home with a harmonium. G with a flat seventh, slow and swung, seventh
 * chords from a tired electric piano. The hook climbs in two steps and slides back down; the harmonium holds
 * the chorus. In a chase the same tune gets a dholak, and at full boil the roof leaks: twice the drums at the same speed.
 */
const DROP = 'B4 . D5 . . G5 . . . F5 . D5 E5 . . .', CLIMB = 'C5 . E5 . . A5 . . . G5 . E5 G5 . . .';
const SWAY = 'G5 . . . . . E5 . G5 . . . B5 . . . | A5 . . G5 . . . . D5 . . . . . . .';
const REST = '. . . . . . . . . . . . . . . .';

export const TIN_ROOF: Song = {
  name: 'tin-roof',
  scale: 'G A B C D E F',
  bpm: { calm: 90, chase: 94, boil: 96, night: 88, title: 88, mellow: 88 },
  swing: { calm: 0.3, chase: 0.27, boil: 0.2 },
  chords: { G: 'G2 B3 D4 G4', G9: 'G2 B3 D4 F4 A4', C: 'C2 B3 E4 G4', Am: 'A2 C4 E4 G4 A4', Dm: 'D2 A3 D4 F4 C5', Em: 'E2 B3 D4 E4 G4', F: 'F2 A3 C4 E4' },
  drone: 'D4 G4 G4 G3',
  sections: {
    /** the first drops */
    intro: {
      harmony: 'G G | C C | G G | Dm G',
      lead: `G5 . . . . . . . . . . . D5 . . . | E5 . . . . . B4 . . . . . . . . . | G5 . . . . . D5 . . . . . B4 . D5 . | A4 . . . C5 . A4 . B4 . . . . . . .`,
      second: `${REST} | . . . . . . . . G4 . . . B4 . . . | ${REST} | . . . . . . . . . . . . D4 . G4 .`,
    },
    hook: {
      harmony: 'G G | C C | Am Am | Dm G | G G | C C | Am Dm | G G',
      lead: [`${DROP} | . . . . D5 . E5 . B4 . . . . . . . | ${CLIMB} | . . . . F5 . D5 . B4 . . . . . . . | ${DROP} | . . . . G5 . A5 . G5 . . E5 . . . . | E5 . . G5 . . E5 . D5 . . C5 . . A4 . | B4 . . A4 . . B4 . G4 . . . . . . .`,
        `${DROP} | . . . . G5 . E5 . B4 . . . . . . . | ${CLIMB} | . . . . F5 . E5 . D5 . . . . . . . | B4 . D5 . . G5 . . . A5 . G5 B5 . . . | . . . . A5 . G5 . E5 . . D5 . . . . | C5 . . E5 . . G5 . F5 . . D5 . . C5 . | D5 . . B4 . . A4 . G4 . . . . . . .`],
      second: `${REST} | . . . . . . . . . . E4 . G4 . B4 . | ${REST} | . . . . . . . . . . G4 . D4 . G4 . | ${REST} | . . . . . . . . . . . . . . B4 G4 | ${REST} | . . . . . . . . . . D4 . F4 . D4 .`,
    },
    /** talking over the rain: every line starts late */
    verse: {
      harmony: 'Em Em | C C | G G | Dm Dm | Em Em | C C | Am Am | Dm Dm',
      lead: ['. . B4 . B4 . D5 . . E5 . . D5 . B4 . | . . E5 . . D5 . B4 . . . . . . . . | . . B4 . B4 . D5 . . F5 . . E5 . D5 . | . . C5 . . D5 . A4 . . . . . . . . | . . E5 . E5 . G5 . . A5 . . G5 . E5 . | . . G5 . . E5 . B4 . . . . . . . . | A4 . C5 . E5 . G5 . A5 . . G5 . E5 . . | F5 . . E5 . . D5 . C5 . . . A4 . . .',
        '. . B4 . D5 . E5 . . D5 . . B4 . . . | . . G5 . . E5 . D5 . . B4 . . . . . | . . D5 . D5 . G5 . . F5 . . D5 . B4 . | . . D5 . . F5 . C5 . . A4 . . . . . | . . B4 . E5 . G5 . . B5 . . A5 . G5 . | . . E5 . . G5 . E5 . . . . . . . . | C6 . . A5 . . G5 . E5 . . G5 . . E5 . | D5 . . F5 . . E5 . D5 . . . . . . .'],
      second: `${REST} | . . . . . . . . . . . . E4 . G4 . | ${REST} | . . . . . . . . . . . . F4 . A4 . | ${REST} | . . . . . . . . . . . . G4 . B4 . | ${REST} | . . . . . . . . . . . . . . F4 D4`,
    },
    /** the line to hum */
    chorus: {
      harmony: 'C C | G G | Am Em | Dm G9 | C C | G G | Am Dm | G G',
      lead: [`${SWAY} | E5 . . . G5 . . . B5 . . G5 . . E5 . | A5 . . F5 . . . . D5 . . . B4 . . . | G5 . . . . . E5 . G5 . . . B5 . . . | D6 . . . . . B5 . G5 . . A5 . . . . | C6 . . A5 . . G5 . F5 . . E5 . . C5 . | D5 . . E5 . . D5 . G5 . . . . . . .`,
        `${SWAY} | C5 . . . E5 . . . G5 . . A5 . . B5 . | A5 . . F5 . . . . A5 . . . F5 . . . | E5 . . . . . G5 . B5 . . . D6 . . . | B5 . . A5 . . G5 . D5 . . . . . . . | E5 . . G5 . . A5 . C6 . . A5 . . F5 . | G5 . . . . . B4 . D5 . . . G4 . . .`],
      second: `${REST} | . . . . . . . . . . G4 . B4 . D5 . | ${REST} | . . . . . . . . . . . . . . F4 A4 | ${REST} | ${REST} | ${REST} | . . . . . . . . . . D4 . F4 . D4 .`,
    },
    /** the cloud moves over the hill: the chords leave home and the tune goes up to look */
    bridge: {
      harmony: 'F F | Em Em | F F | G G | F F | Em Em | Am Am | Dm Dm',
      lead: 'A5 . . . . . . . C6 . . . A5 . . . | G5 . . . . . E5 . B4 . . . . . . . | A5 . . G5 . . A5 . C6 . . . . . D6 . | B5 . . . . . G5 . D5 . . . . . . . | C6 . . . . . A5 . E5 . . . A5 . . . | G5 . . . . . B5 . G5 . . . E5 . . . | A5 . . G5 . . E5 . C5 . . . E5 . . . | D5 . . . . . F5 . A5 . . . . . - .',
      second: `${REST} | . . . . . . . . . . G4 . B4 . E5 . | ${REST} | . . . . . . . . . . B4 . G4 . D4 . | ${REST} | ${REST} | ${REST} | . . . . . . . . . . . . F4 . D4 .`,
    },
    /** the gutters running: the plucked string gets busy, two beats of run and two of rest */
    gutters: {
      harmony: 'G G | F C | G G | Dm G | Em Em | C C | Am Dm | G G',
      lead: ['G5 . G5 F5 D5 . F5 . G5 . . B5 . . G5 . | A5 . A5 G5 E5 . C5 . E5 . . G5 . . . . | G5 . G5 F5 D5 . F5 . G5 . . B5 . . D6 . | C6 . A5 . F5 . A5 . G5 . . . . . . . | B5 . B5 A5 G5 . E5 . G5 . . E5 . . D5 . | E5 . E5 D5 B4 . D5 . E5 . . G5 . . . . | A5 . G5 E5 C5 . E5 . F5 . E5 D5 C5 . A4 . | B4 . . D5 . . A4 . G4 . . . . . . .',
        'D5 . D5 F5 G5 . D5 . B4 . . D5 . . G5 . | A5 . G5 . E5 . A5 . G5 . . E5 . . . . | D5 . D5 F5 G5 . B5 . D6 . . B5 . . G5 . | F5 . A5 . C6 . A5 . G5 . . . . . . . | G5 . G5 A5 B5 . G5 . E5 . . G5 . . B5 . | G5 . E5 . B4 . E5 . G5 . . . . . . . | C6 . A5 G5 E5 . G5 . A5 . F5 . D5 . C5 . | D5 . . B4 . . A4 . G4 . . . . . . .'],
      second: `${REST} | . . . . . . . . . . . . . . B4 E4 | ${REST} | . . . . . . . . . . G4 . B4 . D5 . | ${REST} | . . . . . . . . . . . . . . G4 B4 | ${REST} | . . . . . . . . . . D4 . F4 . D4 .`,
    },
    /** almost nothing: drops into a bucket, and a long breath */
    bucket: {
      harmony: 'G G | G G | C C | C C | Am Am | Em Em | Dm Dm | Dm G9',
      lead: 'G5 . . . . . . . . . . . D5 . . . | . . . . B4 . . . . . . . . . . . | E5 . . . . . . . . . . . B4 . . . | . . . . G4 . . . . . . . . . . . | A5 . . . . . E5 . . . . . C5 . . . | . . . . B4 . . . . . . . . . D5 . | F5 . . . . . . . . . . E5 D5 . . . | C5 . . . . . . . A4 . . . - . . .',
      second: `${REST} | . . . . . . . . D4 . . . G4 . . . | ${REST} | . . . . . . . . B4 . . . G4 . . . | ${REST} | . . . . . . . . G4 . . . E4 . . . | ${REST} | . . . . . . . . . . . . F4 . A4 B4`,
    },
    /** the hook, and everybody stops together */
    home: {
      harmony: 'G G | C C | Am Dm | G G',
      lead: `${DROP} | . . . . G5 . A5 . B5 . . G5 . . . . | C6 . . A5 . . G5 . F5 . . D5 . . C5 . | B4 . . D5 . . A4 . G4 . . . G5 . . .`,
      second: `${REST} | ${REST} | ${REST} | D4 . . F4 . . F4 . D4 . . . G4 . . .`,
      stops: { 3: 'x..x..x.x...x...' },
    },
    outro: {
      harmony: 'G G | C C | Dm Dm | G G',
      lead: `${DROP} | . . . . D5 . E5 . B4 . . . . . . . | A4 . . . C5 . . . F5 . . . D5 . . . | G5 . . . . . . . . . . . . . . .`,
      second: `${REST} | . . . . . . . . . . E4 . G4 . B4 . | ${REST} | . . . . B4 . D5 . . . B4 . G4 . . .`,
      stops: { 3: 'x...............' },
    },
  },
  licks: ['. . . . . . . . . . D5 . B4 A4 G4 .', '. . . . . . . . . . E4 . G4 . B4 .', '. . . . . . . . . . A4 . C5 . A4 .', '. . . . . . . . . . F4 . A4 . D5 .'],
  drums: {
    /** a small dusty kit that leans back */
    dusty: { kick: 'x......4..x.....|x......4..x..4..', rim: '....8.......8...', snap: '............5...', hat: '4.324.234.324.33', shaker: '..3...3...3...3.', dha: '...............3|..........5.....' },
    /** brushes, and a tabla in the next room */
    porch: { kick: 'x.........6.....', brush: '4.336.334.336.34', ge: '......5.........|......5.......4.', na: '....6..4....6...|....6..4....6.4.' },
    /** the roof itself */
    drops: { pot0: '7.....3.........|7.........3.....', pot1: '.....4......6...|...4........6...', pot2: '..........5....2|......5........2', shaker: '3.2.2.2.3.2.2.2.' },
    /** a dholak joins in, sitting on the same back foot */
    puddle: { dha: 'x..5..6...x..5..|x..5..6...x..6.4', tin: '..5.6.35..5.6.43', ring: '....8.......8...', kick: 'x.........x.....', clap: '....7.......7...', hat: '4.324.324.324.33', pot1: '...4....5.....4.' },
    /** double time without a faster clock */
    burst: { dhol: 'x..6x..6x..6x.65|x..6x..6x.6.x565', kick: 'x...x...x...x...', snare: '..x...x...x...x.', clap: '..6...6...6...6.', tin: '.4.5.4.5.4.5.4.5', hat: '4343434343434343' },
    /** the same rain with a gallop under it */
    spill: { dhol: 'x..7..x.x..7..x.|x..7..x.x.7.x.65', kick: 'x..x..x.x..x..x.', snare: '....x.......x...|....x..4....x.44', ring: '..6...6...6...6.', shaker: '4243424342434243', open: '..5...5...5...5.' },
  },
  bands: {
    rain: { drums: 'drops', chords: ['long', 'piano'], lead: 'softpluck', second: 'harmonium', drone: true, mix: { lead: 1.1, perc: 1.3 } },
    lofi: { drums: 'dusty', bass: ['R......O..F...A.|R......R..F..OA.', 'upright'], chords: ['charleston', 'piano'], lead: 'softpluck', second: 'harmonium' },
    bellows: { drums: 'porch', bass: ['two', 'upright'], chords: ['skank', 'guitar'], lead: 'harmonium', second: 'sitar' },
    hum: { drums: 'dusty', bass: ['half', 'upright'], chords: ['long', 'piano'], lead: 'harmonium', double: ['softpluck', 0], second: 'santoor', mix: { lead: 0.85 } },
    window: { drums: 'porch', bass: ['half', 'upright'], chords: ['long', 'organ'], lead: 'bansuri', second: 'softpluck', mix: { lead: 0.85, chords: 0.85 } },
    string: { drums: 'tabla', bass: ['two', 'upright'], chords: ['charleston', 'piano'], lead: 'sitar', second: 'harmonium', mix: { lead: 1.1, drums: 1.15 } },
    bucket: { drums: 'drops', lead: 'softpluck', second: 'harmonium', drone: true, mix: { drums: 1.3, perc: 1.4, lead: 1.35, second: 1.25, drone: 1.3 } },
    step: { drums: 'puddle', bass: ['film', 'growl'], chords: ['skank', 'organ'], lead: 'softpluck', double: ['sitar', 0], second: 'harmonium' },
    crowd: { drums: 'puddle', bass: ['funk', 'growl'], chords: ['offbeat', 'guitar'], lead: 'harmonium', under: 'harmonium', second: 'santoor', arp: ['0.1.2.1.', 'santoor'] },
    lane: { drums: 'dholak', bass: ['film', 'upright'], chords: ['charleston', 'piano'], lead: 'sitar', second: 'harmonium', echo: true, mix: { lead: 1.15, drums: 1.15, chords: 1.2 } },
    sky: { drums: 'half', bass: ['half', 'growl'], chords: ['long', 'strings'], lead: 'bansuri', double: ['harmonium', -12], second: 'sitar' },
    flood: { drums: 'burst', bass: ['run', 'growl'], chords: ['pump', 'stab'], lead: 'sitar', double: ['harmonium', 0], under: 'horn', second: 'santoor', arp: ['0121', 'chip'] },
    pour: { drums: 'spill', bass: ['gallop', 'growl'], chords: ['offbeat', 'stab'], lead: 'harmonium', double: ['horn', -12], second: 'sitar', arp: ['0121', 'santoor'] },
    thunder: { drums: 'spill', bass: ['pulse', 'synth'], chords: ['long', 'strings'], lead: 'strings', double: ['horn', -12], second: 'sitar', arp: ['0121', 'chip'] },
    sheet: { drums: 'burst', bass: ['gallop', 'slap'], chords: ['skank', 'organ'], lead: 'santoor', double: ['softpluck', 0], under: 'reed', second: 'horn' },
    lamp: { drums: 'drops', bass: ['half', 'upright'], chords: ['long', 'harmonium'], lead: 'softpluck', second: 'bansuri', drone: true },
    late: { drums: 'dub', bass: ['dub', 'upright'], chords: ['skank', 'piano'], lead: 'harmonium', second: 'softpluck', drone: true, mix: { drums: 0.7 } },
    sill: { drums: 'porch', bass: ['two', 'upright'], chords: ['long', 'piano'], lead: 'whistle', double: ['softpluck', -12], second: 'harmonium' },
  },
  play: {
    calm: 'intro:rain hook:lofi verse:bellows chorus:hum bucket:bucket hook:string bridge:window gutters:lofi chorus:sill',
    chase: 'hook:step verse:lane chorus:crowd gutters:step bridge:sky home:crowd bucket:string hook:lane chorus:step',
    boil: 'chorus:pour hook:flood gutters:sheet bridge:thunder home:pour verse:flood chorus:thunder hook:pour gutters:flood',
    night: 'chorus:late bucket:lamp hook:lofi bridge:lamp verse:late chorus:window hook:lamp',
    title: 'chorus:hum hook:rain verse:window bridge:sill hook:lofi bucket:lamp',
    mellow: 'hook:rain chorus:sill bucket:lamp verse:window bridge:hum',
    out: 'outro:rain',
  },
};
