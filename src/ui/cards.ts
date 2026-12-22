/** The things worth coming back for: loyalty card, shift goals and the garage. */
import type { Store } from '../save/store';
import { UNLOCKS, STAMPS, type CardState, type Livery, type Unlock } from '../play/progress';
import type { LiveGoal } from '../play/progress-goals';
import { UPGRADE_ART, stars } from './art';
import { sMarkSmall } from './brand';
import { el } from './dom';
import { esc, money } from './words';

const INK = '#2a2050', CREAM = '#fff1d8', PINK = '#ff2e74';
const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

/** Your scooter as the camera sees it, in a given paint. */
export const scooterTop = (l: Livery): string => `<svg viewBox="0 0 60 104" aria-hidden="true"><g stroke="${INK}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
  <path d="M8 22L22 15M52 22L38 15" stroke-width="6"/><path d="M30 2C40 2 43 12 43 24V58H17V24C17 12 20 2 30 2Z" fill="${hex(l.body)}"/><path d="M17 44H43V60H17Z" fill="${hex(l.dark)}"/>
  <circle cx="30" cy="35" r="16" fill="${hex(l.helmet)}"/><path d="M25 20H35V50H25Z" fill="${hex(l.stripe)}" stroke-width="2"/><path d="M17 28C22 20 38 20 43 28" fill="none" stroke-width="5"/>
  <rect x="8" y="55" width="44" height="45" rx="5" fill="${hex(l.lid)}"/><rect x="13" y="60" width="34" height="35" rx="3" fill="${hex(l.top)}" stroke-width="2"/></g><path d="M37 69C32 64 23 65 24 71C25 77 37 76 37 83C37 90 26 90 22 86" fill="none" stroke="${PINK}" stroke-width="6" stroke-linecap="round"/></svg>`;

const prize = (u: Unlock): string => (u.kind === 'paint' ? `<i class="prize">${scooterTop(u.livery)}</i>` : `<i class="prize flat" style="background:${UPGRADE_ART[u.id].plate}">${UPGRADE_ART[u.id].art}</i>`);
/** `fresh` stamps were earned by the run that just ended and thump down one by one. */
const stampRow = (n: number, fresh = 0): string => `<span class="ly-row">${Array.from({ length: STAMPS }, (_, i) => `<i class="${i < n ? 'f' : ''}${i < n && i >= n - fresh ? ' fresh' : ''}">${i < n ? sMarkSmall() : ''}</i>`).join('')}</span>`;
const toGo = (c: CardState): string => (c.next ? `Rs ${money(c.short)} more wins <b>${c.next.name}</b>` : `Rs ${money(c.short)} to <b>level ${c.level + 1}</b>`);

export const loyaltyCard = (c: CardState, fresh: number, head: string, foot = ''): string =>
  `<span class="ly-in"><span class="ly-top"><b>Level ${c.level} rider</b>${head}</span><span class="ly-mid">${stampRow(c.stamps, fresh)}${c.next ? prize(c.next) : ''}</span><span class="ly-foot"><span>${toGo(c)}</span>${foot}</span></span>`;

export const titleCard = (c: CardState, rating: number, best: number): string =>
  `<button tabindex="-1" data-k="garage" class="loyal">${loyaltyCard(c, 0, `<span class="ly-rate">${stars(rating)} ${rating.toFixed(1)}</span><span>${best ? `Best Rs ${money(best)}` : 'New here'}</span>`, '<em>Garage</em>')}</button>`;

export const goalLine = (g: LiveGoal): string => {
  const part = !g.done && g.def.need > 1 && g.got > 0 ? ` <small>${money(Math.floor(g.got))} of ${money(g.def.need)}</small>` : '';
  return `<div class="goal-ln${g.done ? ' done' : ''}"><i></i><span>${esc(g.def.text)}${part}</span><b>${g.done ? '+' : ''}Rs ${g.pay}</b></div>`;
};
export const goalsCard = (list: readonly LiveGoal[]): HTMLElement => el(`<div class="goals paper"><div class="paper-in"><header>Shift goals</header>${list.map(goalLine).join('')}</div></div>`);
export const goalDone = (g: LiveGoal): HTMLElement => el(`<div class="goals paper won"><div class="paper-in"><header>Goal done</header>${goalLine(g)}</div><div class="stamp pink"><span>+Rs ${g.pay}</span></div></div>`);

/** Paint and pocket items on one sheet. Locked ones are shown in full: they are the shop window. */
export function garagePanel(store: Store, changed: () => void, back: () => void): { root: HTMLElement; rows: HTMLElement[][] } {
  const d = store.data, tile = (u: Unlock) => {
    const open = u.at <= d.lifetime, foot = open ? (u.kind === 'pocket' ? u.line : 'In the garage') : `Rs ${money(u.at - d.lifetime)} to go`;
    return `<button tabindex="-1" class="tile ${u.kind}${open ? '' : ' locked'}" data-id="${u.id}">${prize(u)}<b>${u.name}</b><span>${foot}</span></button>`;
  };
  const of = (k: Unlock['kind']) => UNLOCKS.filter((u) => u.kind === k).map(tile).join('');
  const root = el(`<div class="garage paper"><div class="paper-in"><header><h2>Garage</h2><p>Rs ${money(d.lifetime)} earned so far. Every shift counts, even the bad ones.</p></header>
    <div class="tiles">${of('paint')}</div><h3>In your pocket at the start</h3><div class="tiles">${of('pocket')}</div><button tabindex="-1" data-k="back" class="big small">Done</button></div></div>`);
  const tiles = [...root.querySelectorAll<HTMLElement>('.tile')], done = root.querySelector<HTMLElement>('[data-k=back]')!;
  const paint = () => { for (const t of tiles) t.classList.toggle('worn', t.dataset.id === d.pocket || t.dataset.id === (d.paint || 'pink')); };
  for (const t of tiles) t.onclick = () => {
    const id = t.dataset.id!;
    if (t.classList.contains('locked')) { t.animate([{ transform: 'translateX(-5px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], 160); return; }
    if (t.classList.contains('pocket')) d.pocket = d.pocket === id ? '' : id; else d.paint = id;
    store.save(); paint(); changed();
  };
  done.onclick = back; paint();
  return { root, rows: [tiles.slice(0, 4), tiles.slice(4, 8), tiles.slice(8, 12), [done]] };
}
