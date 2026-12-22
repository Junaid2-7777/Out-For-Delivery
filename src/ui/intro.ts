/** The first-launch introduction: five printed panels over the live city, about nine seconds, one key away from over. */
import type { ChaserKind } from '../types';
import type { ChaseCamera, Shot } from '../render/camera';
import { KIND_COLOUR, PORTRAIT, halftone } from './art';
import { sMark } from './brand';
import { OUT, el, isCalm, isCoarse, play } from './dom';

const KEY = 'out-for-delivery-intro', SLAM = 'cubic-bezier(.2,1.35,.4,1)', DROP = 'cubic-bezier(.5,0,.9,.6)';
const HOLD = 0.55;
export const introSeen = (): boolean => { try { return localStorage.getItem(KEY) !== null; } catch { return false; } };
export const markSeen = (): void => { try { localStorage.setItem(KEY, '1'); } catch { /* it plays again next time */ } };

interface Beat { sec: number; shot: (tall: boolean) => Shot; build: () => string; enter: (p: HTMLElement, i: Intro) => void }

const CAST: [ChaserKind, string, string, string][] = [['dogs', 'Dogs', 'bite', '#8f5227'], ['cop', 'Cop', 'stops you', '#1b3fb0'], ['uncle', 'Uncle', 'rams', '#a01a35'], ['rival', 'Rival', 'steals', '#e2603f']];
const CLOCK = `<svg viewBox="0 0 200 200" aria-hidden="true"><g stroke="#2a2050" stroke-linejoin="round" stroke-linecap="round"><path d="M80 8H120V30H80ZM156 34L172 50" stroke-width="12" fill="#fff1d8"/><circle cx="106" cy="118" r="76" fill="#2a2050" stroke-width="8"/><circle cx="100" cy="110" r="76" fill="#fdf6ea" stroke-width="10"/><circle class="in-late" cx="100" cy="110" r="32" fill="none" stroke="#ff2e74" stroke-width="62" stroke-linecap="butt" pathLength="100" stroke-dasharray="100 100" transform="rotate(-90 100 110)"/><path d="M100 44V54M100 166V176M34 110H44M156 110H166" stroke-width="8"/><g class="in-hand"><path d="M100 110V58" stroke-width="12"/></g><circle cx="100" cy="110" r="9" fill="#2a2050"/></g></svg>`;
const BAG = `<svg viewBox="0 0 200 200" aria-hidden="true"><g stroke="#2a2050" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"><path d="M46 66L170 62L186 188L38 192Z" fill="#2a2050"/><path d="M68 54V34A32 26 0 0 1 132 34V54" fill="none" stroke-width="13"/><path d="M34 54H166L178 178H22Z" fill="#ff2e74"/><path d="M34 54L48 26H152L166 54Z" fill="#fff1d8"/></g><g class="in-steam" fill="none" stroke="#fff1d8" stroke-width="11" stroke-linecap="round"><path d="M70 14C58 0 82 -10 70 -26"/><path d="M100 10C88 -4 112 -16 100 -34"/><path d="M130 14C118 0 142 -10 130 -26"/></g><svg x="50" y="66" width="100" height="100" viewBox="0 0 100 100">${sMark().replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg></svg>`;
const RING = `<svg class="in-ring" viewBox="0 0 200 200" aria-hidden="true"><path pathLength="100" d="M108 14C48 6 10 48 14 104C18 164 66 192 116 186C168 180 194 136 186 86C178 38 136 6 78 22"/></svg>`;
const burst = (n: number, r: number): string => `<path d="M${Array.from({ length: n * 2 }, (_, i) => { const a = (i / n) * Math.PI, k = i % 2 ? r : 100 - (i % 3) * 6; return `${(Math.cos(a) * k).toFixed(1)} ${(Math.sin(a) * k).toFixed(1)}`; }).join('L')}Z"/>`;

const BEATS: Beat[] = [
  { sec: 1.7, shot: (t) => ({ dist: t ? 15 : 17, pitch: 0.72, yaw: 0.5, side: t ? 0 : 0.2, lift: t ? 0.17 : 0 }),
    build: () => `<canvas class="in-tone"></canvas>${RING}<div class="in-say"><h1>You</h1><p>${sMark()}<span>New rider at Sijjy</span></p></div>`,
    enter: (p, i) => {
      const c = p.querySelector('canvas')!, W = Math.round(innerWidth / 1.5), H = Math.round(innerHeight / 1.5), t = i.tall;
      halftone(c, W, H, '#ff2e74', 11, t ? (u, v) => (v - 0.54 + (u - 0.5) * 0.16) * 7 : (u, v) => 1 - (u - 0.4 + (v - 0.5) * 0.2) * 6);
      play(c, [{ transform: t ? 'translateY(60%)' : 'translateX(-60%)' }, { transform: 'none' }], 260, OUT);
      play(p.querySelector('h1')!, [{ transform: 'translateX(-90%) skewX(20deg)' }, { transform: 'none' }], 300, SLAM, 60);
      play(p.querySelector('p')!, [{ transform: 'translateY(6rem) rotate(9deg)', opacity: 0 }, { transform: 'rotate(-3deg)', opacity: 1 }], 320, SLAM, 300);
      play(p.querySelector('.in-ring path')!, [{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], 380, 'ease-out', 420);
      i.jolt(5);
    } },
  { sec: 1.7, shot: (t) => ({ dist: t ? 58 : 84, pitch: 0.86, yaw: -0.35, side: 0, lift: t ? 0.05 : 0.04 }),
    build: () => '<i class="in-bar top"></i><i class="in-bar low"></i><div class="in-say"><h1><span>The city</span></h1><p><span>It bites.</span></p></div>',
    enter: (p, i) => {
      p.querySelectorAll('.in-bar').forEach((b, n) => play(b, [{ transform: `translateY(${n ? 100 : -100}%)` }, { transform: 'none' }], 260, OUT));
      play(p.querySelector('h1')!, [{ transform: 'translateX(60%) skewX(-24deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 340, SLAM, 60);
      const b = p.querySelector('p')!; play(b, [{ transform: 'rotate(-22deg) scale(3.2)', opacity: 0 }, { transform: 'rotate(-6deg)', opacity: 1 }], 200, DROP, 640); i.at(0.82, () => i.jolt(8));
    } },
  { sec: 1.7, shot: (t) => ({ dist: t ? 20 : 24, pitch: 0.6, yaw: 0.9, side: 0, lift: 0 }),
    build: () => `<div class="in-half l"><i></i><div>${BAG}<h1>One bag</h1></div></div><div class="in-half r"><i></i><div>${CLOCK}<h1>One clock</h1></div></div>`,
    enter: (p, i) => {
      p.querySelectorAll('.in-half').forEach((h, n) => { play(h, [{ transform: i.tall ? `translateY(${n ? 105 : -105}%)` : `translate(${n ? 60 : -60}%, ${n ? 100 : -100}%)` }, { transform: 'none' }], 300, OUT, n * 420); i.at(0.16 + n * 0.42, () => i.jolt(7)); });
      p.querySelectorAll('.in-half svg:not(svg svg)').forEach((s, n) => play(s, [{ transform: 'translateY(-30%) scale(1.5) rotate(-20deg)' }, { transform: 'none' }], 360, SLAM, 80 + n * 420));
      play(p.querySelector('.in-hand')!, [{ transform: 'rotate(0)' }, { transform: 'rotate(300deg)' }], 1000, 'steps(10, end)', 620).updatePlaybackRate(1);
      play(p.querySelector('.in-late')!, [{ strokeDashoffset: 100 }, { strokeDashoffset: 17 }], 1000, 'steps(10, end)', 620);
    } },
  { sec: 2.7, shot: (t) => ({ dist: t ? 34 : 40, pitch: 0.8, yaw: 0.2, side: 0, lift: 0 }),
    build: () => `<div class="in-cast">${CAST.map(([k, n, v]) => `<div class="in-foe ${k}" style="--kc:${KIND_COLOUR[k]}"><canvas></canvas><div class="in-face">${PORTRAIT[k]}</div><h2>${n}<b>${v}</b></h2></div>`).join('')}</div>`,
    enter: (p, i) => {
      p.querySelectorAll<HTMLElement>('.in-foe').forEach((f, n) => {
        const d = n * 340, W = f.offsetWidth || 400, H = f.offsetHeight || 800;
        halftone(f.querySelector('canvas')!, Math.round(W / 1.5), Math.round(H / 1.5), CAST[n][3], 10, i.tall ? (u) => 1.15 - u * 1.5 : (_u, v) => v * 1.5 - 0.35);
        play(f, [{ transform: i.tall ? `translateX(${n % 2 ? 110 : -110}%)` : `translateY(${n % 2 ? 110 : -110}%)` }, { transform: 'none' }], 230, OUT, d);
        play(f.querySelector('.in-face')!, [{ transform: 'scale(2.1) rotate(16deg)' }, { transform: 'none' }], 300, SLAM, d + 60);
        play(f.querySelector('b')!, [{ transform: 'scale(2.6) rotate(-18deg)', opacity: 0 }, { transform: 'rotate(-4deg)', opacity: 1 }], 170, DROP, d + 210);
        i.at(d / 1000 + 0.14, () => i.jolt(9, true));
      });
    } },
  { sec: 0.95, shot: (t) => ({ dist: t ? 24 : 26, pitch: 0.9, yaw: 0, side: 0, lift: 0 }),
    build: () => `<svg class="in-burst" viewBox="-100 -100 200 200" aria-hidden="true"><g fill="#2a2050" transform="translate(3 4)">${burst(13, 66)}</g><g fill="#ffae1f">${burst(13, 66)}</g><g fill="#ff2e74" transform="scale(.56) rotate(9)">${burst(13, 70)}</g></svg><h1>Go!</h1>`,
    enter: (p, i) => {
      play(p.querySelector('.in-burst')!, [{ transform: 'scale(0) rotate(-50deg)' }, { transform: 'none' }], 300, SLAM);
      play(p.querySelector('h1')!, [{ transform: 'scale(.2) rotate(14deg)' }, { transform: 'rotate(-6deg)' }], 280, SLAM, 60); i.jolt(14, true);
    } },
];

export class Intro {
  readonly root = el('<div class="intro" hidden><div class="in-stage"></div><div class="in-foot"><span class="in-pips"></span><span class="in-go"></span><i class="in-skip"></i></div></div>');
  isOpen = false; tall = false;
  /** acted on at the next frame, so the key that ends the introduction never also reaches the ride */
  private want: '' | 'next' | 'skip' = '';
  private n = -1; private t = 0; private since = 0; private hold = 0; private finger = false; private fresh = false; private cues: [number, () => void][] = [];
  private rig: ChaseCamera | null = null; private done: () => void = () => {};
  private stage = this.root.firstElementChild as HTMLElement; private foot = this.root.lastElementChild as HTMLElement;

  constructor(private shake: (mis: number) => void, private thud: (heavy: boolean) => void) {
    this.root.addEventListener('pointerdown', (e) => { e.preventDefault(); this.finger = true; this.press(); });
    for (const t of ['pointerup', 'pointercancel'] as const) addEventListener(t, () => { this.finger = false; });
  }

  /** Plays over whatever the city is doing. `done` runs under the last panel, so the ride is already there when it lifts. */
  open(rig: ChaseCamera, done: () => void): void {
    this.isOpen = true; this.rig = rig; this.done = done; this.n = -1; this.hold = 0; this.want = ''; this.finger = this.fresh = false; this.tall = innerHeight > innerWidth;
    this.root.hidden = false; this.root.className = `intro${this.tall ? ' tall' : ''}`; this.stage.replaceChildren();
    this.foot.querySelector('.in-pips')!.innerHTML = BEATS.map(() => '<i></i>').join('');
    this.foot.querySelector('.in-go')!.textContent = isCoarse() ? 'Tap for next, hold to skip' : 'Any key for next, hold to skip';
    markSeen(); this.next();
  }

  /** A fresh key or tap: on to the next panel, unless this one has only just landed. */
  press(): void { if (!this.isOpen) return; this.fresh = true; if (this.since > 0.12) this.want ||= 'next'; }
  skip(): void { if (this.isOpen) this.want = 'skip'; }
  at(t: number, fn: () => void): void { this.cues.push([t, fn]); }
  jolt(mis: number, heavy = false): void { if (!isCalm()) this.shake(mis); this.thud(heavy); }

  private next(): void {
    if (++this.n >= BEATS.length) { this.close(false); return; }
    const b = BEATS[this.n], p = el(`<section class="in-panel p${this.n}">${b.build()}</section>`), old = this.stage.lastElementChild;
    this.t = b.sec; this.since = 0; this.cues = [];
    this.stage.append(p); b.enter(p, this);
    if (old) { old.classList.add('out'); setTimeout(() => old.remove(), this.n === 4 ? 260 : 200); }
    if (this.rig) this.rig.shot = isCalm() ? { ...b.shot(this.tall), yaw: 0, dist: 44, pitch: 1 } : b.shot(this.tall);
    this.foot.querySelectorAll('.in-pips i').forEach((e, i) => e.classList.toggle('f', i <= this.n));
  }

  private close(skipped: boolean): void {
    this.isOpen = false; this.cues = [];
    const { rig, root } = this;
    this.done(); if (rig) rig.shot = null;
    root.classList.add('off');
    const last = this.stage.lastElementChild!;
    if (!skipped && !isCalm()) last.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(3.4) rotate(10deg)', opacity: 1, offset: 0.8 }, { transform: 'scale(4) rotate(12deg)', opacity: 0 }], { duration: 300, easing: 'ease-in', fill: 'forwards' });
    else last.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'forwards' });
    setTimeout(() => { if (!this.isOpen) { root.hidden = true; this.stage.replaceChildren(); } }, 310);
  }

  update(dt: number, keyDown: boolean): void {
    if (!this.isOpen) return;
    this.since += dt; this.t -= dt;
    while (this.cues.length && this.cues[0][0] <= this.since) this.cues.shift()![1]();
    this.hold = this.fresh && (keyDown || this.finger) ? this.hold + dt : 0;
    this.root.style.setProperty('--hold', Math.min(1, Math.max(0, (this.hold - 0.12) / (HOLD - 0.12))).toFixed(2));
    const w = this.want; this.want = '';
    if (w === 'skip' || this.hold > HOLD) this.close(true); else if (w === 'next' || this.t <= 0) this.next();
  }
}
