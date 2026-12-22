/** The things worth coming back for: loyalty card, shift goals and the garage. */
import type { Store } from '../save/store';
import { turntable } from '../render/photo';
import { sheetCanvas } from './sheet';
import { UNLOCKS, STAMPS, cardState, type CardState, type Livery, type Unlock } from '../play/progress';
import type { LiveGoal } from '../play/progress-goals';
import { TOY_ART, stars } from './art';
import { sMarkSmall } from './brand';
import { el, isCalm } from './dom';
import { esc, money } from './words';

const INK = '#2a2050', CREAM = '#fff1d8', PINK = '#ff2e74';
const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

/** Your scooter as the camera sees it, in a given paint. */
export const scooterTop = (l: Livery): string => `<svg viewBox="0 0 60 104" aria-hidden="true"><g stroke="${INK}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
  <path d="M8 22L22 15M52 22L38 15" stroke-width="6"/><path d="M30 2C40 2 43 12 43 24V58H17V24C17 12 20 2 30 2Z" fill="${hex(l.body)}"/><path d="M17 44H43V60H17Z" fill="${hex(l.dark)}"/>
  <circle cx="30" cy="35" r="16" fill="${hex(l.helmet)}"/><path d="M25 20H35V50H25Z" fill="${hex(l.stripe)}" stroke-width="2"/><path d="M17 28C22 20 38 20 43 28" fill="none" stroke-width="5"/>
  <rect x="8" y="55" width="44" height="45" rx="5" fill="${hex(l.lid)}"/><rect x="13" y="60" width="34" height="35" rx="3" fill="${hex(l.top)}" stroke-width="2"/></g><path d="M37 69C32 64 23 65 24 71C25 77 37 76 37 83C37 90 26 90 22 86" fill="none" stroke="${PINK}" stroke-width="6" stroke-linecap="round"/></svg>`;

/** "Mint chutney" alone sounds like lunch. */
export const prizeName = (u: Unlock): string => (u.kind === 'paint' && !/paint$/i.test(u.name) ? `${u.name} paint` : u.name);
const prize = (u: Unlock): string => (u.kind === 'paint' ? `<i class="prize">${scooterTop(u.livery)}</i>` : `<i class="prize flat" style="background:${TOY_ART[u.toy].plate}">${TOY_ART[u.toy].art}</i>`);
/** `fresh` stamps were earned by the run that just ended and thump down one by one. */
const stampRow = (n: number, fresh = 0): string => `<span class="ly-row">${Array.from({ length: STAMPS }, (_, i) => `<i class="${i < n ? 'f' : ''}${i < n && i >= n - fresh ? ' fresh' : ''}">${i < n ? sMarkSmall() : ''}</i>`).join('')}</span>`;
const toGo = (c: CardState): string => (c.next ? `Rs ${money(c.short)} more wins <b>${prizeName(c.next)}</b>` : `Rs ${money(c.short)} to <b>level ${c.level + 1}</b>`);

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

/** A paint tin with a drip down the side and a dab of the second colour on the lid. */
const tin = (l: Livery): string => `<svg class="can" viewBox="0 0 100 96" aria-hidden="true"><g stroke="${INK}" stroke-width="5" stroke-linejoin="round"><path d="M12 26C12 -8 88 -8 88 26" fill="none" stroke-width="4"/><path d="M12 24H88V88C70 96 30 96 12 88Z" fill="${CREAM}"/><path d="M12 24H88V58C82 68 78 54 72 58C66 62 70 80 62 80C54 80 58 60 50 58C42 56 42 70 34 68C26 66 28 54 12 58Z" fill="${hex(l.body)}"/><ellipse cx="50" cy="24" rx="38" ry="12" fill="${hex(l.lid)}"/><path d="M30 24C38 16 58 17 68 23C60 31 38 31 30 24Z" fill="${hex(l.stripe)}" stroke="none"/></g></svg>`;

/** The garage as a paint shop: the scooter turns on a stand in whatever tin you are looking at, won or not. */
export function garagePanel(store: Store, changed: () => void, back: () => void): { root: HTMLElement; rows: HTMLElement[][] } {
  const d = store.data, shelf = (list: readonly Unlock[]) => `<div class="shelf">${list.map((u) => `<button tabindex="-1" class="tin ${u.kind}${u.at <= d.lifetime ? '' : ' locked'}" data-id="${u.id}" aria-label="${prizeName(u)}">${u.kind === 'paint' ? tin(u.livery) : `<i class="toy" style="background:${TOY_ART[u.toy].plate}">${TOY_ART[u.toy].art}</i>`}<small>${u.at <= d.lifetime ? u.name.replace(/ and .*/, '') : `Rs ${money(u.at)}`}</small></button>`).join('')}</div>`;
  const paints = UNLOCKS.filter((u) => u.kind === 'paint'), pockets = UNLOCKS.filter((u) => u.kind === 'pocket'), worn = () => d.paint || 'pink';
  const root = el(`<div class="shop"><div class="sh-toy"><h2>Garage</h2><div class="loyal">${loyaltyCard(cardState(d.lifetime), 0, `<span>Rs ${money(d.lifetime)} earned</span>`)}</div><div class="sh-stage"></div><div class="sh-tag"></div></div>
    <div class="sh-wall"><h3>Paint</h3>${shelf(paints.slice(0, 4))}${shelf(paints.slice(4))}<h3>Toys</h3>${shelf(pockets)}<button tabindex="-1" data-k="back" class="big small sh-done">Done</button></div></div>`);
  const tins = [...root.querySelectorAll<HTMLElement>('.tin')], done = root.querySelector<HTMLElement>('[data-k=back]')!, tag = root.querySelector<HTMLElement>('.sh-tag')!, all = [...paints, ...pockets];
  root.prepend(sheetCanvas({ slab: '#ffae1f', ground: '#9fd8b8', dots: '#6fbf9b' }, 0.455, 0.355, 0.045));
  let look: Unlock = all.find((u) => u.id === worn())!, said = '';
  root.querySelector('.sh-stage')!.append(turntable(() => (look.kind === 'paint' ? look.id : worn()), worn, isCalm()));
  const paint = () => {
    for (const t of tins) t.classList.toggle('worn', t.dataset.id === d.pocket || t.dataset.id === worn());
    const on = look.id === worn() || look.id === d.pocket, short = look.at - d.lifetime;
    const html = `<div><b>${prizeName(look)}</b><span>${short > 0 ? `Rs ${money(short)} more and it is yours` : look.kind === 'pocket' ? look.line : on ? 'On your scooter now' : 'Yours. Pick it to put it on'}</span></div>${on ? `<i class="stamp pink"><span>${look.kind === 'paint' ? 'On' : 'Packed'}</span></i>` : ''}`;
    if (html !== said) tag.innerHTML = said = html;
  };
  // The selection is moved by keys or the mouse in one place, so watch the class it sets.
  new MutationObserver(() => { const t = tins.find((x) => x.classList.contains('on')), u = t && all.find((x) => x.id === t.dataset.id); if (u && u !== look) { look = u; paint(); } }).observe(root, { subtree: true, attributes: true, attributeFilter: ['class'] });
  for (const t of tins) t.onclick = () => {
    const id = t.dataset.id!; look = all.find((u) => u.id === id)!;
    if (t.classList.contains('locked')) { t.animate([{ transform: 'translateX(-5px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], 160); paint(); return; }
    if (t.classList.contains('pocket')) d.pocket = d.pocket === id ? '' : id; else d.paint = id;
    store.save(); paint(); changed();
  };
  done.onclick = back; paint();
  return { root, rows: [tins.slice(0, 4), tins.slice(4, 8), tins.slice(8, 12), [done]] };
}
