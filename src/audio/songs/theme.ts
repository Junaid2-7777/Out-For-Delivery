import type { Song } from './song';

/**
 * Out for Delivery: the game's own tune. D with a flat second and a raised seventh, the bright, slightly
 * crooked colour of Bhairav, played by a street band. The hook is two bars long and everybody knows it;
 * the chorus is the line to hum.
 */
const HOOK = 'D5 . . D5 . . F#5 . A5 . . G5 . F#5 . . | Eb5 . F#5 . D5 . . . . . . . . . . .';
const HUM = 'A5 . . . . . Bb5 . A5 . G5 . F#5 . . . | G5 . . . F#5 . Eb5 . D5 . . . . . . .';

export const THEME: Song = {
  name: 'theme',
  scale: 'D Eb F# G A Bb C#',
  bpm: { calm: 114, chase: 126, boil: 138, night: 112, title: 108, mellow: 100 },
  swing: { calm: 0.2, chase: 0.17, boil: 0.08, night: 0.17, title: 0.2, mellow: 0.17 },
  chords: { D: 'D2 D4 F#4 A4', Eb: 'Eb2 Eb4 G4 Bb4', G: 'G2 D4 G4 Bb4', A: 'A2 C#4 G4 A4', F: 'F#2 C#4 F#4 A4' },
  drone: 'A3 D4 D4 D3',
  sections: {
    intro: {
      harmony: 'D D | D D | D D | Eb D',
      lead: ['. . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . A4 C#5 | D5 . . . . . F#5 . A5 . . . G5 . . . | Eb5 . . . F#5 . . . D5 . . . . . . .',
        '. . . . . . . . A4 . . . Bb4 . . . | A4 . . . . . . . . . . . . . A4 C#5 | D5 . . . . . F#5 . A5 . . . G5 . . . | Eb5 . . . F#5 . . . D5 . . . . . . .'],
    },
    hook: {
      harmony: 'D D | Eb D | D D | Eb A | D D | Eb D | G G | A D',
      lead: [`${HOOK} | ${HOOK} | ${HOOK} | D5 . . D5 . . G5 . Bb5 . . A5 . G5 . . | A5 . G5 . C#5 . Eb5 . D5 . . . . . . .`,
        `${HOOK} | D5 . . D5 . . F#5 . A5 . . Bb5 . A5 . . | G5 . F#5 . Eb5 . . . C#5 . . . . . . . | ${HOOK} | D5 . . D5 . . G5 . Bb5 . . D6 . Bb5 . . | A5 . G5 . Eb5 . C#5 . D5 . . . . . . .`],
      second: '. . . . . . . . . . . . . . . . | . . . . . . . . A4 . Bb4 . A4 . F#4 . | . . . . . . . . . . . . . . . . | . . . . . . . . A4 . . Bb4 . . C#5 - | ' +
        '. . . . . . . . . . . . . . . . | . . . . . . . . A4 . Bb4 . A4 . F#4 . | . . . . . . . . . . . . . . . . | . . . . . . . . . . F#4 . A4 . D5 .',
    },
    verse: {
      harmony: 'D D | D D | Eb Eb | D D | G G | D D | Eb A | D D',
      lead: ['D5 . D5 Eb5 F#5 . D5 . F#5 . G5 . F#5 . . . | . . F#5 G5 A5 . F#5 . . . . . D5 . . . | Eb5 . Eb5 F#5 G5 . Eb5 . G5 . A5 . Bb5 . . . | A5 . G5 . F#5 . Eb5 . D5 . . . . . A4 . | ' +
        'G5 . G5 A5 Bb5 . G5 . Bb5 . A5 . G5 . . . | . . F#5 G5 A5 . F#5 . D5 . . . . . . . | Eb5 . G5 . Bb5 . G5 . A5 . G5 . Eb5 . C#5 . | D5 . . D5 . . D5 . D5 . . . . . . .',
      'D5 . . . D5 Eb5 F#5 . . . D5 . F#5 . . . | A5 . . . . . F#5 . D5 . . . . . . . | G5 . . . G5 A5 Bb5 . . . G5 . Eb5 . . . | F#5 . Eb5 . D5 . . . . . A4 . D5 . F#5 . | ' +
        'G5 . . . G5 A5 Bb5 . . . D6 . Bb5 . . . | A5 . . . . . F#5 . D5 . . . . . F#5 . | G5 . G5 . Eb5 . G5 . A5 . A5 . G5 . C#5 . | D5 . . D5 . . F#5 . D5 . . . . . . .'],
      second: '. . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . A4 Bb4 | . . . . . . . . . . . . . . . . | . . . . . . . . . . F#4 G4 A4 . . . | ' +
        '. . . . . . . . . . . . . . . . | . . . . . . . . . . A4 . Bb4 . A4 F#4 | . . . . . . . . . . . . . . . . | . . . . . . . . . . A4 . C#5 . A4 .',
    },
    chorus: {
      harmony: 'D D | Eb D | D A | D D | D D | Eb D | G G | A D',
      lead: [`${HUM} | A5 . . . . . Bb5 . C#6 . . . D6 . . . | D6 . . . C#6 . Bb5 . A5 . . . . . . . | A5 . . . . . Bb5 . A5 . G5 . F#5 . . . | G5 . . . F#5 . Eb5 . D5 . . . . . D5 Eb5 | G5 . . G5 . . F#5 . G5 . . . Bb5 . . . | A5 . . G5 . . Eb5 . D5 . . . . . . .`,
        `${HUM} | A5 . . . . . D6 . C#6 . . . A5 . . . | Bb5 . . . A5 . G5 . F#5 . . . . . . . | A5 . . . . . Bb5 . A5 . G5 . F#5 . . . | G5 . . . F#5 . Eb5 . D5 . . . . . D5 Eb5 | G5 . . A5 . . Bb5 . D6 . . . Bb5 . . . | A5 . . G5 . . C#5 . D5 . . . . . . .`],
      second: '. . . . . . . . . . . . . . A4 Bb4 | . . . . . . . . . . A4 . Bb4 . A4 . | . . . . . . . . . . . . . . . . | . . . . . . . . . . A4 . F#4 . D4 . | ' +
        '. . . . . . . . . . . . . . A4 Bb4 | . . . . . . . . . . A4 . Bb4 . A4 . | . . . . . . . . . . . . . . . . | . . . . . . . . . . F#4 . A4 . D5 .',
    },
    bridge: {
      harmony: 'G G | D D | Eb Eb | A A | G G | F F | Eb Eb | A A',
      lead: 'G5 . . . . . Bb5 . A5 . . . G5 . . . | F#5 . . . . . D5 . . . . . . . . . | G5 . . . . . Eb5 . Bb5 . . . G5 . . . | A5 . . . . . . . . . . . . . . . | ' +
        'Bb5 . . . A5 . G5 . D5 . . . G5 . . . | A5 . . . . . F#5 . C#6 . . . A5 . . . | Bb5 . . . A5 . G5 . Eb5 . . . G5 . . . | A5 . . . G5 . Eb5 . C#5 . . . . . . .',
      second: '. . . . . . . . . . . . . . . . | . . . . . . . . A4 . F#4 . A4 . D5 . | . . . . . . . . . . . . . . . . | . . . . . . . . C#5 . Eb5 . F#5 . G5 . | ' +
        '. . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . . | . . . . . . . . . . A4 . C#5 . Eb5 .',
    },
    solo: {
      harmony: 'D D | Eb D | D D | Eb A | D D | Eb D | G G | A D',
      lead: 'D5 Eb5 F#5 G5 A5 . F#5 . D5 . F#5 . A5 . . . | G5 F#5 Eb5 . G5 . Bb5 . A5 G5 F#5 Eb5 D5 . . . | D5 . A5 . A5 Bb5 A5 . F#5 . A5 . D6 . . . | Bb5 . A5 G5 . G5 . Eb5 C#5 . Eb5 . G5 . A5 . | ' +
        'D6 . D6 C#6 Bb5 . A5 . A5 Bb5 A5 G5 F#5 . D5 . | Eb5 F#5 G5 A5 Bb5 . G5 . F#5 . Eb5 . D5 . . . | G5 . Bb5 . D6 . Bb5 . G5 A5 Bb5 A5 G5 . F#5 . | A5 . G5 . Eb5 . C#5 . D5 . . D5 . . D5 .',
      second: '. . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . A4 . | D4 . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . . | ' +
        '. . . . . . . . . . . . . . . . | . . . . . . . . . . . . A4 . F#4 . | D4 . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . .',
    },
    /** the band shouts, one player answers */
    shout: {
      harmony: 'D D | D D | D D | D D | Eb Eb | Eb Eb | A A | A A',
      lead: 'D5 . D5 . . D5 . . F#5 . . . - . . . | . . . . . . . . . . . . . . . . | D5 . D5 . . D5 . . A5 . . . - . . . | . . . . . . . . . . . . . . . . | ' +
        'Eb5 . Eb5 . . Eb5 . . G5 . . . - . . . | . . . . . . . . . . . . . . . . | C#5 . C#5 . . C#5 . . A5 . . . - . . . | A5 G5 F#5 Eb5 D5 C#5 Bb4 A4 - . . . . . . .',
      second: '. . . . . . . . . . . . . . . . | A4 . Bb4 . A4 . F#4 . D4 . . . F#4 . A4 . | . . . . . . . . . . . . . . . . | D5 . Eb5 . D5 . Bb4 . A4 . . . A4 . . . | ' +
        '. . . . . . . . . . . . . . . . | Bb4 . A4 . G4 . F#4 . Eb4 . . . G4 . Bb4 . | . . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . .',
      stops: { 7: 'x.......x.......' },
    },
    /** almost nothing: a flute, open strings and hands */
    air: {
      harmony: 'D D | D D | Eb Eb | D D | G G | F F | Eb Eb | A A',
      lead: 'D5 . . . . . . . . . Eb5 . F#5 . . . | A5 . . . . . . . . . G5 . F#5 . . . | G5 . . . . . . . . . F#5 . Eb5 . . . | D5 . . . . . . . . . . . A4 . . . | ' +
        'Bb4 . . . D5 . . . G5 . . . . . F#5 . | A5 . . . . . . . . . F#5 . C#5 . . . | Eb5 . . . . . G5 . Bb5 . . . . . G5 . | A5 . . . . . . . - . . . . . . .',
      second: '. . . . . . . . . . . . . . . . | . . . . . . D4 . F#4 . A4 . D5 . . . | . . . . . . . . . . . . . . . . | . . . . . . . . F#4 . G4 . A4 . . . | ' +
        '. . . . . . . . . . . . . . . . | . . . . . . F#4 . A4 . C#5 . F#5 . . . | . . . . . . . . . . . . . . . . | . . . . . . . . A4 Bb4 C#5 D5 Eb5 F#5 G5 A5',
    },
    /** the hook in two voices, and everybody stops together */
    home: {
      harmony: 'D D | Eb D | G Eb | A D',
      lead: `${HOOK} | Bb5 . . Bb5 . . G5 . G5 . . F#5 . Eb5 . . | C#5 . . Eb5 . . C#5 . D5 . . . D6 . . .`,
      second: 'D4 . . D4 . . F#4 . A4 . . G4 . F#4 . . | . . . . . . . . A4 . Bb4 . A4 . F#4 . | Bb4 . . Bb4 . . G4 . G4 . . F#4 . Eb4 . . | C#4 . . Eb4 . . C#4 . D4 . . . D5 . . .',
      stops: { 3: 'x..x..x.x.......' },
    },
    outro: {
      harmony: 'D D | Eb D | G A | D D',
      lead: `${HOOK} | G5 . . . . . Bb5 . A5 . . . G5 . . . | D5 . . . . . . . . . . . . . . .`,
      second: '. . . . . . . . . . . . . . . . | . . . . . . . . A4 . Bb4 . A4 . F#4 . | . . . . . . . . . . . . . . . . | . . . . . . A4 . F#4 . . . D4 . . .',
      stops: { 3: 'x...............' },
    },
  },
  licks: ['. . . . . . . . . . A4 Bb4 A4 . F#4 .', '. . . . . . . . . . D5 . A4 . . .', '. . . . . . . . . . Bb4 A4 G4 . Eb4 .', '. . . . . . . . . . G4 . Bb4 . D5 .', '. . . . . . . . . . C#5 . A4 . G4 .'],
  bands: {
    thin: { drums: 'tabla', bass: ['half', 'growl'], chords: ['long', 'harmonium'], lead: 'softpluck', second: 'reed', drone: true },
    light: { drums: 'folk', bass: ['film', 'growl'], chords: ['offbeat', 'stab'], lead: 'pluck', second: 'reed', mix: { chords: 0.6, second: 0.7 } },
    strum: { drums: 'dholak', bass: ['two', 'upright'], chords: ['skank', 'guitar'], lead: 'banjo', second: 'bansuri', mix: { second: 0.9 } },
    sung: { drums: 'dholak', bass: ['film', 'growl'], chords: ['offbeat', 'piano'], lead: 'pluck', double: ['whistle', 0], second: 'reed' },
    club: { drums: 'cabaret', bass: ['walk', 'upright'], chords: ['charleston', 'organ'], lead: 'mute', second: 'santoor' },
    strung: { drums: 'garba', bass: ['film', 'growl'], chords: ['offbeat', 'guitar'], lead: 'santoor', second: 'reed', echo: true },
    air: { drums: 'air', chords: ['long', 'harmonium'], lead: 'bansuri', second: 'sitar', drone: true },
    full: { drums: 'chase', bass: ['film', 'growl'], chords: ['offbeat', 'stab'], lead: 'pluck', under: 'pluck', echo: true, second: 'reed' },
    brass: { drums: 'chaal', bass: ['film', 'growl'], chords: ['offbeat', 'stab'], lead: 'pluck', double: ['horn', -12], second: 'reed' },
    disco: { drums: 'disco', bass: ['disco', 'slap'], chords: ['skank', 'stab'], lead: 'synth', second: 'strings', arp: ['0121', 'chip'] },
    twang: { drums: 'surf', bass: ['surf', 'growl'], chords: ['long', 'organ'], lead: 'twang', second: 'reed' },
    hall: { drums: 'chase', bass: ['film', 'growl'], chords: ['long', 'strings'], lead: 'reed', under: 'strings', second: 'pluck' },
    hands: { drums: 'hands', bass: ['half', 'growl'], chords: ['long', 'harmonium'], lead: 'sitar', second: 'bansuri', drone: true },
    call: { drums: 'chaal', bass: ['film', 'tuba'], lead: 'horn', under: 'horn', second: 'sitar', chords: ['offbeat', 'stab'], mix: { second: 1.3 } },
    fire: { drums: 'boil', bass: ['film', 'growl'], chords: ['offbeat', 'stab'], lead: 'pluck', double: ['horn', -12], under: 'horn', second: 'reed', arp: ['0121', 'chip'] },
    blaze: { drums: 'boil', bass: ['gallop', 'slap'], chords: ['pump', 'horns'], lead: 'synth', double: ['pluck', 0], second: 'reed', arp: ['0121', 'chip'] },
    run: { drums: 'rush', bass: ['gallop', 'synth'], chords: ['pump', 'stab'], lead: 'sitar', double: ['pluck', 0], second: 'horn', arp: ['0121', 'chip'] },
    riders: { drums: 'gallop', bass: ['gallop', 'growl'], chords: ['long', 'strings'], lead: 'twang', double: ['horn', -12], second: 'reed', arp: ['0121', 'chip'] },
    dusk: { drums: 'half', bass: ['half', 'growl'], chords: ['long', 'stab'], lead: 'softpluck', double: ['whistle', 0], second: 'reed', drone: true },
    lamp: { drums: 'dub', bass: ['dub', 'growl'], chords: ['skank', 'organ'], lead: 'mute', second: 'santoor', drone: true },
    late: { drums: 'tabla', bass: ['half', 'upright'], chords: ['long', 'piano'], lead: 'bansuri', second: 'sitar', drone: true },
    whistle: { drums: 'half', bass: ['half', 'growl'], chords: ['long', 'stab'], lead: 'whistle', second: 'reed', drone: true, mix: { drums: 0.6 } },
    porch: { drums: 'dholak', bass: ['two', 'upright'], chords: ['skank', 'guitar'], lead: 'whistle', double: ['softpluck', -12], second: 'reed', drone: true, mix: { drums: 0.7 } },
    quiet: { drums: 'soft', bass: ['half', 'growl'], chords: ['long', 'stab'], lead: 'softpluck', second: 'reed', drone: true, mix: { lead: 0.75, second: 0.6 } },
    paper: { drums: 'brush', bass: ['two', 'upright'], chords: ['long', 'piano'], lead: 'mute', second: 'santoor', mix: { drums: 0.7 } },
    tea: { drums: 'air', bass: ['half', 'upright'], chords: ['long', 'harmonium'], lead: 'bansuri', second: 'softpluck', drone: true },
  },
  play: {
    calm: 'intro:thin hook:light verse:strum chorus:sung bridge:hall hook:club air:air verse:strung chorus:light',
    chase: 'hook:full verse:disco chorus:brass shout:call bridge:hall solo:strung home:full air:hands hook:twang verse:full chorus:hall',
    boil: 'chorus:fire hook:blaze shout:call solo:run bridge:riders home:fire verse:blaze chorus:fire+2 hook:riders',
    night: 'chorus:dusk hook:lamp verse:late bridge:dusk air:air chorus:lamp hook:dusk',
    title: 'chorus:whistle hook:porch verse:late bridge:whistle chorus:porch air:air hook:whistle',
    mellow: 'hook:quiet chorus:paper verse:tea bridge:quiet hook:paper air:tea',
    out: 'outro:light',
  },
};
