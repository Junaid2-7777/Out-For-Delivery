import type { GameEvents } from '../types';

type Handler<K extends keyof GameEvents> = (e: GameEvents[K]) => void;

/** Tiny typed event bus. Handlers run synchronously, in subscription order. */
export class Bus {
  private map = new Map<keyof GameEvents, Set<Handler<never>>>();

  on<K extends keyof GameEvents>(type: K, fn: Handler<K>): () => void {
    let set = this.map.get(type);
    if (!set) this.map.set(type, (set = new Set()));
    set.add(fn as Handler<never>);
    return () => { set.delete(fn as Handler<never>); };
  }

  emit<K extends keyof GameEvents>(type: K, e: GameEvents[K]): void {
    const set = this.map.get(type);
    if (!set) return;
    for (const fn of set) {
      // One broken listener must never take the run down with it.
      try { (fn as Handler<K>)(e); } catch (err) { console.error(`[bus] ${String(type)}`, err); }
    }
  }
}
