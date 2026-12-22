import type { Controls } from '../actors/scooter';

export type Action = 'restart' | 'pause' | 'use' | 'left' | 'right' | 'up' | 'down' | 'back' | 'confirm' | 'one' | 'two' | 'three' | 'any' | 'mute' | 'title' | 'map' | 'proof' | 'skip';

/** Stick to steering: still in the middle, gentle near it, and livelier while drifting. */
export const padSteer = (ax: number, drift: boolean): number => Math.sign(ax) * Math.min(1, Math.max(0, Math.abs(ax) - 0.15) / 0.8) ** (drift ? 0.85 : 1.4) || 0;

/** Keyboard first, gamepad when present, touch zones written by the mobile UI. */
export class Input {
  readonly controls: Controls = { steer: 0, drift: false, brake: false, horn: false, use: false };
  /** touch UI and the autopilot write here; combined with the keyboard */
  readonly virtual: Controls = { steer: 0, drift: false, brake: false, horn: false, use: false };
  private down = new Set<string>();
  private listeners = new Set<(a: Action) => void>();
  private padPrev: boolean[] = []; private stick = '';

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => {
      if (e.repeat) { if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'Tab') e.preventDefault();
      this.down.add(e.code);
      this.fire('any');
      const a = KEYS[e.code];
      if (a) for (const k of a) this.fire(k);
    });
    target.addEventListener('keyup', (e) => this.down.delete(e.code));
    target.addEventListener('blur', () => this.down.clear());
  }

  on(fn: (a: Action) => void): () => void { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  fire(a: Action): void { for (const l of [...this.listeners]) l(a); }
  /** any key or pad button still down: holding one skips the introduction */
  get held(): boolean { return this.down.size > 0 || this.padPrev.some(Boolean); }
  key(...codes: string[]): boolean { return codes.some((c) => this.down.has(c)); }

  poll(): Controls {
    const v = this.virtual, c = this.controls;
    let steer = (this.key('KeyD', 'ArrowRight') ? 1 : 0) - (this.key('KeyA', 'ArrowLeft') ? 1 : 0) + v.steer;
    let drift = this.key('Space') || v.drift;
    let brake = this.key('KeyS', 'ArrowDown') || v.brake;
    let horn = this.key('KeyH', 'KeyQ') || v.horn;
    let use = this.key('KeyE') || v.use;
    const pad = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard');
    if (pad) {
      const ax = pad.axes[0] ?? 0;
      const b = pad.buttons.map((k) => k.pressed);
      steer += padSteer(ax, !!(b[0] || b[7]));
      steer += (b[15] ? 1 : 0) - (b[14] ? 1 : 0);
      drift ||= !!(b[0] || b[7]); brake ||= !!(b[6] || b[1]); horn ||= !!b[2]; use ||= !!(b[3] || b[5]);
      const edge = (i: number, a: Action) => { if (b[i] && !this.padPrev[i]) { this.fire('any'); this.fire(a); } };
      edge(0, 'confirm'); edge(8, 'restart'); edge(9, 'pause'); edge(11, 'map'); edge(4, 'proof'); edge(12, 'up'); edge(13, 'down'); edge(14, 'left'); edge(15, 'right'); edge(1, 'back');
      // The stick walks menus too: one step per push.
      const ay = pad.axes[1] ?? 0, push: Action | '' = Math.max(Math.abs(ax), Math.abs(ay)) < 0.6 ? '' : Math.abs(ay) > Math.abs(ax) ? (ay < 0 ? 'up' : 'down') : ax < 0 ? 'left' : 'right';
      if (push && push !== this.stick) this.fire(push);
      this.stick = push;
      this.padPrev = b;
    }
    c.steer = Math.max(-1, Math.min(1, steer));
    c.drift = drift; c.brake = brake; c.horn = horn; c.use = use;
    return c;
  }
}

const KEYS: Record<string, Action[]> = {
  KeyR: ['restart'], Escape: ['pause'], KeyP: ['pause'], KeyE: ['use'], KeyM: ['mute'], KeyX: ['skip'], KeyT: ['title'], KeyN: ['map'], Tab: ['map'], KeyI: ['proof'],
  ArrowUp: ['up'], KeyW: ['up'], ArrowDown: ['down'], KeyS: ['down'], ArrowLeft: ['left'], KeyA: ['left'], ArrowRight: ['right'], KeyD: ['right'],
  Enter: ['confirm'], Space: ['confirm'], Digit1: ['one'], Digit2: ['two'], Digit3: ['three'],
};
