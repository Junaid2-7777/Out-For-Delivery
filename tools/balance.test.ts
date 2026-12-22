// Headless balance report: the autopilot plays many shifts. Run: npx vitest run --dir tools
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { Game } from '../src/game/game';

it('balance', () => {
  const rows: string[] = []; let tot = 0, del = 0, earn = 0, near = 0, wr = 0; const N = 14, cause: Record<string, number> = {}, hurtBy: Record<string, number> = {};
  for (let i = 0; i < N; i++) {
    const g = new Game(); let done = false, firstWake = -1, firstHit = -1;
    g.onOffer = (c) => g.pick(c[0]); g.onSummary = () => { done = true; };
    g.street.build(g.ctx);
    g.start('shift'); g.autopilot = true;
    g.ctx.bus.on('chaserWake', () => { if (firstWake < 0) firstWake = g.ctx.run.time; });
    g.ctx.bus.on('playerHurt', (e) => { if (firstHit < 0) firstHit = g.ctx.run.time; const k = e.by ?? 'traffic/wall'; hurtBy[k] = (hurtBy[k] ?? 0) + 1; });
    const c = { steer: 0, drift: false, brake: false, horn: false, use: false };
    for (let f = 0; f < 60 * 260 && !done; f++) g.frame(1 / 60, c);
    const r = g.ctx.run; tot += r.time; del += r.deliveries; earn += r.earnings; near += r.stats.nearMisses; wr += r.stats.wrecks;
    const how = done ? (r.bust >= 1 ? 'busted' : r.failures >= 3 ? 'deactivated' : 'wrecked') : 'alive'; cause[how] = (cause[how] ?? 0) + 1;
    rows.push(`${r.time.toFixed(0)}s ${how} del=${r.deliveries} fail=${r.failures} rs=${r.earnings} heat=${r.heat.toFixed(1)} near=${r.stats.nearMisses} wreck=${r.stats.wrecks} bites=${r.stats.bites} wake=${firstWake.toFixed(1)} hit=${firstHit.toFixed(1)} mult=${r.stats.bestMultiplier.toFixed(1)}`);
  }
  writeFileSync('node_modules/.balance.txt', rows.join('\n') + `\nAVG ${(tot / N).toFixed(0)}s del=${(del / N).toFixed(1)} rs=${(earn / N).toFixed(0)} near=${(near / N).toFixed(1)} wreck=${(wr / N).toFixed(1)}` + JSON.stringify([cause, hurtBy]));
}, 90000);
