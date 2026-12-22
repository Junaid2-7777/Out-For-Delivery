// Finds stutters: plays in real time and lists every frame whose script work or gap ran long, with what happened in it.
// node tools/hitch.mjs [--port 5198] [--path sub] [--secs 40] [--gpu low|high] [--night 0|1] [--url "mode=shift&auto=1"]
import { chromium } from 'playwright-core';
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; }, low = arg('gpu', 'low') === 'low';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', ...(low ? ['--force_low_power_gpu'] : [])] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.route('**/api/ai', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"fallback":true}' }));
await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window), H = (window.__H = { rows: [], work: [], gaps: [], ev: [], armed: false }); let last = 0;
  window.requestAnimationFrame = (f) => raf((t) => {
    H.ev.length = 0; const a = performance.now(); f(t); const w = performance.now() - a;
    if (H.armed && String(f).length > 600) { const gap = last ? t - last : 16; last = t; H.work.push(w); H.gaps.push(gap); const i = window.__stage?.renderer.info, now = i ? [i.programs.length, i.memory.textures, i.memory.geometries] : [0, 0, 0], was = H.mem ?? now; H.mem = now;
      const grew = ['program', 'texture', 'geometry'].map((k, j) => (now[j] > was[j] ? `+${now[j] - was[j]} ${k}` : '')).filter(Boolean).join(' ');
      if (w > 14 || gap > 20 + H.slack || grew) H.rows.push([(a / 1000).toFixed(2), `work ${w.toFixed(1)}`, `gap ${gap.toFixed(1)}`, H.ev.join(' '), grew]); }
  });
  H.slack = 16; H.loaf = [];
  // what the browser itself did in a long frame: script, then style and layout
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) H.loaf.push(`${(e.startTime / 1000).toFixed(2)} long frame ${e.duration.toFixed(0)} ms, blocked ${e.blockingDuration.toFixed(0)}, render+layout ${(e.startTime + e.duration - (e.renderStart || e.startTime)).toFixed(0)}, layout ${e.styleAndLayoutStart ? (e.startTime + e.duration - e.styleAndLayoutStart).toFixed(0) : 0}, scripts ${e.scripts.map((s) => `${s.invoker.slice(0, 30)} ${s.duration.toFixed(0)}`).join(', ')}`); }).observe({ type: 'long-animation-frame', buffered: true }); } catch { /* older Chrome */ }
});
const t0 = Date.now();
await page.goto(`http://127.0.0.1:${arg('port', '5198')}/${arg('path', '.')}/?${arg('url', 'mode=shift&auto=1')}${arg('night') ? `&night=${arg('night')}` : ''}`);
await page.waitForFunction(() => window.__game && window.__stage, null, { timeout: 40000 });
console.log('interactive after', Date.now() - t0, 'ms');
await page.evaluate(() => { const g = window.__game, H = window.__H; H.armed = true; const e = g.ctx.bus.emit.bind(g.ctx.bus); g.ctx.bus.emit = (n, d) => { if (!['scrape', 'bustTick', 'multiplier'].includes(n)) H.ev.push(n + (d?.chaser ? `:${d.chaser.kind}` : '')); return e(n, d); }; });
const secs = +arg('secs', 40);
for (let s = 0; s < secs; s += 1) { await page.waitForTimeout(1000); await page.evaluate((s) => { const r = window.__game.ctx.run; if (r.phase === 'playing') { r.heat = Math.max(r.heat, Math.min(4.99, 1 + s / 6)); r.scooterHp = r.maxHp; r.bust = 0; } }, s); }
console.log(await page.evaluate(() => {
  const H = window.__H, q = (a, p) => { const c = [...a].sort((x, y) => x - y); return c[Math.min(c.length - 1, Math.floor(c.length * p))].toFixed(1); };
  return `frames ${H.work.length}  work ms p50 ${q(H.work, 0.5)} p99 ${q(H.work, 0.99)} max ${q(H.work, 1)}  gap ms p50 ${q(H.gaps, 0.5)} p99 ${q(H.gaps, 0.99)} max ${q(H.gaps, 1)}\n${H.rows.slice(0, 40).map((r) => r.join('  ')).join('\n')}\n${H.loaf.slice(-20).join('\n')}`;
}));
await browser.close();
