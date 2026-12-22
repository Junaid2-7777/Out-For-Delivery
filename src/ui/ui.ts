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
import { halftoneRows } from './art';
import { Nav, OUT, SPRING, el, isCalm, play, refs, setCalm, setCoarse } from './dom';
import { Atlas } from './atlas';
import { Hud } from './hud';
import { garagePanel } from './cards';
import { howtoSheet } from './howto';
import { Intro, introSeen, markSeen } from './intro';
import { Lesson } from './lesson';
import { liveryFor } from '../play/progress';
import { proof } from './proof';
import type { Ledger } from '../ai/ledger';
import { Progress } from '../play/progress-run';
import { paintPlayer } from '../render/models';
import { firstRide, pauseScreen, settingsForm } from './screens';
import { LEAVE, PULL, Press, type Tab } from './press';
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
  private base: HTMLElement; private layer: HTMLElement; private wash: HTMLCanvasElement; private wash2: HTMLCanvasElement; private washJob = 0;
  private hud: Hud; private nav: Nav; private press: Press; private booting = true; private asking: HTMLElement | null = null; private hush = 0; private touch: TouchPad | null = null;
  private screen: Screen = 'loading'; private under: Screen = 'title';
  private form: ReturnType<typeof settingsForm> | null = null; private formHost: { rows: HTMLElement[][]; r: number; c: number } | null = null;
  readonly atlas = new Atlas();
  private route: FlowField | null = null;
  /** draws the rider for the poster; set once by main */
  portrait: ((size: number) => HTMLCanvasElement) | null = null;
  /** the introduction and the tall title move the camera; set once by main */
  rig: ChaseCamera | null = null;
  readonly intro: Intro; private lesson: Lesson; private sheet: HTMLElement | null = null; private early = false;
  private garage = false; private progress: Progress;
  private openAt = 0; private show: RunShow | null = null; private picked = false; private washKind = ''; private booted = false; private fresh = false;

  constructor(private root: HTMLElement, private ctx: GameCtx, private input: Input, private store: Store, private actions: UiActions) {
    this.base = el(`<div class="ofd"><svg class="defs" aria-hidden="true"><filter id="rough" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="4" result="d"/><feTurbulence type="fractalNoise" baseFrequency=".3" numOctaves="2" seed="9"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -10 6.9"/><feComposite in="d" in2="" operator="in"/></filter></svg><canvas class="wash"></canvas><canvas class="wash"></canvas><div class="layer"></div></div>`);
    root.replaceChildren(this.base);
    [this.wash, this.wash2] = this.base.querySelectorAll<HTMLCanvasElement>('.wash'); this.layer = this.base.querySelector('.layer')!;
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
    this.press = new Press(store, {
      choose: (m) => this.begin(m), open: (t) => this.openTab(t), blip: (kind) => ctx.bus.emit('uiBlip', { kind }), jolt: (n) => { if (n && !isCalm()) actions.jolt(n); if (n) ctx.bus.emit('uiBlip', { kind: 'ok' }); },
      hero: (size) => this.portrait?.(size) ?? null,
    });
    this.press.root.addEventListener('pointerdown', () => { if (this.booting) this.queue(); });
    this.base.insertBefore(this.press.root, this.layer); this.press.root.hidden = false; this.press.layout(innerWidth, innerHeight); this.press.pick(0, true);
    this.base.append(this.atlas.root, this.intro.root);
    this.atlas.warm(ctx.map);
    this.nav = new Nav((kind) => ctx.bus.emit('uiBlip', { kind }));
    setCalm(ctx.settings.reducedMotion); this.base.classList.toggle('calm', ctx.settings.reducedMotion);
    ctx.bus.on('settings', (s) => { setCalm(s.reducedMotion); this.base.classList.toggle('calm', s.reducedMotion); });
    input.on((a) => { this.ate = proof.isOpen || !!this.sheet || !!this.form; this.action(a); });
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  /** Marks, strips and the title notice read how each AI line was made from here. Call once, before the title. */
  attachProof(l: Ledger): void { proof.attach(this.base, l); }

  /** Enter or a tap while the city is still loading is a promise: it starts the shift the moment it can. */
  private queue(): void {
    if (this.early || !this.booting) return;
    this.early = true; this.press.hurry('Got it. Starting your shift');
  }

  /** The last key belonged to a sheet lying over the menu, so it must not also steer the run. */
  ate = false;

  private get tall(): boolean { return innerHeight > innerWidth && innerWidth <= 700; }

  private get menuOpen(): boolean { return this.screen !== 'hud' && this.screen !== 'loading' && !this.booting; }

  private repaint(): void { paintPlayer(liveryFor(this.store.data.paint, this.store.data.lifetime)); }

  private resize(): void {
    const w = innerWidth, h = innerHeight;
    const rem = Math.max(16, Math.min(28, h * 0.0174, w * (h > w && w > 700 ? 0.0225 : 0.0116)));
    document.documentElement.style.fontSize = `${rem}px`;
    this.base.style.setProperty('--fit', String(Math.max(1, Math.min(1.6, h / rem / 45, w / rem / 79))));
    this.press.layout(w, h); this.hud.resize(w, h, rem);
    this.printWashes(w, h);
    this.atlas.resize();
  }

  /** Both halftone layers are printed ahead in idle time and kept, so opening the picker mid-ride only fades one in. */
  private printWashes(W: number, H: number): void {
    const id = ++this.washJob, ink = '#2a2050', flat = W <= 1000 || H <= 500, [a, b] = [this.wash, this.wash2];
    const job = (function* () {
      yield* halftoneRows(a, W, H, ink, 11, (_u, v) => 0.12 + v * 1.05, true);
      yield* halftoneRows(b, W, H, ink, 11, (u, v) => (flat ? 1.1 : 0.62 + Math.min(1, Math.max(0, (u - 0.3 + v * 0.06) / 0.3)) * 0.42), true);
    })();
    const idle: (fn: (d?: IdleDeadline) => void) => void = 'requestIdleCallback' in window ? (fn) => requestIdleCallback(fn, { timeout: 200 }) : (fn) => setTimeout(fn, 24);
    const turn = (d?: IdleDeadline): void => {
      if (id !== this.washJob) return;
      const end = performance.now() + Math.min(6, Math.max(2, d?.timeRemaining() ?? 3));
      do if (job.next().done) return; while (performance.now() < end);
      idle(turn);
    };
    idle(turn);
  }

  /** The halftone layer between the city and a menu. */
  private setWash(kind: string): void {
    if (kind === this.washKind) return;
    this.washKind = kind;
    this.wash.classList.toggle('on', kind === 'picker'); this.wash2.classList.toggle('on', kind === 'summary');
  }

  private open(screen: Screen, node: HTMLElement | null, wash: string): void {
    proof.close();
    this.screen = screen; this.sheet = null; if (this.rig) this.rig.lift = screen === 'title' && innerWidth > innerHeight ? 0.28 : 0; this.form = null; this.formHost = null; this.garage = false; this.openAt = performance.now();
    this.layer.replaceChildren(...(node ? [node] : []));
    this.base.dataset.screen = screen;
    this.setWash(wash); this.nav.set([]);
    this.touch?.show(screen === 'hud');
  }

  loading(progress: number): void {
    if (progress >= 0.85) this.repaint(); // the models are in by now
    this.press.load(progress);
    if (progress < 1 || this.booted) return;
    this.booted = true; this.press.ink(true);
    setTimeout(() => {
      this.booting = false; this.openAt = performance.now();
      if (this.screen !== 'title') { this.press.loading = false; return; }
      const first = !opened(); this.press.enter(first ? 'first' : 'short'); this.fresh = first;
      if (this.early) { this.press.finish(); this.begin('shift'); }
    }, this.early ? 60 : 340);
  }

  showTitle(): void {
    this.hud.hide(); this.layer.classList.remove('formed');
    const n = el('<div class="ps-news screen"></div>'), away = this.press.root.hidden;
    this.open('title', n, ''); n.append(proof.notice());
    this.press.show(); if (away) this.press.enter('back');
  }
  private openTab(t: Tab): void { if (t === 'settings') this.openSettings(); else if (t === 'garage') this.openGarage(); else if (t === 'howto') this.openHowto(); else this.openMap(); }

  /** The sheet is printed away into the ride. The very first ride asks one question before it. */
  private begin(mode: ModeId): void {
    if (this.intro.isOpen || this.press.busy || this.asking) return;
    const d = this.store.data, go = () => this.press.leave(() => this.actions.start(mode));
    if (introSeen() || d.runs > 0 || d.seenIntro || !this.rig) { go(); return; }
    const n = (this.asking = firstRide()), k = refs(n); this.press.under = true; this.openAt = performance.now();
    this.base.insertBefore(n, this.atlas.root);
    const wide = innerWidth > innerHeight, side = (m: number) => (wide ? `translateX(${m * 62}%)` : `translateY(${m * 62}%)`);
    play(k.learn, [{ transform: side(-1) }, { transform: 'none' }], 260, PULL); play(k.ride, [{ transform: side(1) }, { transform: 'none' }], 260, PULL, 50);
    play(n.querySelector('h2')!, [{ transform: 'rotate(-14deg) scale(1.8)', opacity: 0 }, { transform: 'rotate(-5deg)', opacity: 1 }], 200, SPRING, 240);
    this.nav.set(wide ? [[k.learn, k.ride]] : [[k.learn], [k.ride]]);
    const split = (then: () => void) => {
      if (!this.asking) return;
      markSeen(); this.asking = null; this.nav.set([]); n.style.pointerEvents = 'none'; n.querySelector('h2')!.remove(); then();
      const o = { duration: isCalm() ? 1 : 260, delay: isCalm() ? 0 : 60, easing: LEAVE, fill: 'forwards' as const };
      k.learn.animate([{ transform: 'none' }, { transform: side(-1) }], o); k.ride.animate([{ transform: 'none' }, { transform: side(1) }], o).onfinish = () => n.remove();
    };
    k.learn.onclick = () => split(() => this.press.leave(() => this.playIntro(() => this.actions.start(mode))));
    k.ride.onclick = () => split(() => { this.lesson.none(); go(); });
  }
  private unask(): void { const n = this.asking; if (!n) return; this.asking = null; this.press.under = false; this.nav.set([]); this.ctx.bus.emit('uiBlip', { kind: 'back' }); play(n, [{ opacity: 1 }, { opacity: 0 }], 120, 'linear').onfinish = () => n.remove(); }
  private playIntro(done: () => void): void { this.layer.replaceChildren(); this.setWash(''); this.nav.set([]); this.intro.open(this.rig!, done); }

  private slide(root: HTMLElement): void {
    this.press.under = true; this.layer.classList.add('formed'); this.layer.append(root);
    const from = innerWidth > innerHeight ? 'translateX(100%)' : 'translateY(100%)';
    play(root.querySelector('.pr-k')!, [{ transform: from }, { transform: 'none' }], 240, PULL); play(root.querySelector('.pr-p')!, [{ transform: from }, { transform: 'none' }], 290, PULL, 50);
  }
  /** The sheet goes back the way it came; what was under it has the keys again at once. */
  private unslide(root: HTMLElement): void {
    const to = innerWidth > innerHeight ? 'translateX(100%)' : 'translateY(100%)', calm = isCalm(), o = { duration: calm ? 100 : 180, easing: LEAVE, fill: 'forwards' as const };
    root.style.pointerEvents = 'none'; this.press.under = false; this.layer.classList.remove('formed'); const h = this.formHost; this.formHost = null; if (h) this.nav.set(h.rows, h.r, h.c);
    this.ctx.bus.emit('uiBlip', { kind: 'back' });
    if (calm) { root.animate([{ opacity: 1 }, { opacity: 0 }], o).onfinish = () => root.remove(); return; }
    root.querySelector('.pr-p')!.animate([{ transform: 'none' }, { transform: to }], o); root.querySelector('.pr-k')!.animate([{ transform: 'none' }, { transform: to }], { ...o, delay: 40 }).onfinish = () => root.remove();
  }
  private openHowto(): void {
    const f = howtoSheet(() => { this.sheet = null; this.unslide(f.root); }, this.screen === 'title' && this.rig ? () => this.replay() : null);
    this.formHost = { rows: this.nav.rows, r: this.nav.r, c: this.nav.c }; this.sheet = f.root; this.slide(f.root); this.nav.set(f.rows);
  }
  /** The tour and every hint, as on the first day. */
  private replay(): void { const n = this.sheet; this.sheet = null; if (n) this.unslide(n); this.lesson.again(); this.press.leave(() => this.playIntro(() => this.actions.title())); }

  private openSettings(): void {
    const f = settingsForm({ ...this.ctx.settings }, (s) => this.actions.settings(s), () => this.closeSettings());
    this.formHost = { rows: this.nav.rows, r: this.nav.r, c: this.nav.c }; this.form = f; this.slide(f.root); this.nav.set(f.rows);
  }
  private openGarage(): void {
    const f = garagePanel(this.store, () => this.repaint(), () => this.showTitle());
    this.formHost = { rows: this.nav.rows, r: this.nav.r, c: this.nav.c };
    this.garage = true; this.press.under = true; this.layer.classList.add('formed'); this.layer.append(f.root); this.nav.set(f.rows);
    play(f.root, [{ transform: 'translateY(3rem) rotate(-2deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 300);
  }
  private closeSettings(): void { const f = this.form; if (!f) return; this.form = null; this.unslide(f.root); }

  showHud(): void { if (!this.press.busy) this.press.hide(); this.layer.classList.remove('formed'); this.open('hud', null, ''); this.hud.show(); this.lesson.start(this.ctx); }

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
    if (this.ctx.run.phase !== 'paused' && this.ctx.run.phase !== 'title') return;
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
    this.open('pause', n, '');
    k.resume.onclick = () => this.actions.pause(false); k.restart.onclick = () => this.actions.restart();
    k.settings.onclick = () => this.openSettings(); k.title.onclick = () => this.actions.title();
    k.map.onclick = () => this.openMap(); k.howto.onclick = () => this.openHowto();
    this.nav.set([[k.resume], [k.map], [k.howto], [k.restart], [k.settings], [k.title]]);
    const from = innerWidth > innerHeight ? 'translateX(-100%)' : 'translateY(100%)';
    play(n.querySelector('.pz-k')!, [{ transform: from }, { transform: 'none' }], 230, PULL); play(n.querySelector('.pz-p')!, [{ transform: from }, { transform: 'none' }], 270, PULL, 40);
    n.querySelectorAll('.pz-menu button').forEach((b, i) => play(b, [{ transform: 'translateX(-6rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200, PULL, 130 + i * 26));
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
    if (this.booting && a === 'confirm') this.queue();
    if (a === 'skip') { if (this.screen === 'hud') this.lesson.dismiss(); return; }
    // The first long pull: any key finishes it and does nothing else. Later ones never stand in the way.
    if (a === 'any') { if (this.press.finish() && this.fresh) this.hush = performance.now(); return; }
    if (performance.now() - this.hush < 40) return;
    if (this.asking) {
      if (a === 'back' || a === 'pause') this.unask(); else if (a === 'confirm') { if (performance.now() - this.openAt > 220) this.nav.confirm(); }
      else if (a === 'left' || a === 'up' || a === 'right' || a === 'down') { const d = a === 'left' || a === 'up' ? -1 : 1; if (this.nav.rows.length > 1) this.nav.move(0, d); else this.nav.move(d, 0); }
      return;
    }
    if (!this.menuOpen || (this.screen === 'summary' && this.show?.key(a))) return;
    if (a === 'proof') { if (!this.sheet && !this.form && !this.garage && this.screen !== 'picker') proof.action(a); return; }
    const held = performance.now() - this.openAt;
    if (this.sheet) {
      const box = this.sheet.querySelector('.pr-p')!;
      if (a === 'up' || a === 'down') box.scrollBy({ top: a === 'up' ? -160 : 160 });
      else if (a === 'left' || a === 'right') this.nav.move(a === 'left' ? -1 : 1, 0);
      else if (a === 'confirm') this.nav.confirm();
      else if (a === 'back' || a === 'pause') this.sheet.querySelector<HTMLElement>('[data-k=back]')!.click();
      return;
    }
    if (this.form) {
      if (a === 'up' || a === 'down') this.nav.move(0, a === 'up' ? -1 : 1);
      else if (a === 'left' || a === 'right') { this.form.change(this.nav.r, a === 'left' ? -1 : 1); this.ctx.bus.emit('uiBlip', { kind: 'move' }); }
      else if (a === 'confirm') this.nav.confirm();
      else if (a === 'back' || a === 'pause') this.closeSettings();
      return;
    }
    if (this.screen === 'title' && !this.garage) { if (a === 'map') this.openMap(); else if (a !== 'confirm' || held > 150) this.press.action(a); return; }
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
    this.route = route;
    if (this.hud.root.hidden) return;
    this.hud.update(camera, route, dt); this.atlas.update(ctx, route, dt); this.lesson.update(ctx, route, dt);
  }
}

const OPENED = 'out-for-delivery-opened';
/** Has this browser seen the long opening? Asking marks it seen. */
const opened = (): boolean => { try { const was = localStorage.getItem(OPENED) !== null; localStorage.setItem(OPENED, '1'); return was; } catch { return false; } };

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
