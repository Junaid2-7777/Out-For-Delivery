export type Tier = 'low' | 'medium' | 'high';

export interface Step { name: Tier; cap: number; scale: number; shadow: number; smooth: boolean }

/** What each step draws. The last one is only reached by the automatic setting, on a machine that is truly struggling. */
export const STEPS = [
  { name: 'high', cap: 1.5, scale: 1, shadow: 1536, smooth: true },
  { name: 'medium', cap: 1, scale: 0.85, shadow: 1024, smooth: true },
  { name: 'low', cap: 1, scale: 0.7, shadow: 1024, smooth: true },
  { name: 'low', cap: 1, scale: 0.6, shadow: 768, smooth: false },
] as const satisfies readonly Step[];

/** The same ladder for touch screens: dense pixels and a small GPU, so fewer of the display's own pixels but never blurry. */
export const PHONE = [
  { name: 'high', cap: 2, scale: 1, shadow: 1536, smooth: true },
  { name: 'medium', cap: 1.5, scale: 1, shadow: 1024, smooth: true },
  { name: 'low', cap: 1.15, scale: 1, shadow: 1024, smooth: true },
  { name: 'low', cap: 0.9, scale: 1, shadow: 768, smooth: false },
] as const satisfies readonly Step[];

export const isPhone = (): boolean => matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 500;

const SLOW = 1 / 51, WINDOW = 1, SETTLE = 0.6;
/** The longest frames of a window that do not count, and how many stalls in a row are no accident but the machine's own pace. */
const SPARED = 2, PACE = 4;

/**
 * Decides when to step quality down, and never back and forth. It averages whole windows of ordinary frames;
 * a stall (loading, a hidden tab, a debugger) empties the window instead of counting, and a lone hitch or two is left out. If a step buys nothing,
 * pixels were not the problem (a capped display, a busy CPU), so the step is undone and the matter is closed.
 */
export class Governor {
  done = false;
  private sum = 0; private n = 0; private rest = SETTLE; private before = 0; private a = 0; private b = 0; private stalls = 0;
  constructor(public step = 0) {}
  /** Returns the step to use now. */
  frame(dt: number): number {
    if (this.done) return this.step;
    this.stalls = dt > 0.1 ? this.stalls + 1 : 0;
    if (dt > 0.1 && this.stalls <= PACE) { this.clear(); this.rest = SETTLE; return this.step; }
    if (this.rest > 0) { this.rest -= dt; return this.step; }
    this.sum += dt; this.n++;
    if (dt > this.a) { this.b = this.a; this.a = dt; } else if (dt > this.b) this.b = dt;
    if (this.sum < WINDOW || this.n <= SPARED) return this.step;
    const avg = (this.sum - this.a - this.b) / (this.n - SPARED); this.clear();
    if (this.before && avg > this.before * 0.93) { this.step--; this.done = true; return this.step; }
    this.before = 0;
    if (avg > SLOW) {
      if (this.step >= STEPS.length - 1) this.done = true;
      else { this.before = avg; this.step++; this.rest = SETTLE; }
    }
    return this.step;
  }
  private clear(): void { this.sum = this.n = this.a = this.b = 0; }
}
