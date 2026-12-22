import type { AiRequest } from './schema';
import { isObj } from './schema';
import type { Stamp } from './ledger';

/** Talks to our own proxy. Never throws: a call either gives data or null. */
export class AiClient {
  live = false;
  lastMs = 0;
  readonly stats = { calls: 0, hits: 0, misses: 0, avgMs: 0, model: '' };
  private failures = 0;
  private quietUntil = 0;
  private answered = 0;
  /** Scripted browsers would eat the shared rate limit. Add ?ai=1 to test the live path in one. */
  private readonly off = typeof navigator !== 'undefined' && navigator.webdriver === true && !/[?&]ai=1\b/.test(location.search);

  /** `landed` gets the measured facts of a good answer just before the data is returned. */
  async call(req: AiRequest, signal: AbortSignal, timeoutMs = 6500, landed?: (s: Stamp) => void): Promise<unknown> {
    if (this.off || Date.now() < this.quietUntil || signal.aborted) return null;
    const ac = new AbortController(), stop = (): void => ac.abort(), timer = setTimeout(stop, timeoutMs), t = performance.now();
    signal.addEventListener('abort', stop);
    this.stats.calls++;
    try {
      const res = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req), signal: ac.signal });
      const body: unknown = await res.json();
      if (!isObj(body) || body.ok !== true) throw new Error('fallback');
      this.lastMs = Math.round(performance.now() - t); this.answered++;
      this.stats.avgMs = Math.round(this.stats.avgMs + (this.lastMs - this.stats.avgMs) / this.answered);
      if (typeof body.model === 'string') this.stats.model = body.model;
      this.live = true; this.failures = 0;
      landed?.({ ms: this.lastMs, at: performance.now(), model: typeof body.model === 'string' ? body.model : '' });
      return body.data;
    } catch {
      // Three misses in a row means offline: stop knocking for a while. A cancelled call is not a miss.
      if (!signal.aborted && ++this.failures >= 3) { this.live = false; this.quietUntil = Date.now() + 20_000; this.failures = 0; }
      return null;
    } finally { clearTimeout(timer); signal.removeEventListener('abort', stop); }
  }
}
