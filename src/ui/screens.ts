/** Builders for the still screens: title, settings, picker, pause and the shift receipt. */
import type { Debrief, Grudge, RunSummary, Settings, UpgradeId } from '../types';
import type { Store } from '../save/store';
import { UPGRADE_INFO } from '../play/upgrades';
import { KIND_COLOUR, PORTRAIT, UPGRADE_ART, logo, stars } from './art';
import { sMark } from './brand';
import { el, isCoarse } from './dom';
import { goalLine, loyaltyCard, titleCard } from './cards';
import { CFG } from '../game/config';
import { cardState } from '../play/progress';
import type { LiveGoal } from '../play/progress-goals';
import { riddenToday, streakNow, type ShiftProgress } from '../play/progress-run';
import { MODE_WORDS, STAMP_WORDS, TACTIC_WORDS, causeSlip, clock, esc, money } from './words';

const btn = (id: string, body: string, cls = ''): string => `<button tabindex="-1" data-k="${id}" class="${cls}">${body}</button>`;
const keys = (list: [string, string][]): string => list.map(([k, w]) => `<span>${k.split(' ').map((x) => `<kbd>${x}</kbd>`).join('')}${w}</span>`).join('');

export function titleScreen(store: Store): HTMLElement {
  const d = store.data, now = new Date(), ridden = riddenToday(store), streak = streakNow(store), best = d.best.shift ?? 0, rush = d.best.rush ?? 0;
  const ticket = (id: 'daily' | 'rush' | 'free', stub: string, foot: string) => btn(id, `<span class="stub">${stub}</span><span class="tk"><b>${MODE_WORDS[id][0]}</b><span>${MODE_WORDS[id][1]}</span><em>${foot}</em></span>`, 'ticket');
  return el(`<div class="title screen">
    <div class="t-logo" data-k="logo">${logo()}</div>
    <p class="tagline" data-k="tag">The food is hot. The city is not happy.</p>
    <div class="t-main">${btn('shift', '<span>Start shift</span>', 'big')}${titleCard(cardState(d.lifetime), d.rating, best)}</div>
    <div class="tickets" data-k="tickets">${ticket('daily', `<small>${now.toLocaleDateString('en-GB', { month: 'short' })}</small>${now.getDate()}`, ridden ? `Rs ${money(d.dailyRun!.earnings)}. Now practice` : streak ? `${streak} day streak. Keep it` : 'One scored try')}${ticket('rush', '<small>pay</small>x2', rush ? `Best Rs ${money(rush)}` : 'Best not set')}${ticket('free', '<small>heat</small>0', 'Nothing is scored')}</div>
    <div class="strip" data-k="strip"><div class="keys">${keys([['A D', 'steer'], ['Space', 'drift'], ['S', 'brake'], ['Q', 'horn'], ['E', 'use'], ['R', 'restart']])}</div>${btn('settings', 'Settings', 'plain')}</div>
  </div>`);
}

/** Settings as a paper form. Left and right change a row; up and down move between rows. */
export function settingsForm(s: Settings, set: (s: Settings) => void, back: () => void): { root: HTMLElement; rows: HTMLElement[][]; change(row: number, d: number): void } {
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
  const done = root.querySelector<HTMLElement>('[data-k=back]')!; done.onclick = back; rows.push([done]);
  return { root, rows, change: (r, d) => fns[r]?.(d) };
}

export function pauseScreen(goals: readonly LiveGoal[]): HTMLElement {
  return el(`<div class="pause screen"><div class="paper sheet"><div class="paper-in"><small>Your order is getting cold</small><h1>Paused</h1><div class="menu">${btn('resume', 'Resume')}${btn('map', 'City map')}${btn('restart', 'Restart shift')}${btn('settings', 'Settings')}${btn('title', 'Quit to title')}</div>${goals.length ? `<div class="p-goals">${goals.map(goalLine).join('')}</div>` : ''}</div></div></div>`);
}

export function pickerScreen(choices: UpgradeId[]): HTMLElement {
  return el(`<div class="picker screen"><h2>Tip accepted. Take one.</h2><div class="hand">${choices.map((id, i) => {
    const u = UPGRADE_INFO[id], a = UPGRADE_ART[id];
    return `<button tabindex="-1" class="card" data-id="${id}" style="--i:${i - (choices.length - 1) / 2}"><span class="card-in"><span class="plate" style="background-color:${a.plate}">${a.art}<kbd>${i + 1}</kbd></span><b>${u.name}</b><em>${u.type === 'active' ? (isCoarse() ? 'Tap to use' : 'Press E') : 'Always on'}</em><span class="line">${isCoarse() ? u.line.replace('Press E', 'Tap') : u.line}</span></span></button>`;
  }).join('')}</div></div>`);
}

const sourceTag = (s: 'live' | 'offline'): string => `<i class="src ${s}">${s === 'live' ? 'live AI' : 'offline'}</i>`;
export const reviewCards = (s: RunSummary): string => {
  const list = s.results.filter((r) => r.review).slice(-2).reverse();
  return list.length ? list.map((r, i) => `<div class="review paper" style="--i:${i}"><div class="paper-in">${stars(r.review!.stars)}${sourceTag(r.review!.source)}<p>${esc(r.review!.text)}</p><footer>${esc(r.review!.customer)}</footer></div></div>`).join('')
    : '<div class="review paper blank"><div class="paper-in"><p>No deliveries, so no reviews. Technically a clean record.</p></div></div>';
};
const grudge = (g: Grudge): string => `<div class="grudge"><div class="nem-face" style="--kc:${KIND_COLOUR[g.kind]}">${PORTRAIT[g.kind]}</div><div><h4>${esc(g.name)}</h4><p>${esc(g.line)}</p><em>${TACTIC_WORDS[g.tactic]}</em></div></div>`;
export const grudgePanel = (d: Debrief): string => (d.grudges.length ? d.grudges.slice(0, 2).map(grudge).join('') : '<p class="nobody">Nobody caught your name this time. Give them a reason.</p>');
export const dispatchNote = (d: Debrief): string => `<p>${esc(d.dispatch)}</p><p class="tip"><b>Tip</b> ${esc(d.tip)}</p>`;
export const dispatchTag = (d: Debrief): string => sourceTag(d.source);

/** The card as it stands now, or the prize when this run won one. */
function progressCard(p: ShiftProgress): string {
  const c = p.after, fresh = c.level > p.before.level ? c.stamps : Math.max(0, c.stamps - p.before.stamps), won = p.won[p.won.length - 1];
  return `<div class="loyal">${loyaltyCard(c, fresh, won ? `<span class="won-tag"><b>${won.name}</b> ${won.kind === 'paint' ? 'is on your scooter' : 'is in your pocket'}</span>` : p.streak > 1 ? `<span>${p.streak} day streak</span>` : '')}</div>`;
}

export function summaryScreen(s: RunSummary, d: Debrief, p: ShiftProgress | null): HTMLElement {
  const c = causeSlip(s), rows = s.results.slice(-5), more = s.results.slice(0, -5);
  const line = (a: string, b: string, cls = '') => `<div class="ln ${cls}"><span>${a}</span><b>${b}</b></div>`;
  const items = rows.map((r) => `<div class="item">${line(esc(r.spec.dish), r.delivered ? money(r.pay) : STAMP_WORDS[r.outcome].toUpperCase(), r.delivered ? '' : 'bad')}<div class="sub">${stars(r.stars)}<span>${r.delivered ? `tip ${money(r.tip)}${r.multiplier > 1.04 ? `, x${r.multiplier.toFixed(1)}` : ''}` : 'no pay'}</span></div></div>`).join('');
  const paid = s.results.reduce((n, r) => n + r.pay, 0), wrecked = s.stats.wrecks * CFG.score.wreckPay, goalPay = p?.goalPay ?? 0, other = s.earnings - paid - wrecked - goalPay, up = s.ratingAfter - s.ratingBefore;
  return el(`<div class="summary screen">
    <div class="col c-receipt"><div class="slot"></div><div class="feed"><div class="roll"><div class="receipt" data-k="receipt"><div class="paper-in">
      <header>${sMark()}<div><b>Sijjy</b><span>${p?.practice ? 'Daily practice' : MODE_WORDS[s.mode][0]}, ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span></div><span>${clock(s.time)}</span></header>
      ${more.length ? line(`${more.length} earlier orders`, money(more.reduce((n, r) => n + r.pay, 0)), 'item') : ''}${items || '<div class="none">No orders delivered</div>'}
      ${wrecked ? line(`${s.stats.wrecks} ${s.stats.wrecks === 1 ? 'wreck' : 'wrecks'} caused`, money(wrecked)) : ''}${goalPay ? line('Shift goals', money(goalPay)) : ''}${other > 0 ? line('Multiplier bonus', money(other)) : ''}
      <div class="rule"></div>${line('Best multiplier', `x${s.stats.bestMultiplier.toFixed(1)}`)}${line('Close calls', String(s.stats.nearMisses))}
      ${line('Rider rating', `${s.ratingBefore.toFixed(1)} \u2192 ${s.ratingAfter.toFixed(1)}`, up < -0.04 ? 'bad' : '')}
      <div class="total" data-k="total"><small>Rs</small>${money(s.earnings)}</div>
    </div></div></div>${s.isBest ? '<div class="stamp pink newbest" data-k="newbest"><span>New best</span></div>' : ''}</div></div>
    <div class="col c-mid">
      <div class="p-total"><span>${MODE_WORDS[s.mode][0]}, ${clock(s.time)}</span><b><small>Rs</small>${money(s.earnings)}</b>${s.isBest ? '<div class="stamp pink"><span>New best</span></div>' : ''}</div>
      <div class="cause ${c.tone}" data-k="cause"><div class="paper-in"><div class="form-name"><span>${c.form}</span><span>No. ${String(Math.abs(Math.round(s.time * 97)) % 9000 + 1000)}</span></div><h1>${c.title}</h1><p>${esc(c.body)}</p><dl>${c.rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl></div></div>
      <h3>What they said</h3><div class="cards" data-k="cards">${reviewCards(s)}</div>
      ${p?.goals.length ? `<h3>Shift goals</h3><div class="s-goals">${p.goals.map(goalLine).join('')}</div>` : ''}
    </div>
    <div class="col c-right">
      <h2 data-k="headline">${esc(d.headline)}</h2>
      <h3>They'll remember that${d.grudges.length > 2 ? ` <small>and ${d.grudges.length - 2} more</small>` : ''}</h3><div class="grudges" data-k="grudges">${grudgePanel(d)}</div>
      <div class="dispatch"><h3>Sijjy Support <span data-k="dtag">${dispatchTag(d)}</span></h3><div data-k="dispatch">${dispatchNote(d)}</div></div>
      <div class="again">${p && s.mode !== 'free' ? progressCard(p) : ''}<p class="goal">${esc(p?.reason ?? 'One more run?')}</p>${btn('again', `<kbd>R</kbd><span>${s.mode === 'daily' ? 'Practice run' : 'Ride again'}</span>`, 'big')}<div class="pair">${btn('copy', 'Copy result', 'plain')}${btn('title', 'Title', 'plain')}</div></div>
    </div></div>`);
}
