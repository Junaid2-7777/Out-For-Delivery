/** Builders for the sheets that slide over the poster or the street: settings, pause and the first question. */
import type { Settings } from '../types';
import type { LiveGoal } from '../play/progress-goals';
import { PORTRAIT, scooterIcon } from './art';
import { el } from './dom';
import { goalLine } from './cards';
import { TINT, type Tab } from './press';

/** The shared sheet: a plate of the tab's ink, then paper over it, both cut on the same diagonal. */
export const pressSheet = (tab: Tab, title: string, body: string, wide = false): HTMLElement =>
  el(`<div class="pr${wide ? ' wide' : ''}" role="dialog" aria-label="${title}" style="--tint:${tab === 'settings' ? '#ff2e74' : TINT[tab]}"><div class="pr-k"></div><div class="pr-p"><h2>${title}</h2>${body}</div></div>`);
export const goBtn = (id: string, body: string, alt = false): string => `<button tabindex="-1" data-k="${id}" class="pr-go${alt ? ' alt' : ''}">${body}</button>`;

/** Left and right change a row; up and down move between rows. */
export function settingsForm(s: Settings, set: (s: Settings) => void, back: () => void): { root: HTMLElement; rows: HTMLElement[][]; change(row: number, d: number): void } {
  const root = pressSheet('settings', 'Settings', `<div class="pr-rows"></div><div class="pr-foot">${goBtn('back', 'Done')}</div>`);
  const box = root.querySelector('.pr-rows')!, rows: HTMLElement[][] = [], fns: ((d: number) => void)[] = [];
  const row = (label: string, body: () => string, now: () => string, fn: (d: number) => void) => {
    const b = el(`<button tabindex="-1" class="pr-row"><span>${label}</span><span class="val"></span></button>`), val = b.lastElementChild!;
    const paint = () => { val.innerHTML = body(); b.setAttribute('aria-label', `${label}: ${now()}`); };
    b.onclick = (e) => { const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-n]'); fn(cell ? +cell.dataset.n! + 100 : 1); set({ ...s }); paint(); };
    paint(); box.append(b); rows.push([b]); fns.push((d) => { fn(d); set({ ...s }); paint(); });
  };
  const level = (k: 'volume' | 'music') => row(k === 'volume' ? 'Volume' : 'Music', () => `<span class="bars">${Array.from({ length: 10 }, (_, i) => `<i data-n="${i + 1}" class="${s[k] * 10 > i + 0.5 ? 'f' : ''}"></i>`).join('')}</span>`, () => `${Math.round(s[k] * 10)} of 10`,
    (d) => { const now = Math.round(s[k] * 10); s[k] = (d > 50 ? (now === d - 100 && now === 1 ? 0 : d - 100) : Math.max(0, Math.min(10, now + d))) / 10; });
  const tick = (k: 'shake' | 'slowmo' | 'reducedMotion', label: string) => row(label, () => `<span class="tick ${s[k] ? 'f' : ''}">${s[k] ? 'On' : 'Off'}</span>`, () => (s[k] ? 'on' : 'off'), () => { s[k] = !s[k]; });
  level('volume'); level('music'); tick('shake', 'Screen shake'); tick('slowmo', 'Slow motion'); tick('reducedMotion', 'Reduced motion');
  const Q = ['auto', 'low', 'medium', 'high'] as const;
  row('Quality', () => `<span class="opts">${Q.map((q, i) => `<i data-n="${i}" class="${q === s.quality ? 'f' : ''}">${q}</i>`).join('')}</span>`, () => s.quality, (d) => { s.quality = d > 50 ? Q[d - 100] : Q[(Q.indexOf(s.quality) + d + 4) % 4]; });
  const done = root.querySelector<HTMLElement>('[data-k=back]')!; done.onclick = back; rows.push([done]);
  return { root, rows, change: (r, d) => fns[r]?.(d) };
}

/** Asked once, before the very first ride. */
export function firstRide(): HTMLElement {
  return el(`<div class="pr ask" role="dialog" aria-label="First shift?"><button tabindex="-1" class="a" data-k="learn"><i></i><em class="ask-four">${(['dogs', 'cop', 'uncle', 'rival'] as const).map((k) => PORTRAIT[k]).join('')}</em><span><b>Show me how</b><small>A nine second tour, then hints as you ride.</small></span></button><button tabindex="-1" class="b" data-k="ride"><i></i><em class="ask-go">${scooterIcon}</em><span><b>Just ride</b><small>No hints. How to play has them for later.</small></span></button><h2>First shift?</h2></div>`);
}

export function pauseScreen(goals: readonly LiveGoal[]): HTMLElement {
  const b = (id: string, t: string) => `<button tabindex="-1" data-k="${id}">${t}</button>`;
  return el(`<div class="pz screen" role="dialog" aria-label="Paused"><div class="pz-k"></div><div class="pz-p"><h1>Paused</h1><small>Your order is getting cold.</small><div class="pz-menu">${b('resume', 'Resume')}${b('map', 'City map')}${b('howto', 'How to play')}${b('restart', 'Restart shift')}${b('settings', 'Settings')}${b('title', 'Quit to title')}</div>${goals.length ? `<div class="pz-goals"><b>Shift goals</b>${goals.map(goalLine).join('')}</div>` : ''}</div></div>`);
}
