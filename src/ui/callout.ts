/** The voices of the ride: one line of news, and the plates that introduce whoever is after you. */
import type { ActiveOrder, ChaserKind, GameCtx, RunState } from '../types';
import type { Store } from '../save/store';
import { clamp } from '../game/math';
import { KIND_COLOUR, PORTRAIT } from './art';
import { OUT, el, isCalm, play } from './dom';
import { bar, digits, flag } from './live';
import { HEAT_WORDS, KIND_LINE, KIND_WORDS, esc, money } from './words';

export const SLAM = 'cubic-bezier(.2,1.5,.35,1)';

/** What this order would pay if it landed now. Mirrors Orders.finish; callout.test.ts holds the two together. */
export function worth(o: ActiveOrder, run: Pick<RunState, 'multiplier' | 'mode'>): number {
  const t = o.spec.traits, late = o.timeLeft < 0;
  let tip = 60 * o.spec.tipMult * (0.35 + clamp(o.timeLeft / o.timeLimit, 0, 1) * (t.includes('hot') ? 1.6 : 1)) * (o.condition / 100);
  if (t.includes('vip')) tip *= 3;
  if (late) tip *= t.includes('cold') ? 0 : 0.25;
  if (t.includes('quiet') && o.honkedAtDrop) tip = 0;
  return Math.round((o.baseFare + tip * (1 + t.length * 0.25)) * run.multiplier * (run.mode === 'rush' ? 2 : 1));
}

interface Card {
  make(): HTMLElement;
  enter(n: HTMLElement): void;
  /** seconds on screen */
  hold: number;
  prio: number;
  /** seconds it may wait before it is old news */
  ttl: number;
  key?: string;
}

/** A queue that shows one card. A louder card takes the place of a quieter one; with `fresh`, so does an equal one. Cards are made on the frame after the event, once every listener has had its say. */
export class Lane {
  private now: Card | null = null; private node: HTMLElement | null = null; private t = 0; private gap = 0; private queue: Card[] = [];
  constructor(private root: HTMLElement, private out: Keyframe, private fresh = false) {}
  waiting(key: string): boolean { return this.queue.some((c) => c.key === key); }
  push(c: Card): void {
    if (this.fresh) this.queue = this.queue.filter((q) => q.prio > c.prio);
    let i = this.queue.length; while (i > 0 && this.queue[i - 1].prio < c.prio) i--;
    this.queue.splice(i, 0, c);
    if (this.now && (c.prio > this.now.prio || (this.fresh && c.prio === this.now.prio))) { this.leave(90); this.gap = 0; }
  }
  get busy(): boolean { return !!this.now; }
  /** Small news steps aside for a bigger moment. */
  hush(prio: number): void { this.queue = this.queue.filter((c) => c.prio > prio); if (this.now && this.now.prio <= prio) this.leave(120); }
  clear(): void { this.queue.length = 0; this.now = this.node = null; this.gap = 0; this.root.replaceChildren(); }
  private leave(ms: number): void {
    const n = this.node; this.now = this.node = null; this.gap = 0.15;
    if (n) n.animate([{ transform: 'none', opacity: 1 }, isCalm() ? { opacity: 0 } : { ...this.out, opacity: 0 }], { duration: ms, fill: 'forwards', easing: 'ease-in' }).onfinish = () => n.remove();
  }
  step(dt: number, wait = false): void {
    if (this.now) { if ((this.t -= dt) <= 0) this.leave(150); return; }
    this.gap -= dt;
    if (!this.queue.length) return;
    for (const c of this.queue) c.ttl -= dt;
    while (this.queue.length && this.queue[0].ttl <= 0) this.queue.shift();
    const c = this.queue[0];
    if (!c || this.gap > 0 || wait) return;
    this.queue.shift(); this.now = c; this.t = c.hold; this.node = c.make();
    this.root.replaceChildren(this.node); c.enter(this.node);
  }
}

/** What the notice slot may say, quietest first. */
export type Loud = 1 | 2 | 3;
const TIP = /<mark>(.*?)<\/mark>/;

/** Two lanes on the edge of the sheet: one line of news under the heat bars, and arrival plates at the side. */
export class Callouts {
  readonly notices = el('<div class="hd-ev" role="status"></div>');
  readonly strips = el('<div class="strips" role="status"></div>');
  readonly late = el('<div class="late-chip" hidden><i></i><b></b><span></span><u></u></div>');
  /** the plates come in from the left on a wide phone, away from the drift thumb */
  left = false;
  /** phones have room for one voice at a time */
  small = false;
  private news: Lane; private side: Lane;
  private met = new Set<ChaserKind>(); private lines = new Map<ChaserKind, string>();
  private top = 0; private until = 0; private total = 1; private special = ''; private pays = (n: number): string => `${n} s, Rs ${this.prize}`; private prize = '';

  constructor(private ctx: GameCtx, private store: Store, private riding: () => boolean) {
    this.news = new Lane(this.notices, { transform: 'translateY(-60%) scale(.9)' }, true);
    this.side = new Lane(this.strips, { transform: 'scale(.2)' });
    this.wire();
  }

  reset(): void { this.news.clear(); this.side.clear(); this.met.clear(); this.lines.clear(); this.top = Math.floor(this.ctx.run.heat); this.until = 0; this.special = ''; this.late.hidden = true; }

  /** One line under the heat bars. The newest line of the same weight wins. */
  say(text: string, prio: Loud = 1, tone: 'good' | 'bad' | 'info' = 'info', small = ''): void {
    this.news.push({ prio, hold: prio === 3 ? 1.7 : small ? 1.9 : 1.1, ttl: prio === 1 ? 0.8 : 3, enter: (n) => play(n, [{ transform: 'translateY(-70%) scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200, SLAM),
      make: () => el(`<div class="hd-say ${tone}"><b>${esc(text)}</b>${small ? `<small>${esc(small)}</small>` : ''}</div>`) });
  }

  private wire(): void {
    const { bus } = this.ctx, on = this.riding;
    bus.on('chaserWake', (e) => { if (on() && e.chaser.kind === 'dogs') this.meet('dogs', e.chaser.name, null); });
    bus.on('chaserSpawn', (e) => { if (on() && this.ctx.run.phase !== 'ending') this.meet(e.chaser.kind, e.chaser.name, e.announced); });
    bus.on('heat', (e) => { if (on() && e.up && e.level > this.top) { this.top = e.level; this.say(HEAT_WORDS[e.level], 2, 'bad', this.store.data.runs < 2 && e.level < 3 ? 'More heat, more chasers' : ''); } });
    bus.on('district', (e) => { if (on() && e.first) this.say(e.name); });
    bus.on('special', (e) => { if (on()) this.lateShift(e.kind, e.name, e.call, e.seconds, e.reward); });
    bus.on('specialEnd', (e) => { if (!on()) return; this.until = 0; this.late.hidden = true; this.say(`${e.wiped ? 'Wiped out' : 'Outlasted'}! +Rs ${money(e.pay)}`, 3, 'good', e.name); });
    // The late-shift plate already says its own popup.
    bus.on('popup', (e) => { if (on() && !(this.special && e.text.includes(this.special))) this.say(e.text, 1, e.tone); });
  }

  private plate(kind: ChaserKind, name: string, tip: string, extra: string): HTMLElement {
    return el(`<div class="hd-arr" style="--kc:${KIND_COLOUR[kind]}"><div class="hd-face">${PORTRAIT[kind]}</div><div class="hd-who${name.length > 15 ? ' long' : ''}"><b>${esc(name)}</b><span>${tip}</span>${extra}</div></div>`);
  }
  private slide(n: HTMLElement): void {
    const d = this.left ? -1 : 1;
    play(n, [{ transform: `translateX(${d * 110}%)` }, { transform: `translateX(${d * -4}%)`, offset: 0.7 }, { transform: 'none' }], 260, OUT);
    play(n.firstElementChild!, [{ transform: 'scale(1.8) rotate(-12deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200, SLAM, 140);
  }

  /** The first of each kind in a run gets the plate: a face, a name and how to beat them. After that the tab on the edge is enough. */
  private meet(kind: ChaserKind, name: string, line: string | null): void {
    if (line) this.lines.set(kind, line);
    if (this.met.has(kind)) return;
    this.met.add(kind);
    const old = this.store.nemesis(kind);
    this.side.push({
      key: kind, prio: 2, hold: old ? 2.4 : 1.8, ttl: 9, enter: (n) => this.slide(n),
      make: () => {
        const say = this.lines.get(kind) ?? old?.line, live = old?.source === 'live' && old.line === say;
        return this.plate(kind, name || KIND_WORDS[kind], KIND_LINE[kind].match(TIP)?.[1] ?? '', say ? `<em>\u201c${esc(say)}\u201d${live ? ' <i class="src live">live</i>' : ''}</em>` : old ? `<em>Last time: ${esc(old.lastOutcome)}</em>` : '');
      },
    });
  }

  /** The shift goals use the same edge, so the two can never lie on each other. */
  paper(make: () => HTMLElement, hold: number): void { this.side.push({ make, hold, prio: 1, ttl: 12, enter: (n) => this.slide(n) }); }

  private lateShift(kind: ChaserKind, name: string, call: string, seconds: number, reward: number): void {
    this.special = name; this.total = Math.max(1, seconds); this.until = this.ctx.run.time + seconds;
    const [i, b, s] = this.late.children as unknown as HTMLElement[];
    i.innerHTML = PORTRAIT[kind]; i.style.background = KIND_COLOUR[kind]; b.textContent = name; this.prize = money(reward); this.late.hidden = false; digits(s, -1, () => '');
    const rest = call.startsWith(name) ? call.slice(name.length).replace(/^[\s!:.,]+/, '') : call;
    this.side.push({ prio: 3, hold: 2.4, ttl: 4, enter: (n) => this.slide(n), make: () => this.plate(kind, `${name}!`, `Survive ${Math.round(seconds)} s for <mark>Rs ${money(reward)}</mark>`, rest ? `<em>${esc(rest)}</em>` : '') });
  }

  /** `quiet` holds everything back while something bigger has the floor, `mum` only the news. */
  step(dt: number, quiet: boolean, mum: boolean): void {
    this.news.step(dt, quiet || mum || (this.small && this.side.busy)); this.side.step(dt, quiet);
    if (this.until) {
      const left = Math.max(0, this.until - this.ctx.run.time);
      digits(this.late.children[2], Math.ceil(left), this.pays); bar(this.late.children[3] as HTMLElement, '--v', left / this.total, 400);
      flag(this.late, 'under', !!this.notices.firstElementChild);
    }
  }
  hush(): void { this.news.hush(1); }
}
