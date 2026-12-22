import type { Kit } from './kit';
import { Deal } from './takes';
import { BARKS, DOGS, GROWLS, LINES, SR, jobs, type Line, type Who } from './throat';
export type { Line, Who } from './throat';
type Room = [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];

/** Plays the lines in throat.ts: one buffer each, a different take every time. */
export class Voices {
  private bank = new Map<string, AudioBuffer>(); private deal = new Deal();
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
  /** two busy lanes, to loop together; they are the last to arrive */
  get murmur(): AudioBuffer[] | null { const a = this.bank.get('murmur'), b = this.bank.get('murmur2'); return a && b ? [a, b] : null; }
  get done(): boolean { return this.bank.has('murmur'); }
  private put(key: string, d: Float32Array<ArrayBuffer>): void { const b = this.kit.ac.createBuffer(1, d.length, SR); b.copyToChannel(d, 0); this.bank.set(key, b); }
  private take(stem: string, n: number): AudioBuffer | undefined { return n ? this.bank.get(`${stem}-${this.deal.next(stem, n)}`) : undefined; }

  /** Says one take of a line. Quietly does nothing until that take has been worked out. */
  say(out: AudioNode, t: number, who: Who, line: Line, g = 1, rate = 1): number {
    const b = this.take(`${who}-${line}`, LINES[`${who}-${line}`]?.length ?? 0); if (!b) return 0;
    const v = rate * (0.97 + Math.random() * 0.06); this.kit.play(out, t, b, g, v); return b.duration / v;
  }
  bark(out: AudioNode, t: number, dog: number, n: number, g = 1): void {
    const i = dog % DOGS.length; for (let k = 0, u = t; k < n; k++) { const b = this.take(`bark-${i}`, BARKS); if (b) { this.kit.play(out, u, b, g * (0.8 + Math.random() * 0.2), 0.93 + Math.random() * 0.14); u += b.duration * 0.72; } u += 0.04 + 0.05 / DOGS[i] + Math.random() * 0.1; }
  }
  /** One breath of growling; says how long it lasts. */
  growl(out: AudioNode, t: number, dog: number, g: number): number { const b = this.take(`growl-${dog % DOGS.length}`, GROWLS); if (!b) return 0; const r = 0.92 + Math.random() * 0.16; this.kit.play(out, t, b, g, r); return b.duration / r; }
  howl(out: AudioNode, t: number, g: number, rate = 1): void { const b = this.take('howl', 2); if (b) this.kit.play(out, t, b, g, rate); }
}
