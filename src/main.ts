import * as THREE from 'three';
import { Game } from './game/game';
import { Input } from './game/input';
import { ChaseCamera } from './render/camera';
import { Stage } from './render/scene';
import { warmUp } from './render/warm';
import { City } from './render/city';
import { ActorViews } from './render/views';
import { Fx } from './render/fx';
import { Night } from './render/night';
import { Toys } from './render/toys';
import { liveryFor, toyFor } from './play/progress';
import { rehearsePrint, rehearseScene, rehearseTurn } from './render/rehearse';
import { District } from './render/district';
import { RedLight } from './render/redlight';
import { Markers } from './render/markers';
import { loadModels } from './render/models';
import { hasWebGL2, showNotice } from './render/notice';
import { SPECS } from './world/traffic';
import { GameAudio } from './audio/audio';
import { UI } from './ui/ui';
import { LAST, RIDE, printSwatches } from './ui/swatches';
import { COLOURS } from './game/config';
import type { Debrief, ModeId } from './types';
import { clamp, damp } from './game/math';
import { across } from './game/view';

/** Prints the riding HUD once behind the loader, all but clear: its first paint builds the browser's own shaders, which cost Start two long frames. Returns the undo. */
function proofHud(): () => void {
  const hud = document.querySelector<HTMLElement>('#ui .hud'); if (!hud) return () => {};
  const { hidden, style } = hud, veil = { visibility: 'visible', opacity: '.01', transition: 'none', animation: 'none' }, all = document.createElement('style');
  // Every paper lies in its place at once, also those that only slide in later.
  all.textContent = '#ui .hud * { opacity: 1 !important; visibility: visible !important; transform: none !important; translate: none !important; transition: none !important; animation: none !important; }';
  document.head.append(all); hud.hidden = false; for (const [k, v] of Object.entries(veil)) style.setProperty(k, v, 'important');
  return () => { all.remove(); hud.hidden = hidden; for (const k of Object.keys(veil)) style.removeProperty(k); };
}

async function boot(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
  const params = new URLSearchParams(location.search);
  const game = new Game(), { ctx } = game, input = new Input(), rig = new ChaseCamera();
  // Asking a second canvas first whether WebGL 2 works costs a fifth of a second, so it is only asked once the real one has failed.
  let stage: Stage;
  try { stage = new Stage(canvas, rig.cam); } catch (e) { if (hasWebGL2()) throw e; showNotice('This press needs WebGL 2', 'Out for Delivery draws its city with your graphics chip, and this browser is not letting it. Turn on hardware acceleration in the browser settings, or open the game in a recent Chrome, Edge, Firefox or Safari.', 'Try again'); return; }
  stage.renderer.debug.checkShaderErrors = import.meta.env.DEV; // each check waits for the graphics process to catch up, three times a program
  rehearsePrint(stage);
  const district = new District(), red = new RedLight(ctx.map.spawn, rig.cam), calm = () => ctx.settings.reducedMotion;
  let started = 0;
  const start = (mode: ModeId) => { audio.unlock(); game.start(mode); fx.reset(); markers.reset(); rig.snap(ctx); district.reset(); stage.setHeat(Math.floor(ctx.run.heat)); ui.showHud(); if (red.active) audio.signalGo(); if (red.active && !calm() && !game.autopilot) red.leave(started++ > 0); else { red.cut(rig.cam); stage.wipe(calm()); } };
  const title = () => { game.attract(); fx.reset(); markers.reset(); rig.snap(ctx); stage.setHeat(1); ui.showTitle(); stage.wipe(ctx.settings.reducedMotion); wait(); };
  // The menu waits at a red light on the starting line: the rider stands still, and the only traffic is the queue in the shot.
  const wait = () => { const s = ctx.map.spawn; game.autopilot = false; ctx.chasers.length = ctx.vehicles.length = 0; ctx.player.place(s.x, s.z, s.h, 0); rig.snap(ctx); red.enter(); audio.menuIdle(true); };
  const pause = (on: boolean) => { game.pause(on); ui.showPause(ctx.run.phase === 'paused'); };
  const ui = new UI(document.querySelector<HTMLElement>('#ui')!, ctx, input, game.store, {
    start, restart: () => start(ctx.run.mode), pick: (id) => game.pick(id), pause, title, settings: (s) => game.setSettings(s),
    jolt: (n) => { stage.mis = Math.max(stage.mis, n); rig.addTrauma(n / 40); },
    honk: () => { audio.unlock(); audio.menuHonk(); }, tour: () => { audio.menuIdle(false); red.cut(rig.cam); },
  });
  ui.rig = rig; ui.attachProof(game.writer.ledger);

  // The driver has nothing to do yet and the browser mixes its inks on another thread than the page, so they are ready by the time the city is.
  const paper = document.querySelector<HTMLElement>('#ui .ofd')!, inks = printSwatches(paper, RIDE, async () => { for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame); }); // the loader itself goes first
  ui.loading(0.1);
  const kit = loadModels(), audio = new GameAudio(ctx); // opening the sound device holds the page up, so let the models travel meanwhile
  await kit;
  ui.loading(0.6);
  // Everything small first, so that the driver can build its programs while the city is being laid out.
  const night = new Night(ctx.map), views = new ActorViews(), fx = new Fx(ctx), markers = new Markers(ctx), toys = new Toys();
  game.street.build(ctx);
  stage.scene.add(views.group, fx.group, markers.group, toys.group, game.street.group, red.group);
  rehearseScene(stage, rig.cam); const turn = rehearseTurn(stage.renderer, rig.cam);
  const city = await City.build(ctx.map, (k) => ui.loading(0.6 + 0.25 * k));
  stage.scene.add(city.group);
  ui.loading(0.85);

  game.onOffer = (c) => (game.autopilot ? game.pick(c[0]) : ui.showPicker(c));
  game.onSummary = (s) => {
    // Only the chasers met this run change; the others keep the grudge they already hold.
    const save = (d: Debrief) => {
      const kept = game.store.data.grudges.filter((g) => !d.grudges.some((n) => n.kind === g.kind));
      game.store.data.grudges = [...d.grudges, ...kept]; game.store.save();
    };
    const d = game.writer.debrief(ctx, s, (better) => { save(better); if (ctx.run.phase === 'summary') ui.updateDebrief(better); });
    save(d); ui.showSummary(s, d);
  };
  let loud = 0.8;
  input.on((a) => {
    audio.unlock();
    if (a === 'mute') { const { volume } = ctx.settings; if (volume > 0) loud = volume; game.setSettings({ ...ctx.settings, volume: volume > 0 ? 0 : loud }); }
    if (ui.atlas.isOpen) return;
    const ph = ctx.run.phase;
    if (a === 'restart' && ph !== 'title') start(ctx.run.mode);
    if (ui.ate) return;
    if (a === 'pause' && (ph === 'playing' || ph === 'paused')) pause(ph === 'playing');
    if (a === 'map' && (ph === 'playing' || ph === 'paused')) ui.openMap();
  });
  window.addEventListener('resize', () => stage.resize()); stage.resize(); // and once now, in case the phone was turned while the city was being built
  const away = () => { if (ctx.run.phase === 'playing' && !params.has('auto')) pause(true); };
  document.addEventListener('visibilitychange', () => { audio.sleep(document.hidden); if (document.hidden) away(); });
  window.addEventListener('blur', away);

  // Feel: every impact jolts the camera and knocks the ink plates out of register.
  const { bus } = ctx;
  bus.on('impact', (e) => {
    const k = clamp(e.strength / 18, 0, 1);
    rig.addTrauma(k * 0.75); rig.kick(-e.nx * k * 1.2, -e.nz * k * 1.2);
    stage.mis = Math.max(stage.mis, k * 11); stage.print.dir(e.nx || 0.7, -e.nz || 0.3);
  });
  bus.on('bite', () => { rig.addTrauma(0.28); stage.mis = Math.max(stage.mis, 5); });
  bus.on('chaserWreck', () => { rig.addTrauma(0.35); stage.mis = Math.max(stage.mis, 6); });
  bus.on('splash', () => { rig.addTrauma(0.4); stage.mis = Math.max(stage.mis, 9); });
  bus.on('land', (e) => rig.addTrauma(clamp(e.strength / 30, 0, 0.3)));
  bus.on('driftBoost', (e) => { rig.kick(-Math.sin(ctx.player.h) * 0.5 * e.tier, -Math.cos(ctx.player.h) * 0.5 * e.tier); stage.mis = Math.max(stage.mis, 1.5 * e.tier); });
  bus.on('runEnd', () => { stage.mis = 16; });
  bus.on('heat', (e) => stage.heatInk(e.level, ctx.player.x, ctx.player.z, e.up && !calm()));
  bus.on('orderDone', (e) => { if (e.result.outcome === 'perfect' && !calm()) stage.punch(ctx.player.x, ctx.player.z, COLOURS.pink); });
  bus.on('chaserWreck', (e) => { if (e.chaser.kind !== 'dogs' && !calm()) stage.punch(e.x, e.z, COLOURS.marigold); });

  title(); red.update(ctx, rig.cam, 0); city.settle(red.focus, rig.cam); // the town round the menu is hung before the loader lifts
  const ppos = new THREE.Vector3();
  const inked = proofHud();
  await warmUp(stage, rig.cam, Object.fromEntries(Object.entries(SPECS).map(([k, v]) => [k, v.colours])), (k) => { if (k < 1) ui.loading(0.85 + 0.15 * k); });
  await Promise.race([inks, new Promise((ok) => setTimeout(ok, 1500))]); // a tab nobody is looking at prints nothing, and need not wait
  inked();
  const own = game.store.data; turn(liveryFor(own.paint, own.lifetime));
  // Only now, so the warm-up has drawn everything the shot hides.
  red.dress({ rider: views.player.root, traffic: views.group, town: city.group, clear: [game.street.group, markers.group, fx.group] });
  stage.onLost = () => pause(true);
  ui.loading(1); performance.mark('menu');
  game.writer.condition(); // asks for today's notice now, so the title can print it when it lands
  if (params.has('mode')) start(params.get('mode') as ModeId);
  if (params.has('auto')) game.autopilot = true;

  const q = ctx.settings.quality; if (q !== 'auto') stage.setTier(q);
  bus.on('settings', (s) => { if (s.quality !== 'auto') stage.setTier(s.quality); });

  const STILL = { ...input.poll(), steer: 0, brake: true, drift: false, use: false, horn: false };
  for (const k of ['keydown', 'pointerdown'] as const) window.addEventListener(k, (e) => { if (!(e as KeyboardEvent).repeat) red.hurry(); }, true);
  let last = performance.now(), clock = 0, sheet = 0;
  const tick = (now: number) => {
    requestAnimationFrame(tick);
    const real = Math.min(0.25, Math.max(0, (now - last) / 1000)); last = now; clock += real;
    const c = input.poll(), dt = game.frame(real, red.active && !red.leaving ? STILL : c);
    const p = ctx.player, a = game.alpha;
    const vis = ctx.run.phase === 'paused' ? 0 : dt;
    views.update(ctx, a, vis);
    ppos.copy(views.player.root.position);
    rig.zoom += ((ctx.run.phase === 'summary' ? -14 : ctx.run.phase === 'ending' ? -20 : ctx.run.phase === 'title' ? 6 : 0) - rig.zoom) * damp(2.5, real);
    rig.update(ctx, ppos.x, ppos.z, ctx.run.phase === 'paused' ? 0 : real, views.player.root.rotation.y);
    rig.plain = red.active; rig.shift(0, real);
    red.update(ctx, rig.cam, real);
    city.stream(red.active ? red.focus : rig.focus, rig.cam, p.vx, p.vz);
    fx.update(ctx, ppos.x, ppos.z, views.player.root.rotation.y, vis);
    markers.update(ctx, game.route, ppos.x, ppos.z, vis);
    toys.toy = toyFor(game.store.data.pocket, game.store.data.lifetime); toys.update(ctx, ppos.x, ppos.z, views.player.root.rotation.y, vis);
    game.street.update(ctx, vis); city.setSignal(game.traffic.lights); city.update(ctx, vis);
    const st = game.street, td = Math.hypot(st.trainX - ppos.x, st.trainZ - ppos.z);
    audio.setTrain(st.trainOn ? clamp(1 - td / 110, 0, 1) : 0, clamp(across(st.trainX - ppos.x, st.trainZ - ppos.z) / 40, -1, 1));
    night.update(ctx, ppos.x, ppos.z, views.player.root.rotation.y, real, params.has('night') ? Number(params.get('night')) : undefined, stage.tier !== 'low', params.has('wet') ? Number(params.get('wet')) : undefined);
    district.update(ctx, ppos.x, ppos.z, real); stage.tint.copy(district.tint); stage.rain = calm() ? 0.4 : 1;
    audio.update(ctx, real, game.timeScale);
    ui.update(ctx, rig.cam, game.route, real);
    stage.speed += ((p.nitro > 0 && !ctx.settings.reducedMotion ? 1 : 0) - stage.speed) * damp(8, real);
    stage.watch(real, ctx.settings.quality === 'auto' && !document.hidden && !params.has('auto')); // before the draw: a resize clears the canvas
    sheet = ctx.run.phase === 'summary' ? sheet + real : 0; // the last page covers the city, so stop drawing it once the page is up
    if (sheet < 0.6) stage.render(rig.focus, ppos, real, clock);
  };
  requestAnimationFrame(tick);
  // The last page's own inks are mixed while the menu waits, and never during a ride.
  void printSwatches(paper, LAST, async () => { do await new Promise((ok) => setTimeout(ok, 350)); while (!red.active || red.leaving); });
  if (import.meta.env.DEV) Object.assign(window, { __game: game, __stage: stage, __cam: rig, __input: input, __city: city, __red: red, __start: start, THREE });
}

boot().catch((e) => { console.error(e); showNotice('The press jammed', 'Something went wrong while setting up the city. A reload usually sorts it out.', 'Reload'); });
