// Where the time before the title goes, on a cold shader cache: every GL call that made the page wait, by program, and the milestones around it.
// node tools/boot.mjs [--port 5198] [--path sub] [--gpu low|high] [--runs 1] [--size 1600x900]
import { chromium } from 'playwright-core';
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; }, low = arg('gpu', 'low') === 'low';
const [width, height] = arg('size', '1600x900').split('x').map(Number);
for (let run = 0; run < +arg('runs', 1); run++) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-gpu-shader-disk-cache', ...(low ? ['--force_low_power_gpu'] : [])] });
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.route('**/api/ai', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"fallback":true}' }));
  await page.addInitScript(() => {
    const G = WebGL2RenderingContext.prototype, B = (window.__B = { calls: [], links: 0 }), names = new WeakMap(), src = new WeakMap(); let cur = null, fresh = new WeakSet();
    const t = (n, tag) => { const f = G[n]; G[n] = function (...a) { const s = performance.now(), r = f.apply(this, a), d = performance.now() - s; if (d > 8) B.calls.push([s | 0, d | 0, n, tag?.(a) ?? '']); return r; }; };
    const ss = G.shaderSource; G.shaderSource = function (s, c) { src.set(s, `${(c.match(/#define SHADER_NAME (\w+)/) ?? [])[1] ?? 'raw'}${/USE_SKINNING/.test(c) ? '+skin' : ''}${/define USE_INSTANCING\b/.test(c) ? '+inst' : ''}:${c.length}`); return ss.call(this, s, c); };
    const as = G.attachShader; G.attachShader = function (p, s) { names.set(p, `${names.get(p) ?? ''} ${src.get(s)}`); return as.call(this, p, s); };
    const lp = G.linkProgram; G.linkProgram = function (p) { B.links++; (B.at ??= []).push([performance.now() | 0, names.get(p)]); return lp.call(this, p); };
    const up = G.useProgram; G.useProgram = function (p) { cur = p; return up.call(this, p); };
    t('getProgramParameter', (a) => names.get(a[0])); t('getProgramInfoLog', (a) => names.get(a[0])); t('getActiveUniform', (a) => names.get(a[0])); t('getUniformLocation', (a) => names.get(a[0]));
    for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) t(n, () => names.get(cur));
    for (const n of ['readPixels', 'texImage2D', 'texSubImage2D', 'texStorage2D', 'bufferData', 'finish', 'clientWaitSync', 'checkFramebufferStatus']) t(n);
  });
  const t0 = Date.now(); await page.goto(`http://127.0.0.1:${arg('port', '5198')}/${arg('path', '.')}/`);
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__game && window.__stage, null, { timeout: 40000 }).catch(() => console.log('no title yet'));
  console.log(`run ${run}: title after ${Date.now() - t0} ms`);
  const r = await page.evaluate(() => ({ b: window.__B, paint: performance.getEntriesByType('paint').map((p) => `${p.name} ${p.startTime | 0}`), net: performance.getEntriesByType('resource').map((e) => `${e.name.split('/').pop().slice(0, 40)} ${e.startTime | 0}-${e.responseEnd | 0} ${(e.encodedBodySize / 1024) | 0} kB`) }));
  if (!run) { console.log(r.paint.join('  '), `\nlinked ${r.b.links} programs, at ${[...new Set(r.b.at.map((a) => Math.round(a[0] / 100) / 10))].join(' ')} s\n${r.net.join('\n')}`); }
  console.log(r.b.calls.map((c) => c.join('  ')).join('\n')); await browser.close();
}
