import type { Sfx } from './sfx';

/** One effect in several versions. `make` works out version v; `r` is the pitch it is wanted at, for tuned sounds built on the spot. */
export interface Take { n: number; sec: number; /** how far the pitch may wander each time, 0 for anything in tune with the band */ loose?: number; /** so seldom, so long or so simple that it is played from its parts each time instead of being kept */ fresh?: true; make: (s: Sfx, o: AudioNode, t: number, v: number, r: number) => void }

/** Deals versions like a shuffled pack: all of them come up before any comes back, and never the same one twice running. */
export class Deal {
  private packs = new Map<string, { cards: Uint8Array; at: number }>();
  constructor(private rnd: () => number = Math.random) {}
  next(key: string, n: number): number {
    if (n < 2) return 0;
    let p = this.packs.get(key); if (!p || p.cards.length !== n) this.packs.set(key, (p = { cards: Uint8Array.from({ length: n }, (_, i) => i), at: -1 }));
    const c = p.cards, swap = (a: number, b: number) => { const x = c[a]; c[a] = c[b]; c[b] = x; };
    if (p.at < 0 || p.at >= n) {
      const last = p.at < 0 ? -1 : c[n - 1]; for (let i = n - 1; i > 0; i--) swap(i, (this.rnd() * (i + 1)) | 0);
      if (c[0] === last) swap(0, 1 + ((this.rnd() * (n - 1)) | 0)); p.at = 0;
    }
    return c[p.at++];
  }
  pick<T>(key: string, list: readonly T[]): T { return list[this.next(key, list.length)]; }
}

/** So many effects may sound at once. A small one with nowhere to sit is left out; one that matters takes a seat regardless. */
export class Seats {
  private ends: Float64Array;
  constructor(size = 20) { this.ends = new Float64Array(size); }
  take(from: number, until: number, must = false): boolean {
    let best = 0; for (let i = 1; i < this.ends.length; i++) if (this.ends[i] < this.ends[best]) best = i;
    if (this.ends[best] > from && !must) return false; this.ends[best] = Math.max(until, this.ends[best]); return true;
  }
  busy(t: number): number { let n = 0; for (const e of this.ends) if (e > t) n++; return n; }
}
