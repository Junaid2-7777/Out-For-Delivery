/** The loud print: meetings, flame words, lost segments, late-shift banners. One thing at a time in each lane. */
import type { ActiveOrder, ChaserKind, GameCtx, RunState } from '../types';
import type { Store } from '../save/store';
import { clamp } from '../game/math';
import { KIND_COLOUR, PORTRAIT, scooterIcon } from './art';
import { OUT, SPRING, el, flag, isCalm, num, play } from './dom';
import { HEAT_WORDS, HIT_WORDS, KIND_LINE, KIND_SHORT, KIND_WORDS, esc, money } from './words';

const SLAM = 'cubic-bezier(.5,0,.9,.6)';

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

/** A queue that shows one card. A louder card takes the place of a quieter one. Cards are made on the frame after the event, once every listener has had its say. */
export class Lane {
  private now: Card | null = null; private node: HTMLElement | null = null; private t = 0; private gap = 0; private queue: Card[] = [];
  constructor(private root: HTMLElement, private out: Keyframe, private onShow: () => void = () => {}) {}
  drop(key: string): void { this.queue = this.queue.filter((c) => c.key !== key); }
  waiting(key: string): boolean { return this.queue.some((c) => c.key === key); }
  push(c: Card): void {
    let i = this.queue.length; while (i > 0 && this.queue[i - 1].prio < c.prio) i--;
    this.queue.splice(i, 0, c);
    if (this.now && c.prio > this.now.prio) { this.leave(90); this.gap = 0; }
  }
  get loud(): boolean { return this.now?.prio === 3; }
  /** Small news steps aside for a bigger moment. */
  hush(prio: number): void { this.queue = this.queue.filter((c) => c.prio > prio); if (this.now && this.now.prio <= prio) this.leave(120); }
  clear(): void { this.queue.length = 0; this.now = this.node = null; this.gap = 0; this.root.replaceChildren(); }
  private leave(ms: number): void {
    const n = this.node; this.now = this.node = null; this.gap = 0.2;
    if (n) n.animate([{ transform: 'none', opacity: 1 }, isCalm() ? { opacity: 0 } : { ...this.out, opacity: 0 }], { duration: ms, fill: 'forwards', easing: 'ease-in' }).onfinish = () => n.remove();
  }
  step(dt: number, wait = false): void {
    if (this.now) { if ((this.t -= dt) <= 0) this.leave(200); return; }
    this.gap -= dt;
    if (!this.queue.length) return;
    for (const c of this.queue) c.ttl -= dt;
    while (this.queue.length && this.queue[0].ttl <= 0) this.queue.shift();
    const c = this.queue[0];
    if (!c || this.gap > 0 || wait) return;
    this.queue.shift(); this.now = c; this.t = c.hold; this.node = c.make();
    this.root.replaceChildren(this.node); this.onShow(); c.enter(this.node);
  }
}

const slam = (n: HTMLElement): void => { play(n, [{ transform: 'scale(2.3) rotate(-7deg)', opacity: 0 }, { transform: 'scale(.94) rotate(1deg)', opacity: 1, offset: 0.75 }, { transform: 'none', opacity: 1 }], 230, SLAM); };

export class Callouts {
  readonly stage = el('<div class="stage"></div>');
  readonly strips = el('<div class="strips"></div>');
  readonly late = el('<div class="late-chip" hidden><i></i><b></b><span></span><u></u></div>');
  private centre: Lane; private side: Lane;
  private met = new Set<ChaserKind>(); private lines = new Map<ChaserKind, string>();
  private top = 0; private hit = ''; private until = 0; private total = 1; private special = ''; private lost: { hp: number; by: ChaserKind | null } | null = null;

  constructor(private ctx: GameCtx, private store: Store, private riding: () => boolean, private who: (s: string) => void) {
    // Never on the road ahead: riding up the sheet puts the lane at the bottom, any other way puts it at the top.
    // A tall phone has papers up there, so its lane stays under the rider.
    this.centre = new Lane(this.stage, { transform: 'translateY(-1rem) scale(.9)' }, () => flag(this.stage, 'low', innerWidth <= 700 || Math.cos(ctx.player.h) < -0.3));
    this.side = new Lane(this.strips, { transform: 'translateX(115%)' });
    this.stage.style.setProperty('--torn2', torn2(44));
    this.wire();
  }

  reset(): void { this.centre.clear(); this.side.clear(); this.met.clear(); this.lines.clear(); this.top = Math.floor(this.ctx.run.heat); this.until = 0; this.special = this.hit = ''; this.lost = null; this.late.hidden = true; }

  private wire(): void {
    const { bus } = this.ctx, on = this.riding;
    bus.on('chaserWake', (e) => { if (on() && e.chaser.kind === 'dogs') this.meet('dogs', e.chaser.name, null); });
    bus.on('chaserSpawn', (e) => { if (on() && this.ctx.run.phase !== 'ending') this.meet(e.chaser.kind, e.chaser.name, e.announced); });
    bus.on('heat', (e) => { if (on() && e.up && e.level > this.top) { this.top = e.level; this.flames(e.level); } });
    bus.on('impact', (e) => { if (e.strength > 6) this.hit = e.with; });
    bus.on('playerHurt', (e) => { if (on() && e.hp > 0) this.lost = e; });
    bus.on('district', (e) => { if (on() && e.first) this.district(e.name); });
    bus.on('special', (e) => { if (on()) this.banner(e.kind, e.name, e.call, e.seconds, e.reward); });
    bus.on('specialEnd', (e) => {
      if (!on()) return;
      this.until = 0; this.late.hidden = true;
      this.centre.push({ prio: 3, hold: 1.7, ttl: 4, enter: slam, make: () => el(`<div class="big-word end"><small>${esc(e.name)}</small><b>${e.wiped ? 'Wiped out!' : 'Outlasted!'}</b><em>+Rs ${money(e.pay)}</em></div>`) });
    });
    bus.on('popup', (e) => {
      // The banner already says these.
      if (!on() || (this.special && e.text.includes(this.special))) return;
      this.centre.push({ key: e.text, prio: 1, hold: 1.7, ttl: 2.5, make: () => el(`<div class="pop ${e.tone}">${esc(e.text)}</div>`), enter: (n) => play(n, [{ transform: 'translateY(1.6rem) rotate(-4deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220) });
    });
  }

  /** The first of each kind in a run gets the strip: a face, a name, what they do and how to beat them. */
  private meet(kind: ChaserKind, name: string, line: string | null): void {
    if (line) this.lines.set(kind, line);
    if (this.met.has(kind)) { if (!this.side.waiting(kind)) this.who(`${KIND_SHORT[kind]}: ${name || KIND_WORDS[kind]}`); return; }
    this.met.add(kind);
    const old = this.store.nemesis(kind);
    this.side.push({
      key: kind, prio: 2, hold: old ? 3.4 : 2.9, ttl: 9,
      make: () => {
        const say = this.lines.get(kind) ?? old?.line, live = old?.source === 'live' && old.line === say;
        return el(`<div class="nem"><div class="nem-face ink" style="--kc:${KIND_COLOUR[kind]}">${PORTRAIT[kind]}</div><div class="nem-txt"><small>${KIND_WORDS[kind]}</small><h3>${esc(name || KIND_WORDS[kind])}${old ? (kind === 'dogs' ? ' are back' : ' is back') : ''}</h3><p class="do">${KIND_LINE[kind]}</p>${say ? `<p class="say">\u201c${esc(say)}\u201d${live ? ' <i class="src live">live</i>' : ''}</p>` : ''}${old ? `<em>Last time: ${esc(old.lastOutcome)}</em>` : ''}</div></div>`);
      },
      enter: (n) => {
        play(n, [{ transform: 'translateX(110%) skewX(-12deg)' }, { transform: 'translateX(-1.2rem) skewX(3deg)', offset: 0.7 }, { transform: 'none' }], 360, OUT);
        play(n.firstElementChild!.firstElementChild!, [{ transform: 'scale(2.1) rotate(-12deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220, SLAM, 220);
      },
    });
  }

  /** A paper card on the same edge as the meetings, so the two can never lie on each other. */
  paper(make: () => HTMLElement, hold: number): void {
    this.side.push({ make, hold, prio: 1, ttl: 12, enter: (n) => {
      play(n, [{ transform: 'translateX(112%) rotate(5deg)' }, { transform: 'none' }], 320, SPRING);
      const s = n.querySelector('.stamp'); if (s) play(s, [{ transform: 'rotate(-26deg) scale(2.8)', opacity: 0 }, { transform: 'rotate(-9deg)', opacity: 1 }], 200, SLAM, 260);
    } });
  }

  private flames(level: number): void {
    const first = level < 3 && this.store.data.runs < 2;
    this.centre.push({ prio: 2, hold: first ? 1.8 : 1, ttl: 3, enter: slam, make: () => el(`<div class="big-word h${level}"><b>${HEAT_WORDS[level]}</b>${first ? '<small>More flames, more chasers</small>' : ''}</div>`) });
  }

  private hurt(hp: number, by: ChaserKind | null): void {
    const why = by && (!this.hit || this.hit === 'chaser') ? KIND_SHORT[by] : HIT_WORDS[this.hit] ?? (by ? KIND_SHORT[by] : 'Crash');
    this.centre.push({
      prio: 4, hold: hp === 1 ? 1.7 : 1.3, ttl: 1.5,
      make: () => {
        const max = Math.max(hp + 1, this.ctx.run.maxHp);
        return el(`<div class="lost${hp === 1 ? ' last' : ''}"><div class="lost-row">${scooterIcon}${Array.from({ length: max }, (_, i) => `<i class="${i < hp ? '' : i === hp ? 'break' : 'gone'}">${i === hp ? '<u></u><u></u><u></u><u></u>' : ''}</i>`).join('')}</div><b>${why}: \u22121 scooter</b>${hp === 1 ? '<em>One more hit!</em>' : ''}</div>`);
      },
      enter: (n) => {
        play(n, [{ transform: 'translateY(1.5rem) scale(.6) rotate(-6deg)', opacity: 0 }, { transform: 'scale(1.12) rotate(2deg)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], 240, OUT);
        n.querySelectorAll('.break u').forEach((u, i) => u.animate([{ transform: 'none', opacity: 1 }, isCalm() ? { opacity: 0 } : { transform: `translate(${[-1.7, -0.5, 0.8, 1.9][i]}rem, ${[1.6, -1.5, 2.1, -0.9][i]}rem) rotate(${[-140, 90, 170, -80][i]}deg)`, opacity: 0 }], { duration: 620, delay: 260, fill: 'both', easing: 'cubic-bezier(.15,.7,.5,1)' }));
      },
    });
  }

  private district(name: string): void {
    this.centre.push({ prio: 1, hold: 1.5, ttl: 2, make: () => el(`<div class="place"><small>Now entering</small><b>${esc(name)}</b></div>`), enter: (n) => play(n, [{ transform: 'translateX(-3rem) skewX(-14deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 260, OUT) });
  }

  private banner(kind: ChaserKind, name: string, call: string, seconds: number, reward: number): void {
    this.centre.drop(call); this.special = name; this.total = Math.max(1, seconds); this.until = this.ctx.run.time + seconds;
    const [i, b, s] = this.late.children as unknown as HTMLElement[];
    i.innerHTML = PORTRAIT[kind]; i.style.background = KIND_COLOUR[kind]; b.textContent = name; s.dataset.pay = money(reward); this.late.hidden = false;
    const rest = call.startsWith(name) ? call.slice(name.length).replace(/^[\s!:.,]+/, '') : call;
    this.centre.push({
      prio: 3, hold: 2.3, ttl: 4,
      make: () => el(`<div class="banner" style="--kc:${KIND_COLOUR[kind]}"><div class="bn-in"><i class="nem-face ink" style="--kc:${KIND_COLOUR[kind]}">${PORTRAIT[kind]}</i><div class="bn-txt"><b>${esc(name)}!</b><span>${esc(rest)}</span></div><div class="bn-pay"><small>Survive ${Math.round(seconds)} s</small><b>Rs ${money(reward)}</b></div></div></div>`),
      enter: (n) => {
        play(n, [{ transform: 'translateX(-102%) rotate(-2deg)' }, { transform: 'translateX(1.2%)', offset: 0.75 }, { transform: 'none' }], 340, OUT);
        n.querySelectorAll('.bn-in > *').forEach((e, i) => play(e, [{ transform: 'scale(1.9) rotate(-8deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200, SLAM, 200 + i * 90));
      },
    });
  }

  step(dt: number): void {
    if (this.lost) { this.hurt(this.lost.hp, this.lost.by); this.lost = null; }
    this.hit = ''; this.centre.step(dt);
    this.side.step(dt, this.centre.loud); // a meeting waits for the banner to leave its corner
    if (this.until) {
      const left = Math.max(0, this.until - this.ctx.run.time);
      num(this.late.children[2], Math.ceil(left), (n) => `${n} s, Rs ${(this.late.children[2] as HTMLElement).dataset.pay}`);
      num(this.late.children[3], Math.ceil(left * 4), () => ''); (this.late.children[3] as HTMLElement).style.transform = `scaleX(${(left / this.total).toFixed(2)})`;
    }
  }
  hush(): void { this.centre.hush(1); }
}

/** Paper torn along both long edges. */
function torn2(n: number): string {
  let r = 11; const jag = (): number => { r = (r * 16807) % 2147483647; return (r % 100) / 100 * 9; };
  const top: string[] = [], low: string[] = [];
  for (let i = 0; i <= n; i++) { const x = (i / n * 100).toFixed(1); top.push(`${x}% ${jag().toFixed(1)}px`); low.unshift(`${x}% calc(100% - ${jag().toFixed(1)}px)`); }
  return `polygon(${[...top, ...low].join(',')})`;
}
