/** One illustrated sheet with every rule on it. Reached from the title and from pause. */
import type { ChaserKind, UpgradeId } from '../types';
import { KIND_COLOUR, PORTRAIT, UPGRADE_ART, flame } from './art';
import { el, isCoarse } from './dom';

const FOES: [ChaserKind, string, string, string][] = [
  ['dogs', 'Street dogs', 'They bite the food', 'Honk and they jump back. Outrun them and they go home.'],
  ['cop', 'Traffic cop', 'Stop near him, busted', 'Never stand still. Drift, then let go to kick free.'],
  ['uncle', 'Angry uncle', 'He rams your scooter', 'He cannot turn. Dodge late and let him find a wall.'],
  ['rival', 'Rival rider', 'He steals the bag', 'Chase him and ram him. The bag comes back.'],
];
const k = (...s: string[]): string => s.map((x) => `<kbd>${x}</kbd>`).join('');
const CONTROLS: [string, string, string, string][] = [
  ['Steer', k('A', 'D'), 'Slide left thumb', 'Left stick'], ['Drift, let go to kick', k('Space'), 'Drift', 'A or RT'], ['Brake', k('S'), 'Brake', 'B or LT'],
  ['Horn', k('Q'), 'Horn', 'X'], ['Use upgrade', k('E'), 'Round badge', 'Y or RB'], ['City map', k('N'), 'In pause', 'Press right stick'], ['Pause', k('Esc'), 'Top corner', 'Start'], ['Restart', k('R'), 'In pause', 'Back'],
];
const UPS: UpgradeId[] = ['biscuits', 'nitro', 'helmet'];

export function howtoSheet(back: () => void, replay: (() => void) | null): { root: HTMLElement; rows: HTMLElement[][]; box: HTMLElement } {
  const c = isCoarse(), me = (i: number) => (i === (c ? 1 : 0) ? ' class="me"' : i === 2 ? ' class="pad"' : '');
  const fact = (art: string, b: string, p: string) => `<div class="ht-fact"><i>${art}</i><div><b>${b}</b><p>${p}</p></div></div>`;
  const root = el(`<div class="howto paper"><div class="paper-in"><header><h2>How to play</h2><p>Follow the pink arrows. Deliver on time. Do not get caught.</p></header>
    <div class="ht-foes">${FOES.map(([id, n, does, beat]) => `<div class="ht-foe" style="--kc:${KIND_COLOUR[id]}"><i>${PORTRAIT[id]}</i><div><b>${n}</b><em>${does}</em><p>${beat}</p></div></div>`).join('')}</div>
    <div class="ht-low"><div><h3>Controls</h3><table class="ht-keys"><tr><th></th><th${me(0)}>Keyboard</th><th${me(1)}>Touch</th><th${me(2)}>Gamepad</th></tr>${CONTROLS.map(([a, ...r]) => `<tr><td>${a}</td>${r.map((x, i) => `<td${me(i)}>${x}</td>`).join('')}</tr>`).join('')}</table></div>
    <div><h3>The rules</h3><div class="ht-facts">
      ${fact(`<span class="ht-flames">${[91, 92, 93].map(flame).join('')}</span>`, 'Flames are trouble', 'More flames, more chasers. Time, deliveries and red lights light them.')}
      ${fact('<span class="ht-x">x2</span>', 'This multiplies your pay', 'Close calls, drifts and wrecks raise it. A crash or a bite halves the gain. Deliver to bank it.')}
      ${fact(`<span class="ht-up">${UPS.map((u) => `<span style="--pl:${UPGRADE_ART[u].plate}">${UPGRADE_ART[u].art}</span>`).join('')}</span>`, 'Deliver, then pick an upgrade', `Some work on their own. The rest wait for ${c ? 'the round badge' : '<kbd>E</kbd>'}.`)}
      ${fact('<span class="ht-x">3</span>', 'Three ways to lose', 'Lose three scooter bars, get busted, or fail three orders.')}
    </div></div></div>
    <div class="ht-foot"><button tabindex="-1" data-k="back" class="big small">Got it</button>${replay ? '<button tabindex="-1" data-k="replay" class="plain">Watch the intro</button>' : ''}</div></div></div>`);
  const b = root.querySelector<HTMLElement>('[data-k=back]')!, r = root.querySelector<HTMLElement>('[data-k=replay]');
  b.onclick = back; if (r && replay) r.onclick = replay;
  return { root, rows: [r ? [b, r] : [b]], box: root.querySelector<HTMLElement>('.paper-in')! };
}
