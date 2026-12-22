// Eyes for the build: drives the real game in Chrome and saves screenshots.
// node tools/shot.mjs --url "/?mode=shift&auto=1" --at 2,6,12 --out C:/path/prefix [--keys "KeyA:1000:400,Space:1500:800"] [--size 1600x900] [--eval "js"] [--port 5173]
// keys are code:startMs:holdMs. Prints console errors, fps, draw calls and triangles.
import { chromium } from 'playwright-core';
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const [w, h] = arg('size', '1600x900').split('x').map(Number);
const url = `http://localhost:${arg('port', '5173')}/${arg('url', '?mode=shift&auto=1').replace(/^.*(?=\?)|^\/$/, '')}`;
const at = arg('at', '3').split(',').map(Number), out = arg('out', 'shot');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: w, height: h } });
const errs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(`${m.type()}: ${m.text().slice(0, 400)}`); });
page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}\n${(e.stack ?? '').split('\n').slice(1, 4).join('\n')}`));
await page.goto(url);
await page.waitForFunction(() => window.__game, null, { timeout: 60000 }).catch(() => errs.push('game never booted'));
const t0 = Date.now();
for (const k of (arg('keys', '') || '').split(',').filter(Boolean)) {
  const [code, s, d] = k.split(':');
  setTimeout(() => { page.keyboard.down(code).catch(() => {}); setTimeout(() => page.keyboard.up(code).catch(() => {}), +d); }, +s);
}
for (const s of at) {
  await page.waitForTimeout(Math.max(0, s * 1000 - (Date.now() - t0)));
  await page.screenshot({ path: `${out}-${s}s.png` });
}
if (arg('eval')) console.log('eval:', JSON.stringify(await page.evaluate(arg('eval')).catch((e) => String(e))));
console.log(JSON.stringify(await page.evaluate(async () => {
  const g = window.__game, i = window.__stage?.renderer.info.render; let n = 0; const t = performance.now();
  await new Promise((r) => { const f = () => { n++; performance.now() - t > 1000 ? r() : requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const r = g?.ctx.run; return { fps: n, calls: i?.calls, tris: i?.triangles, phase: r?.phase, time: r?.time?.toFixed(1), earnings: r?.earnings, deliveries: r?.deliveries, heat: r?.heat?.toFixed(2), hp: r?.scooterHp, chasers: g?.ctx.chasers.length, vehicles: g?.ctx.vehicles.length };
}).catch((e) => String(e))));
console.log(errs.length ? [...new Set(errs)].slice(0, 12).join('\n') : 'console clean');
await browser.close();
