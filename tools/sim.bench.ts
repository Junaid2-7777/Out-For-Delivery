// What one second of play costs the processor without any drawing, and a fingerprint of how it went, so a speed-up can prove it changed nothing.
// Run: npx vitest run --dir tools --config tools/sim.config.ts    (one line per seed: ms per simulated second, then the fingerprint)
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { Game } from '../src/game/game';
import { Rng } from '../src/game/rng';
import { HumanPilot } from './pilot';

it('sim', () => {
  const lines: string[] = [], real = Math.random; let all = 0, n = 0;
  for (let seed = 0; seed < 5; seed++) {
    const rng = new Rng(500 + seed * 31); Math.random = () => rng.next();
    const g = new Game(), { ctx } = g; g.store.data.runs = 6; g.onOffer = (c) => g.pick(c[0]);
    g.street.build(ctx); g.start('shift'); const pilot = new HumanPilot(g, seed + 1, 0.5);
    let hash = 0; const slow: number[] = [], t0 = performance.now();
    for (let f = 0; f < 60 * 60; f++) {
      const r = ctx.run; if (r.phase === 'playing') { r.scooterHp = r.maxHp; r.bust = 0; r.failures = 0; r.heat = Math.max(r.heat, 4.99); }
      const a = performance.now(); g.frame(1 / 60, pilot.step(1 / 60)); slow.push(performance.now() - a);
      if (f % 30 === 0) hash = (Math.imul(hash, 31) + Math.round((ctx.player.x + ctx.player.z * 3 + ctx.chasers.length * 7 + (ctx.vehicles[3]?.x ?? 0)) * 100)) | 0;
    }
    const ms = (performance.now() - t0) / 60; slow.sort((x, y) => x - y); if (seed) { all += ms; n++; }
    lines.push(`seed ${seed}  ${ms.toFixed(2)} ms per second  frame p50 ${slow[slow.length >> 1].toFixed(3)} p99 ${slow[Math.floor(slow.length * 0.99)].toFixed(3)} max ${slow[slow.length - 1].toFixed(2)}  ${hash >>> 0}`);
    Math.random = real;
  }
  const out = `${lines.join('\n')}\nmean after warm-up ${(all / n).toFixed(2)} ms per second\n`; writeFileSync(process.env.OUT ?? 'node_modules/.sim.txt', out);
}, 90000);
