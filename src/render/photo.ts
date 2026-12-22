/**
 * The darkroom. Two jobs, both off the main picture:
 * - an evidence photo of the crash, copied straight after a frame is drawn and reduced to two inks;
 * - a turntable of the rider in any paint, drawn small, inked by hand here and handed to the interface as a canvas.
 */
import * as THREE from 'three';
import { liveryFor, type Livery } from '../play/progress';
import { REST_POSE, makeRig, paintPlayer, type Rig } from './models';

const INK = [42, 32, 80], PINK = [255, 46, 116], PAPER = [253, 246, 234];
const W = 480, H = 330;
let press: THREE.WebGLRenderer | null = null, due = 0, roll = 0;
const spot = new THREE.Vector3();

/** The last crash, or null when there is none to show. */
export let evidence: HTMLCanvasElement | null = null;
export function clearEvidence(): void { evidence = null; due = 0; roll++; }
/** Takes the picture on the first frame drawn after `ms`. */
export function shoot(ms: number): void { evidence = null; due = performance.now() + ms; roll++; }

/** Called by the stage in the same task as the draw, while the picture is still in the buffer. */
export function afterDraw(r: THREE.WebGLRenderer, cam: THREE.Camera, at: THREE.Vector3): void {
  press = r;
  if (!due || performance.now() < due) return;
  due = 0;
  const src = r.domElement; spot.copy(at).project(cam);
  const h = Math.min(src.height, src.width * H / W) * (src.width > src.height ? 0.42 : 0.62), w = h * W / H;
  const x = Math.max(0, Math.min(src.width - w, (spot.x + 1) / 2 * src.width - w / 2)), y = Math.max(0, Math.min(src.height - h, (1 - spot.y) / 2 * src.height - h * 0.55));
  try { expose(r.getContext() as WebGL2RenderingContext, x, src.height - y - h, w, h, roll); } catch { evidence = null; }
}

/** Shrinks the crop on the graphics card and asks for the pixels without waiting: a direct read stops the game for up to 100 ms. */
function expose(gl: WebGL2RenderingContext, x: number, y: number, w: number, h: number, id: number): void {
  const read = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), draw = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING), cut = gl.isEnabled(gl.SCISSOR_TEST);
  const fb = gl.createFramebuffer(), rb = gl.createRenderbuffer(), pack = gl.createBuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, W, H);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb);
  gl.framebufferRenderbuffer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb);
  if (cut) gl.disable(gl.SCISSOR_TEST);
  gl.blitFramebuffer(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), 0, H, W, 0, gl.COLOR_BUFFER_BIT, gl.LINEAR); // upside down, so the top row reads first
  if (cut) gl.enable(gl.SCISSOR_TEST);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack); gl.bufferData(gl.PIXEL_PACK_BUFFER, W * H * 4, gl.STREAM_READ);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, draw); gl.bindRenderbuffer(gl.RENDERBUFFER, null);
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  let tries = 0;
  const poll = (): void => {
    const state = sync ? gl.clientWaitSync(sync, 0, 0) : gl.WAIT_FAILED;
    if (state === gl.TIMEOUT_EXPIRED && id === roll && tries++ < 240) { requestAnimationFrame(poll); return; }
    const ok = id === roll && (state === gl.ALREADY_SIGNALED || state === gl.CONDITION_SATISFIED), im = ok ? new ImageData(W, H) : null;
    if (im) { gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, im.data); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); }
    gl.deleteSync(sync); gl.deleteBuffer(pack); gl.deleteFramebuffer(fb); gl.deleteRenderbuffer(rb);
    if (im) requestAnimationFrame(() => develop(im, id));
  };
  requestAnimationFrame(poll);
}

/** Two inks, a few rows a frame. */
function develop(im: ImageData, id: number): void {
  if (id !== roll) return;
  const d = im.data, lum = new Float32Array(W * H), hist = new Uint32Array(256);
  for (let i = 0; i < lum.length; i++) { const l = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.55 + d[i * 4 + 2] * 0.15; lum[i] = l; hist[l | 0]++; }
  // Stretch to the darkest and lightest twentieth, so night and noon print equally well.
  const cut = (part: number): number => { let n = 0, i = 0; while (i < 255 && (n += hist[i]) < part * lum.length) i++; return i; };
  const lo = cut(0.05), hi = cut(0.93);
  if (hi - lo < 12) return; // a blank frame is no evidence
  let j = 0;
  const print = (): void => {
    if (id !== roll) return;
    for (const t = performance.now(); j < H && performance.now() - t < 2; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i, q = k * 4, v = (lum[k] - lo) / (hi - lo), hot = d[q] > 170 && d[q] - d[q + 1] > 95;
      const a = (i + j) * 0.7071 / 5, b = (i - j) * 0.7071 / 5, dot = (Math.cos(a * 6.283) + Math.cos(b * 6.283)) * 0.25 + 0.5;
      const p = v < 0.12 + dot * 0.62 ? (hot && v > 0.16 ? PINK : INK) : hot ? PINK : PAPER;
      d[q] = p[0]; d[q + 1] = p[1]; d[q + 2] = p[2]; d[q + 3] = 255;
    }
    if (j < H) { requestAnimationFrame(print); return; }
    const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d')!.putImageData(im, 0, 0); evidence = c;
  };
  requestAnimationFrame(print);
}

// ---------------------------------------------------------------- turntable
export const TURNS = 24;
const S = 540;
let set: { scene: THREE.Scene; cam: THREE.PerspectiveCamera; rig: Rig; rt: THREE.WebGLRenderTarget; flat: THREE.Material; norm: THREE.Material } | null = null;
/** A full turn is about 28 MB of canvas, so only the paints looked at last are kept. */
const KEEP = 4, sheets = new Map<string, (HTMLCanvasElement | undefined)[]>();
let inks = new Uint8Array(0), norms = inks;
/** One still is in the bath at a time. A lost graphics card never hands its pixels over, so the wait ends at this time at the latest. */
let busy = 0, bath = 0;
const SRGB = Uint8ClampedArray.from({ length: 256 }, (_, i) => { const c = i / 255; return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055); });

function table(): NonNullable<typeof set> {
  if (set) return set;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 60), rig = makeRig('player');
  rig.update(REST_POSE, 0); scene.add(rig.root); rig.root.updateMatrixWorld(true);
  rig.root.traverse((o) => { o.frustumCulled = false; });
  cam.position.set(0, 4.6, 8.6); cam.lookAt(0, 1.02, 0);
  return (set = { scene, cam, rig, rt: new THREE.WebGLRenderTarget(S, S), flat: new THREE.MeshBasicMaterial({ vertexColors: true }), norm: new THREE.MeshNormalMaterial() });
}

/**
 * One still of the rider, `turn` 0..TURNS-1 round. Drawn once per paint and kept. The first time it returns null and the still is ready
 * some frames later: a direct read of the pixels stops the page for up to 140 ms, so they are asked for and fetched once they are there.
 */
export function riderShot(l: Livery, turn: number, worn: Livery): HTMLCanvasElement | null {
  const r = press; if (!r) return null;
  const key = Object.values(l).join(), t = ((turn % TURNS) + TURNS) % TURNS;
  const sheet = sheets.get(key) ?? []; sheets.delete(key); sheets.set(key, sheet); // last in the map is last looked at
  if (sheets.size > KEEP) sheets.delete(sheets.keys().next().value!);
  if (sheet[t]) return sheet[t]!;
  if (performance.now() < busy || r.getContext().isContextLost()) return null;
  if (!inks.length) { inks = new Uint8Array(S * S * 4); norms = new Uint8Array(S * S * 4); }
  const { scene, cam, rig, rt, flat, norm } = table(), id = ++bath, reads: Promise<unknown>[] = []; busy = performance.now() + 3000;
  const col = new THREE.Color(), alpha = r.getClearAlpha(), was = r.getRenderTarget(), shadows = r.shadowMap.autoUpdate; r.getClearColor(col);
  rig.root.rotation.y = 0.6 + (t / TURNS) * Math.PI * 2;
  paintPlayer(l); r.shadowMap.autoUpdate = false;
  try {
    r.setClearColor(0, 0); r.setRenderTarget(rt);
    scene.overrideMaterial = flat; r.clear(); r.render(scene, cam); reads.push(r.readRenderTargetPixelsAsync(rt, 0, 0, S, S, inks));
    scene.overrideMaterial = norm; r.clear(); r.render(scene, cam); reads.push(r.readRenderTargetPixelsAsync(rt, 0, 0, S, S, norms));
  } finally { r.setRenderTarget(was); r.setClearColor(col, alpha); r.shadowMap.autoUpdate = shadows; paintPlayer(worn); }
  Promise.all(reads).then(() => { if (id === bath) etch((still) => { if (id === bath) { sheet[t] = still; busy = 0; } }); }).catch(() => { if (id === bath) busy = 0; });
  return null;
}

/** Inks the outlines and the shade by hand and cuts the still out, a few rows a frame. */
function etch(done: (still: HTMLCanvasElement) => void): void {
  const a = inks, n = norms;
  const c = document.createElement('canvas'), g = c.getContext('2d')!, im = g.createImageData(S, S), d = im.data; c.width = c.height = S;
  const at = (x: number, y: number): number => ((S - 1 - y) * S + x) * 4;
  let y = 2;
  const rows = (): void => {
    for (const from = performance.now(); y < S - 2 && performance.now() - from < 3; y++) row(y);
    if (y < S - 2) requestAnimationFrame(rows); else { g.putImageData(im, 0, 0); done(dieCut(c)); }
  };
  const row = (y: number): void => { for (let x = 2; x < S - 2; x++) {
    const p = at(x, y), q = (y * S + x) * 4, on = a[p + 3] > 100;
    let edge = 0;
    for (const o of [at(x + 2, y), at(x, y + 2), at(x - 2, y), at(x, y - 2)]) {
      if ((a[o + 3] > 100) !== on) edge = 9;
      else if (on) edge = Math.max(edge, (Math.abs(n[p] - n[o]) + Math.abs(n[p + 1] - n[o + 1]) + Math.abs(n[p + 2] - n[o + 2])) / 150);
    }
    if (!on && !edge) continue;
    const lit = (n[p] - 128) * -0.45 + (n[p + 1] - 128) * 0.8 + (n[p + 2] - 128) * 0.4;
    const u = (x + y) * 0.7071 / 7, v = (x - y) * 0.7071 / 7, dot = (Math.cos(u * 6.283) + Math.cos(v * 6.283)) * 0.25 + 0.5;
    const dark = edge > 1 || dot * 70 > lit + 38;
    d[q] = dark ? INK[0] : SRGB[a[p]]; d[q + 1] = dark ? INK[1] : SRGB[a[p + 1]]; d[q + 2] = dark ? INK[2] : SRGB[a[p + 2]]; d[q + 3] = 255;
  } };
  rows();
}

/** The same shape in paper, spread eight ways underneath. */
function dieCut(c: HTMLCanvasElement): HTMLCanvasElement {
  const cut = document.createElement('canvas'), k = cut.getContext('2d')!; cut.width = cut.height = S;
  for (let i = 0; i < 8; i++) k.drawImage(c, Math.cos(i * 0.785) * 7, Math.sin(i * 0.785) * 7);
  k.globalCompositeOperation = 'source-in'; k.fillStyle = '#fff1d8'; k.fillRect(0, 0, S, S);
  k.globalCompositeOperation = 'source-over'; k.drawImage(c, 0, 0);
  return cut;
}

/** A canvas that turns the rider like a toy in a shop window, twelve stills a second. Stops by itself when it leaves the page. */
export function turntable(paint: () => string, worn: () => string, still = false): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = S; c.className = 'turn';
  let t = 0, last = 0, seen = false, shown = '';
  const step = (now: number): void => {
    if (c.isConnected) seen = true; else if (seen) return;
    requestAnimationFrame(step);
    const id = paint();
    if (now - last < 85 || !seen || (still && shown === id)) return;
    const next = still ? 1 : t + 1, look = liveryFor(id), own = liveryFor(worn()), img = riderShot(look, next, own); if (!img) return; // until it is ready the last one stays up
    last = now; t = next; shown = id; g.clearRect(0, 0, S, S); g.drawImage(img, 0, 0);
    if (!still) riderShot(look, t + 1, own); // the next one goes in ahead of its turn
  };
  requestAnimationFrame(step);
  return c;
}
