import type { Kit } from './kit';
import { DOGS, LINES, SR, jobs, type Line, type Who } from './throat';
export type { Line, Who } from './throat';
type Room = [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];

/** Plays the lines in throat.ts: one buffer each, a different take every time. */
export class Voices {
  private bank = new Map<string, AudioBuffer>(); private last = new Map<string, number>();
  /** `room` gets the band's echo, worked out by the same worker; with no samples it has to make its own. */
  constructor(private kit: Kit, room: (ch?: Room) => void, now = false) {
    const all = () => jobs((k, d) => this.put(k, d));
    if (now) { room(); for (const j of all()) j(); return; }
    const slow = () => { kit.later(() => room()); for (const j of all()) kit.later(j); };
    try {
      const w = new Worker(new URL('./voice-worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<{ key: string; d: Float32Array<ArrayBuffer>; room?: Room }>) => { if (e.data.room) { room(e.data.room); return; } this.put(e.data.key, e.data.d); if (e.data.key === 'murmur') w.terminate(); };
      w.postMessage(kit.ac.sampleRate);
      w.onerror = () => { w.terminate(); slow(); };
    } catch { slow(); }
  }
  /** a few seconds of a busy lane, to loop; it is the last to arrive */
  get murmur(): AudioBuffer | null { return this.bank.get('murmur') ?? null; }
  get done(): boolean { return this.bank.has('murmur'); }
  private put(key: string, d: Float32Array<ArrayBuffer>): void { const b = this.kit.ac.createBuffer(1, d.length, SR); b.copyToChannel(d, 0); this.bank.set(key, b); }
  private take(stem: string, n: number): AudioBuffer | undefined { let i = (Math.random() * n) | 0; if (n > 1 && i === this.last.get(stem)) i = (i + 1) % n; this.last.set(stem, i); return this.bank.get(`${stem}-${i}`); }

  /** Says one take of a line. Quietly does nothing until that take has been worked out. */
  say(out: AudioNode, t: number, who: Who, line: Line, g = 1, rate = 1): number {
    const b = this.take(`${who}-${line}`, LINES[`${who}-${line}`]?.length ?? 0); if (!b) return 0;
    const v = rate * (0.97 + Math.random() * 0.06); this.kit.play(out, t, b, g, v); return b.duration / v;
  }
  bark(out: AudioNode, t: number, dog: number, n: number, g = 1): void {
    const i = dog % DOGS.length; for (let k = 0, u = t; k < n; k++) { const b = this.take(`bark-${i}`, 2); if (b) this.kit.play(out, u, b, g * (0.85 + Math.random() * 0.15), 0.95 + Math.random() * 0.1); u += 0.15 + 0.07 / DOGS[i] + Math.random() * 0.05; }
  }
  howl(out: AudioNode, t: number, g: number, rate = 1): void { const b = this.bank.get('howl-0'); if (b) this.kit.play(out, t, b, g, rate); }
}
