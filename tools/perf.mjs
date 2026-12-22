// Honest frame costs. Replays the same seeded shift on a fake clock, so two builds can be compared frame by frame.
// NODE_ENV=development npx vite build --mode development --outDir <dir> && npx vite preview --port 5198 --outDir <dir>
// node tools/perf.mjs [--port 5198] [--path sub] [--gpu low|high] [--night 0|1] [--size 1920x1080] [--frames 2400] [--every 60] [--seed 7] [--shots 600,1500 --out C:/path/prefix] [--top 1] [--tier high]
import { chromium } from 'playwright-core';
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const [w, h] = arg('size', '1920x1080').split('x').map(Number), night = arg('night', '0'), low = arg('gpu', 'low') === 'low';
const frames = +arg('frames', 2400), every = +arg('every', 60), shots = arg('shots', '').split(',').filter(Boolean).map(Number), out = arg('out', 'perf');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit', ...(low ? ['--force_low_power_gpu'] : [])] });
const page = await browser.newPage({ viewport: { width: w, height: h } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.route('**/api/ai', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"fallback":true}' }));
await page.addInitScript(([seed, low]) => {
  let s = seed; window.__reseed = () => { s = seed; }; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const real = performance.now.bind(performance); let now = 0, q = [];
  performance.now = () => now; window.requestAnimationFrame = (f) => q.push(f); window.cancelAnimationFrame = () => {};
  window.__real = real; window.__step = () => { now += 1000 / 60; const l = q; q = []; for (const f of l) f(now); };
  if (low) { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, a) { return g.call(this, t, a && { ...a, powerPreference: 'low-power' }); }; }
}, [+arg('seed', 7), low]);
await page.goto(`http://127.0.0.1:${arg('port', '5198')}/${arg('path', '.')}/?mode=shift&auto=1&night=${night}`);
await page.waitForFunction(() => window.__game && window.__stage, null, { timeout: 30000, polling: 50 });
const r = await page.evaluate(({ tier }) => {
  const st = window.__stage, gl = st.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info');
  if (tier) st.setTier(tier);
  window.__reseed(); window.__game.start('shift'); window.__game.autopilot = true; // three draws random ids while loading, so start again from a known seed
  window.__tq = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  return { gpu: gl.getParameter(e.UNMASKED_RENDERER_WEBGL), timer: !!window.__tq };
}, { tier: arg('tier', '') });
console.log(r.gpu, 'timer', r.timer);
const rows = [];
for (let f = 0; f < frames; f += every) {
  rows.push(await page.evaluate(async ({ every, probe }) => {
    const g = window.__game, st = window.__stage, i = st.renderer.info.render; let cpu = 0, worst = 0;
    for (let k = 0; k < every; k++) {
      const run = g.ctx.run; if (run.phase === 'playing') { run.heat = Math.max(run.heat, 4.99); run.scooterHp = run.maxHp; run.bust = 0; run.failures = 0; }
      const t = window.__real(); window.__step(); const d = window.__real() - t; cpu += d; worst = Math.max(worst, d);
    }
    const all = { tris: i.triangles, calls: i.calls };
    const sm = st.renderer.shadowMap; sm.autoUpdate = false; st.renderer.info.reset(); st.composer.render(0); const main = i.triangles, mc = i.calls; sm.autoUpdate = true;
    let gpu = -1;
    if (probe) {
      const gl = st.renderer.getContext(), x = window.__tq, wait = (m) => new Promise((ok) => setTimeout(ok, m)), all = [];
      for (let k = 0; k < 9; k++) { const q = gl.createQuery(); gl.beginQuery(x.TIME_ELAPSED_EXT, q); st.composer.render(0); gl.endQuery(x.TIME_ELAPSED_EXT); all.push(q); gl.flush(); }
      gl.finish(); for (let n = 0; n < 100 && !gl.getQueryParameter(all[8], gl.QUERY_RESULT_AVAILABLE); n++) await wait(5);
      const ms = all.map((q) => gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6).filter((v) => v > 0.05).sort((a, b) => a - b); gpu = ms[ms.length >> 1] ?? -1; // some drivers answer 0 for a query they never ran
    }
    return { ...all, main, mc, cpu: cpu / every, worst, gpu, phase: g.ctx.run.phase, chasers: g.ctx.chasers.length, x: g.ctx.player.x | 0, z: g.ctx.player.z | 0 };
  }, { every, probe: arg('nogpu') === undefined }));
  if (shots.includes(f + every)) await page.screenshot({ path: `${out}-${f + every}.png` });
}
const col = (k) => rows.map((r) => r[k]).filter((v) => v >= 0).sort((a, b) => a - b), p = (k, q) => { const c = col(k); return +c[Math.min(c.length - 1, Math.floor(c.length * q))].toFixed(2); };
for (const k of ['tris', 'main', 'calls', 'mc', 'cpu', 'gpu', 'worst', 'chasers']) console.log(k.padEnd(8), 'median', p(k, 0.5), 'p95', p(k, 0.95), 'max', p(k, 1));
const top = rows.reduce((a, b) => (b.tris > a.tris ? b : a)); console.log('heaviest', JSON.stringify(top), 'end', rows.at(-1).phase);
if (arg('top')) console.log(await page.evaluate(() => {
  const st = window.__stage, seen = new Map(), add = (o, k) => { const g = o.geometry, n = Math.min(g.drawRange.count, (g.index ?? g.attributes.position).count) / 3 * (o.isInstancedMesh ? o.count : 1); const id = `${o.type}/${o.parent?.parent?.type === 'Scene' ? '' : 'rig'}/${o.castShadow ? 'cast' : ''}/${Math.round((g.index ?? g.attributes.position).count / 3)}x${o.isInstancedMesh ? 'n' : 1}`; const r = seen.get(id) ?? { main: 0, shadow: 0, n: 0 }; r[k] += n; r.n++; seen.set(id, r); };
  st.scene.traverse((o) => { if (o.isMesh) { const b = o.onBeforeShadow; o.onBeforeRender = () => add(o, 'main'); o.onBeforeShadow = (...a) => { b.apply(o, a); add(o, 'shadow'); }; } });
  st.composer.render(0);
  return [...seen].sort((a, b) => b[1].main + b[1].shadow - a[1].main - a[1].shadow).slice(0, 45).map(([k, r]) => `${k} main ${r.main | 0} shadow ${r.shadow | 0} draws ${r.n}`).join('\n');
}));
await browser.close();
