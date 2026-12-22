// Captures the README's looping GIFs from the running game. Needs `npm run dev`, Chrome and ffmpeg.
//   node tools/gifs.mjs --fresh               capture every clip again into docs/media/
//   node tools/gifs.mjs                       carry on: only the clips that are missing
//   node tools/gifs.mjs --only menu,proof     capture just these again
// Options: --out folder  --base http://localhost:5173  --minutes 4.6 (no clip starts or runs after this)  --keep-frames  --sizes
// The page's clock is stepped by hand, so clips are smooth and at true speed on a busy machine. A test rider steers.
// A clip that fails is reported and never stops the others. The proof sheet is filmed only for a line the AI really wrote.
import { chromium } from 'playwright-core';
import { execFile } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { takeover } from './film.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; }, has = (k) => process.argv.includes(`--${k}`);
const OUT = resolve(arg('out', 'docs/media')), BASE = arg('base', 'http://localhost:5173'), only = arg('only', '').split(',').filter(Boolean);
const FPS = 15, STEP = 60 / FPS, SEAM = 5, STOP = Date.now() + Number(arg('minutes', '4.6')) * 60000, run = promisify(execFile);
mkdirSync(OUT, { recursive: true });

class Skip extends Error {}
/** One browser page with the game's clock in our hands. */
class Take {
  frames = 0; first = 0;
  constructor(page, dir) { this.page = page; this.dir = dir; }
  static async open(browser, dir, s) {
    const ctx = await browser.newContext(s.phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage(), t = new Take(page, dir); t.ctx = ctx;
    try {
      const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      await page.routeWebSocket(/./, () => {}); // no hot reload in the middle of a take
      await page.addInitScript(takeover, { seed: s.seed, sound: false, seconds: 1, tape: null, opening: !!s.title });
      await page.goto(`${BASE}/?${s.title ? '' : `mode=${s.mode ?? 'shift'}&`}auto=1${s.ai ? '&ai=1' : ''}${s.sky ?? ''}`);
      await page.waitForFunction(() => window.__game && window.__stage, null, { timeout: 25000 }).catch(() => { throw new Error(`the game did not start in 25 s${errs.length ? `: ${errs[0].slice(0, 200)}` : ''}`); });
      await page.evaluate((o) => window.__film.flip(o), { title: !!s.title, skill: 1, stop: s.stop, place: s.place, hands: s.hands, ai: !!s.ai });
      t.cdp = await ctx.newCDPSession(page); return t;
    } catch (e) { await ctx.close().catch(() => {}); throw e; }
  }
  /** Moves the game on without drawing it. */
  ride(seconds) { return this.page.evaluate((n) => window.__film.run(n), Math.round(seconds * 60)); }
  sees(q) { return this.page.evaluate((s) => window.__film.sees(s), q); }
  /** Rides on until something is true in the page. */
  async until(what, max, fn, step = 0.25) { for (let t = 0; t < max; t += step) { if (await this.page.evaluate(fn)) return; await this.ride(step); } throw new Error(`${what} did not happen in ${max} s`); }
  /** Films. `cues` maps a moment in seconds to something to do then. */
  async film(seconds, cues = {}) {
    this.began ??= Date.now(); const log = [], todo = Object.entries(cues).map(([t, f]) => [Math.round(t * FPS), f]);
    for (let i = 0; i < Math.round(seconds * FPS); i++) {
      for (const [n, f] of todo) if (n === i) await f();
      log.push(...await this.page.evaluate((n) => window.__film.run(n, true), STEP));
      const { data } = await this.cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
      writeFileSync(join(this.dir, `${String(this.frames++).padStart(4, '0')}.png`), Buffer.from(data, 'base64'));
    }
    return log;
  }
}
const spoilt = (log) => { const e = log.find((x) => ['offer', 'end', 'summary'].includes(x.k)); if (e) throw new Error(`the ride was interrupted (${e.k})`); };
const seam = SEAM / FPS; // extra footage that the loop's wipe uses up

// `cap` is the largest file allowed, in MB; together they stay under 25. `wipe` hides the cut of a clip that does not end where it began.
const crowd = () => { const { ctx } = window.__game, p = ctx.player; return ctx.run.phase === 'playing' && ctx.run.time > 5 && p.speed > 11 && ctx.chasers.filter((a) => !a.dead && a.state === 'chase' && Math.hypot(a.x - p.x, a.z - p.z) < 16).length > 1; };
const CLIPS = {
  menu: { cap: 3, wipe: true, async shoot(open, n) {
    const t = await open({ title: true, seed: 5 + n }), press = (k) => () => t.page.keyboard.press(k);
    await t.until('the start menu', 8, () => window.__film.sees('.ps, .title') && !document.querySelector('.is-load, .loading, .loader'), 1 / 15);
    await t.film(5.6 + seam, { 2.1: press('ArrowDown'), 2.9: press('ArrowDown'), 3.7: press('ArrowDown'), 4.5: press('ArrowUp') });
  } },
  chase: { cap: 4.6, wipe: true, async shoot(open, n) {
    const t = await open({ mode: 'rush', seed: [11, 12, 17][n] });
    await t.until('a cop and dogs close behind', 75, () => { const { ctx } = window.__game, p = ctx.player, near = ctx.chasers.filter((a) => !a.dead && a.state === 'chase' && Math.hypot(a.x - p.x, a.z - p.z) < 17); return ctx.run.phase === 'playing' && p.speed > 11 && near.some((a) => a.kind === 'cop') && near.filter((a) => a.kind === 'dogs').length > 1; });
    spoilt(await t.film(3.8 + seam));
  } },
  impact: { cap: 4, wipe: true, async shoot(open, n) {
    // Nobody knows when a crash will come, so film from the moment it gets crowded and keep the part around the first big hit.
    const t = await open({ mode: 'rush', seed: [12, 14, 19][n] });
    await t.until('a crowd', 60, crowd);
    for (let i = 0; i < 60; i++) {
      const log = await t.film(0.4), off = () => log.some((e) => ['offer', 'end'].includes(e.k));
      if (!off() && t.frames - t.first > 1.4 * FPS && log.some((e) => e.k === 'impact' || e.k === 'hurt' || (e.k === 'wreck' && e.d < 12))) { log.push(...await t.film(1.6)); if (!off()) { t.first = Math.max(t.first, t.frames - Math.round(3.4 * FPS)); return; } }
      if (off()) { await t.ride(3); t.first = t.frames; }
    }
    throw new Error('nobody crashed');
  } },
  jump: { cap: 3.4, wipe: true, async shoot(open) {
    const t = await open({ seed: 3, place: { c: 1.6, r: 38, h: Math.PI / 2, speed: 17 }, hands: 'straight' });
    const y = () => t.page.evaluate(() => window.__game.ctx.player.y); let top = 0;
    await t.film(3.4 + seam, Object.fromEntries(Array.from({ length: 24 }, (_, i) => [i / 7, async () => { top = Math.max(top, await y()); }])));
    if (!(top > 0.8)) throw new Error(`the scooter never left the ground (${top})`);
  } },
  monsoon: { cap: 4.6, wipe: true, async shoot(open, n) {
    const t = await open({ mode: 'rush', seed: [21, 22, 23][n], sky: '&night=1&wet=1' });
    await t.until('a chaser at night', 60, crowd);
    spoilt(await t.film(3.2 + seam));
  } },
  proof: { cap: 1.4, async shoot(open, n) {
    const t = await open({ ai: true, seed: 31 + n, stop: 40 });
    await t.until('the end of the run', 170, () => window.__game.ctx.run.phase === 'summary', 5);
    await t.until('the last page', 14, () => window.__film.sees('.pf-strip, .en-cta') && !window.__film.sees('.gotcha')).catch(() => {}); await t.ride(5);
    const strip = '.pf-strip||.pf-mark', wrote = await t.page.evaluate(() => window.__film.tape.filter((r) => r.body.includes('"ok":true')).length);
    if (!wrote || !(await t.sees(strip))) throw new Skip(`no live AI line on the page (${wrote} live replies in the ride). Nothing is faked, so there is no clip`);
    const ms = await t.page.evaluate(() => window.__game.writer.ledger.tally()?.avgMs ?? 0); if (ms > 7000) throw new Error(`the times on the page cannot be right (${Math.round(ms)} ms a call)`);
    await t.film(5.4, { 0.6: () => t.page.evaluate((q) => { const e = q.split('||').map((x) => [...document.querySelectorAll(x)].find((b) => b.checkVisibility())).find(Boolean); e.click(); }, strip), 2.6: async () => { if (!(await t.sees('.pf-card'))) throw new Error('the proof sheet did not open'); }, 4.8: () => t.page.keyboard.press('KeyI') });
  } },
  ending: { cap: 0.9, wipe: true, async shoot(open, n) {
    const t = await open({ seed: 41 + n, stop: 30 });
    await t.until('the end of the run', 170, () => window.__game.ctx.run.phase === 'summary', 0.1);
    await t.film(5.4 + seam);
  } },
  phone: { cap: 3, wipe: true, phone: true, async shoot(open, n) {
    const t = await open({ phone: true, mode: 'rush', seed: [51, 52, 53][n] });
    await t.until('company', 60, () => { const { ctx } = window.__game, p = ctx.player; return ctx.run.phase === 'playing' && ctx.run.time > 5 && p.speed > 10 && ctx.chasers.some((a) => !a.dead && a.state === 'chase' && Math.hypot(a.x - p.x, a.z - p.z) < 14); });
    spoilt(await t.film(3.1 + seam));
  } },
};

/** Flat inks want no dither: it only adds speckle and weight. Colours go first, then width, until the file fits. */
async function encode(dir, clip, first, count, file) {
  const sizes = clip.phone ? [360, 360, 360, 360, 360, 320] : [760, 720, 680, 640, 640, 640], inks = [128, 96, 64, 64, 48, 36], weigh = [1, 0.81, 0.63, 0.57, 0.52, 0.45], end = (count - SEAM) / FPS;
  // The tail is wiped away by the opening, and the clip starts where that wipe finished, so the last frame runs into the first.
  const loop = clip.wipe ? `split[a][b];[a]trim=start_frame=${SEAM},setpts=PTS-STARTPTS,fps=${FPS}[m];[b]trim=end_frame=${SEAM},setpts=PTS-STARTPTS,fps=${FPS}[h];[m][h]xfade=transition=wipeleft:duration=${seam}:offset=${end - seam}` : 'null';
  const master = join(dir, 'loop.mkv'); let mb = 0;
  await run('ffmpeg', ['-y', '-v', 'error', '-framerate', String(FPS), '-start_number', String(first), '-i', join(dir, '%04d.png'), '-filter_complex', `[0]scale=${sizes[0]}:-2:flags=area,format=bgr0,${loop}`, '-c:v', 'ffv1', master]);
  for (let i = 0; i < sizes.length; i++) {
    await run('ffmpeg', ['-y', '-v', 'error', '-i', master, '-filter_complex', `[0]scale=${sizes[i]}:-2:flags=area,format=rgb24,split[p][q];[p]palettegen=max_colors=${inks[i]}:stats_mode=full[k];[q][k]paletteuse=dither=none:diff_mode=rectangle`, '-loop', '0', file]);
    mb = statSync(file).size / 1e6; if (has('sizes')) console.log(`  ${sizes[i]} px, ${inks[i]} colours: ${mb.toFixed(2)} MB`); if (mb <= clip.cap) return `${sizes[i]} px, ${inks[i]} colours, ${mb.toFixed(2)} MB`;
    while (i < sizes.length - 2 && mb * weigh[i + 1] / weigh[i] > clip.cap * 1.05) { mb *= weigh[i + 1] / weigh[i]; i++; } // skip what will not fit
  }
  if (mb < 4.9) return `${sizes.at(-1)} px, ${inks.at(-1)} colours, ${mb.toFixed(2)} MB, over its share of ${clip.cap} MB`;
  throw new Error(`still ${mb.toFixed(1)} MB at the smallest setting, over its ${clip.cap} MB`);
}

const t0 = Date.now(), report = []; let browser = null;
const launch = () => chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--force-color-profile=srgb'] });
for (const bad of only.filter((k) => !CLIPS[k])) console.log(`no clip is called ${bad}; there are ${Object.keys(CLIPS).join(', ')}`);
/** A fresh browser has to compile every shader, which can take a minute on a busy machine. Do that once, before any clip is on the clock. */
async function ready() {
  if (browser?.isConnected()) return;
  browser = await launch(); const t1 = Date.now(), page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  await page.goto(`${BASE}/?auto=1`); await page.waitForFunction(() => window.__game, null, { timeout: 90000, polling: 250 }); await page.close();
  console.log(`warmed up in ${((Date.now() - t1) / 1000).toFixed(0)} s`);
}
try { await ready(); } catch (e) { console.log(`the game did not load from ${BASE}: ${e.message.split('\n')[0]}`); await browser?.close().catch(() => {}); process.exit(1); }
const jobs = [], secs = (ms) => `${Math.round(ms / 1000)}`;
for (const [id, clip] of Object.entries(CLIPS)) {
  const file = join(OUT, `${id}.gif`), old = existsSync(file) ? '. The older GIF is still there: look at it before using it' : '';
  if (only.length ? !only.includes(id) : !has('fresh') && old) { if (!only.length) report.push(`${id}: kept, ${(statSync(file).size / 1e6).toFixed(2)} MB`); continue; }
  let failed = 'FAILED, out of time';
  for (let n = 0; n < 3 && Date.now() < STOP - 15000; n++) {
    const dir = mkdtempSync(join(tmpdir(), 'ofd-gif-')), t1 = Date.now(), takes = [], tidy = () => { if (has('keep-frames')) console.log(`  ${id}: frames in ${dir}`); else rmSync(dir, { recursive: true, force: true }); }; let late = false;
    const guard = setTimeout(() => { late = true; void browser?.close().catch(() => {}); }, Math.min(80000, STOP - Date.now()));
    try {
      await ready();
      await clip.shoot(async (s) => { const t = await Take.open(browser, dir, s); takes.push(t); return t; }, n);
      const take = takes.at(-1), count = take.frames - take.first, took = `ride ${secs(take.began - t1)} s, film ${secs(Date.now() - take.began)} s`; failed = '';
      // The next clip is ridden while this one is encoded.
      jobs.push(encode(dir, clip, take.first, count, join(dir, 'out.gif')).then((made) => { copyFileSync(join(dir, 'out.gif'), file); report.push(`${id}: ${made}, ${((count - (clip.wipe ? SEAM : 0)) / FPS).toFixed(1)} s long (${took})`); }, (e) => report.push(`${id}: FAILED, ${e.message.split('\n')[0].slice(0, 160)}${old}`)).then(() => { tidy(); console.log(report.at(-1)); }));
    } catch (e) {
      failed = `${e instanceof Skip ? 'SKIPPED' : 'FAILED'}, ${late ? 'it took too long' : e.message.split('\n')[0]}`; console.log(`  ${id}, try ${n + 1}: ${failed}`); tidy();
    } finally { clearTimeout(guard); for (const t of takes) await t.ctx.close().catch(() => {}); }
    if (!failed || (failed.startsWith('SKIPPED') && n)) break;
  }
  if (failed) { report.push(`${id}: ${failed}${old}`); console.log(report.at(-1)); }
}
await browser?.close().catch(() => {}); await Promise.all(jobs);
const all = Object.keys(CLIPS).map((k) => join(OUT, `${k}.gif`)).filter((f) => existsSync(f)), total = all.reduce((n, f) => n + statSync(f).size, 0) / 1e6;
console.log(`\n${report.join('\n')}\n${all.length} of ${Object.keys(CLIPS).length} GIFs, ${total.toFixed(1)} MB${total > 25 ? ', OVER 25 MB' : ''}, in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exitCode = report.some((r) => /FAILED|SKIPPED/.test(r)) ? 1 : 0;
