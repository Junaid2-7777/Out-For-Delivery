// Ten restarts, then what is left behind: heap after a collection, textures, geometries, programs, DOM nodes.
// node tools/leak.mjs [--port 5198] [--path sub] [--runs 10]
import { chromium } from 'playwright-core';
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.route('**/api/ai', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"fallback":true}' }));
await page.goto(`http://127.0.0.1:${arg('port', '5198')}/${arg('path', '.')}/?mode=shift&auto=1`);
await page.waitForFunction(() => window.__game && window.__stage, null, { timeout: 40000 });
const cdp = await page.context().newCDPSession(page);
const look = async (n) => { await cdp.send('HeapProfiler.collectGarbage'); const { usedSize } = await cdp.send('Runtime.getHeapUsage'); console.log(`after ${n} restarts  heap ${(usedSize / 1e6).toFixed(1)} MB  ${await page.evaluate(() => { const i = window.__stage.renderer.info; return `textures ${i.memory.textures}  geometries ${i.memory.geometries}  programs ${i.programs.length}  DOM ${document.querySelectorAll('*').length}`; })}`); };
await page.waitForTimeout(2500); await look(0);
for (let i = 1; i <= +arg('runs', 10); i++) { await page.keyboard.press('KeyR'); await page.waitForTimeout(2200); if (i % 5 === 0 || i === 1) await look(i); }
await browser.close();
