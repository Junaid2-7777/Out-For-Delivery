/** The two maps: a torn scrap in the corner while riding, and the fold-out tourist map of the whole city. */
import './atlas.css';
import type { Chaser, ChaserKind, GameCtx, Spot } from '../types';
import type { FlowField } from '../world/flow';
import { HALF_H, HALF_W, TILE, type WorldMap } from '../world/map';
import type { Action } from '../game/input';
import { VIEW, across, downward, turnTo } from '../game/view';
import { C, FOLDS, MINI_PAD, layoutSheet, lettered, mark, paintMini, paintSheet, roadName, type G2, type Sheet } from './atlas-art';
import { KIND_COLOUR } from './art';
import { el, isCalm } from './dom';
import { flag } from './live';

const MINI_HZ = 24, MINI_VIEW = 158; // metres across the scrap
const OPEN = 0.72, SHUT = 0.24;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const ease = (t: number): number => { const u = clamp(t, 0, 1) - 1; return 1 + 2.1 * u * u * u + 1.1 * u * u; }; // out, with a small overshoot

interface Label { x: number; z: number; text: string; tone: 'plain' | 'you' | 'goal'; r: number }
interface Name { text: string; x: number; z: number; up: boolean; main: boolean }

export class Atlas {
  /** the corner scrap: put it inside the HUD */
  readonly mini = el('<div class="mini quiet"><canvas></canvas></div>');
  /** the fold-out: put it last in the .ofd root */
  readonly root = el('<div class="atlas" hidden><canvas></canvas><button class="atlas-x late" tabindex="-1">Fold it up <kbd>N</kbd></button><span class="atlas-tip late">Drag to wander. Scroll to look closer.</span></div>');
  /** true from the first frame of the unfold to the last frame of the fold */
  isOpen = false;

  private mc = this.mini.firstElementChild as HTMLCanvasElement; private mg = this.mc.getContext('2d')!; private mw = 0; private mt = 0; private near = 0; private rode = -1e9; private faced = 0;
  private plate: HTMLCanvasElement | null = null; private plateK = 2; private rim: HTMLCanvasElement | null = null;
  private cv = this.root.firstElementChild as HTMLCanvasElement; private g = this.cv.getContext('2d')!;
  private map: WorldMap | null = null; private sheet: Sheet | null = null; private print: HTMLCanvasElement | null = null; private k = 5; private job: Generator<void> | null = null; private jobId = 0; private names: Name[] = []; private printed: number[][] = [];
  private ctx: GameCtx | null = null; private path: number[] = []; private onClose: (() => void) | null = null; private snap = document.createElement('canvas');
  /** a map that lies still is drawn once: the city and its street names, the marks, and the labels. The walking route and the pins move between them. */
  private laid: HTMLCanvasElement[] = []; private atS = 0; private atX = 0; private atY = 0; private boxes: number[][] = []; private ground = 0;
  private s = 1; private ox = 0; private oy = 0; private fit = 1; private t = 0; private closing = false; private last = 0; private w = 1; private h = 1; private dpr = 1;
  private ptr = new Map<number, { x: number; y: number }>();

  constructor() {
    const r = this.root;
    r.querySelector('button')!.addEventListener('click', () => this.close());
    r.addEventListener('pointerdown', (e) => { if ((e.target as Element).closest('button')) return; r.setPointerCapture(e.pointerId); this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); r.classList.add('drag'); });
    r.addEventListener('pointermove', (e) => {
      const p = this.ptr.get(e.pointerId); if (!p) return;
      const o = [...this.ptr.entries()].find(([id]) => id !== e.pointerId)?.[1];
      if (o) { const a = Math.hypot(p.x - o.x, p.y - o.y), b = Math.hypot(e.clientX - o.x, e.clientY - o.y); if (a > 8) this.zoom(b / a, (e.clientX + o.x) / 2, (e.clientY + o.y) / 2); this.pan((e.clientX - p.x) / 2, (e.clientY - p.y) / 2); } else this.pan(e.clientX - p.x, e.clientY - p.y);
      p.x = e.clientX; p.y = e.clientY;
    });
    const up = (e: PointerEvent) => { this.ptr.delete(e.pointerId); if (!this.ptr.size) r.classList.remove('drag'); };
    r.addEventListener('pointerup', up); r.addEventListener('pointercancel', up);
    r.addEventListener('dblclick', (e) => this.zoom(this.s > this.fit * 1.7 ? 0.01 : 2.2, e.clientX, e.clientY));
    r.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0022), e.clientX, e.clientY); }, { passive: false });
    // Runs before the game's own listener, so a key that folds the map never also resumes or restarts the run.
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault(); e.stopImmediatePropagation();
      const a = ({ ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' } as Record<string, Action>)[e.code];
      if (a) this.action(a);
      else if (e.key === '+' || e.key === '=') this.zoom(1.3, this.w / 2, this.h / 2);
      else if (e.key === '-') this.zoom(1 / 1.3, this.w / 2, this.h / 2);
      else if (!e.repeat && ['Escape', 'KeyN', 'Tab', 'KeyP', 'Enter', 'Space', 'Backspace'].includes(e.code)) this.close();
    }, true);
    this.resize();
  }

  // ---------------------------------------------------------------- printing the plates

  /** Starts printing in idle time. Safe to call often. While the player rides, only the small plate is printed; the big sheet waits for a menu. */
  warm(map: WorldMap): void {
    const sh = layoutSheet(map, innerWidth / Math.max(1, innerHeight));
    if (map === this.map && this.sheet && Math.abs(sh.w / sh.h - this.sheet.w / this.sheet.h) < 0.06) return;
    this.map = map; this.sheet = sh; this.names = roadNames(map); this.printed = lettered(map).boxes; this.plate = null;
    this.k = Math.min(6, (Math.min(innerWidth, innerHeight) < 500 ? 2300 : 3300) / Math.max(sh.w, sh.h));
    const id = ++this.jobId; this.job = this.press(map, sh);
    const fonts = Promise.all(['700 20px "Passion One"', '600 20px Khand', '400 20px Kalam'].map((f) => document.fonts.load(f))).catch(() => []);
    const idle: (fn: (d?: IdleDeadline) => void) => void = 'requestIdleCallback' in window ? (fn) => requestIdleCallback(fn, { timeout: 80 }) : (fn) => setTimeout(fn, 24);
    const turn = (d?: IdleDeadline) => {
      if (id !== this.jobId || !this.job) return;
      if (this.plate && performance.now() - this.rode < 300) { setTimeout(turn, 400); return; }
      const end = performance.now() + Math.min(5, Math.max(2.5, d?.timeRemaining() ?? 3));
      do if (this.job.next().done) { this.job = null; return; } while (performance.now() < end);
      idle(turn);
    };
    void fonts.then(() => idle(turn));
  }

  private *press(map: WorldMap, sh: Sheet): Generator<void> {
    const a = document.createElement('canvas'), wm = map.cols * TILE + MINI_PAD * 2, hm = map.rows * TILE + MINI_PAD * 2, q = this.plateK; a.width = wm * q; a.height = hm * q;
    const m = a.getContext('2d', { alpha: false })!; m.scale(q, q); m.translate(HALF_W + MINI_PAD, HALF_H + MINI_PAD); yield* paintMini(m, map); this.plate = a; yield;
    const c = document.createElement('canvas'); c.width = Math.round(sh.w * this.k); c.height = Math.round(sh.h * this.k);
    const g = c.getContext('2d', { alpha: false, willReadFrequently: true })!; g.scale(this.k, this.k); g.translate(-sh.x, -sh.z); this.print = c; yield;
    yield* paintSheet(g, this.k, map, sh);
  }

  resize(): void {
    this.mw = 0; this.lift();
    if (this.isOpen && this.ctx) { this.warm(this.ctx.map); while (this.job && !this.job.next().done); this.job = null; this.home(); this.shoot(); this.frame(); }
  }

  // ---------------------------------------------------------------- the scrap

  update(ctx: GameCtx, route: FlowField, dt: number): void {
    if (this.map !== ctx.map) this.warm(ctx.map);
    this.mt += dt; if (ctx.run.phase === 'playing') this.rode = performance.now();
    if (this.mw < 0) return; // no scrap on this screen: hud.css hides it under thumbs and on phones
    // While the picture turns the scrap turns with it on every frame, or its edge would visibly step.
    if ((this.mt < 1 / MINI_HZ && Math.abs(turnTo(this.faced, VIEW.yaw)) < 0.012) || this.isOpen || !this.plate) return;
    const gone = Math.max(this.mt, 0); this.mt = clamp(this.mt - 1 / MINI_HZ, 0, 1 / MINI_HZ); this.faced = VIEW.yaw;
    if (!this.mw) this.cutScrap();
    if (this.mw <= 0) return;
    const g = this.mg, W = this.mw, k = W / MINI_VIEW, p = ctx.player, half = W / 2, q = this.plateK, v = MINI_VIEW, busy = this.drawMini(ctx, route, g, W, k, half, p.x, p.z, q, v);
    this.near = busy ? 2.2 : Math.max(0, this.near - (gone - this.mt)); flag(this.mini, 'quiet', this.near <= 0);
  }

  /** Way ahead up, like the street: the printed plate and the route are turned, the marks on top stay upright. */
  private drawMini(ctx: GameCtx, route: FlowField, g: G2, W: number, k: number, half: number, px: number, pz: number, q: number, v: number): boolean {
    const p = ctx.player, plate = this.plate!, X = (x: number) => half + (x - px) * k, Y = (z: number) => half + (z - pz) * k; let busy = false;
    g.globalCompositeOperation = 'source-over';
    const turned = () => { g.save(); g.translate(half, half); g.rotate(VIEW.yaw); g.translate(-half, -half); };
    // Turned, the square needs its diagonal's worth of city to fill the corners.
    const r = (v / 2) * (Math.abs(VIEW.sin) + Math.abs(VIEW.cos)) + 1;
    turned(); g.drawImage(plate, (px + HALF_W + MINI_PAD - r) * q, (pz + HALF_H + MINI_PAD - r) * q, r * 2 * q, r * 2 * q, half - r * k, half - r * k, r * 2 * k, r * 2 * k); g.restore();
    g.lineJoin = g.lineCap = 'round';
    const goal = target(ctx);
    if (goal) {
      if (!goal.thief) { trace(ctx.map, route, px, pz, goal.x, goal.z, this.path, 40); turned(); this.stroke(g, this.path, X, Y, W * 0.066, C.cream, 0); this.stroke(g, this.path, X, Y, W * 0.036, C.pink, 0); g.restore(); }
      const dx = across(goal.x - px, goal.z - pz) * k, dy = downward(goal.x - px, goal.z - pz) * k, lim = half - W * 0.15, f = Math.max(Math.abs(dx), Math.abs(dy)) / lim, far = f > 1, gx = half + dx / Math.max(1, f), gy = half + dy / Math.max(1, f);
      if (Math.hypot(goal.x - px, goal.z - pz) < 95) busy = true;
      pin(g, gx, gy + (far ? W * 0.05 : 0), W * 0.072, goal.up ? 'up' : 'drop');
      if (far) { g.save(); g.translate(gx, gy - W * 0.055); g.rotate(Math.atan2(dy, dx)); g.fillStyle = C.pink; g.strokeStyle = C.cream; g.lineWidth = W * 0.012; g.beginPath(); g.moveTo(W * 0.125, 0); g.lineTo(W * 0.075, -W * 0.04); g.lineTo(W * 0.075, W * 0.04); g.closePath(); g.fill(); g.stroke(); g.restore(); }
    }
    let pack = 0;
    for (const c of ctx.chasers) {
      if (!hunting(c)) continue;
      const d = Math.hypot(c.x - px, c.z - pz); if (d > 130) continue;
      if (d < 80) busy = true;
      const lim = half - W * 0.1, x = half + clamp(across(c.x - px, c.z - pz) * k, -lim, lim), y = half + clamp(downward(c.x - px, c.z - pz) * k, -lim, lim);
      if (c.kind === 'dogs') { if (d > 60 && c.packId === pack) continue; pack = c.packId; }
      foe(g, c.kind, x, y, W * 0.052);
    }
    g.save(); g.translate(half, half); g.rotate(Math.PI - p.h + VIEW.yaw); mark(g, 'you', W * 0.07); g.restore();
    g.globalCompositeOperation = 'destination-in'; g.drawImage(this.rim!, 0, 0); g.globalCompositeOperation = 'destination-over'; g.drawImage(this.rim!, W, 0, W, W, 0, 0, W, W);
    return busy;
  }

  /** Tears the scrap: left half of the strip is the hole, right half the paper and its dotted shadow. */
  private cutScrap(): void {
    const css = this.mini.clientWidth; if (!css) { this.mw = -1; return; }
    const W = Math.round(css * Math.min(2, devicePixelRatio || 1)); this.mw = W; this.mc.width = this.mc.height = W;
    const c = document.createElement('canvas'); c.width = W * 2; c.height = W; const g = c.getContext('2d')!; this.rim = c;
    const tear = (inset: number, rough: number, seed: number) => { const q = new Path2D(), n = 15, a = W * inset, L = W * 0.96 - a * 2; let i = seed; const j = () => (Math.sin(++i * 91.7) * 0.5 + Math.sin(i * 37.1) * 0.5) * W * rough;
      for (let e = 0; e < 4; e++) for (let t = 0; t < n; t++) { const u = a + (t / n) * L, o = e === 0 || e === 3 ? j() * 0.35 : j(), [x, y] = e === 0 ? [u, a + o] : e === 1 ? [a + L + o, u] : e === 2 ? [a + L - (u - a), a + L + o] : [a + o, a + L - (u - a)]; if (e + t) q.lineTo(x, y); else q.moveTo(x, y); } q.closePath(); return q; };
    // The folded corners are cut here, once, and not by a clip-path the browser would mask again on every frame.
    const fold = () => { g.beginPath(); g.moveTo(W * 0.22, 0); g.lineTo(W, 0); g.lineTo(W, W); g.lineTo(0, W); g.lineTo(0, W * 0.22); g.closePath(); g.clip(); };
    g.save(); fold(); g.fill(tear(0.055, 0.004, 3)); g.restore(); g.translate(W, 0); fold();
    const paper = tear(0.018, 0.016, 5); g.save(); g.translate(W * 0.03, W * 0.03); g.clip(paper); g.fillStyle = C.ink; g.beginPath(); const s = W / 38; for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) { g.moveTo((x + (y % 2) / 2) * s, y * s * 0.8); g.arc((x + (y % 2) / 2) * s, y * s * 0.8, s * 0.36, 0, 7); } g.fill(); g.restore();
    g.fillStyle = C.paper; g.fill(paper); g.strokeStyle = C.ink; g.lineWidth = W * 0.014; g.stroke(tear(0.05, 0.004, 3));
  }

  private stroke(g: G2, p: number[], X: (x: number) => number, Y: (z: number) => number, w: number, c: string, round: number): void {
    if (p.length < 4) return;
    g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(X(p[0]), Y(p[1]));
    for (let i = 2; i < p.length - 2; i += 2) { if (round) g.arcTo(X(p[i]), Y(p[i + 1]), X(p[i + 2]), Y(p[i + 3]), round); else g.lineTo(X(p[i]), Y(p[i + 1])); }
    g.lineTo(X(p[p.length - 2]), Y(p[p.length - 1])); g.stroke();
  }

  // ---------------------------------------------------------------- the fold-out

  /** Pause the game first. `onClose` runs when the map has been folded away. */
  open(ctx: GameCtx, route: FlowField, onClose?: () => void): void {
    if (this.isOpen) return;
    this.ctx = ctx; this.onClose = onClose ?? null; this.warm(ctx.map);
    while (this.job && !this.job.next().done); // still printing: finish it now, the game is paused
    this.job = null;
    const goal = target(ctx); if (goal && !goal.thief) trace(ctx.map, route, ctx.player.x, ctx.player.z, goal.x, goal.z, this.path, 4000); else this.path.length = 0;
    this.isOpen = true; this.closing = false; this.t = 0; this.ptr.clear(); this.root.hidden = false; this.root.classList.remove('ready', 'drag');
    ctx.bus.emit('uiBlip', { kind: 'ok' });
    this.home(); this.shoot(); this.last = performance.now(); requestAnimationFrame(this.loop);
  }

  close(): void {
    if (!this.isOpen || this.closing) return;
    this.closing = true; this.t = SHUT; this.root.classList.remove('ready'); this.shoot(); this.ctx?.bus.emit('uiBlip', { kind: 'back' });
  }

  /** Menu actions from the pad: the stick wanders, A looks closer, B or Start folds it up. */
  action(a: Action): void {
    const d = Math.min(this.w, this.h) * 0.16;
    if (a === 'left') this.pan(d, 0); else if (a === 'right') this.pan(-d, 0); else if (a === 'up') this.pan(0, d); else if (a === 'down') this.pan(0, -d);
    else if (a === 'confirm') this.zoom(this.s > this.fit * 1.7 ? 0.01 : 2.2, ...this.you()); else if (a !== 'any' && a !== 'mute' && a !== 'use') this.close();
  }
  private you(): [number, number] { const p = this.ctx!.player; return [this.ox + p.x * this.s, this.oy + p.z * this.s]; }

  private home(): void {
    this.w = this.root.clientWidth; this.h = this.root.clientHeight; this.dpr = Math.min(2, devicePixelRatio || 1);
    const sh = this.sheet!, m = Math.min(this.w, this.h) * 0.018, W = Math.round(this.w * this.dpr), H = Math.round(this.h * this.dpr);
    if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; }
    this.s = this.fit = Math.min((this.w - m * 2) / sh.w, (this.h - m * 2) / sh.h); this.ox = this.w / 2 - (sh.x + sh.w / 2) * this.s; this.oy = this.h / 2 - (sh.z + sh.h / 2) * this.s;
  }
  private zoom(f: number, x: number, y: number): void {
    if (this.closing) return;
    const n = clamp(this.s * f, this.fit, Math.max(this.fit * 1.5, Math.min(this.fit * 6, 9))), r = n / this.s; this.ox = x - (x - this.ox) * r; this.oy = y - (y - this.oy) * r; this.s = n; this.pan(0, 0);
  }
  private pan(dx: number, dy: number): void {
    if (this.closing) return;
    const sh = this.sheet!, hold = (o: number, a: number, len: number, view: number) => { const L = len * this.s, m = Math.min(view * 0.06, 40); return L <= view ? view / 2 - (a + len / 2) * this.s : clamp(o, view - m - (a + len) * this.s, m - a * this.s); };
    this.ox = hold(this.ox + dx, sh.x, sh.w, this.w); this.oy = hold(this.oy + dy, sh.z, sh.h, this.h);
  }

  private loop = (now: number): void => {
    if (!this.isOpen) return;
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.t += this.closing ? -dt : dt;
    if (this.closing && this.t <= 0) { this.isOpen = false; this.root.hidden = true; this.lift(); this.snap.width = this.snap.height = 0; this.root.style.opacity = ''; const f = this.onClose; this.onClose = null; f?.(); return; }
    if (!this.closing && this.t > OPEN) this.root.classList.add('ready');
    this.frame(); requestAnimationFrame(this.loop);
  };

  /** The flat sheet on the table, kept as one picture for the folding panels. */
  private shoot(): void { this.snap.width = this.cv.width; this.snap.height = this.cv.height; const g = this.snap.getContext('2d')!; g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); this.sheetTo(g); }
  private sheetTo(g: G2): void { const sh = this.sheet!, s = this.s; g.imageSmoothingQuality = 'high'; if (this.print) g.drawImage(this.print, this.ox + sh.x * s, this.oy + sh.z * s, sh.w * s, sh.h * s); }

  private frame(): void {
    const { g, w, h, dpr } = this, sh = this.sheet!, s = this.s; const x = this.ox + sh.x * s, y = this.oy + sh.z * s, sw = sh.w * s, hh = sh.h * s, still = isCalm();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!still && (this.closing || this.t < OPEN)) {
      g.clearRect(0, 0, w, h); const f = this.closing ? this.t / SHUT : this.t / OPEN; this.root.style.background = 'transparent'; g.fillStyle = C.ink; g.globalAlpha = clamp(f * 3, 0, 1); g.fillRect(0, 0, w, h); g.globalAlpha = 1;
      this.folded(g, x, y, sw, hh, f); return;
    }
    if (still) this.root.style.opacity = String(clamp(this.closing ? this.t / SHUT : this.t / 0.16, 0, 1));
    const t = still ? 9 : this.t - OPEN, held = this.atS === s && this.atX === this.ox && this.atY === this.oy; this.atS = s; this.atX = this.ox; this.atY = this.oy;
    if (this.laid.length && !held) this.lift();
    if (this.laid.length && still) return; // nothing on it moves
    if (!this.laid.length && held && !this.closing && t > 1.1) this.lay();
    this.root.style.background = '';
    if (this.laid.length) {
      const [under, marks, labels] = this.laid, blit = (c: HTMLCanvasElement) => { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0); };
      g.clearRect(0, 0, w, h); blit(under); this.way(g, t); blit(marks); this.pins(g, t); blit(labels); return;
    }
    this.table(g); this.way(g, t); this.marks(g, t); this.pins(g, t); this.labels(g, t);
  }
  private lay(): void {
    const page = (f: (g: G2) => void) => { const c = document.createElement('canvas'); c.width = this.cv.width; c.height = this.cv.height; const g = c.getContext('2d')!; g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.lineJoin = g.lineCap = 'round'; f(g); return c; };
    const under = page((g) => this.table(g)), marks = page((g) => this.marks(g, 9)); this.pins(null, 9); this.laid = [under, marks, page((g) => this.labels(g, 9))];
  }
  private lift(): void { for (const c of this.laid) c.width = c.height = 0; this.laid.length = 0; }


  /** Two rows of panels: the strip opens like a concertina, then the lower half drops down. */
  private folded(g: G2, x: number, y: number, sw: number, hh: number, f: number): void {
    const a = ease(f / 0.66), b = ease((f - 0.4) / 0.6), n = FOLDS, d = this.dpr, th = (1 - a) * 1.42, cw = (sw / n) * Math.cos(th), lift = Math.sin(th) * sw * 0.055, k = 0.86 + 0.14 * clamp(a, 0, 1), top = hh / 2;
    g.save(); g.translate(this.w / 2, this.h / 2 + (1 - clamp(f * 4, 0, 1)) * this.h * 0.7); g.rotate((1 - clamp(a, 0, 1)) * -0.16); g.scale(k, k);
    const x0 = (-cw * n) / 2, y0 = -top + ((1 - clamp(b, 0, 1)) * top) / 2;
    for (let row = 1; row >= 0; row--) {
      const ry = row ? Math.max(0, b) : 1; if (row && ry < 0.01) continue;
      for (let i = 0; i < n; i++) {
        const odd = i % 2, sk = ((odd ? -1 : 1) * lift) / Math.max(1, cw), sx = x + (sw / n) * i, sy = y + row * top;
        g.save(); g.transform(cw / (sw / n), (sk * cw) / (sw / n), 0, ry, x0 + cw * i, y0 + row * top + (odd ? lift : 0));
        const over = 0.6; g.drawImage(this.snap, sx * d, sy * d, (sw / n) * d, top * d, 0, 0, sw / n + over, top + over);
        const dark = (odd ? 0.55 : 0.12) * Math.sin(th) + (row ? 0.5 * (1 - clamp(ry, 0, 1)) : 0); if (dark > 0.01) { g.globalAlpha = dark; g.fillStyle = C.ink; g.fillRect(0, 0, sw / n + over, top + over); }
        g.restore();
      }
    }
    g.restore();
  }

  // Everything that belongs to this run, from the paper up. `t` counts from the moment the sheet lies flat.

  private X(x: number): number { return this.ox + x * this.s; }
  private Y(z: number): number { return this.oy + z * this.s; }
  private get unit(): number { return clamp(Math.min(this.w, this.h) / 900, 0.72, 1.3) * clamp(this.s / this.fit, 1, 1.5) ** 0.6; }
  private hit(a: number, b: number, w: number, h: number, from: number): boolean { const all = this.boxes; for (let i = from; i < all.length; i++) { const q = all[i]; if (a < q[2] && a + w > q[0] && b < q[3] && b + h > q[1]) return true; } return false; }
  private claim(a: number, b: number, w: number, h: number): void { if (!this.laid.length) this.boxes.push([a, b, a + w, b + h]); }
  private put(g: G2, x: number, z: number, kind: string, r: number, k: number): void { if (k <= 0) return; g.save(); g.translate(this.X(x), this.Y(z)); mark(g, kind, r * k); g.restore(); this.claim(this.X(x) - r, this.Y(z) - r, r * 2, r * 2); }

  /** The city on the table, with the street names on its tarmac. */
  private table(g: G2): void {
    const { w, h, s } = this, sh = this.sheet!; g.clearRect(0, 0, w, h);
    g.fillStyle = '#120b2e'; g.fillRect(this.X(sh.x) + 7, this.Y(sh.z) + 8, sh.w * s, sh.h * s); this.sheetTo(g);
    g.lineJoin = g.lineCap = 'round'; this.boxes = this.printed.map((b) => [this.X(b[0]), this.Y(b[1]), this.X(b[2]), this.Y(b[3])]); this.ground = this.boxes.length;
    if (s * TILE >= 13) for (const n of this.names) {
      const f = clamp(s * TILE * (n.main ? 0.72 : 0.56), 10.5, 30), x = this.X(n.x), y = this.Y(n.z); g.save(); g.translate(x, y); if (n.up) g.rotate(-Math.PI / 2); g.font = `${n.main ? 700 : 600} ${f}px Khand, sans-serif`; g.textAlign = 'center'; const w = g.measureText(n.text).width;
      g.strokeStyle = n.main ? C.main : C.road; g.lineWidth = f * 0.34; g.strokeText(n.text, 0, f * 0.33); g.fillStyle = C.ink; g.fillText(n.text, 0, f * 0.33); g.restore();
      if (n.up) this.claim(x - f / 2, y - w / 2, f, w); else this.claim(x - w / 2, y - f / 2, w, f);
    }
  }

  /** The way there: an inked dash that draws itself, then keeps walking. */
  private way(g: G2, t: number): void {
    if (this.path.length < 4) return;
    const s = this.s, u = this.unit, X = (x: number) => this.X(x), Y = (z: number) => this.Y(z); g.lineJoin = g.lineCap = 'round';
    let len = 0; for (let i = 2; i < this.path.length; i += 2) len += Math.hypot(this.path[i] - this.path[i - 2], this.path[i + 1] - this.path[i - 1]); len *= s;
    const seen = clamp(t / 0.55, 0, 1) * len, d = 15 * u, ends = [seen, len + 99];
    g.setLineDash(ends); this.stroke(g, this.path, X, Y, 12 * u, C.cream, 5 * s); this.stroke(g, this.path, X, Y, 9 * u, C.ink, 5 * s);
    if (seen >= len) { g.setLineDash([d, d * 0.72]); g.lineDashOffset = isCalm() ? 0 : -((t * 16 * u) % (d * 1.72)); } this.stroke(g, this.path, X, Y, 5.4 * u, C.pink, 5 * s); g.setLineDash([]); g.lineDashOffset = 0;
  }

  private doors(): { q: Spot; up: boolean }[] { const map = this.ctx!.map; return [...map.pickups.map((q) => ({ q, up: true })), ...map.drops.map((q) => ({ q, up: false }))]; }
  private dropped(): Map<string, number> { const done = new Map<string, number>(); for (const r of this.ctx!.run.results) if (r.delivered) done.set(r.drop.id, (done.get(r.drop.id) ?? 0) + 1); return done; }
  private isGoal(q: Spot): boolean { const goal = target(this.ctx!); return !!goal && Math.hypot(q.x - goal.x, q.z - goal.z) < 1; }

  /** Doors, today's drops and whoever is about. */
  private marks(g: G2, t: number): void {
    const u = this.unit, spots = this.doors(), done = this.dropped(); g.lineJoin = g.lineCap = 'round';
    for (const { q, up } of spots) if (!this.isGoal(q)) this.put(g, q.x, q.z, up ? 'up' : 'drop', 7.2 * u, 1);
    spots.forEach(({ q }, i) => { if (done.has(q.id)) this.put(g, q.x + 3, q.z - 3, 'done', 15 * u, pop(t, 0.25 + (i % 9) * 0.05)); });
    for (const c of this.ctx!.chasers) if (hunting(c)) foe(g, c.kind, this.X(c.x), this.Y(c.z), 11 * u);
  }

  /** You and where you are going, the two marks that never hold still. Without a page to draw on they only claim their room. */
  private pins(g: G2 | null, t: number): void {
    const { player: p } = this.ctx!, u = this.unit, goal = target(this.ctx!), x = this.X(p.x), y = this.Y(p.z), beat = isCalm() ? 0 : (t * 0.8) % 1; this.claim(x - 14 * u, y - 14 * u, 28 * u, 28 * u);
    if (goal && pop(t, 0.45)) this.claim(this.X(goal.x) - 18 * u, this.Y(goal.z) - 48 * u, 36 * u, 50 * u);
    if (!g) return;
    if (beat) { g.strokeStyle = C.pink; g.lineWidth = 3.4 * u * (1 - beat); g.beginPath(); g.arc(x, y, (13 + beat * 26) * u, 0, 7); g.stroke(); }
    g.save(); g.translate(x, y); g.rotate(Math.PI - p.h); mark(g, 'you', 15 * u * Math.max(0, pop(t, 0.05))); g.restore();
    if (goal && pop(t, 0.45)) { const bob = isCalm() ? 0 : Math.abs(Math.sin(t * 3.2)) * 5 * u; pin(g, this.X(goal.x), this.Y(goal.z) - bob, 17 * u * pop(t, 0.45), goal.up ? 'up' : 'drop'); }
  }

  /** The two that matter first, then every door that still finds room. */
  private labels(g: G2, t: number): void {
    const p = this.ctx!.player, u = this.unit, goal = target(this.ctx!), done = this.dropped();
    if (goal && pop(t, 0.45)) this.say(g, { x: goal.x, z: goal.z - (45 * u) / this.s, text: goal.name, tone: 'goal', r: 8 * u }, true);
    if (t > 0.1) this.say(g, { x: p.x, z: p.z, text: 'You', tone: 'you', r: 19 * u }, true);
    if (t > 0.15) for (const { q, up } of this.doors()) if (!this.isGoal(q)) this.say(g, { x: q.x, z: q.z, text: done.get(q.id)! > 1 ? `${q.name} x${done.get(q.id)}` : q.name, tone: 'plain', r: 7.2 * u + 3 + (up ? 1 : 0) });
  }
  private say(g: G2, l: Label, must = false): void {
    const u = this.unit, f = l.tone === 'plain' ? Math.max(11, 14.5 * u) : 19 * u, cx = this.X(l.x), cy = this.Y(l.z);
    g.font = `${l.tone === 'plain' ? 600 : 700} ${f}px ${l.tone === 'plain' ? 'Khand' : '"Passion One"'}, sans-serif`; g.textAlign = 'left'; const w = g.measureText(l.text).width + f * 0.7, h = f * 1.16;
    if (cx < -w || cx > this.w + w || cy < -40 || cy > this.h + 40) return;
    const spots = l.tone === 'plain' ? [[l.r, -h / 2], [-l.r - w, -h / 2], [-w / 2, l.r], [-w / 2, -l.r - h]] : [[-w / 2, -l.r - h], [-w / 2, l.r], [l.r + 14 * u, -h / 2], [-l.r - 14 * u - w, -h / 2]];
    const at = spots.find(([a, b]) => !this.hit(cx + a, cy + b, w, h, must ? this.ground : 0) && cx + a > 4 && cx + a + w < this.w - 4 && cy + b > 4) ?? (must ? spots[0] : null); if (!at) return;
    const a = clamp(cx + at[0], 4, this.w - w - 4), b = cy + at[1]; this.claim(a, b, w, h);
    if (l.tone === 'plain') { g.strokeStyle = C.paper; g.lineWidth = f * 0.36; g.strokeText(l.text, a + f * 0.35, b + f * 0.86); g.fillStyle = C.ink; g.fillText(l.text, a + f * 0.35, b + f * 0.86); return; }
    g.fillStyle = C.ink; g.fillRect(a + 2.5 * u, b + 3 * u, w, h); g.fillStyle = l.tone === 'goal' ? C.pink : C.violet; g.fillRect(a, b, w, h);
    g.fillStyle = C.cream; g.fillText(l.text, a + f * 0.35, b + f * 0.86);
  }
}

// ---------------------------------------------------------------- helpers

const pop = (t: number, d: number): number => (t > d ? ease((t - d) / 0.24) : 0);
const hunting = (c: Chaser): boolean => !c.dead && c.state !== 'sleep' && c.state !== 'wrecked' && c.state !== 'return';

function target(ctx: GameCtx): { x: number; z: number; name: string; up: boolean; thief: boolean } | null {
  const o = ctx.run.order; if (!o) return null;
  if (o.stolenBy !== null) { const c = ctx.chasers.find((q) => q.id === o.stolenBy); if (c) return { x: c.x, z: c.z, name: `${c.name} has your order`, up: true, thief: true }; }
  const up = o.phase === 'toPickup', q = up ? o.pickup : o.drop; return { x: q.x, z: q.z, name: q.name, up, thief: false };
}

/** Walks the game's own distance field downhill, preferring to carry straight on. Writes x, z pairs, corners only. */
export function trace(map: WorldMap, route: FlowField, x: number, z: number, tx: number, tz: number, out: number[], max: number): void {
  out.length = 0; out.push(x, z);
  const n = map.cols, D = route.dist, i0 = map.tileAt(x, z); if (i0 < 0 || !(D[i0] < 1e8)) return;
  let c = i0 % n, r = (i0 / n) | 0, dc = 0, dr = 0;
  for (let s = 0; s < max && D[r * n + c] > 0; s++) {
    let bc = 0, br = 0, best = D[r * n + c];
    if ((dc || dr) && !map.solid(c + dc, r + dr) && D[(r + dr) * n + c + dc] < best) { bc = dc; br = dr; } else for (let k = 0; k < 4; k++) { const a = k === 0 ? 1 : k === 1 ? -1 : 0, b = k === 2 ? 1 : k === 3 ? -1 : 0; if (!map.solid(c + a, r + b) && D[(r + b) * n + c + a] < best) { best = D[(r + b) * n + c + a]; bc = a; br = b; } }
    if (!bc && !br) break;
    if (bc !== dc || br !== dr) out.push((c + 0.5) * TILE - HALF_W, (r + 0.5) * TILE - HALF_H);
    c += bc; r += br; dc = bc; dr = br;
  }
  out.push((c + 0.5) * TILE - HALF_W, (r + 0.5) * TILE - HALF_H);
  // Join the line from where the scooter really is, without doubling back to its tile centre.
  if (out.length >= 6) { if (Math.abs(out[4] - out[2]) > Math.abs(out[5] - out[3])) out[2] = x; else out[3] = z; }
  if (max > 1000) out[out.length - 2] = tx, out[out.length - 1] = tz;
}

/** One name per street, on its clearest stretch. */
function roadNames(map: WorldMap): Name[] {
  const out: Name[] = [], doors = [...map.pickups, ...map.drops], { boxes } = lettered(map);
  for (const rd of map.roads) {
    const X = rd.axis === 'x', text = roadName(rd.id), need = text.length * 2.7; let best = -1e9, at = (rd.from + rd.to) / 2;
    for (let t = rd.from + need / 2; t <= rd.to - need / 2; t += 4) {
      let q = -Math.abs(t - (rd.from + rd.to) / 2) * 0.05;
      for (const o of map.roads) if (o.axis !== rd.axis && o.from <= rd.at + 6 && o.to >= rd.at - 6) q += Math.min(0, Math.abs(o.at - t) - need / 2 - o.width / 2) * 1.2;
      for (const d of doors) if (Math.abs((X ? d.z : d.x) - rd.at) < 8) q += Math.min(0, Math.abs((X ? d.x : d.z) - t) - need / 2 - 5);
      for (const n of out) if (Math.hypot(n.x - (X ? t : rd.at), n.z - (X ? rd.at : t)) < 34) q -= 12;
      const x = X ? t : rd.at, z = X ? rd.at : t, hx = X ? need / 2 : 4, hz = X ? 4 : need / 2;
      for (const b of boxes) if (x + hx > b[0] && x - hx < b[2] && z + hz > b[1] && z - hz < b[3]) q -= 16;
      for (let o = -need / 2; o <= need / 2; o += 5) if (map.char(map.col(X ? t + o : x), map.row(X ? z : t + o)) === 'u') q -= 5;
      if (q > best) { best = q; at = t; }
    }
    out.push({ text, x: X ? at : rd.at, z: X ? rd.at : at, up: !X, main: rd.main });
  }
  return out;
}

const DROP = new Path2D('M0 0Q-.25 -.75 -.75 -1.150A1.050 1.050 0 1 1 .75 -1.150Q.25 -.75 0 0Z');
/** A pin whose point is at (x, y), with the pick-up bag or the drop-off door in its head. */
function pin(g: G2, x: number, y: number, r: number, kind: string): void {
  if (r <= 0) return;
  g.save(); g.translate(x, y); g.scale(r, r); const q = DROP;
  g.lineJoin = 'round'; g.strokeStyle = C.cream; g.lineWidth = 0.5; g.stroke(q); g.fillStyle = C.pink; g.fill(q); g.strokeStyle = C.ink; g.lineWidth = 0.16; g.stroke(q); g.beginPath(); g.arc(0, -1.87, 0.74, 0, 7); g.fillStyle = C.cream; g.fill(); g.translate(0, -1.85); mark(g, kind, 0.46); g.restore();
}

/** One silhouette per kind: dogs round with ears, cop a shield, uncle a square car, rival a triangle. */
const FOE: Record<ChaserKind, Path2D> = {
  dogs: new Path2D('M-.6 -.9Q0 -1.150 .6 -.9Q1.500 -1 1.450 .3Q1 .55 .8 .1Q.75 .9 0 1.250Q-.75 .9 -.8 .1Q-1 .55 -1.450 .3Q-1.500 -1 -.6 -.9Z'), cop: new Path2D('M0 -1.200L1.050 -.75V.1Q.9 .85 0 1.250Q-.9 .85 -1.050 .1V-.75Z'),
  uncle: new Path2D('M-.95 -1H.95V1H-.95Z'), rival: new Path2D('M0 -1.150L1.150 .9H-1.150Z'),
};
const FACE: Record<ChaserKind, Path2D> = {
  dogs: new Path2D('M-.45 -.25a.16 .16 0 1 0 .01 0ZM.45 -.25a.16 .16 0 1 0 .01 0ZM-.28 .45H.28L0 .8Z'), cop: new Path2D('M0 -.7L.2 -.2H.65L.28 .1L.42 .6L0 .3L-.42 .6L-.28 .1L-.65 -.2H-.2Z'),
  uncle: new Path2D('M-.62 -.55H.62L.45 -.05H-.45ZM-.6 .3L-.15 .5V.68L-.6 .5ZM.6 .3L.15 .5V.68L.6 .5Z'), rival: new Path2D('M.15 -.5L-.35 .3H0L-.1 .75L.4 0H.05Z'),
};
function foe(g: G2, kind: ChaserKind, x: number, y: number, r: number): void { g.save(); g.translate(x, y); g.scale(r, r); g.lineJoin = 'round'; const q = FOE[kind]; g.strokeStyle = C.cream; g.lineWidth = 0.95; g.stroke(q); g.strokeStyle = C.ink; g.lineWidth = 0.5; g.stroke(q); g.fillStyle = KIND_COLOUR[kind]; g.fill(q); g.fillStyle = kind === 'cop' || kind === 'uncle' ? C.cream : C.ink; g.fill(FACE[kind]); g.restore(); }
