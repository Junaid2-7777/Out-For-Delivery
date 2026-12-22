/**
 * The proof sheet. Every line the AI wrote carries a small register mark. Press
 * it and the paper turns over: what the model was told, which words came from
 * which fact, how long it took and how early it was. It reads the ledger and
 * nothing else, so a line without a measured record has no mark and no sheet.
 */
import { link, type Ledger, type Line, type LineKind } from '../ai/ledger';
import type { Action } from '../game/input';
import { OUT, SPRING, el, isCalm, play, refs, type Refs } from './dom';
import { esc } from './words';
import './proof.css';

const INKS = ['#ff2e74', '#1fa3a3', '#e2603f', '#2a2050'], SHOWN = 6;
const KIND: Record<LineKind, string> = { order: 'Order from', review: 'Review by', grudge: 'Grudge held by', dispatch: 'Message from', notice: 'Today\u2019s', title: 'Title for' };
/** A printer's register mark: a ring and a cross. */
const REG = '<svg class="pf-reg" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 0V20M0 10H20" stroke="currentColor" stroke-width="2"/><circle cx="10" cy="10" r="5.6" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';
const secs = (ms: number): string => { const s = ms / 1000; return `${s < 9.95 ? s.toFixed(1) : Math.round(s)} s`; };
const fine = (ms: number): string => `${(ms / 1000).toFixed(2)} s`;
/** Steady hand-drawn wobble: the same line always gets the same threads. */
const wobble = (n: number): number => { const x = Math.sin(n * 127.1) * 43758.5453; return (x - Math.floor(x) - 0.5) * 2; };

export class Proof {
  private readonly box = el('<div class="pf" hidden role="dialog" aria-label="Proof sheet"></div>');
  private ledger: Ledger | null = null;
  private line: Line | null = null;
  private k: Refs = {};
  private bornAt = 0;
  private typing = 0;

  /** Call once. `root` is the .ofd element: marks and strips anywhere inside it start working. */
  attach(root: HTMLElement, ledger: Ledger): void {
    this.ledger = ledger; root.append(this.box);
    // Caught on the way down, so the paper under a mark never sees the press.
    root.addEventListener('pointerdown', (e) => { if (this.hit(e)) { e.preventDefault(); e.stopPropagation(); } }, true);
    root.addEventListener('mousedown', (e) => { if (this.hit(e)) e.preventDefault(); }, true);
    root.addEventListener('click', (e) => {
      const m = this.hit(e);
      if (!m) return;
      e.stopPropagation(); e.preventDefault();
      if (m.dataset.pf === 'best') this.openBest(m); else { const l = ledger.byId(+m.dataset.pf!); if (l) this.open(l, m); }
    }, true);
    this.box.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-go]');
      if (b) this.go(b.dataset.go!); else if (!(e.target as HTMLElement).closest('.pf-card')) this.close();
    });
    this.box.addEventListener('mousedown', (e) => e.preventDefault());
    addEventListener('resize', () => { if (this.isOpen) this.threads(false); });
  }
  private hit(e: Event): HTMLElement | null { return e.target instanceof Element ? e.target.closest<HTMLElement>('[data-pf]') : null; }

  get isOpen(): boolean { return !this.box.hidden; }

  /** HTML for the small live mark after a line, or '' when there is no measured record of it. */
  mark(text: string): string {
    const l = this.ledger?.find(text);
    return l ? `<button type="button" tabindex="-1" class="pf-mark" data-pf="${l.id}" aria-label="Written live. See how">${REG}<span>live</span></button>` : '';
  }

  /** One slim line that sums the shift up. Hidden when nothing in it was written live. */
  strip(ledger: Ledger | null = this.ledger): HTMLElement {
    const t = ledger?.tally();
    if (!t?.lines) { const none = document.createElement('div'); none.hidden = true; return none; }
    const wait = t.late ? `${t.late} came <b>${secs(t.lateMs)}</b> late` : 'you waited <b>0.0 s</b>';
    return el(`<button type="button" tabindex="-1" class="pf-strip" data-pf="best" aria-label="See how the AI wrote this shift">${REG}<span class="pf-sum"><span><b>${t.lines}</b> ${t.lines === 1 ? 'line' : 'lines'} written live by AI</span><small>${secs(t.avgMs)} ${t.calls === 1 ? 'to write' : 'a call'}, ${wait}</small></span><em>See how it was written<kbd>I</kbd></em></button>`);
  }

  private shown = false;
  /**
   * The words of one live line light up where they stand, and threads run to the ride facts they came from.
   * The threads and facts show once per visit. After that the words only light up.
   * `lines` are elements that hold nothing but a line's text. False when no line has a tied word.
   */
  flourish(stage: HTMLElement, strip: HTMLElement, lines: readonly HTMLElement[]): boolean {
    let e: HTMLElement | null = null, l: Line | null = null, ties: ReturnType<typeof link> = [];
    for (const x of lines) {
      const r = x.getBoundingClientRect(), got = r.width && r.bottom > 0 && r.top < innerHeight ? this.ledger?.find(x.textContent ?? '') : null, k = got ? link(got.text, got.facts, 3) : [];
      if (got && k.length > ties.length) { e = x; l = got; ties = k; }
    }
    if (!e || !l || strip.hidden) return false;
    let html = '', at = 0;
    ties.forEach((k, i) => { html += `${esc(l.text.slice(at, k.start))}<span class="pf-lit" style="--t:${INKS[i]}">${esc(l.text.slice(k.start, k.end))}</span>`; at = k.end; });
    e.innerHTML = html + esc(l.text.slice(at));
    const words = [...e.querySelectorAll<HTMLElement>('.pf-lit')];
    words.forEach((w, i) => play(w, [{ transform: 'none' }, { transform: 'translateY(-.18em) rotate(-2deg)', offset: 0.4 }, { transform: 'none' }], 300, SPRING, i * 130));
    if (this.shown) return true;
    this.shown = true;
    // Tags stand in the order of their words across the page, so the threads do not cross.
    const mid = (x: Element): number => { const r = x.getBoundingClientRect(); return r.left + r.width / 2; }, order = ties.map((_, i) => i).sort((a, b) => mid(words[a]) - mid(words[b]));
    const tags = el(`<span class="pf-tags"><small>It was told</small>${order.map((i) => `<i data-n="${i}" style="--t:${INKS[i]}">${esc(l.facts[ties[i].fact].label)}</i>`).join('')}</span>`);
    strip.append(tags); strip.classList.add('told');
    const o = stage.getBoundingClientRect(), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'pf-run'); svg.setAttribute('aria-hidden', 'true');
    [...tags.querySelectorAll<HTMLElement>('i')].forEach((t, i) => {
      const n = +t.dataset.n!, a = words[n].getBoundingClientRect(), b = t.getBoundingClientRect(), up = a.top > b.bottom;
      const x0 = a.left + a.width / 2 - o.left, y0 = (up ? a.top : a.bottom) - o.top, x1 = Math.max(b.left + 16, Math.min(b.right - 16, a.left + a.width / 2)) - o.left, y1 = (up ? b.bottom : b.top) - o.top, dy = y1 - y0;
      svg.insertAdjacentHTML('beforeend', `<path pathLength="1" d="M${x0.toFixed(1)} ${y0.toFixed(1)}C${(x0 + wobble(i + 1) * 14).toFixed(1)} ${(y0 + dy * 0.6).toFixed(1)} ${(x1 + wobble(i + 4) * 14).toFixed(1)} ${(y1 - dy * 0.6).toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}" stroke="${INKS[n]}"/>`);
      play(t, [{ transform: 'translateY(.8rem) rotate(-4deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 240, SPRING, 380 + i * 170);
    });
    stage.append(svg); stage.addEventListener('scroll', () => svg.remove(), { capture: true, once: true });
    if (!isCalm()) [...svg.children].forEach((p, i) => p.animate([{ strokeDasharray: '0 1', opacity: 0 }, { strokeDasharray: '.01 1', opacity: 1, offset: 0.02 }, { strokeDasharray: '1 0', opacity: 1 }], { duration: 340, delay: 160 + i * 170, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'backwards' }));
    setTimeout(() => {
      play(svg, [{ opacity: 1 }, { opacity: 0 }], 200, OUT).onfinish = () => svg.remove();
      strip.classList.remove('told'); tags.remove();
      play(strip.querySelector('.pf-sum')!, [{ transform: 'translateY(.7rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], 240);
    }, 2900);
    return true;
  }

  /** The notice of the day for the title. Empty until a live one has landed on this visit, then it prints itself in. */
  notice(): HTMLElement {
    const n = el('<div class="pf-notice" hidden></div>'), L = this.ledger;
    if (!L) return n;
    let seen = false;
    const look = (): void => {
      if (seen && !n.isConnected) { off(); return; }
      seen ||= n.isConnected;
      const l = L.lastOf('notice');
      if (!l || n.dataset.id === String(l.id)) return;
      n.dataset.id = String(l.id); n.hidden = false;
      n.innerHTML = `<small>AI wrote this as you arrived ${this.mark(l.text)}</small><p>${esc(l.text)}</p>`;
      if (n.isConnected) play(n, [{ transform: 'translateY(-.6rem) rotate(-3deg)', opacity: 0 }, { transform: 'rotate(-1deg)', opacity: 1 }], 280);
    };
    const off = L.on(look);
    look();
    return n;
  }

  /** Types a live note onto its slip in under half a second. The box keeps its final size, and offline notes just print. */
  typeNote(e: HTMLElement, text: string): void {
    cancelAnimationFrame(this.typing);
    if (!this.ledger?.find(text) || isCalm()) return;
    const full = e.textContent ?? '', on = document.createElement('span'), off = document.createElement('span'), head = el('<i class="pf-head"></i>');
    off.style.visibility = 'hidden'; e.replaceChildren(on, head, off);
    const t0 = performance.now(), ms = Math.min(460, full.length * 9);
    const step = (now: number): void => {
      const n = Math.min(full.length, Math.max(0, Math.ceil(((now - t0) / ms) * full.length)));
      on.textContent = full.slice(0, n); off.textContent = full.slice(n);
      if (n < full.length && e.isConnected) this.typing = requestAnimationFrame(step); else e.textContent = full;
    };
    this.typing = requestAnimationFrame(step);
  }

  /** The line of this shift with the most threads. False when there is none. */
  openBest(from?: Element): boolean {
    let best: Line | null = null, top = -1;
    for (const l of this.ledger?.shift ?? []) { const n = link(l.text, l.facts).length + (l.kind === 'review' ? 0.5 : 0); if (n > top) { best = l; top = n; } }
    best ??= this.ledger?.lastOf('notice') ?? null;
    if (best) this.open(best, from);
    return !!best;
  }

  open(l: Line, from?: Element): void {
    const r = from?.isConnected ? (from.closest('.paper, .pf-notice, .f-grudge, .pf-strip') ?? from).getBoundingClientRect() : null;
    const first = !this.isOpen;
    this.line = l; this.box.hidden = false; this.bornAt = performance.now(); this.draw(l);
    const card = this.k.card, c = card.getBoundingClientRect();
    if (first) play(this.k.veil, [{ opacity: 0 }, { opacity: 1 }], 160, OUT);
    const at = first && r && r.width ? `translate(${(r.left + r.width / 2 - innerWidth / 2).toFixed(0)}px, ${(r.top + r.height / 2 - (c.top + c.height / 2)).toFixed(0)}px) scale(${Math.max(0.25, Math.min(0.9, r.width / c.width)).toFixed(3)})` : 'translate(0px, 0px) scale(.94)';
    // Straight up, then over. The reader sees the printed side before the back.
    play(card, [{ transform: `${at} rotateY(0deg)` }, { transform: 'translate(0px, 0px) scale(1) rotateY(24deg)', offset: 0.4 }, { transform: 'translate(0px, 0px) scale(1) rotateY(180deg)' }], 620, 'cubic-bezier(.45,.05,.25,1)');
    this.threads(true);
  }

  close(): void {
    if (!this.isOpen || !this.line) return;
    this.line = null;
    const a = play(this.box, [{ opacity: 1 }, { opacity: 0 }], 130, OUT);
    a.onfinish = () => { if (!this.line) this.box.hidden = true; };
    this.box.style.pointerEvents = 'none'; setTimeout(() => { this.box.style.pointerEvents = ''; if (!this.line) this.box.hidden = true; }, 170);
  }

  /** Feed it every action. True means the sheet used it. `proof` also opens it. */
  action(a: Action | 'proof'): boolean {
    if (!this.isOpen) return a === 'proof' && this.openBest();
    if (!this.line || a === 'any') return true;
    if (a === 'left' || a === 'right') this.go(a === 'left' ? 'prev' : 'next');
    else if (a === 'up' || a === 'down') this.k.back.scrollBy({ top: a === 'up' ? -120 : 120 });
    else if (performance.now() - this.bornAt > 250) this.close();
    return a !== 'restart' && a !== 'title';
  }

  private get pages(): readonly Line[] { const s = this.ledger?.shift ?? []; return this.line && s.includes(this.line) ? s : this.line ? [this.line] : []; }
  private go(where: string): void {
    if (where === 'shut') { this.close(); return; }
    const p = this.pages, i = p.indexOf(this.line!);
    if (p.length > 1) this.open(p[(i + (where === 'prev' ? -1 : 1) + p.length) % p.length]);
  }

  // ---------------------------------------------------------------- the paper
  private draw(l: Line): void {
    const links = link(l.text, l.facts), pages = this.pages, lead = l.neededAt === null ? null : l.neededAt - l.readyAt;
    let said = '', at = 0;
    links.forEach((k, i) => { said += `${esc(l.text.slice(at, k.start))}<span class="pf-w" data-w="${i}" style="--t:${INKS[i]}">${esc(l.text.slice(k.start, k.end))}</span>`; at = k.end; });
    said += esc(l.text.slice(at));
    // Tied facts first, in reading order, so the threads do not cross for nothing.
    const order = [...links.map((k) => k.fact), ...l.facts.map((_, i) => i).filter((i) => !links.some((k) => k.fact === i))], more = order.length - SHOWN;
    const tags = order.slice(0, SHOWN).map((n, i) => { const f = l.facts[n], on = i < links.length; return `<li class="${on ? 'on' : ''}" ${on ? `data-f="${i}" style="--t:${INKS[i]}"` : ''}><b>${esc(f.label)}</b>${f.detail ? `<span>${esc(f.detail)}</span>` : ''}</li>`; }).join('');
    const share = lead !== null && lead > 0 ? l.ms / (l.ms + lead) : 1;
    const ready = lead === null ? '' : lead >= 0 ? `Ready <b>${secs(lead)}</b> before ${l.moment}` : `Landed <b>${secs(-lead)}</b> after ${l.moment}`;
    const by = `${KIND[l.kind]} ${esc(l.kind === 'notice' ? 'notice board' : l.by)}`;
    this.box.innerHTML = `<div class="pf-veil" data-k="veil"></div><div class="pf-card" data-k="card"><i class="pf-slip"></i>
      <div class="pf-front"><div class="pf-sheet"><small>${by}</small><p>${esc(l.text)}</p></div></div>
      <div class="pf-back" data-k="back"><div class="pf-sheet" data-k="sheet">
        <svg class="pf-thread" data-k="thread" aria-hidden="true"></svg>
        <header>${REG}<h2>Proof sheet</h2><span>${by}</span>${pages.length > 1 ? `<nav><button type="button" tabindex="-1" data-go="prev" aria-label="Previous line">\u2190</button><i>${pages.indexOf(l) + 1} of ${pages.length}</i><button type="button" tabindex="-1" data-go="next" aria-label="Next line">\u2192</button></nav>` : ''}</header>
        <div class="pf-said"><p data-k="said">${said}</p></div>
        <section><h3>${l.withOrder ? 'The AI wrote this with the order itself. It had' : l.kind === 'order' ? 'The AI made this up. It was only told' : 'What the AI was told'}</h3><ul>${tags}</ul>${more > 0 ? `<em>and ${more} more ${more === 1 ? 'fact' : 'facts'}</em>` : ''}</section>
        <div class="pf-time"><div class="pf-rule" data-k="rule" style="--w:${(share * 100).toFixed(2)}%"><i></i></div><div class="pf-when"><span>Written in <b>${fine(l.ms)}</b></span><span>${ready}</span></div></div>
        <footer><span>${l.model ? `Model ${esc(l.model)}` : ''}</span><i class="pf-inks"><u></u><u></u><u></u><u></u></i><button type="button" tabindex="-1" data-go="shut" class="big small"><span>Got it</span></button></footer>
      </div></div></div>`;
    this.k = refs(this.box);
  }

  /** Position inside the sheet from layout, which a turning card does not disturb. */
  private at(e: HTMLElement): { x: number; y: number; w: number; h: number } {
    let x = 0, y = 0, n: HTMLElement | null = e;
    while (n && n !== this.k.sheet) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent as HTMLElement | null; }
    return { x, y, w: e.offsetWidth, h: e.offsetHeight };
  }

  private threads(draw: boolean): void {
    const { sheet, thread, rule } = this.k;
    let html = '';
    // Tags stand in the order of their words across the page, so threads cross as little as they can.
    const mid = (e: HTMLElement): number => this.at(e).x + e.offsetWidth / 2;
    const words = [...this.box.querySelectorAll<HTMLElement>('.pf-w')].sort((a, b) => mid(a) - mid(b));
    words.forEach((w, i) => { const f = this.box.querySelector<HTMLElement>(`[data-f="${w.dataset.w}"]`); if (f) f.style.order = String(i - 9); });
    this.box.querySelectorAll<HTMLElement>('.pf-w').forEach((w, i) => {
      const f = this.box.querySelector<HTMLElement>(`[data-f="${i}"]`);
      if (!f) return;
      const a = this.at(w), b = this.at(f), x0 = a.x + a.w / 2, y0 = a.y + a.h * 0.94, side = b.x > a.x + a.w && b.y < y0 + 30;
      const x1 = side ? b.x + 2 : b.x + Math.min(b.w - 14, Math.max(14, x0 - b.x + wobble(i + 3) * 10)), y1 = side ? b.y + b.h / 2 : b.y + 3, dx = x1 - x0, dy = y1 - y0;
      const c = side ? [x0 + 4, y0 + 34, x1 - 40, y1 + wobble(i + 9) * 14] : [x0 + wobble(i + 1) * 16, y0 + dy * 0.55, x1 - dx * 0.12 + wobble(i + 7) * 16, y1 - dy * 0.55];
      f.style.setProperty('--x', side ? '-3px' : `${(x1 - b.x - 3).toFixed(1)}px`); f.classList.toggle('side', side);
      const s = -a.w / 2;
      html += `<g stroke="${INKS[i]}" fill="none" stroke-linecap="round"><path pathLength="1" d="M${x0 + s} ${y0 + wobble(i) * 1.5}q${a.w * 0.3} ${2 + wobble(i + 2) * 2} ${a.w * 0.55} 0t${a.w * 0.45} ${wobble(i + 5) * 2}"/><path pathLength="1" d="M${x0} ${y0}C${c.map((v) => v.toFixed(1)).join(' ')} ${x1.toFixed(1)} ${y1.toFixed(1)}"/></g>`;
    });
    thread.setAttribute('width', String(sheet.offsetWidth)); thread.setAttribute('height', String(sheet.offsetHeight)); thread.innerHTML = html;
    if (!draw || isCalm()) return;
    thread.querySelectorAll('g').forEach((g, i) => {
      const t = 480 + i * 170, [under, run] = g.querySelectorAll('path');
      for (const [p, d, ms] of [[under, t, 130], [run, t + 110, 300]] as const) p.animate([{ strokeDasharray: '0 1', opacity: 0 }, { strokeDasharray: '.01 1', opacity: 1, offset: 0.02 }, { strokeDasharray: '1 0', opacity: 1 }], { duration: ms, delay: d, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'backwards' });
      const f = this.box.querySelector(`[data-f="${i}"]`); if (f) play(f, [{ transform: 'none' }, { transform: 'scale(1.07) rotate(-1deg)', offset: 0.4 }, { transform: 'none' }], 240, SPRING, t + 380);
    });
    play(rule, [{ clipPath: 'inset(-1rem 100% -1rem 0)' }, { clipPath: 'inset(-1rem 0 -1rem 0)' }], 520, OUT, 480);
  }
}

/** One sheet for the whole game. */
export const proof = new Proof();
