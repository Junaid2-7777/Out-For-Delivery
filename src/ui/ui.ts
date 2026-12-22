import type * as THREE from 'three';
import '@fontsource/passion-one/latin-400.css';
import '@fontsource/passion-one/latin-700.css';
import '@fontsource/khand/latin-500.css';
import '@fontsource/khand/latin-600.css';
import '@fontsource/khand/latin-700.css';
import '@fontsource/kalam/latin-400.css';
import '@fontsource/dm-mono/latin-400.css';
import '@fontsource/dm-mono/latin-500.css';
import './style.css';
import './small.css';
import './summary.css';
import './intro.css';
import type { Debrief, GameCtx, ModeId, RunSummary, Settings, UpgradeId } from '../types';
import type { Action, Input } from '../game/input';
import type { Store } from '../save/store';
import type { FlowField } from '../world/flow';
import type { ChaseCamera } from '../render/camera';
import { PORTRAIT, halftone, logo, scooterIcon } from './art';
import { Nav, OUT, SPRING, cssVar, el, flag, isCalm, play, refs, setCalm, setCoarse } from './dom';
import { Atlas } from './atlas';
import { Hud } from './hud';
import { garagePanel } from './cards';
import { howtoSheet } from './howto';
import { Intro, introSeen } from './intro';
import { Lesson } from './lesson';
import { liveryFor } from '../play/progress';
import { proof } from './proof';
import type { Ledger } from '../ai/ledger';
import { Progress } from '../play/progress-run';
import { paintPlayer } from '../render/models';
import { pauseScreen, settingsForm, titleScreen } from './screens';
import { RunShow, pickerScreen, watchRuns } from './summary';
import { touchControls, type TouchPad } from './touch';

export interface UiActions {
  start(mode: ModeId): void;
  restart(): void;
  pick(id: UpgradeId): void;
  pause(on: boolean): void;
  title(): void;
  settings(s: Settings): void;
  /** knocks the ink plates out of register when a panel lands */
  jolt(mis: number): void;
}

type Screen = 'loading' | 'title' | 'hud' | 'picker' | 'pause' | 'summary';

/** Every DOM screen: title, HUD, upgrade picker, pause, summary. Reads ctx, listens to the bus, calls actions. */
export class UI {
  private base: HTMLElement; private layer: HTMLElement; private wash: HTMLCanvasElement; private frame: HTMLCanvasElement;
  private hud: Hud; private nav: Nav; private loader: HTMLElement | null; private touch: TouchPad | null = null;
  private screen: Screen = 'loading'; private under: Screen = 'title';
  private form: ReturnType<typeof settingsForm> | null = null; private formHost: { rows: HTMLElement[][]; r: number; c: number } | null = null;
  readonly atlas = new Atlas();
  private route: FlowField | null = null;
  /** the introduction and the tall title move the camera; set once by main */
  rig: ChaseCamera | null = null;
  readonly intro: Intro; private lesson: Lesson; private sheet: HTMLElement | null = null; private early = false;
  private garage = false; private progress: Progress;
  private openAt = 0; private show: RunShow | null = null; private picked = false; private washKind = ''; private booted = false;

  constructor(private root: HTMLElement, private ctx: GameCtx, private input: Input, private store: Store, private actions: UiActions) {
    this.base = el(`<div class="ofd"><svg class="defs" aria-hidden="true"><filter id="rough" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="4" result="d"/><feTurbulence type="fractalNoise" baseFrequency=".3" numOctaves="2" seed="9"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -10 6.9"/><feComposite in="d" in2="" operator="in"/></filter></svg><canvas class="frame"></canvas><canvas class="wash"></canvas><div class="layer"></div></div>`);
    root.replaceChildren(this.base);
    this.frame = this.base.querySelector('.frame')!; this.wash = this.base.querySelector('.wash')!; this.layer = this.base.querySelector('.layer')!;
    this.base.style.setProperty('--torn', torn(26, 5, 7)); this.base.style.setProperty('--zig', zig(34));
    this.progress = new Progress(ctx, store); this.progress.onPaint = () => this.repaint(); watchRuns(ctx.bus);
    this.hud = new Hud(ctx, store, this.progress);
    this.base.insertBefore(this.hud.root, this.wash);
    this.hud.root.prepend(this.atlas.mini); // first child, so slide-in papers lie over it
    this.lesson = new Lesson(ctx); this.base.insertBefore(this.lesson.root, this.wash);
    this.intro = new Intro((n) => actions.jolt(n), (heavy) => ctx.bus.emit('uiBlip', { kind: heavy ? 'ok' : 'move' }));
    const byThumb = () => {
      if (this.touch) return;
      setCoarse(true); this.base.classList.add('coarse');
      this.touch = touchControls(input, () => actions.pause(true)); this.base.append(this.touch.root); this.touch.show(this.screen === 'hud'); this.lesson.repaint();
      // A phone browser must not answer a held thumb with a menu, a zoom or a page drag.
      for (const t of ['contextmenu', 'gesturestart', 'selectstart', 'dblclick']) document.addEventListener(t, (e) => e.preventDefault());
    };
    if (matchMedia('(pointer: coarse)').matches) byThumb();
    // A laptop with a touchscreen gets the thumbs the first time a finger lands.
    else window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { byThumb(); this.resize(); } });
    const buzz = (ms: number | number[]) => { if (this.touch && !isCalm() && this.screen === 'hud') navigator.vibrate?.(ms); };
    ctx.bus.on('impact', (e) => { if (e.strength > 5) buzz(Math.min(45, 10 + e.strength * 2)); });
    ctx.bus.on('playerHurt', () => buzz([50, 30, 70])); ctx.bus.on('bite', () => buzz(25));
    this.loader = el(`<div class="loader">${logo()}<div class="ld-ride"><svg viewBox="0 0 460 104" aria-hidden="true"><g fill="none" stroke-linecap="round"><path d="M18 90H442" stroke="#2a2050" stroke-width="17"/><path d="M18 90H442" stroke="#fff1d8" stroke-width="3" stroke-dasharray="9 13"/><path class="ld-fill" d="M18 90H442" pathLength="100" stroke="#ff2e74" stroke-width="9"/></g></svg>${LOAD_CAST.map((k, i) => `<i class="ld-foe" data-at="${0.2 + i * 0.2}" style="left:${22 + i * 18.500}%">${PORTRAIT[k]}</i>`).join('')}<div class="ld-bike">${scooterIcon}</div></div><p>Packing your first order</p></div>`);
    this.loader.style.pointerEvents = 'auto'; this.loader.addEventListener('pointerdown', () => this.queue());
    this.base.append(this.loader, this.atlas.root, this.intro.root);
    this.atlas.warm(ctx.map);
    this.nav = new Nav((kind) => ctx.bus.emit('uiBlip', { kind }));
    setCalm(ctx.settings.reducedMotion); this.base.classList.toggle('calm', ctx.settings.reducedMotion);
    ctx.bus.on('settings', (s) => { setCalm(s.reducedMotion); this.base.classList.toggle('calm', s.reducedMotion); });
    input.on((a) => this.action(a));
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  /** Marks, strips and the title notice read how each AI line was made from here. Call once, before the title. */
  attachProof(l: Ledger): void { proof.attach(this.base, l); }

  /** Enter or a tap while the city is still loading is a promise: it starts the shift the moment it can. */
  private queue(): void {
    if (this.early || !this.loader) return;
    this.early = true; const p = this.loader.querySelector('p')!; p.textContent = 'Got it. Starting your shift'; p.classList.add('got');
    play(p, [{ transform: 'scale(1.4) rotate(-6deg)' }, { transform: 'rotate(-2deg)' }], 240);
  }

  private get tall(): boolean { return innerHeight > innerWidth && innerWidth <= 700; }

  private get menuOpen(): boolean { return this.screen !== 'hud' && this.screen !== 'loading' && !this.loader; }

  private repaint(): void { paintPlayer(liveryFor(this.store.data.paint, this.store.data.lifetime)); }

  private resize(): void {
    const w = innerWidth, h = innerHeight;
    const rem = Math.max(16, Math.min(28, h * 0.0174, w * (h > w && w > 700 ? 0.0225 : 0.0116)));
    document.documentElement.style.fontSize = `${rem}px`;
    this.base.style.setProperty('--fit', String(Math.max(1, Math.min(1.6, h / rem / 45, w / rem / 79))));
    this.hud.resize(w, h, rem);
    // The damage frame: red dots that swell toward the edge of the sheet.
    halftone(this.frame, Math.round(w / 1.5), Math.round(h / 1.5), '#e8342f', 9, (u, v) => { const e = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2; return (e - 0.8) * 4.6 * (0.75 + 0.25 * Math.sin((u + v) * 40)); });
    const kind = this.washKind; this.washKind = ''; if (kind) this.setWash(kind);
    this.atlas.resize();
  }

  /** The halftone layer between the city and a menu. */
  private setWash(kind: string): void {
    if (kind === this.washKind) return;
    this.washKind = kind;
    this.wash.classList.toggle('on', !!kind);
    if (!kind) return;
    const W = innerWidth, H = innerHeight, narrow = W < 1000 && H > W, s = 1;
    const ink = '#2a2050', cream = '#fff1d8';
    if (kind === 'title') halftone(this.wash, W * s, H * s, cream, 11, this.tall ? (u, v) => (v - 0.5 + (u - 0.5) * 0.07) * 9 : narrow ? (_u, v) => 1.25 - v * 0.55 : (u, v) => 1 - (u - 0.375 + (v - 0.5) * 0.09) * 5);
    else if (kind === 'picker') halftone(this.wash, W * s, H * s, ink, 11, (_u, v) => 0.12 + v * 1.05);
    else if (kind === 'pause') halftone(this.wash, W * s, H * s, ink, 11, () => 0.62);
    else halftone(this.wash, W * s, H * s, ink, 11, (u, v) => W <= 1000 || H <= 500 ? 1.1 : 0.62 + Math.min(1, Math.max(0, (u - 0.3 + v * 0.06) / 0.3)) * 0.42);
  }

  private open(screen: Screen, node: HTMLElement | null, wash: string): void {
    proof.close();
    this.screen = screen; this.sheet = null; if (this.rig) this.rig.lift = screen === 'title' && this.tall ? 0.23 : 0; this.form = null; this.formHost = null; this.garage = false; this.openAt = performance.now();
    this.layer.replaceChildren(...(node ? [node] : []));
    this.base.dataset.screen = screen;
    this.setWash(wash); this.nav.set([]);
    this.touch?.show(screen === 'hud');
  }

  loading(progress: number): void {
    const l = this.loader;
    if (!l) return;
    if (progress >= 0.85) this.repaint(); // the models are in by now
    l.style.setProperty('--p', progress.toFixed(2));
    for (const f of l.querySelectorAll<HTMLElement>('.ld-foe')) if (progress >= +f.dataset.at!) setTimeout(() => f.classList.add('f'), 260 + +f.dataset.at! * 240);
    if (progress >= 1 && !this.booted) {
      this.booted = true;
      setTimeout(() => {
        this.loader = null; l.classList.add('gone'); setTimeout(() => l.remove(), 400);
        this.openAt = performance.now(); if (this.screen !== 'title') return;
        if (this.early) this.begin('shift'); else this.enterTitle();
      }, this.early ? 160 : 480);
    }
  }

  showTitle(): void {
    this.hud.hide(); this.layer.classList.remove('formed');
    const n = titleScreen(this.store), k = refs(n);
    this.open('title', n, 'title'); n.append(proof.notice());
    for (const m of ['shift', 'daily', 'rush', 'free'] as const) k[m].onclick = () => this.begin(m);
    k.settings.onclick = () => this.openSettings(); k.garage.onclick = () => this.openGarage(); k.howto.onclick = () => this.openHowto();
    this.nav.set([[k.shift, k.garage], [k.daily, k.rush, k.free], [k.howto, k.settings]]);
    if (!this.loader) this.enterTitle();
  }
  /** Any mode opens with the introduction once, on this browser's first shift ever. */
  private begin(mode: ModeId): void {
    if (this.intro.isOpen) return;
    const d = this.store.data;
    if (introSeen() || d.runs > 0 || d.seenIntro || !this.rig) this.actions.start(mode); else this.playIntro(() => this.actions.start(mode));
  }
  private playIntro(done: () => void): void { this.layer.replaceChildren(); this.setWash(''); this.nav.set([]); this.intro.open(this.rig!, done); }

  private openHowto(): void {
    const close = () => { this.sheet?.remove(); this.sheet = null; this.layer.classList.remove('formed'); const h = this.formHost; this.formHost = null; if (h) this.nav.set(h.rows, h.r, h.c); this.ctx.bus.emit('uiBlip', { kind: 'back' }); };
    const f = howtoSheet(close, this.screen === 'title' && this.rig ? () => this.replay() : null);
    this.formHost = { rows: this.nav.rows, r: this.nav.r, c: this.nav.c };
    this.sheet = f.root; this.layer.classList.add('formed'); this.layer.append(f.root); this.nav.set(f.rows);
    play(f.root, [{ transform: 'translateY(3rem) rotate(2deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 300);
  }
  private replay(): void { this.sheet = null; this.form = null; this.formHost = null; this.layer.classList.remove('formed'); this.playIntro(() => this.actions.title()); }

  private enterTitle(): void {
    const k = refs(this.layer);
    if (!k.logo) return;
    play(k.logo, [{ transform: 'translate(-30%, -8%) rotate(-7deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 350);
    [k.tag, k.shift, k.garage, ...this.layer.querySelectorAll('.ticket'), k.strip].forEach((e, i) => play(e, [{ transform: 'translateY(2.2rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], 320, SPRING, 110 + i * 45));
  }

  private openSettings(): void {
    const f = settingsForm({ ...this.ctx.settings }, (s) => this.actions.settings(s), () => this.closeSettings(), this.screen === 'title' && this.rig ? () => this.replay() : null);
    this.formHost = { rows: this.nav.rows, r: this.nav.r, c: this.nav.c };
    this.form = f; this.layer.classList.add('formed'); this.layer.append(f.root); this.nav.set(f.rows);
    play(f.root, [{ transform: 'translateY(3rem) rotate(3deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 300);
  }
  private openGarage(): void {
    const f = garagePanel(this.store, () => this.repaint(), () => this.showTitle());
    this.formHost = { rows: this.nav.rows, r: this.nav.r, c: this.nav.c };
    this.garage = true; this.layer.classList.add('formed'); this.layer.append(f.root); this.nav.set(f.rows);
    play(f.root, [{ transform: 'translateY(3rem) rotate(-2deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 300);
  }
  private closeSettings(): void {
    if (!this.form || !this.formHost) return;
    this.form.root.remove(); this.layer.classList.remove('formed');
    const h = this.formHost; this.form = null; this.formHost = null;
    this.nav.set(h.rows, h.r, h.c); this.ctx.bus.emit('uiBlip', { kind: 'back' });
  }

  showHud(): void { this.layer.classList.remove('formed'); this.open('hud', null, ''); this.hud.show(); this.lesson.start(this.ctx); }

  showPicker(choices: UpgradeId[]): void {
    const n = pickerScreen(choices), cards = [...n.querySelectorAll<HTMLElement>('.card')];
    this.open('picker', n, 'picker'); this.picked = false;
    cards.forEach((c, i) => {
      c.onclick = () => this.take(i);
      play(c, [{ transform: `translateY(130%) rotate(${(i - 1) * 14}deg)` }, { transform: 'none' }], 350, SPRING, i * 60);
    });
    play(n.firstElementChild!, [{ transform: 'translateY(1rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220, OUT, 120);
    this.nav.set([cards], 0, Math.min(1, cards.length - 1));
  }
  private take(i: number): void {
    const cards = this.nav.rows[0], c = cards?.[i];
    if (this.screen !== 'picker' || this.picked || !c || performance.now() - this.openAt < 250) return;
    this.picked = true; this.nav.c = i; this.nav.paint(); this.ctx.bus.emit('uiBlip', { kind: 'ok' });
    // The world resumes at once; the cards leave over the top of it.
    const layer = this.layer, node = layer.firstElementChild as HTMLElement, id = c.dataset.id as UpgradeId;
    this.screen = 'hud'; this.base.dataset.screen = 'hud'; this.setWash(''); this.nav.set([]);
    this.touch?.show(true);
    node.classList.add('leaving');
    cards.forEach((k) => k.animate(k === c ? [{ transform: 'translateY(-1.500rem) scale(1.06)' }, { transform: 'translateY(-1.500rem) scale(1.12)', offset: 0.4 }, { transform: 'translate(20vw, 60vh) scale(.2) rotate(16deg)' }] : [{ transform: 'none' }, { transform: 'translateY(120%)' }], { duration: k === c ? 360 : 200, fill: 'forwards', easing: 'ease-in' }));
    setTimeout(() => node.remove(), 370);
    this.actions.pick(id);
  }

  /** The fold-out city map, from the ride or from the pause screen. */
  openMap(): void {
    if (!this.route || this.atlas.isOpen) return;
    const riding = this.ctx.run.phase === 'playing';
    if (riding) this.actions.pause(true);
    if (this.ctx.run.phase !== 'paused') return;
    this.atlas.open(this.ctx, this.route, riding ? () => this.actions.pause(false) : undefined);
  }

  showPause(on: boolean): void {
    if (!on) {
      this.layer.classList.remove('formed');
      if (this.screen === 'pause') this.open(this.under === 'pause' ? 'hud' : this.under, null, '');
      return;
    }
    if (this.screen === 'pause') return;
    this.under = 'hud';
    const n = pauseScreen(this.progress.goals), k = refs(n);
    this.open('pause', n, 'pause');
    k.resume.onclick = () => this.actions.pause(false); k.restart.onclick = () => this.actions.restart();
    k.settings.onclick = () => this.openSettings(); k.title.onclick = () => this.actions.title();
    k.map.onclick = () => this.openMap(); k.howto.onclick = () => this.openHowto();
    this.nav.set([[k.resume], [k.map], [k.howto], [k.restart], [k.settings], [k.title]]);
    play(n.firstElementChild!, [{ transform: 'translateY(-3rem) rotate(-5deg)', opacity: 0 }, { transform: 'rotate(-1.500deg)', opacity: 1 }], 280);
  }

  showSummary(s: RunSummary, d: Debrief): void {
    this.hud.hide();
    const go = this.actions;
    this.show = new RunShow(s, d, this.progress.last, { again: () => go.restart(), title: () => go.title(), rows: (r) => this.nav.set(r), bus: this.ctx.bus, worn: () => this.store.data.paint, daily: () => this.store.data.dailyRun });
    this.open('summary', this.show.node, 'summary'); this.show.play();
  }

  updateDebrief(d: Debrief): void { if (this.screen === 'summary') this.show?.update(d); }

  private action(a: Action): void {
    if (proof.isOpen) { proof.action(a); return; }
    if (this.atlas.isOpen) { this.atlas.action(a); return; }
    if (this.intro.isOpen) { if (a === 'any') this.intro.press(); else if (a === 'pause') this.intro.skip(); return; }
    if (this.loader && a === 'confirm') this.queue();
    if (!this.menuOpen || (this.screen === 'summary' && this.show?.key(a))) return;
    if (a === 'proof') { if (!this.sheet && !this.form && !this.garage && this.screen !== 'picker') proof.action(a); return; }
    const held = performance.now() - this.openAt;
    if (this.sheet) {
      const box = this.sheet.querySelector('.paper-in')!;
      if (a === 'up' || a === 'down') box.scrollBy({ top: a === 'up' ? -160 : 160 });
      else if (a === 'left' || a === 'right') this.nav.move(a === 'left' ? -1 : 1, 0);
      else if (a === 'confirm') this.nav.confirm();
      else if (a === 'back' || (a === 'pause' && this.screen === 'title')) this.sheet.querySelector<HTMLElement>('[data-k=back]')!.click();
      return;
    }
    if (this.form) {
      if (a === 'up' || a === 'down') this.nav.move(0, a === 'up' ? -1 : 1);
      else if (a === 'left' || a === 'right') { this.form.change(this.nav.r, a === 'left' ? -1 : 1); this.ctx.bus.emit('uiBlip', { kind: 'move' }); }
      else if (a === 'confirm') this.nav.confirm();
      else if (a === 'back' || (a === 'pause' && this.screen === 'title')) this.closeSettings();
      return;
    }
    if (a === 'up' || a === 'down') { this.nav.move(0, a === 'up' ? -1 : 1); return; }
    if (this.garage && (a === 'pause' || a === 'back')) { this.showTitle(); this.ctx.bus.emit('uiBlip', { kind: 'back' }); return; }
    if (a === 'back' && this.screen === 'pause') { this.actions.pause(false); return; }
    if (this.screen === 'picker') {
      if (held < 250) return;
      if (a === 'left') this.nav.move(-1, 0); else if (a === 'right') this.nav.move(1, 0);
      else if (a === 'one') this.take(0); else if (a === 'two') this.take(1); else if (a === 'three') this.take(2);
      else if (a === 'confirm' && held > 450) this.take(this.nav.c); // Space is also drift, so give it a little longer
      return;
    }
    if (a === 'left') this.nav.move(-1, 0);
    else if (a === 'right') this.nav.move(1, 0);
    else if (a === 'confirm' && held > (this.screen === 'summary' ? 700 : 150)) this.nav.confirm();
    else if (a === 'title' && this.screen !== 'title') this.actions.title();
  }

  /** Once per rendered frame. */
  update(ctx: GameCtx, camera: THREE.PerspectiveCamera, route: FlowField, dt: number): void {
    this.intro.update(dt, this.input.held); this.progress.step(dt); this.touch?.update(this.ctx);
    if (this.hud.root.hidden) { cssVar(this.frame, 'opacity', 0); flag(this.frame, 'on', false); return; }
    this.hud.update(camera, route, dt); this.atlas.update(ctx, route, dt); this.lesson.update(ctx, route, dt); this.route = route;
    const h = this.hud.hurt; flag(this.frame, 'on', h > 0); cssVar(this.frame, 'opacity', Math.min(1, h * 1.4));
  }
}

const LOAD_CAST = ['dogs', 'cop', 'uncle', 'rival'] as const;

/** A hand-torn lower edge, as a clip polygon. */
function torn(n: number, amp: number, seed: number): string {
  let s = 'polygon(0 0, 100% 0', r = seed;
  for (let i = n; i >= 0; i--) { r = (r * 16807) % 2147483647; s += `, ${((i / n) * 100).toFixed(1)}% calc(100% - ${((r % 100) / 100 * amp).toFixed(1)}px)`; }
  return s + ')';
}
function zig(n: number): string {
  let s = 'polygon(0 0, 100% 0';
  for (let i = n; i >= 0; i--) s += `, ${((i / n) * 100).toFixed(2)}% calc(100% - ${i % 2 ? 0 : 7}px)`;
  return s + ')';
}
