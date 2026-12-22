/** Teaching by doing. Each lesson waits for the moment it helps, asks for one thing, and ends with a tick. */
import type { GameCtx } from '../types';
import type { FlowField } from '../world/flow';
import { OUT, SPRING, css, el, isCoarse, play } from './dom';
import { flag } from './live';

const KEY = 'out-for-delivery-lessons';
type Id = 'steer' | 'drift' | 'kick' | 'close' | 'horn' | 'drop' | 'brake' | 'use';
/** art, line, small line, praise */
type Copy = [string, string, string, string];
const kbd = (...k: string[]): string => k.map((x) => `<kbd${x.length > 2 ? ' class="wide"' : ''}>${x}</kbd>`).join('');
const btn = (s: string): string => `<span class="ls-btn">${s}</span>`;
const COPY: Record<Id, (c: boolean) => Copy> = {
  steer: (c) => [c ? '<span class="ls-thumb"></span>' : kbd('A', 'D'), c ? 'Slide to steer' : 'Steer', 'Follow the pink arrows', 'You can steer!'],
  drift: (c) => [c ? btn('Drift') : kbd('SPACE'), 'Sharp corner? Hold to drift', 'Keep steering into the corner', 'Sliding!'],
  kick: (c) => [c ? btn('Drift') : kbd('SPACE'), 'Now let go', 'The slide kicks you forward', 'Free speed!'],
  close: () => ['', 'Squeeze past traffic', 'Close calls raise your pay', 'Close call! Pay up'],
  horn: (c) => [c ? btn('Horn') : kbd('Q'), 'Honk at the dogs', 'They jump back', 'Good dogs. Mostly'],
  drop: () => ['', 'Ride into the pink ring', 'That is the customer', 'First one done!'],
  brake: (c) => [c ? btn('Brake') : kbd('S'), 'Cash order: hold to stop', 'Inside the ring, until they pay', 'Paid in full'],
  use: (c) => [c ? btn('Tap') : kbd('E'), 'Use your upgrade', 'It refills on its own', 'It refills on its own'],
};
/** first match wins, so the urgent ones come first */
const ORDER: readonly Id[] = ['brake', 'kick', 'steer', 'drift', 'horn', 'drop', 'close', 'use'];
/** seconds a lesson may stay up before it steps aside, and rest before the next */
const STAY = 7, REST = 1.3, TICK = 1.1;

export class Lesson {
  readonly root = el('<div class="lesson" hidden><span class="ls-art"></span><span class="ls-txt"></span><svg class="ls-tick" viewBox="0 0 100 100" aria-hidden="true"><path d="M20 54L42 76L82 26"/><path d="M20 54L42 76L82 26"/></svg><button tabindex="-1" class="ls-skip" aria-label="Skip this hint"></button></div>');
  private known = new Set<string>(); private now: Id | null = null; private t = 0; private rest = 0; private won = 0; private skip: Partial<Record<Id, number>> = {};
  private steerT = 0; private driftT = 0; private aim = { x: 0, z: 0 }; private look = 0; private ctx: GameCtx | null = null;

  /** Just ride: nothing is taught until How to play asks for it again. */
  none(): void { for (const id of ORDER) this.known.add(id); this.save(); }
  again(): void { this.known.clear(); this.save(); }
  /** The hint goes away for good, now, and the next one has to earn its place. */
  dismiss(): void { const id = this.now; if (!id || this.won) return; this.known.add(id); this.save(); this.leave(REST); }
  get up(): boolean { return this.now !== null && !this.won; }
  private save(): void { try { localStorage.setItem(KEY, JSON.stringify([...this.known])); } catch { /* fine */ } }

  constructor(private ctx0: GameCtx) {
    try { const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]'); if (Array.isArray(v)) for (const k of v) if (typeof k === 'string') this.known.add(k); } catch { /* teach again */ }
    const x = this.root.querySelector<HTMLElement>('.ls-skip')!; x.onpointerdown = (e) => { e.preventDefault(); e.stopPropagation(); this.dismiss(); };
    const { bus } = ctx0;
    bus.on('driftBoost', () => { this.learn('drift'); this.learn('kick'); }); bus.on('nearMiss', () => this.learn('close'));
    bus.on('horn', () => { if (this.dog() < 16) this.learn('horn'); });
    bus.on('upgradeUsed', (e) => { if (e.id === ctx0.run.active?.id) this.learn('use'); });
    bus.on('orderDone', (e) => { if (!e.result.delivered) return; this.learn('drop'); if (e.result.spec.traits.includes('cash')) this.learn('brake'); });
    bus.on('phase', (e) => { if (e.phase === 'ending' || e.phase === 'title') this.stop(); });
  }

  start(ctx: GameCtx): void { this.stop(); this.ctx = ctx; this.rest = 0.7; this.steerT = this.driftT = this.look = 0; this.skip = {}; }
  stop(): void { this.now = null; this.won = 0; this.ctx = null; this.show(false); }
  /** The words change with the hands: keys or thumbs. */
  repaint(): void { if (this.now && !this.won) this.paint(this.now); }

  private dog(): number {
    const p = this.ctx0.player; let d = 99;
    for (const c of this.ctx0.chasers) if (c.kind === 'dogs' && c.state === 'chase' && !c.dead) d = Math.min(d, Math.hypot(c.x - p.x, c.z - p.z));
    return d;
  }

  private learn(id: Id): void {
    if (!this.ctx || this.known.has(id)) return;
    this.known.add(id); this.save();
    if (this.now !== id || this.won) return; // picked up without being told
    this.ctx0.bus.emit('lesson', { id, done: true });
    // Two halves of one trick: the slide passes straight on to the kick without a pause.
    if (id === 'drift' && !this.known.has('kick')) { this.now = null; this.rest = 0; return; }
    this.won = TICK; this.root.classList.remove('keep'); this.root.classList.add('won');
    this.root.querySelector('.ls-txt')!.innerHTML = COPY[id](isCoarse())[3];
    play(this.root, [{ transform: 'scale(1.16)' }, { transform: 'none' }], 260);
    play(this.root.querySelector('.ls-tick')!, [{ transform: 'scale(3) rotate(-30deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220, 'cubic-bezier(.5,0,.9,.6)');
  }

  private paint(id: Id): void {
    const [art, line, small] = COPY[id](isCoarse()), a = this.root.querySelector<HTMLElement>('.ls-art')!;
    a.innerHTML = art; a.hidden = !art; this.root.querySelector('.ls-txt')!.innerHTML = `${line}<small>${small}</small>`;
    this.root.querySelector('.ls-skip')!.innerHTML = isCoarse() ? 'Skip' : '<kbd>X</kbd>skip'; this.root.classList.remove('won'); this.root.classList.toggle('keep', id === 'brake');
  }
  private show(on: boolean): void {
    this.root.hidden = !on; const base = this.root.parentElement; if (!base) return;
    base.classList.toggle('teaching', on); base.dataset.teach = on && this.now ? this.now : '';
  }

  /** Is this the moment? */
  private due(id: Id, ctx: GameCtx, turn: number): boolean {
    const p = ctx.player, r = ctx.run, o = r.order, far = o ? Math.hypot((o.phase === 'toDrop' ? o.drop : o.pickup).x - p.x, (o.phase === 'toDrop' ? o.drop : o.pickup).z - p.z) : 999;
    switch (id) {
      case 'steer': return turn > 0.3 || r.time > 4;
      case 'drift': return this.known.has('steer') && p.speed > 9 && (turn > 0.45 || Math.abs(p.steer) > 0.6);
      case 'kick': return this.known.has('drift') && p.drifting && p.driftTime > 0.3;
      case 'horn': return this.dog() < 9;
      case 'drop': return !!o && o.phase === 'toDrop' && !o.spec.traits.includes('cash') && o.stolenBy === null && far < 45;
      case 'brake': return !!o && o.phase === 'toDrop' && o.spec.traits.includes('cash') && far < 34;
      case 'use': return !!r.active && r.active.charge >= 1 && r.deliveries > 0;
      case 'close': {
        if (!this.known.has('drift') || p.speed < 9) return false;
        const s = Math.sin(p.h), c = Math.cos(p.h);
        for (const v of ctx.vehicles) { const dx = v.x - p.x, dz = v.z - p.z, f = dx * s + dz * c; if (f > 8 && f < 30 && Math.abs(dx * c - dz * s) < 6) return true; }
        return false;
      }
    }
  }

  /** Once per rendered frame while riding. */
  update(ctx: GameCtx, route: FlowField, dt: number): void {
    if (!this.ctx) return;
    const r = ctx.run, p = ctx.player, on = r.phase === 'playing' && r.bust < 0.15; // PULL AWAY has the floor
    flag(this.root, 'mute', !on); css(this.root, 'visibility', on || this.won ? '' : 'hidden');
    if (r.phase !== 'playing') return;
    if (this.won > 0) { if ((this.won -= dt) <= 0) this.leave(REST * 0.5); return; }
    if (Math.abs(p.steer) > 0.3) this.steerT += dt;
    if (p.drifting) this.driftT += dt; else this.driftT = 0;
    if (this.steerT > 0.4) this.learn('steer');
    if (this.driftT > 0.35 && this.now === 'drift') this.learn('drift');
    if (!on) return;
    this.t += dt; this.rest -= dt;
    if (this.now === 'kick' && !p.drifting && this.t > 0.6) { this.leave(REST); return; }
    if (this.now && this.now !== 'brake' && this.t > STAY && this.now !== 'steer') { this.skip[this.now] = r.time + 12; this.leave(REST); return; }
    // Cash cannot be earned without the brake, so that lesson may push another aside.
    const urgent = this.now !== 'brake' && !this.known.has('brake') && this.due('brake', ctx, 0);
    if (this.now === 'brake' && !this.due('brake', ctx, 0)) { this.leave(REST); return; }
    if ((this.now && !urgent) || (this.rest > 0 && !urgent) || (this.look -= dt) > 0) return;
    this.look = 0.12;
    const turn = route.next(p.x, p.z, this.aim, 5) ? Math.abs(Math.sin(p.h - Math.atan2(this.aim.x - p.x, this.aim.z - p.z))) : 0;
    for (const id of ORDER) {
      if (this.known.has(id) || (this.skip[id] ?? 0) > r.time || !this.due(id, ctx, turn)) continue;
      this.now = id; this.t = 0; this.paint(id); this.show(true); ctx.bus.emit('lesson', { id, done: false });
      play(this.root, [{ transform: 'translateY(3rem) rotate(4deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 280, SPRING);
      return;
    }
  }
  private leave(rest: number): void {
    const n = (this.now = null); this.won = 0; this.rest = rest;
    play(this.root, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(2rem)', opacity: 0 }], 160, OUT).onfinish = () => { if (this.now === n) this.show(false); };
  }
}
