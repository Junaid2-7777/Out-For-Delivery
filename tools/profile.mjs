// Where the script time of an ordinary frame goes: ten seconds of play at heat 5, self time by function.
// node tools/profile.mjs [--port 5198] [--path sub] [--secs 10] [--night 1] [--top 30]    (use an unminified build: --minify false)
import { chromium } from 'playwright-core';
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--force_low_power_gpu'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.route('**/api/ai', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"fallback":true}' }));
await page.goto(`http://127.0.0.1:${arg('port', '5198')}/${arg('path', '.')}/?mode=shift&auto=1&night=${arg('night', '1')}`);
await page.waitForFunction(() => window.__game && window.__stage, null, { timeout: 40000 });
await page.evaluate(() => setInterval(() => { const r = window.__game.ctx.run; if (r.phase === 'playing') { r.heat = 4.99; r.scooterHp = r.maxHp; r.bust = 0; r.failures = 0; } }, 100)); await page.waitForTimeout(6000);
const cdp = await page.context().newCDPSession(page); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
const f0 = await page.evaluate(() => window.__stage.renderer.info.render.frame), h0 = await page.evaluate(() => performance.memory.usedJSHeapSize);
await cdp.send('Profiler.start'); await page.waitForTimeout(+arg('secs', 10) * 1000);
const { profile } = await cdp.send('Profiler.stop'), f1 = await page.evaluate(() => window.__stage.renderer.info.render.frame);
const self = new Map(), byId = new Map(profile.nodes.map((n) => [n.id, n])); let total = 0;
profile.samples.forEach((id, i) => { const n = byId.get(id), k = `${n.callFrame.functionName || '(anon)'}:${n.callFrame.lineNumber}`, d = profile.timeDeltas[i] / 1000; self.set(k, (self.get(k) ?? 0) + d); if (!/idle|program/.test(k)) total += d; });
const frames = (f1 - f0) / Number(arg('passes', 1));
console.log(`script ${total.toFixed(0)} ms over ${frames} rendered passes, heap at start ${(h0 / 1e6).toFixed(0)} MB`);
console.log([...self].sort((a, b) => b[1] - a[1]).slice(0, +arg('top', 30)).map(([k, v]) => `${v.toFixed(0).padStart(6)} ms  ${k}`).join('\n')); 
// who asked for the expensive built-ins
const up = new Map(); for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n);
const own = new Map(); profile.samples.forEach((id, i) => own.set(id, (own.get(id) ?? 0) + profile.timeDeltas[i] / 1000));
const via = new Map(); for (const [id, ms] of own) { const n = byId.get(id), name = n.callFrame.functionName; if (!/texSubImage2D|getBoundingClientRect|drawImage|createGain|bufferSubData/.test(name)) continue; const path = []; for (let p = up.get(id), k = 0; p && k < 5; p = up.get(p.id), k++) path.push(p.callFrame.functionName || '(anon)'); const k = `${name} < ${path.join(' < ')}`; via.set(k, (via.get(k) ?? 0) + ms); }
console.log([...via].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${v.toFixed(0).padStart(6)} ms  ${k}`).join('\n'));
await browser.close();
