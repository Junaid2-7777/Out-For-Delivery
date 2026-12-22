// Films the real game as a 60 to 90 second trailer with sound. The README's GIFs come from tools/gifs.mjs, which borrows takeover() from here.
//   node tools/film.mjs                        build, scout, shoot, cut, into media-out/ and docs/media/
//   node tools/film.mjs --only hook,summary    re-shoot some shots of the last plan and cut again
//   node tools/film.mjs --live https://...     print the live address on the end card
//   node tools/film.mjs --draft --only near    a quick look at 640x360, kept apart in media-out/draft/, docs/media/ untouched
// Options: --fps 30|60  --ai (ask the AI again)  --fresh  --keep (film the last build)  --stills  --cut  --plan  --check  --base http://localhost:5173
// The page's clock is stepped one frame at a time, so footage is smooth and at true speed however slow the machine is.
// It films a private build of the current source, so edits made while it runs cannot spoil a take. Sound is rendered in step.
// AI replies are real. They are recorded with the time they took, and each take waits exactly that long for them.
import { chromium } from 'playwright-core';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; }, has = (k) => process.argv.includes(`--${k}`);
const DRAFT = has('draft'), OUT = resolve(arg('out', DRAFT ? 'media-out/draft' : 'media-out')), MEDIA = resolve('docs/media'), BASE = arg('base', 'http://localhost:5173'), FPS = Number(arg('fps', DRAFT ? '15' : '30')), LIVE = arg('live', '');
const [W, H] = [1920, 1080], SCALE = DRAFT ? 1 / 3 : 1, BUILD = join(OUT, 'build'), PLAN = join(OUT, 'plan.json');
const MAIN = resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url); // false when another tool only wants takeover()
if (MAIN) for (const d of [OUT, MEDIA, join(OUT, 'scenes')]) mkdirSync(d, { recursive: true });
const ff = (...a) => execFileSync('ffmpeg', ['-y', '-v', 'error', ...a], { stdio: ['ignore', 'pipe', 'inherit'] });

// ---------------------------------------------------------------- inside the page

/** Takes over the page's clock, frames, timers, sound and AI replies. Real time runs until flip(). */
export function takeover({ seed, sound, seconds, tape, opening }) {
  const real = { now: performance.now.bind(performance), date: Date.now, raf: requestAnimationFrame.bind(window), st: setTimeout.bind(window), ct: clearTimeout.bind(window), fetch: fetch.bind(window) };
  let on = false, v = 0, d0 = 0, ids = 1e6, rng = seed >>> 0, frames = [], timers = new Map();
  let fixed = 0; // while a run is being dealt, so the deal cannot depend on who else rolled first
  Math.random = () => { if (fixed) return fixed; let t = (rng = (rng + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  performance.now = () => (on ? v : real.now()); Date.now = () => (on ? d0 + v : real.date());
  window.requestAnimationFrame = (f) => (frames.push(f), ++ids); // held until flip(), so every take starts on frame one
  window.setTimeout = (f, ms = 0, ...a) => { if (!on && !(opening && ms >= 300)) return real.st(f, ms, ...a); timers.set(++ids, { at: v + ms, held: on ? 0 : ms, f: () => f(...a) }); return ids; };
  if (opening) { const play = Element.prototype.animate; Element.prototype.animate = function (...a) { const m = play.apply(this, a); if (!on) m.pause(); return m; }; } // so an entrance waits for the camera
  window.clearTimeout = (i) => { if (!timers.delete(i)) real.ct(i); };

  // AI replies: recorded with their true latency, then played back after exactly as long.
  const F = (window.__film = { log: [], tape: tape ?? [], runs: 0 }), used = new Set(), waiting = new Set();
  window.fetch = async (url, init) => {
    if (!String(url).includes('/api/ai') || init?.method !== 'POST') return real.fetch(url, init);
    const kind = JSON.parse(init.body).kind, t0 = performance.now(), r0 = real.now(), signal = init.signal;
    let rec = tape && tape.find((e, i) => !used.has(i) && e.kind === kind && used.add(i));
    if (tape && !rec) return new Response('{"fallback":true}');
    if (!rec) {
      const hold = { t0, r0 }; waiting.add(hold);
      const body = await real.fetch(url, { ...init, signal: undefined }).then((r) => r.text()).catch(() => '{"fallback":true}');
      waiting.delete(hold); rec = { kind, ms: real.now() - r0, body }; F.tape.push(rec);
    }
    await new Promise((ok, no) => { const stop = () => no(new DOMException('aborted', 'AbortError')); if (signal?.aborted) return stop(); signal?.addEventListener('abort', stop); setTimeout(ok, Math.max(0, rec.ms - (performance.now() - t0))); });
    return new Response(rec.body, { headers: { 'Content-Type': 'application/json' } });
  };

  let ac = null, go = null, started = false, done = null, at = 0;
  window.AudioContext = function () {
    if (!sound) throw new Error('silent take');
    ac = new OfflineAudioContext(2, Math.ceil(48000 * seconds), 48000); go = ac.resume.bind(ac); F.susp = ac.suspend.bind(ac);
    ac.resume = ac.suspend = ac.close = async () => {}; Object.defineProperty(ac, 'state', { value: 'running' }); return ac;
  };
  const listen = async () => {
    if (!ac || (at += 1 / 60) >= seconds - 0.05) return;
    const p = F.susp(Math.ceil((at * 48000) / 128) * 128 / 48000);
    if (started) void go(); else { started = true; done = ac.startRendering(); }
    await p;
  };
  const ages = new WeakMap();
  const animate = (ms) => { for (const a of document.getAnimations()) {
    if (a.playState === 'finished') continue;
    let t = ages.get(a); if (t === undefined) { t = Number(a.currentTime) || 0; a.pause(); } else t += ms;
    ages.set(a, t); const end = a.effect?.getComputedTiming().endTime ?? 0;
    if (t >= end) a.finish(); else a.currentTime = t;
  } };

  /** The first thing on screen that fits: a selector, or 'text:Garage' for a button that says so. Menus change, words change less. */
  const find = (q) => { for (const one of q.split('||')) { const all = one.startsWith('text:') ? [...document.querySelectorAll('button')].filter((b) => b.textContent.toLowerCase().includes(one.slice(5).toLowerCase())) : [...document.querySelectorAll(one)]; const e = all.find((x) => x.checkVisibility() && x.getBoundingClientRect().width > 0); if (e) return e; } return null; };
  F.sees = (q) => !!find(q);
  const key = (code) => { for (const k of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(k, { code, bubbles: true })); };
  let g, stage, draw, owed = 0, pilot = null, later = [];
  const say = (k, x = {}) => F.log.push({ t: v / 1000 - F.t0, k, run: F.runs, ...x });
  const ride = () => { F.runs++; rng = (seed * 7919 + F.runs) >>> 0; fixed = Math.random(); key('KeyR'); key('KeyR'); fixed = 0; /* twice: the first clears what the last run left in the streets */ if (F.place && F.runs === 1) { const q = F.place; g.ctx.player.place((q.c + 0.5) * 10 - 150, (q.r + 0.5) * 10 - 150, q.h, q.speed ?? 15); window.__cam.snap(g.ctx); } pilot = new F.Pilot(g, seed * 31 + F.runs, F.skill ?? 1); say('start'); };

  F.flip = async ({ title, skill, again, stop, acts, place, hands, ai }) => {
    F.Pilot = (await import('/tools/pilot.ts')).HumanPilot; F.skill = skill; F.stop = stop;
    g = window.__game; stage = window.__stage; draw = stage.render.bind(stage); stage.setTier('high'); F.acts = [...(acts ?? [])]; F.hands = hands; F.place = place;
    stage.render = (a, b, dt, c) => { owed += dt; if (F.shoot) { draw(a, b, owed, c); owed = 0; } };
    v = ai ? real.now() : 1e6; d0 = real.date() - v; on = true; // a round start, or rounding makes every take ride differently. With live AI the clock carries straight on, or a call under way would seem to take minutes
    F.t0 = v / 1000; for (const t of timers.values()) if (t.held) t.at = v + t.held; // held through loading, so the opening starts on camera
    if (title) return;
    g.autopilot = false;
    const { bus } = g.ctx, near = (e) => Math.hypot(e.x - g.ctx.player.x, e.z - g.ctx.player.z);
    bus.on('nearMiss', (e) => say('near', { n: e.count })); bus.on('driftBoost', (e) => say('boost', { n: e.tier })); bus.on('orderPickup', () => say('pickup'));
    bus.on('orderDone', (e) => say('done', { ok: e.result.delivered, stars: e.result.stars })); bus.on('upgradePicked', (e) => say('picked', { id: e.id })); bus.on('propBreak', () => say('prop'));
    bus.on('chaserWreck', (e) => say('wreck', { d: near(e), by: e.by, kind: e.chaser.kind })); bus.on('playerHurt', () => say('hurt')); bus.on('impact', (e) => { if (e.heavy) say('impact'); }); bus.on('bite', () => say('bite')); bus.on('bank', () => say('bank'));
    bus.on('chaserSpawn', (e) => { if (e.announced) say('grudge', { line: e.announced, kind: e.chaser.kind }); }); bus.on('chaserWake', (e) => say('wake', { kind: e.chaser.kind, line: e.chaser.line ?? null }));
    bus.on('runEnd', (e) => say('end', { cause: e.cause, drops: e.deliveries }));
    const offer = g.onOffer, sum = g.onSummary;
    g.onOffer = (c) => { say('offer', { c }); offer(c); later.push({ at: v + 1700, f: () => key(`Digit${1 + (seed % c.length)}`) }); };
    g.onSummary = (s) => { sum(s); say('summary', { text: document.querySelector('[data-k=headline]')?.textContent }); if (again) later.push({ at: v + 9000, f: ride }); };
    ride();
  };
  /** n ticks of 1/60 s. Only the last one is drawn, and only when shooting. */
  F.run = async (n, shoot = false, until = null) => {
    const from = F.log.length;
    for (let i = 0; i < n; i++) {
      for (const h of waiting) while (waiting.has(h) && v + 17 - h.t0 > real.now() - h.r0) await new Promise((r) => real.st(r, 4));
      await listen(); v += 1000 / 60; F.shoot = shoot && i === n - 1;
      for (const [id, t] of [...timers].sort((a, b) => a[1].at - b[1].at)) if (t.at <= v && timers.delete(id)) t.f();
      for (const l of later.filter((x) => x.at <= v)) { later.splice(later.indexOf(l), 1); l.f(); }
      if (pilot && g.ctx.run.phase === 'playing') { const c = pilot.step(1 / 60); Object.assign(window.__input.virtual, F.stop && F.runs === 1 && g.ctx.run.time > F.stop ? { steer: 0, drift: false, brake: true, horn: false, use: false } : c); } else Object.assign(window.__input.virtual, { steer: 0, drift: false, brake: false, horn: false, use: false });
      if (F.hands === 'straight' && g.ctx.run.phase === 'playing') Object.assign(window.__input.virtual, { steer: 0, drift: false, brake: false, horn: false, use: false });
      { const a = F.acts[0]; if (a && v / 1000 - F.t0 >= a.at) { const e = a.on ? find(a.on) : null; if (!a.on || e) { F.acts.shift(); if (a.key) key(a.key); else e.click(); say('act', { did: a.key ?? a.on }); } } }
      const q = frames; frames = []; for (const f of q) f(v);
      for (let k = 0; k < 6; k++) await null;
      { const e = document.querySelector('.film'); if (e) e.style.visibility = g.ctx.run.phase === 'picking' ? 'hidden' : ''; }
      animate(1000 / 60);
      if (!shoot && i % 15 === 0 && g?.ctx.run.phase === 'playing') { let c = 0; for (const a of g.ctx.chasers) if (!a.dead && a.state === 'chase' && Math.hypot(a.x - g.ctx.player.x, a.z - g.ctx.player.z) < 16) c++; if (c) say('hot', { n: c }); }
      if (until?.sees && find(until.sees)) return true;
      if (until?.k && F.log.slice(from).some((e) => e.k === until.k && e.run >= (until.run ?? 0))) break;
    }
    if (until?.sees) return false;
    if (shoot) await new Promise((r) => real.raf(r));
    return F.log.slice(from);
  };
  F.sound = async (a, b) => {
    if (!ac) return ''; void go(); const buf = await done, n0 = Math.floor(a * 48000), n = Math.floor((b - a) * 48000), o = new Int16Array(n * 2);
    for (let c = 0; c < 2; c++) { const s = buf.getChannelData(c); for (let i = 0; i < n; i++) o[i * 2 + c] = Math.max(-1, Math.min(1, s[n0 + i] ?? 0)) * 32767; }
    const u = new Uint8Array(o.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s);
  };
  /** A printed slip, in the game's own type and colours. */
  F.caption = (t, big, side) => {
    document.querySelector('.film')?.remove(); if (!t) return;
    const e = document.createElement('div'); e.className = 'film';
    e.style.cssText = `position:fixed;z-index:50;left:${side ? 79 : 50}%;bottom:${side ? 170 : big ? 74 : 56}px;translate:-50% 0;font:700 ${big ? 66 : 50}px/1 'Passion One',sans-serif;color:#fff1d8;background:#2a2050;padding:.36em .6em .28em;box-shadow:9px 9px 0 #ff2e74;white-space:nowrap;letter-spacing:.01em`;
    e.innerHTML = t; document.body.append(e);
    e.animate([{ transform: 'translateY(90px) rotate(-5deg)', opacity: 0 }, { transform: 'rotate(-1.2deg)', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,1.6,.4,1)', fill: 'both' });
  };
}

// ---------------------------------------------------------------- stage hands

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const launch = () => chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force-color-profile=srgb'] });

async function open(browser, s, { sound = false, seconds = 1 } = {}) {
  const ctx = await browser.newContext({ viewport: s.phone ? { width: 390, height: 844 } : { width: W, height: H }, deviceScaleFactor: s.phone ? (DRAFT ? 0.5 : 2) : SCALE, ...(s.phone ? { hasTouch: true, isMobile: true } : {}) }), page = await ctx.newPage(), errs = [];
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  await page.route(`${BASE}/**`, (r) => {
    const p = decodeURIComponent(new URL(r.request().url()).pathname), f = join(BUILD, p === '/' ? 'index.html' : p);
    return existsSync(f) && statSync(f).isFile() ? r.fulfill({ body: readFileSync(f), contentType: TYPES[extname(f)] ?? 'application/octet-stream' }) : r.continue();
  });
  await page.addInitScript(takeover, { seed: s.seed, sound, seconds, tape: s.tape ?? null, opening: !!s.opening });
  await page.goto(`${BASE}/?${s.title ? '' : `mode=${s.mode ?? 'shift'}&`}auto=1${s.ai ? '&ai=1' : ''}${s.sky ?? ''}`);
  await page.waitForFunction(() => window.__game, null, { timeout: 40000, polling: 100 }); if (!s.opening) await page.waitForTimeout(700);
  await page.evaluate((o) => window.__film.flip(o), { title: !!s.title, skill: s.skill, again: !!s.again, stop: s.stop, acts: s.acts, place: s.place, hands: s.hands, ai: !!s.ai });
  return { page, errs, close: () => ctx.close() };
}

/** Ride a seed without drawing it and write down what happened when. */
async function scout(browser, s, max = s.ai ? 170 : s.mode === 'rush' ? 70 : 100) {
  const { page, close } = await open(browser, s, { sound: !!s.loud, seconds: 70 }); let log = [];
  for (let t = 0; t < max; t += 10) {
    log.push(...await page.evaluate(() => window.__film.run(600)));
    const end = log.find((e) => e.k === 'summary' && e.run === 1); if (end && (!s.again || log.some((e) => e.run === 2 && t > end.t + 45))) break;
  }
  const tape = s.ai ? await page.evaluate(() => window.__film.tape) : null; await close(); return { ...s, tape, log };
}

const POINTS = { near: 1.2, boost: 1, wreck: 6, prop: 0.7, hot: 0.35, bite: 0.8, hurt: 1.5, done: 3, bank: 2, picked: 1, offer: -30, end: -40, summary: -40, start: -4 };
const score = (log, a, b) => log.reduce((n, e) => n + (e.t >= a && e.t < b ? (e.k === 'wreck' && e.d > 18 ? 0 : POINTS[e.k] ?? 0) * (e.k === 'hot' ? Math.min(e.n, 5) : 1) : 0), 0);
/** The busiest stretch of a given length over every ride that has not been used yet. */
function best(rides, len, used, extra = () => 0, floor = 3, ceil = 999) {
  let top = null;
  for (const r of rides) for (let a = floor; a + len < Math.min(ceil, r.log.find((e) => e.k === 'end')?.t ?? 999, r.log.at(-1).t); a += 0.5) {
    if (used.some((u) => u.seed === r.seed && u.mode === r.mode && a < u.from + u.dur && a + len > u.from)) continue;
    const n = score(r.log, a, a + len) + extra(r.log, a, a + len); if (!top || n > top.n) top = { n, seed: r.seed, mode: r.mode, skill: r.skill, from: a, dur: len };
  }
  used.push(top); return top;
}

/** The last lines a film needs are the ending's. These two riders pull over after a while, so the city catches them. */
const TALES = [{ seed: 21, mode: 'shift', ai: true, again: true, stop: 62 }, { seed: 22, mode: 'shift', ai: true, skill: 0, stop: 88 }];
const tell = (r) => console.log(`${r.mode} ${r.seed}${r.ai ? ' ai' : ''}: ${JSON.stringify(r.log.reduce((n, e) => (n[e.k] = (n[e.k] ?? 0) + 1, n), {}))}`);
const ended = (r) => r.log.find((e) => e.k === 'summary' && e.run === 1)?.t;
const slim = (r) => ({ ...r, log: undefined });

function tales([a, b]) {
  const back = a.log.find((e) => e.run === 2 && (e.k === 'grudge' || (e.k === 'wake' && e.line)));
  if (!ended(a) || !ended(b)) console.log('WARNING: an AI ride never ended, so its scene is missing');
  return [
    ...(ended(a) ? [{ id: 'summary', ...slim(a), from: ended(a) - 1, dur: 9, cap: 'Live AI wrote this about that ride' }] : []),
    ...(back ? [{ id: 'grudge', ...slim(a), from: back.t - 1.2, dur: 5.5, cap: 'Next run, they remember.' }] : []),
    ...(ended(b) ? [{ id: 'second', ...slim(b), from: ended(b) - 0.5, dur: 6.5, cap: 'Another ride, another story' }] : []),
  ];
}

async function plan() {
  const rides = await crew([...[1, 2, 3, 4, 5].map((seed) => ({ seed, mode: 'shift' })), { seed: 11, mode: 'rush' }, { seed: 12, mode: 'rush' }, ...TALES], scout);
  rides.forEach(tell);
  const day = rides.filter((r) => !r.ai && r.mode === 'shift'), rush = rides.filter((r) => r.mode === 'rush'), used = [], off = day.find(ended) ?? day[0];
  const ends = (len) => (log, a, b) => (log.some((e) => e.k === 'picked' && e.t > b - 2.6 && e.t < b - 1.2) ? 40 : -60) + (log.some((e) => e.k === 'pickup' && e.t > a && e.t < a + len * 0.6) ? 6 : 0);
  // The story goes from day to night, so the early scenes come from the first minute or so.
  const DUSK = 68;
  // Give the first shot something in its first three seconds.
  const hook = best(day, 7, used, (l, a, b) => score(l, a, a + 3) + 0.5 * l.reduce((n, e) => n + (e.k === 'hot' && e.t > a && e.t < b ? e.n : 0), 0), 3, DUSK);
  const run = best(day, 23, used, ends(23), 3, DUSK + 25), wreck = best(day, 5.5, used, (l, a, b) => (l.some((e) => e.k === 'wreck' && (e.by === 'chaser' || e.by === 'traffic') && e.d < 12 && e.t > a + 1.2 && e.t < b - 2) ? 25 : 0), 3, DUSK + 12);
  const near = best(day, 6, used, (l, a, b) => 3 * l.filter((e) => e.k === 'near' && e.t > a && e.t < b).length, 3, DUSK), night = best(rush, 7.5, used, () => 0, 22);
  const list = [
    { id: 'hook', ...hook, cap: 'You ride for Sijjy. Everything chases you.', big: true },
    { id: 'near', ...near, cap: 'Hot food. Ten-minute promise. Real traffic.' },
    { id: 'run', ...run, cap: 'Pick up. Dodge. Drop. Upgrade.', capFor: 5 },
    { id: 'wreck', ...wreck, cap: 'Make them wreck each other.' },
    { id: 'night', ...night, cap: 'Then night falls.' },
    ...tales(rides.filter((r) => r.ai)),
    { id: 'offline', ...slim(off), from: (ended(off) ?? 60) - 0.2, dur: 4.5, cap: 'AI off? Local writers take over. Labelled.' },
    { id: 'title', title: true, seed: 5, from: 1, dur: 7, cap: LIVE || 'Play it in your browser' },
  ];
  writeFileSync(join(OUT, 'rides.json'), JSON.stringify(rides.map((r) => ({ ...r, tape: undefined })))); return list;
}

/** Two browsers at most; each takes the next job when it is free. */
async function crew(jobs, work) {
  const out = [], todo = jobs.map((j, i) => [j, i]);
  await Promise.all([0, 1].map(async () => { let b = await launch(); try { for (let t; (t = todo.shift());) for (let n = 0; ; n++) try { out[t[1]] = await work(b, t[0]); break; } catch (e) { if (n >= 2) throw e; console.log(`${t[0].id ?? t[0].seed}: ${e.message.split('\n')[0]} Trying again`); await b.close().catch(() => {}); b = await launch(); } } finally { await b.close(); } }));
  return out;
}

async function shoot(browser, s) {
  const t0 = Date.now(), file = join(OUT, 'scenes', s.id), { page, errs, close } = await open(browser, s, { sound: true, seconds: s.from + s.dur + 1 });
  for (let n = Math.round(s.from * 60); n > 0; n -= 600) await page.evaluate((k) => window.__film.run(k), Math.min(600, n));
  await page.evaluate(([c, b, t]) => window.__film.caption(c, b, t), [s.cap, !!s.big, !!s.title]);
  const cdp = await page.context().newCDPSession(page), step = 60 / FPS, count = Math.round(s.dur * FPS);
  const enc = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-vf', 'scale=out_range=tv:out_color_matrix=bt709,format=yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', `${file}.v.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
  const log = [], t1 = Date.now(); let draw = 0;
  for (let i = 0; i < count; i++) {
    const d0 = Date.now(); log.push(...await page.evaluate((n) => window.__film.run(n, true), step)); draw += Date.now() - d0;
    if (s.capFor && i === Math.round(s.capFor * FPS)) await page.evaluate(() => window.__film.caption(''));
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 95, optimizeForSpeed: true });
    if (!enc.stdin.write(Buffer.from(data, 'base64'))) await new Promise((r) => enc.stdin.once('drain', r));
  }
  enc.stdin.end(); await new Promise((r) => enc.once('close', r));
  writeFileSync(`${file}.pcm`, Buffer.from(await page.evaluate(([a, b]) => window.__film.sound(a, b), [s.from, s.from + s.dur]), 'base64'));
  await close();
  ff('-i', `${file}.v.mp4`, '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', `${file}.pcm`, '-af', `apad,afade=t=in:d=0.04,afade=t=out:st=${s.dur - 0.12}:d=0.12`, '-t', String(s.dur), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', `${file}.mp4`);
  console.log(`${s.id}: ${s.dur}s, ${count} frames in ${((Date.now() - t0) / 1000).toFixed(0)}s (ride there ${((t1 - t0) / 1000).toFixed(0)}, draw ${(draw / 1000).toFixed(0)}), saw ${JSON.stringify(log.filter((e) => e.k !== 'hot').map((e) => e.k))}${errs.length ? `, errors ${[...new Set(errs)].join(' | ')}` : ''}`);
}

function cut(list) {
  const got = list.filter((s) => existsSync(join(OUT, 'scenes', `${s.id}.mp4`))), out = join(OUT, 'out-for-delivery-trailer.mp4');
  writeFileSync(join(OUT, 'cut.txt'), got.map((s) => `file 'scenes/${s.id}.mp4'`).join('\n'));
  ff('-f', 'concat', '-safe', '0', '-i', join(OUT, 'cut.txt'), '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', '-af', 'loudnorm=I=-15:TP=-1.5', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out);
  const len = got.reduce((n, s) => n + s.dur, 0); console.log(`trailer: ${out}, ${len}s, ${(statSync(out).size / 1e6).toFixed(1)} MB${len < 60 || len > 90 ? '  WARNING: the rules ask for 60 to 90 seconds' : ''}`);
}

/** Stills come straight from the scenes, so they always match the build that was filmed. */
function stills(list) {
  const at = JSON.parse(arg('at', '{}')), when = { hook: 6, near: 3, run: 20, wreck: 2.6, night: 4, summary: 6, title: 4, ...at };
  for (const [id, t] of Object.entries(when)) if (list.some((s) => s.id === id) && existsSync(join(OUT, 'scenes', `${id}.mp4`))) ff('-ss', String(t), '-i', join(OUT, 'scenes', `${id}.mp4`), '-frames:v', '1', '-vf', 'scale=1600:-2:flags=lanczos', '-c:v', 'libwebp', '-quality', '86', join(MEDIA, `${id}.webp`));
  ff('-ss', arg('loop', '17.5'), '-t', '4', '-i', join(OUT, 'scenes', 'run.mp4'), '-vf', 'fps=15,scale=720:-2:flags=lanczos', '-c:v', 'libwebp', '-loop', '0', '-quality', '58', '-compression_level', '6', join(MEDIA, 'chase.webp'));
}

async function main() {
  const t0 = Date.now();
  // Vite allows one build at a time in a project. Someone else's is waited for, never pushed aside.
  if (!has('cut') && !has('stills') && !has('keep')) for (let n = 0; ; n++) try { execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--mode', 'development', '--outDir', BUILD, '--emptyOutDir', '--logLevel', 'error'], { env: { ...process.env, NODE_ENV: 'development' }, stdio: 'pipe' }); break; } catch (e) { if (n > 20 || !/Another Vite build/.test(String(e.stderr))) throw e; console.log('waiting for another build to finish'); await new Promise((r) => setTimeout(r, 3000)); }
  const list = !has('fresh') && (has('only') || has('cut') || has('stills') || has('ai') || has('check')) && existsSync(PLAN) ? JSON.parse(readFileSync(PLAN, 'utf8')) : await plan();
  if (LIVE) for (const s of list) if (s.id === 'title') s.cap = LIVE;
  // --ai: ask the AI again and film only the scenes about it
  if (has('ai')) { const t = await crew(TALES, scout); t.forEach(tell); const n = tales(t), at = list.findIndex((s) => s.id === 'offline'); for (const k of ['summary', 'grudge', 'second']) { const i = list.findIndex((s) => s.id === k); if (i >= 0) list.splice(i, 1); } list.splice(at < 0 ? list.length : list.findIndex((s) => s.id === 'offline'), 0, ...n); }
  writeFileSync(PLAN, JSON.stringify(list));
  // --check: ride one seed twice, once with sound, and compare
  if (has('check')) { const [a, b] = await crew([{ seed: 1, mode: 'shift' }, { seed: 1, mode: 'shift', loud: true }], (br, s) => scout(br, s, 60)), k = (r) => JSON.stringify(r.log.map((e) => [e.k, e.t.toFixed(2)])); console.log(k(a) === k(b) ? `same ride twice, ${a.log.length} events` : `DIFFERENT rides from ${JSON.stringify(a.log.find((e, i) => JSON.stringify(e) !== JSON.stringify(b.log[i])))}`); process.exit(0); }
  const only = has('ai') ? ['summary', 'grudge', 'second'] : (arg('only', '')).split(',').filter(Boolean);
  if (has('plan')) { for (const s of list) console.log(s.id, s.mode, s.seed, s.from?.toFixed(1), s.dur, s.n ?? ''); process.exit(0); }
  if (!has('cut') && !has('stills')) await crew(list.filter((s) => !only.length || only.includes(s.id)).sort((a, b) => b.dur - a.dur), shoot);
  cut(list); stills(list);
  console.log(`done in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
if (MAIN) await main();
