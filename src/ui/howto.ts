/** One illustrated sheet with every rule on it. Reached from the title and from pause. */
import type { ChaserKind } from '../types';
import { KIND_COLOUR, PORTRAIT } from './art';
import { isCoarse } from './dom';
import { goBtn, pressSheet } from './screens';

const FOES: [ChaserKind, string, string, string][] = [
  ['dogs', 'Street dogs', 'They bite the food', 'Honk and they jump back. Outrun them and they go home.'],
  ['cop', 'Traffic cop', 'Stop near him, busted', 'Never stand still. Drift, then let go to kick free.'],
  ['uncle', 'Angry uncle', 'He rams your scooter', 'He cannot turn. Dodge late and let him find a wall.'],
  ['rival', 'Rival rider', 'He steals the bag', 'Chase him and ram him. The bag comes back.'],
];
const k = (...s: string[]): string => s.map((x) => `<kbd>${x}</kbd>`).join('');
const CONTROLS: [string, string, string, string][] = [
  ['Steer wide bends', k('A', 'D'), 'Slide left thumb', 'Left stick'], ['Drift sharp corners', k('Space'), 'Drift', 'A or RT'], ['Brake', k('S'), 'Brake', 'B or LT'],
  ['Horn', k('Q'), 'Horn', 'X'], ['Use upgrade', k('E'), 'Round badge', 'Y or RB'], ['City map', k('N'), 'In pause', 'Press right stick'], ['Pause', k('Esc'), 'Top corner', 'Start'], ['Restart', k('R'), 'In pause', 'Back'],
];

export function howtoSheet(back: () => void, replay: (() => void) | null): { root: HTMLElement; rows: HTMLElement[][]; box: HTMLElement } {
  const c = isCoarse(), me = (i: number) => (i === (c ? 1 : 0) ? ' class="me"' : i === 2 ? ' class="pad"' : '');
  const fact = (b: string, p: string) => `<div class="hp-fact"><b>${b}</b><p>${p}</p></div>`;
  const root = pressSheet('howto', 'How to play', `<p class="hp-lead">Follow the pink arrows. Hold drift for sharp corners. Deliver on time. Do not get caught.</p>
    <div class="hp-foes">${FOES.map(([id, n, does, beat]) => `<div class="hp-foe" style="--kc:${KIND_COLOUR[id]}"><i>${PORTRAIT[id]}</i><div><b>${n}</b><p>${does}. ${beat}</p></div></div>`).join('')}</div>
    <div class="hp-low"><div><h3>Controls</h3><table class="hp-keys"><tr><th></th><th${me(0)}>Keyboard</th><th${me(1)}>Touch</th><th${me(2)}>Gamepad</th></tr>${CONTROLS.map(([a, ...r]) => `<tr><td>${a}</td>${r.map((x, i) => `<td${me(i)}>${x}</td>`).join('')}</tr>`).join('')}</table></div>
    <div><h3>The rules</h3>
      ${fact('Heat brings chasers', 'Time, deliveries and red lights raise it.')}
      ${fact('The multiplier is your pay', 'Close calls, drifts and wrecks raise it. A crash or a bite halves the gain. Deliver to bank it.')}
      ${fact('Deliver, then pick an upgrade', `Some work on their own. The rest wait for ${c ? 'the round badge' : '<kbd>E</kbd>'}.`)}
      ${fact('Three ways to lose', 'Lose three scooter bars, get busted, or fail three orders.')}
    </div></div><div class="pr-foot">${goBtn('back', 'Got it')}${replay ? goBtn('replay', 'Show me how again', true) : ''}</div>`, true);
  const b = root.querySelector<HTMLElement>('[data-k=back]')!, r = root.querySelector<HTMLElement>('[data-k=replay]');
  b.onclick = back; if (r && replay) r.onclick = replay;
  return { root, rows: [r ? [b, r] : [b]], box: root.querySelector<HTMLElement>('.pr-p')! };
}
