/** Builders for the still screens: title, settings and pause. */
import type { Settings } from '../types';
import { dayKey, type Store } from '../save/store';
import { logo } from './art';
import { el } from './dom';
import { goalLine, titleCard } from './cards';
import { cardState } from '../play/progress';
import type { LiveGoal } from '../play/progress-goals';
import { riddenToday, streakNow } from '../play/progress-run';
import { MODE_WORDS, esc, money } from './words';

const btn = (id: string, body: string, cls = ''): string => `<button tabindex="-1" data-k="${id}" class="${cls}">${body}</button>`;
const keys = (list: [string, string][]): string => list.map(([k, w]) => `<span>${k.split(' ').map((x) => `<kbd>${x}</kbd>`).join('')}${w}</span>`).join('');

export function titleScreen(store: Store): HTMLElement {
  const d = store.data, now = new Date(), ridden = riddenToday(store), streak = streakNow(store), best = d.best.shift ?? 0, rush = d.best.rush ?? 0;
  const ticket = (id: 'daily' | 'rush' | 'free', stub: string, foot: string) => btn(id, `<span class="stub">${stub}</span><span class="tk"><b>${MODE_WORDS[id][0]}</b><span>${id === 'daily' && d.daily?.date === dayKey() ? esc(d.daily.headline) : MODE_WORDS[id][1]}</span><em>${foot}</em></span>`, 'ticket');
  return el(`<div class="title screen">
    <div class="t-logo" data-k="logo">${logo()}</div>
    <p class="tagline" data-k="tag">The food is hot. The city is not happy.</p>
    <div class="t-main">${btn('shift', '<span>Start shift</span>', 'big')}${titleCard(cardState(d.lifetime), d.rating, best)}</div>
    <div class="tickets" data-k="tickets">${ticket('daily', `<small>${now.toLocaleDateString('en-GB', { month: 'short' })}</small>${now.getDate()}`, ridden ? `Rs ${money(d.dailyRun!.earnings)}. Now practice` : streak ? `${streak} day streak. Keep it` : 'One scored try')}${ticket('rush', '<small>pay</small>x2', rush ? `Best Rs ${money(rush)}` : 'Best not set')}${ticket('free', '<small>heat</small>0', 'Nothing is scored')}</div>
    <div class="strip" data-k="strip"><div class="keys">${keys([['A D', 'steer'], ['Space', 'drift'], ['S', 'brake'], ['Q', 'horn'], ['E', 'use'], ['R', 'restart']])}</div><div class="strip-btns">${btn('howto', 'How to play', 'plain')}${btn('settings', 'Settings', 'plain')}</div></div>
  </div>`);
}

/** Settings as a paper form. Left and right change a row; up and down move between rows. */
export function settingsForm(s: Settings, set: (s: Settings) => void, back: () => void, intro: (() => void) | null = null): { root: HTMLElement; rows: HTMLElement[][]; change(row: number, d: number): void } {
  const root = el(`<div class="form paper"><div class="paper-in"><h2>Settings</h2><div class="rows"></div>${btn('back', 'Done', 'big small')}</div></div>`);
  const box = root.querySelector('.rows')!, rows: HTMLElement[][] = [], fns: ((d: number) => void)[] = [];
  const row = (label: string, body: () => string, fn: (d: number) => void) => {
    const b = el(`<button tabindex="-1" class="set"><span>${label}</span><span class="val"></span></button>`), val = b.lastElementChild!;
    const paint = () => { val.innerHTML = body(); };
    const go = (d: number) => { fn(d); set({ ...s }); paint(); };
    b.onclick = (e) => {
      const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-n]');
      if (cell) { fn(+cell.dataset.n! + 100); set({ ...s }); paint(); } else go(e.detail ? 1 : 1);
    };
    paint(); box.append(b); rows.push([b]); fns.push(go);
  };
  const level = (k: 'volume' | 'music') => row(k === 'volume' ? 'Volume' : 'Music', () => `<span class="bars">${Array.from({ length: 10 }, (_, i) => `<i data-n="${i + 1}" class="${s[k] * 10 > i + 0.5 ? 'f' : ''}"></i>`).join('')}</span>`,
    (d) => { const now = Math.round(s[k] * 10); s[k] = (d > 50 ? (now === d - 100 && now === 1 ? 0 : d - 100) : Math.max(0, Math.min(10, now + d))) / 10; });
  const tick = (k: 'shake' | 'slowmo' | 'reducedMotion', label: string) => row(label, () => `<span class="tick ${s[k] ? 'f' : ''}">${s[k] ? 'On' : 'Off'}</span>`, () => { s[k] = !s[k]; });
  level('volume'); level('music'); tick('shake', 'Screen shake'); tick('slowmo', 'Slow motion'); tick('reducedMotion', 'Reduced motion');
  const Q = ['auto', 'low', 'medium', 'high'] as const;
  row('Quality', () => `<span class="opts">${Q.map((q, i) => `<i data-n="${i}" class="${q === s.quality ? 'f' : ''}">${q}</i>`).join('')}</span>`, (d) => { s.quality = d > 50 ? Q[d - 100] : Q[(Q.indexOf(s.quality) + d + 4) % 4]; });
  if (intro) { const b = el('<button tabindex="-1" class="set"><span>Introduction</span><span class="val"><span class="tick f">Play</span></span></button>'); b.onclick = intro; box.append(b); rows.push([b]); fns.push(() => {}); }
  const done = root.querySelector<HTMLElement>('[data-k=back]')!; done.onclick = back; rows.push([done]);
  return { root, rows, change: (r, d) => fns[r]?.(d) };
}

export function pauseScreen(goals: readonly LiveGoal[]): HTMLElement {
  return el(`<div class="pause screen"><div class="paper sheet"><div class="paper-in"><small>Your order is getting cold</small><h1>Paused</h1><div class="menu">${btn('resume', 'Resume')}${btn('map', 'City map')}${btn('howto', 'How to play')}${btn('restart', 'Restart shift')}${btn('settings', 'Settings')}${btn('title', 'Quit to title')}</div>${goals.length ? `<div class="p-goals">${goals.map(goalLine).join('')}</div>` : ''}</div></div></div>`);
}
