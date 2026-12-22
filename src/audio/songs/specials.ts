import type { Song } from './song';

/** Late-shift visitors bring their own music, in the theme's key. Each is a short song that only the visitor's own special plays. */
const KEY = { scale: 'D Eb F# G A Bb C#', chords: { D: 'D2 D4 F#4 A4', Eb: 'Eb2 Eb4 G4 Bb4', G: 'G2 D4 G4 Bb4', A: 'A2 C#4 G4 A4' } };
const MARCH = 'D5 . D5 Eb5 D5 . F#5 . G5 . F#5 . Eb5 . D5 . | F#5 . F#5 G5 F#5 . A5 . Bb5 . A5 . G5 . F#5 .';

export const SPECIALS: Record<'convoy' | 'squad' | 'dogs' | 'fleet', Song> = {
  /** a wedding band that will not get out of the road */
  convoy: {
    name: 'convoy', ...KEY, bpm: { calm: 128 }, swing: 0.22,
    sections: {
      a: {
        harmony: 'D Eb | D G | D Eb | D D | D Eb | D G | D D | Eb D',
        lead: `${MARCH} | A5 . . A5 Bb5 . A5 . G5 . . G5 A5 . G5 . | F#5 . G5 . F#5 . Eb5 . D5 . . . A5 . A5 . | ${MARCH} | D6 . . C#6 . . Bb5 . A5 . . G5 . . F#5 . | G5 . F#5 . Eb5 . C#5 . D5 . . . D5 . . .`,
        second: '. . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . . | . . . . . . . . . . D6 C#6 D6 C#6 Bb5 . | . . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . . | . . . . . . . . . . D6 C#6 D6 Bb5 A5 .',
      },
      b: {
        harmony: 'G G | D D | Eb Eb | D D | G G | D D | Eb A | D D',
        lead: 'G5 . G5 A5 Bb5 . A5 . G5 . A5 . Bb5 . D6 . | A5 . F#5 . D5 . F#5 . A5 . . . A5 . . . | G5 . G5 A5 Bb5 . A5 . G5 . F#5 . Eb5 . . . | F#5 . A5 . D6 . A5 . F#5 . . . D5 . . . | G5 . G5 A5 Bb5 . A5 . G5 . A5 . Bb5 . D6 . | A5 . F#5 . D5 . F#5 . D6 . . . D6 . . . | Bb5 . A5 . G5 . Eb5 . C#5 . Eb5 . G5 . A5 . | D5 . . D5 . . D5 . D5 . . . . . . .',
        second: '. . . . . . . . . . . . . . . . | . . . . . . . . . . D5 Eb5 F#5 . . . | . . . . . . . . . . . . . . . . | . . . . . . . . . . A4 Bb4 A4 . F#4 . | . . . . . . . . . . . . . . . . | . . . . . . . . . . F#5 G5 A5 . . . | . . . . . . . . . . . . . . . . | . . . . . . . . . . A4 . C#5 . A4 .',
        stops: { 7: 'x..x..x.x.......' },
      },
      /** the band stops for breath and one reed plays to the bride */
      c: {
        harmony: 'D D | D D | G G | D D | Eb Eb | D D | A A | D D',
        lead: 'A5 . . . . . Bb5 . A5 . . . F#5 . . . | D5 . . . . . Eb5 . F#5 . . . . . . . | Bb5 . . . . . A5 . G5 . . . Bb5 . . . | A5 . . . . . . . F#5 . . . . . . . | G5 . . . . . F#5 . Eb5 . . . G5 . . . | F#5 . . . . . Eb5 . D5 . . . . . . . | C#5 . . . Eb5 . . . G5 . . . A5 . . . | F#5 . . Eb5 . . D5 . . . . . . . . -',
        second: '. . . . . . . . . . . . . . . . | . . . . . . . . . . . . A4 . D5 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . . . A4 . F#4 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . . . F#4 . A4 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . . . A4 . F#4 .',
      },
      /** half a bar each: the uncles shout, the cousins shout back */
      d: {
        harmony: 'D D | D D | Eb Eb | D D',
        lead: 'D6 . D6 . A5 . F#5 . - . . . . . . . | D6 . D6 . A5 . Bb5 . - . . . . . . . | Eb6 . Eb6 . Bb5 . G5 . - . . . . . . . | D6 . C#6 . A5 . F#5 . - . . . . . . .',
        second: '. . . . . . . . D5 . D5 . A4 . F#4 . | - . . . . . . . D5 . D5 . A4 . Bb4 . | - . . . . . . . G4 . Bb4 . Eb5 . Bb4 . | - . . . . . . . A4 . F#4 . D4 . . .',
      },
    },
    bands: {
      baraat: { drums: 'hands', bass: ['half', 'tuba'], chords: ['long', 'harmonium'], lead: 'reed', second: 'santoor' },
      lane: { drums: 'chaal', bass: ['oompah', 'tuba'], chords: ['skank', 'guitar'], lead: 'mute', second: 'horn' },
      band: { drums: 'parade', bass: ['film', 'tuba'], chords: ['offbeat', 'stab'], lead: 'horn', under: 'horn', second: 'reed', mix: { chords: 0.6 } },
      reeds: { drums: 'chaal', bass: ['oompah', 'tuba'], chords: ['offbeat', 'harmonium'], lead: 'reed', double: ['horn', -12], second: 'santoor' },
    },
    play: { calm: 'a:band d:lane b:reeds c:baraat a:reeds d:band b:lane c:reeds' },
  },
  /** a two-tone siren that knows the key */
  squad: {
    name: 'squad', ...KEY, bpm: { calm: 142 }, swing: 0,
    sections: {
      a: {
        harmony: 'D D | G G | D D | Eb Eb', lead: 'A5 . . . . . . . D5 . . . . . . . | Bb5 . . . . . . . G5 . . . . . . . | A5 . . . . . . . F#5 . . . . . . . | Bb5 . . . . . . . Eb5 . . . . . . .',
        second: 'D4 . D4 . . D4 . . . . F#4 . A4 . . . | G4 . G4 . . G4 . . . . Bb4 . G4 . . . | D4 . D4 . . D4 . . . . F#4 . A4 . . . | Eb4 . Eb4 . . Eb4 . . . . G4 . F#4 . Eb4 .',
      },
      b: {
        harmony: 'D D | G G | D D | A A', lead: 'D6 . . . . . . . A5 . . . . . . . | D6 . . . . . . . Bb5 . . . . . . . | D6 . . . . . . . F#5 . . . . . . . | C#6 . . . . . . . A5 . . . . . . .',
        second: 'D4 . D4 F#4 . D4 . . A4 . . F#4 . D4 . . | G4 . G4 Bb4 . G4 . . D5 . . Bb4 . G4 . . | D4 . D4 F#4 . D4 . . A4 . . F#4 . D4 . . | C#4 . C#4 Eb4 . G4 . . A4 . Bb4 . C#5 . . .',
      },
      /** parked round the corner with the lights off */
      c: {
        harmony: 'D D | D D | Eb Eb | D D | G G | G G | A A | A A',
        lead: 'D5 . D5 . . . F#5 . A5 . . . . . - . | . . . . G5 . F#5 . D5 . . . - . . . | Eb5 . Eb5 . . . G5 . Bb5 . . . . . - . | . . . . A5 . F#5 . D5 . . . - . . . | G5 . G5 . . . Bb5 . D6 . . . . . - . | . . . . A5 . Bb5 . G5 . . . - . . . | A5 . A5 . . . G5 . C#5 . . . . . - . | C#5 . Eb5 . G5 . A5 . C#6 . . . - . . .',
        second: '. . . . . . . . . . . . . . . . | . . . . . . . . . . . . A4 . F#4 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . . . F#4 . A4 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . . . D4 . G4 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . . . A4 . G4 .',
      },
      /** the road ahead is shut */
      d: {
        harmony: 'D Eb | D Eb | G A | D D',
        lead: 'F#5 . . A5 . . F#5 . G5 . . Bb5 . . G5 . | A5 . . F#5 . . D5 . Eb5 . . G5 . . Bb5 . | Bb5 . . G5 . . D5 . C#5 . . G5 . . A5 . | D6 . . D6 . . D6 . D6 . . . - . . .',
        second: '. . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . . | . . . . . . . . . . . . A4 . D4 .',
        stops: { 3: 'x..x..x.x.......' },
      },
    },
    bands: {
      stakeout: { drums: 'sneak', bass: ['walk', 'upright'], chords: ['charleston', 'piano'], lead: 'mute', second: 'pizz' },
      roadblock: { drums: 'funk', bass: ['funk', 'slap'], chords: ['stabs', 'horns'], lead: 'synth', double: ['horn', -12], second: 'sitar', mix: { chords: 0.7 } },
      patrol: { drums: 'rush', bass: ['run', 'growl'], chords: ['skank', 'guitar'], lead: 'twang', second: 'horn' },
      neon: { drums: 'neon', bass: ['half', 'synth'], chords: ['long', 'strings'], lead: 'siren', second: 'santoor' },
      jeep: { drums: 'squad', bass: ['run', 'growl'], lead: 'siren', second: 'horn', arp: ['0121', 'chip'], mix: { arp: 0.6 } },
      chase: { drums: 'rush', bass: ['run', 'synth'], lead: 'siren', second: 'synth', chords: ['pump', 'horns'], mix: { chords: 0.6 } },
    },
    play: { calm: 'a:jeep d:roadblock c:stakeout b:chase a:neon d:patrol c:roadblock b:jeep' },
  },
  /** howls */
  dogs: {
    name: 'dogs', ...KEY, bpm: { calm: 118 }, swing: 0.24,
    sections: {
      a: {
        harmony: 'D D | D D | Eb Eb | D D', lead: 'D5 . . . . . . . A5 . . . . . . . | . . . . . . . . . . . . . . . . | Eb5 . . . . . . . Bb5 . . . . . . . | A5 . . . F#5 . . . D5 . . . . . . .',
        second: 'D4 . . D4 . Eb4 . . D4 . . . . . . . | D4 . . D4 . Eb4 . F#4 . . Eb4 . D4 . . . | Eb4 . . Eb4 . D4 . . Eb4 . . . . . . . | D4 . . D4 . Eb4 . F#4 . . Eb4 . C#4 - . .',
      },
      b: {
        harmony: 'D D | G G | Eb Eb | D D', lead: '. . . . A5 . . . . . . . . . . . | Bb5 . . . . . . . G5 . . . . . . . | . . . . G5 . . . . . Bb5 . . . . . | A5 . . . F#5 . . . D5 . . . . . . .',
        second: 'F#4 . D4 . . . . . . . . . F#4 G4 A4 . | . . . . . . . . . . G4 . D4 . . . | G4 . Eb4 . . . . . . . . . G4 F#4 Eb4 . | D4 . . D4 . Eb4 . F#4 . . Eb4 . C#4 - . .',
      },
      /** somebody ran, so everybody runs */
      c: {
        harmony: 'D D | D D | G G | D D | Eb Eb | G G | A A | D D',
        lead: 'D5 . D5 F#5 . . A5 . . . F#5 . D5 . . . | D5 . D5 F#5 . . Bb5 . A5 . . . - . . . | G5 . G5 Bb5 . . D6 . . . Bb5 . G5 . . . | A5 . F#5 . D5 . Eb5 . F#5 . . . - . . . | Eb5 . Eb5 G5 . . Bb5 . . . G5 . Eb5 . . . | D5 . D5 G5 . . Bb5 . D6 . . . - . . . | C#6 . A5 . G5 . A5 . C#5 . . . Eb5 . G5 . | F#5 . Eb5 . D5 . . . . . . . - . . .',
        second: '. . . . . . . . . . . . . . . . | . . . . . . . . . . . . A4 . F#4 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . . . A4 Bb4 A4 F#4 | - . . . . . . . . . . . . . . . | . . . . . . . . . . . . Bb4 . G4 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . . . D4 . F#4 .',
      },
      /** one of them, on a roof, about nothing */
      d: {
        harmony: 'D D | Eb Eb | D D | A A',
        lead: 'A5 . . . . . . . . . . . . . . . | . . . . . . . . Bb5 . . . . . . . | . . . . A5 . . . . . F#5 . D5 . . . | C#5 . . . . . . . - . . . . . . .',
        second: '. . . . . . . . D4 . Eb4 . F#4 . . . | - . . . . . . . . . . . G4 . Eb4 . | - . . . . . . . . . . . . . . . | . . . . . . . . A4 . G4 . Eb4 . C#4 .',
      },
    },
    bands: {
      alley: { drums: 'gallop', bass: ['gallop', 'growl'], chords: ['skank', 'guitar'], lead: 'twang', second: 'reed' },
      run: { drums: 'chaal', bass: ['film', 'tuba'], chords: ['offbeat', 'stab'], lead: 'sitar', second: 'horn', mix: { chords: 0.7 } },
      yard: { drums: 'dub', bass: ['dub', 'growl'], chords: ['long', 'harmonium'], lead: 'howl', second: 'bansuri' },
      pack: { drums: 'stomp', bass: ['stomp', 'growl'], chords: ['offbeat', 'stab'], lead: 'howl', second: 'reed', mix: { chords: 0.6 } },
      moon: { drums: 'dholak', bass: ['stomp', 'upright'], chords: ['long', 'organ'], lead: 'howl', second: 'twang' },
    },
    play: { calm: 'a:pack c:alley b:moon d:yard b:pack c:run a:moon d:moon' },
  },
  /** on tiptoe */
  fleet: {
    name: 'fleet', ...KEY, bpm: { calm: 122 }, swing: 0.24,
    sections: {
      a: {
        harmony: 'D D | A A | D D | Eb D', lead: 'D5 . . Eb5 . . F#5 . . . Eb5 . D5 . . . | C#5 . . D5 . . Eb5 . . . D5 . C#5 . . . | D5 . . Eb5 . . F#5 . A5 . . Bb5 . . A5 . | G5 . F#5 . Eb5 . C#5 . D5 . . . . . D6 .',
        second: '. . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . . | . . . . . . . . . . A4 . F#4 . D4 .',
      },
      b: {
        harmony: 'D D | G G | A A | D D', lead: 'A5 . . Bb5 . . A5 . . . F#5 . D5 . . . | G5 . . Bb5 . . A5 . . . G5 . Eb5 . . . | A5 . . G5 . . Eb5 . . . D5 . C#5 . . . | D5 . Eb5 . F#5 . G5 . A5 . . . . . D6 .',
        second: '. . . . . . . . . . . . . . D4 . | . . . . . . . . . . . . . . G4 . | . . . . . . . . . . . . . . A4 . | . . . . . . . . . . F#4 . A4 . . .',
      },
      /** seen: off down the lane with the bag */
      c: {
        harmony: 'G G | D D | Eb Eb | D D | G G | D D | A A | D D',
        lead: 'D6 . Bb5 . G5 . Bb5 . D6 . . . . . . . | A5 . F#5 . D5 . F#5 . A5 . . . - . . . | Bb5 . G5 . Eb5 . G5 . Bb5 . . . . . . . | A5 . . G5 . . F#5 . D5 . . . - . . . | G5 . . A5 . . Bb5 . D6 . . Bb5 . . G5 . | F#5 . . G5 . . A5 . D6 . . . - . . . | C#6 . Bb5 . A5 . G5 . A5 . G5 . Eb5 . C#5 . | D5 . . D5 . . D5 . D5 . . . - . . .',
        second: '. . . . . . . . . . . . . . . . | . . . . . . . . . . . . A4 . F#4 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . . . F#4 . A4 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . . . D5 . A4 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . . . D4 . F#4 .',
        stops: { 7: 'x..x..x.x.......' },
      },
      /** behind a parked van, not breathing */
      d: {
        harmony: 'D D | D D | Eb Eb | D D',
        lead: '. . . . D5 . . . . . . . A4 . . . | . . . . Eb5 . . . D5 . . . - . . . | . . . . G5 . . . . . . . Eb5 . . . | . . . . F#5 . . . D5 . . . - . . .',
        second: '. . . . . . . . . . . . . . . . | . . . . . . . . . . . . F#4 . A4 . | - . . . . . . . . . . . . . . . | . . . . . . . . . . . . A4 . D5 .',
      },
    },
    bands: {
      dash: { drums: 'cabaret', bass: ['walk', 'slap'], chords: ['skank', 'guitar'], lead: 'santoor', second: 'mute' },
      hop: { drums: 'disco', bass: ['disco', 'synth'], chords: ['offbeat', 'piano'], lead: 'synth', second: 'strings' },
      dark: { drums: 'air', bass: ['tiptoe', 'upright'], chords: ['long', 'organ'], lead: 'whistle', second: 'pizz' },
      toes: { drums: 'sneak', bass: ['tiptoe', 'growl'], chords: ['offbeat', 'stab'], lead: 'pizz', second: 'reed', mix: { chords: 0.9 } },
      hats: { drums: 'brush', bass: ['walk', 'upright'], chords: ['charleston', 'piano'], lead: 'mute', second: 'pizz' },
    },
    play: { calm: 'a:toes c:dash b:hats d:dark b:toes c:hop a:hats d:toes' },
  },
};
