import * as THREE from 'three';
import type { Chaser, GameCtx, GroundItem } from '../types';
import { CFG, COLOURS } from '../game/config';
import { clamp, lerp, smoothstep } from '../game/math';
import { FRAME } from '../world/frame';
import { PRINT, printMaterial } from './print';
import { impact } from './impact';
import { propGeometry } from './models';
import { FACE, FLAT, Marks, Particles, type Spec } from './fx-marks';
import { FX_HOLE, FX_SHAPES, S } from './fx-shapes';
import { RUBBER, RUT, Skids, SKID_AT } from './fx-skids';

const C = (h: number) => new THREE.Color(h);
const INK = C(COLOURS.ink), PAPER = C(COLOURS.cream), PINK = C(COLOURS.pink), MARI = C(COLOURS.marigold),
  RED = C(COLOURS.danger), OFF = C(COLOURS.offwhite), MUST = C(COLOURS.mustard), DUSTDK = C(0xb07a5c), OIL = C(0x33235e), OILHI = C(0xb9a4e6), LILAC = C(0xb7a3cf),
  STEEL = C(0x9d93b8), WOOD = C(0xc4824e), CLAY = C(COLOURS.terracotta), CONE = C(0xff7a2e);

const SPEC = {
  smoke: { shape: S.puff, mode: FACE, life: 0.55, size: 0.62, ink: PAPER, rim: LILAC, drag: 3.2, curve: 'pop' },
  smokeInk: { shape: S.puff, mode: FACE, life: 0.8, size: 1.5, ink: PAPER, rim: INK, drag: 3, curve: 'pop' },
  dust: { shape: S.puff, mode: FACE, life: 0.6, size: 0.6, ink: C(0xf6d3a4), rim: DUSTDK, drag: 3, curve: 'pop' },
  sand: { shape: S.puff, mode: FACE, life: 0.5, size: 0.55, ink: C(0xfbe3b8), rim: C(0xcf9f6c), drag: 3, curve: 'pop' },
  soot: { shape: S.puff, mode: FACE, life: 1.1, size: 0.75, ink: C(0x5b4b86), rim: INK, drag: 1, curve: 'pop' },
  spark: { shape: S.dash, mode: FLAT, life: 0.24, size: 0.085, aspect: 7, ink: PAPER, rim: PAPER, drag: 3, curve: 'hold', aim: true },
  sparkHot: { shape: S.dash, mode: FLAT, life: 0.3, size: 0.1, aspect: 6, ink: MARI, rim: MARI, drag: 3, curve: 'hold', aim: true },
  sparkPink: { shape: S.dash, mode: FLAT, life: 0.26, size: 0.12, aspect: 6, ink: PINK, rim: PINK, drag: 3, curve: 'hold', aim: true },
  star: { shape: S.star, mode: FACE, life: 0.34, size: 1, ink: MARI, rim: INK, curve: 'hold' },
  starRed: { shape: S.star, mode: FACE, life: 0.42, size: 1, ink: RED, rim: INK, curve: 'hold' },
  starPink: { shape: S.star, mode: FACE, life: 0.4, size: 1, ink: PINK, rim: INK, curve: 'hold' },
  rays: { shape: S.rays, mode: FLAT, life: 0.3, size: 1, ink: PAPER, rim: PAPER, curve: 'hold' },
  raysPink: { shape: S.rays, mode: FLAT, life: 0.45, size: 1, ink: PINK, rim: PINK, curve: 'hold' },
  whip: { shape: S.dash, mode: FLAT, life: 0.3, size: 0.17, aspect: 13, ink: PAPER, rim: PAPER, drag: 1, curve: 'hold', aim: true },
  whipPink: { shape: S.dash, mode: FLAT, life: 0.36, size: 0.14, aspect: 11, ink: PINK, rim: PINK, drag: 1, curve: 'hold', aim: true },
  ring: { shape: S.ring, mode: FLAT, life: 0.42, size: 1, ink: PAPER, rim: PAPER, curve: 'grow' },
  ringPink: { shape: S.ring, mode: FLAT, life: 0.5, size: 1, ink: PINK, rim: PINK, curve: 'grow' },
  ringMust: { shape: S.ring, mode: FLAT, life: 0.5, size: 1, ink: MUST, rim: MUST, curve: 'grow' },
  jaws: { shape: S.jaws, mode: FACE, life: 0.42, size: 1.25, ink: RED, rim: PAPER, curve: 'hold' },
  flame: { shape: S.flame, mode: FLAT, life: 0.17, size: 0.42, aspect: 2.6, ink: MARI, rim: PINK, drag: 2, curve: 'hold', aim: true },
  slip: { shape: S.slip, mode: FACE, life: 1.7, size: 0.21, aspect: 1.4, ink: OFF, rim: INK, gravity: 9, drag: 1.5, spin: 6, curve: 'fall' },
  slipPink: { shape: S.slip, mode: FACE, life: 1.6, size: 0.19, aspect: 1.3, ink: PINK, rim: PAPER, gravity: 9, drag: 1.5, spin: 6, curve: 'fall' },
  slipMust: { shape: S.slip, mode: FACE, life: 1.6, size: 0.17, aspect: 1.2, ink: MUST, rim: INK, gravity: 9, drag: 1.5, spin: 7, curve: 'fall' },
  shard: { shape: S.shard, mode: FACE, life: 0.7, size: 0.26, ink: PAPER, rim: INK, gravity: 16, drag: 0.8, spin: 14, curve: 'fall' },
  splat: { shape: S.splat, mode: FLAT, life: 40, size: 1, ink: INK, rim: INK, curve: 'hold' },
  splatClay: { shape: S.splat, mode: FLAT, life: 14, size: 1, ink: C(0xb9543c), rim: INK, curve: 'hold' },
  drop: { shape: S.puff, mode: FACE, life: 0.75, size: 0.24, ink: C(COLOURS.seaLight), rim: INK, gravity: 20, drag: 0.4, curve: 'fall' },
  dropPaper: { shape: S.puff, mode: FACE, life: 0.8, size: 0.17, ink: PAPER, rim: C(COLOURS.sea), gravity: 20, drag: 0.4, curve: 'fall' },
  ringSea: { shape: S.ring, mode: FLAT, life: 0.8, size: 1, ink: C(COLOURS.seaLight), rim: INK, curve: 'grow' },
  ringWave: { shape: S.ring, mode: FLAT, life: 1.05, size: 1, ink: PAPER, rim: PAPER, curve: 'grow' },
  crown: { shape: S.star, mode: FACE, life: 0.36, size: 1, ink: C(COLOURS.seaLight), rim: INK, curve: 'hold' },
  paw: { shape: S.paw, mode: FLAT, life: 5, size: 0.17, ink: DUSTDK, rim: INK, curve: 'hold', aim: true },
} satisfies Record<string, Spec>;

const BREAK: Record<string, [THREE.Color, THREE.Color]> = {
  crate: [WOOD, MUST], cone: [CONE, PAPER], chair: [C(COLOURS.sky), PAPER], drum: [C(0x2f7fb8), STEEL], pot: [CLAY, C(0xb9543c)], barrier: [MUST, INK],
  fruitcart: [MARI, C(COLOURS.foliage)], chaistall: [WOOD, C(COLOURS.sky)], umbrella: [MARI, PAPER], bench: [WOOD, STEEL], bush: [C(COLOURS.foliage), C(COLOURS.foliageDark)],
};
/** The paper each kind stands on: its own ink let down with cream, so it lifts off the road in grey as well as in colour. */
const PLATE = { dogs: C(0xffe2b0), cop: C(0xa9c4ff), uncle: C(0xffb3a2), rival: C(0xffee9a) } as const;
const DEBRIS = 90, WHEEL = 0.62;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Skid marks, smoke, dust, sparks, debris, ground items and wreck smoke. Listens to the bus. */
export class Fx {
  readonly group = new THREE.Group();
  private ground = new Marks({ shapes: FX_SHAPES, hole: FX_HOLE, capacity: 560, look: 'blend', lift: 0.14 });
  private airMarks = new Marks({ shapes: FX_SHAPES, capacity: 520, look: 'hard', lift: 0.2 });
  private decals = new Particles(200, this.ground);
  private air = new Particles(520, this.airMarks);
  /** thin strokes: no depth, so the key-line pass does not swallow them */
  private lines = new Particles(280, this.ground);
  private skids = new Skids(2 + 2 * 8);
  private slots: (Chaser | null)[] = new Array(8).fill(null);

  private debris: THREE.InstancedMesh; private deb = new Float32Array(DEBRIS * 14); private debHead = 0; private debLive = 0;
  private tyre: THREE.Mesh; private tyreV = new THREE.Vector3(); private tyreT = 0; private tyreSpin = 0;
  private props: { kind: GroundItem['kind']; mesh: THREE.InstancedMesh }[];
  private seen = new Map<number, number>(); private stale: number[] = [];
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private v = new THREE.Vector3(); private s = new THREE.Vector3();
  private smokeD = 0; private sparkT = 0; private flameT = 0; private wreckT = 0; private dustT = 0; private lx = 0; private lz = 0; private wasHot = 0; private wasUp = false; private streakT = 0;

  constructor(private ctx: GameCtx) {
    this.ground.mesh.renderOrder = 2;
    const chunk = new THREE.BoxGeometry(1, 1, 1);
    this.debris = new THREE.InstancedMesh(chunk, printMaterial({ dots: 'none', vertexColors: false }), DEBRIS);
    this.debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.debris.frustumCulled = false;
    for (let i = 0; i < DEBRIS; i++) this.debris.setColorAt(i, PAPER);
    this.debris.count = 0; this.bare();
    this.tyre = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.15, 6, 14), printMaterial({ dots: 'none', vertexColors: false, color: 0x3d3166 }));
    this.tyre.visible = false; this.tyre.castShadow = true;
    const item = (kind: GroundItem['kind'], geo: THREE.BufferGeometry, n: number) => {
      const mesh = new THREE.InstancedMesh(geo, printMaterial({ dots: 'none' }), n); mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.castShadow = true;
      return { kind, mesh };
    };
    this.props = [item('biscuits', propGeometry('biscuits'), 16), item('bone', propGeometry('bone'), 4), item('decoy', propGeometry('deliverybag'), 4)];
    this.group.add(this.skids.mesh, this.ground.mesh, this.airMarks.mesh, this.debris, this.tyre, ...this.props.map((p) => p.mesh));
    this.wire(ctx); impact.wire(ctx);
  }

  private wire(ctx: GameCtx): void {
    const { bus } = ctx, A = this.air, G = this.decals;
    bus.on('impact', (e) => {
      const k = clamp(e.strength / 16, 0.15, 1.2);
      if (e.with === 'prop') { A.emit(SPEC.star, e.x - e.nx * 0.6, 0.9, e.z - e.nz * 0.6, 0, 0, 0, 0.5 + k * 0.4); return; }
      // The burst sits on the thing you hit, not on you.
      A.emit(e.heavy ? SPEC.starRed : SPEC.star, e.x - e.nx * (0.5 + k), 1.1, e.z - e.nz * (0.5 + k), 0, 0, 0, 0.7 + k * 1.5);
      if (k > 0.45) G.emit(SPEC.rays, e.x, 0.05, e.z, 0, 0, 0, 2 + k * 2.6);
      const n = Math.round(3 + k * 9);
      for (let i = 0; i < n; i++) {
        const a = Math.atan2(e.nx, e.nz) + rnd(-1.3, 1.3), v = rnd(6, 13) * (0.5 + k);
        this.lines.emit(i % 3 ? SPEC.sparkHot : SPEC.spark, e.x, rnd(0.4, 1), e.z, Math.sin(a) * v, 0, Math.cos(a) * v, 0.8 + k);
      }
      if (e.with === 'wall') for (let i = 0; i < 3 + k * 4; i++) A.emit(SPEC.shard, e.x, 0.9, e.z, e.nx * rnd(1, 6) + rnd(-3, 3), rnd(3, 7), e.nz * rnd(1, 6) + rnd(-3, 3), rnd(0.6, 1.1));
      for (let i = 0; i < 2 + k * 3; i++) A.emit(SPEC.smoke, e.x, 0.5, e.z, e.nx * 3 + rnd(-3, 3), 0.6, e.nz * 3 + rnd(-3, 3), 0.6 + k * 0.6);
    });
    bus.on('scrape', (e) => {
      if (this.sparkT > 0) return;
      this.sparkT = 0.025; const p = ctx.player, sp = p.speed || 1;
      for (let i = 0; i < 2; i++) this.lines.emit(i ? SPEC.sparkHot : SPEC.spark, e.x, rnd(0.3, 0.8), e.z, -p.vx * rnd(0.1, 0.5) + rnd(-1, 1) * sp * 0.35, 0, -p.vz * rnd(0.1, 0.5) + rnd(-1, 1) * sp * 0.35, rnd(0.8, 1.4));
    });
    bus.on('bite', (e) => { A.emit(SPEC.jaws, e.x, 1, e.z, 0, 0, 0, 1, rnd(-0.35, 0.35)); for (let i = 0; i < 4; i++) { const a = rnd(0, 6.28); this.lines.emit(SPEC.whipPink, e.x, 0.6, e.z, Math.sin(a) * 6, 0, Math.cos(a) * 6, 0.55); } });
    bus.on('nearMiss', (e) => {
      const p = ctx.player, sp = p.speed || 1, fx = p.vx / sp, fz = p.vz / sp, mx = (p.x + e.x) / 2, mz = (p.z + e.z) / 2;
      for (let i = 0; i < 2; i++) {
        const o = (i - 0.5) * 0.75;
        this.lines.emit(i ? SPEC.whipPink : SPEC.whip, mx - fz * o - fx * i * 1.2, 1.1, mz + fx * o - fz * i * 1.2, p.vx * 0.55, 0, p.vz * 0.55, 1 + Math.min(e.count, 5) * 0.12);
      }
    });
    bus.on('driftBoost', (e) => {
      const p = ctx.player; G.emit(e.tier > 1 ? SPEC.ringPink : SPEC.ring, e.x, 0.05, e.z, 0, 0, 0, 1.8 + e.tier * 0.6);
      for (let i = 0; i < 3 + e.tier * 3; i++) this.lines.emit(e.tier > 1 ? SPEC.sparkPink : SPEC.spark, e.x, 0.5, e.z, -Math.sin(p.h) * rnd(4, 10) + rnd(-4, 4), 0, -Math.cos(p.h) * rnd(4, 10) + rnd(-4, 4), 1.4);
    });
    bus.on('land', (e) => {
      G.emit(SPEC.ring, e.x, 0.05, e.z, 0, 0, 0, 1.2 + e.strength * 0.16);
      for (let i = 0; i < 6; i++) { const a = i * 1.047 + rnd(-0.2, 0.2); A.emit(SPEC.smoke, e.x, 0.2, e.z, Math.sin(a) * 5, 0.2, Math.cos(a) * 5, 0.5); }
    });
    // Comes right after the landing itself, and only off a kicker: the longer the flight, the bigger the print it leaves.
    bus.on('bigAir', (e) => {
      const p = ctx.player, k = clamp((e.seconds - 0.5) / 1.2, 0.15, 1), n = Math.round(9 + k * 9), sp = p.speed || 1, fx = p.vx / sp, fz = p.vz / sp;
      G.emit(SPEC.rays, e.x, 0.05, e.z, p.vx * 0.3, 0, p.vz * 0.3, 2.6 + k * 2.6); G.emit(SPEC.ringMust, e.x, 0.05, e.z, p.vx * 0.3, 0, p.vz * 0.3, 2.2 + k * 2.4);
      if (k > 0.45) G.emit(SPEC.ringPink, e.x, 0.05, e.z, p.vx * 0.5, 0, p.vz * 0.5, 1.6 + k * 1.6);
      for (let i = 0; i < n; i++) { // a crown of dust, open at the front so the road ahead stays clear
        const a = (i / n) * 6.283, s = Math.sin(a), c = Math.cos(a), v = s * fx + c * fz > 0.6 ? 3.5 : 6 + k * 5; A.emit(SPEC.dust, e.x + s * 0.7, 0.2, e.z + c * 0.7, s * v + p.vx * 0.25, 0.4, c * v + p.vz * 0.25, 0.7 + k * 0.7);
      }
      for (let i = 0; i < 4 + k * 8; i++) { const o = i % 2 ? 1 : -1; this.lines.emit(i % 3 ? SPEC.sparkHot : SPEC.spark, e.x, 0.3, e.z, p.vx * 0.5 - fz * o * rnd(4, 11), 0, p.vz * 0.5 + fx * o * rnd(4, 11), 1 + k * 0.6); }
    });
    bus.on('splash', (e) => {
      A.emit(SPEC.crown, e.x, 0.9, e.z, 0, 0, 0, 2.1);
      G.emit(SPEC.ringSea, e.x, 0.05, e.z, 0, 0, 0, 3.4); G.emit(SPEC.ringWave, e.x, 0.05, e.z, 0, 0, 0, 5.4); G.emit(SPEC.ringSea, e.x, 0.05, e.z, 0, 0, 0, 7.2, 0, 1.3);
      for (let i = 0; i < 26; i++) { const a = i * 0.2417 + rnd(-0.1, 0.1), v = i % 2 ? rnd(4, 6.5) : rnd(1.5, 3.5); A.emit(i % 3 ? SPEC.drop : SPEC.dropPaper, e.x, 0.3, e.z, Math.sin(a) * v, rnd(6, 11), Math.cos(a) * v, rnd(0.8, 1.7)); }
    });
    bus.on('propBreak', (e) => this.smash(e.x, e.z, e.vx, e.vz, e.kind));
    bus.on('playerHurt', () => { const p = ctx.player; for (let i = 0; i < 8; i++) A.emit(SPEC.shard, p.x, 1, p.z, rnd(-6, 6) + p.vx * 0.3, rnd(4, 9), rnd(-6, 6) + p.vz * 0.3, 1.1); this.chunk(p.x, p.z, p.vx, p.vz, PINK, INK, 5, 0.3); });
    bus.on('chaserWreck', (e) => { this.wreck(e.x, e.z, e.chaser.vx, e.chaser.vz, e.chaser.kind !== 'dogs'); });
    bus.on('chaserWake', (e) => { A.emit(SPEC.starRed, e.chaser.x, 1.6, e.chaser.z, 0, 0, 0, 0.9); });
    bus.on('runEnd', (e) => { const p = ctx.player; if (e.cause === 'wrecked') this.wreck(p.x, p.z, p.vx, p.vz, true); else if (e.cause === 'busted') { G.emit(SPEC.ring, p.x, 0.05, p.z, 0, 0, 0, 5); this.confetti(p.x, p.z, 8); } });
    bus.on('orderPickup', () => { const p = ctx.player; G.emit(SPEC.ringPink, p.x, 0.05, p.z, 0, 0, 0, 5); this.confetti(p.x, p.z, 10); });
    bus.on('orderDone', (e) => {
      const d = e.result.drop; if (!e.result.delivered) { for (let i = 0; i < 8; i++) A.emit(SPEC.soot, ctx.player.x, 0.8, ctx.player.z, rnd(-3, 3), 1, rnd(-3, 3)); return; }
      this.confetti(ctx.player.x, ctx.player.z, e.result.outcome === 'perfect' ? 56 : 34);
      if (e.result.outcome === 'perfect') { G.emit(SPEC.raysPink, ctx.player.x, 0.05, ctx.player.z, 0, 0, 0, 7); G.emit(SPEC.ring, ctx.player.x, 0.05, ctx.player.z, 0, 0, 0, 5.5); }
      G.emit(SPEC.ringPink, d.x, 0.05, d.z, 0, 0, 0, 8);
    });
    bus.on('bank', (e) => { const p = ctx.player; for (let i = 1; i <= e.tier; i++) G.emit(SPEC.ringMust, p.x, 0.05, p.z, p.vx * 0.5, 0, p.vz * 0.5, 1.6 + i * 1.5, 0, 0.8 + i * 0.25); for (let i = 0; i < e.tier * 7; i++) { const a = rnd(0, 6.28), v = rnd(3, 8); A.emit(SPEC.slipMust, p.x, 1.4, p.z, Math.sin(a) * v + p.vx * 0.7, rnd(8, 14), Math.cos(a) * v + p.vz * 0.7, 1.2); } });
    bus.on('orderStolen', () => { const p = ctx.player; A.emit(SPEC.starRed, p.x, 1.6, p.z, 0, 0, 0, 1.6); });
    bus.on('orderRecovered', () => { const p = ctx.player; A.emit(SPEC.starPink, p.x, 1.6, p.z, 0, 0, 0, 1.6); this.confetti(p.x, p.z, 12); });
    bus.on('horn', (e) => { G.emit(SPEC.ring, e.x, 0.05, e.z, 0, 0, 0, e.radius * 0.32); G.emit(SPEC.ring, e.x, 0.05, e.z, 0, 0, 0, e.radius * 0.5); });
    bus.on('upgradeUsed', (e) => { G.emit(SPEC.ringPink, e.x, 0.05, e.z, 0, 0, 0, 3.2); if (e.id === 'handbrake') for (let i = 0; i < 9; i++) A.emit(SPEC.smoke, e.x, 0.4, e.z, rnd(-6, 6), 0.5, rnd(-6, 6), 1.1); });
  }

  private confetti(x: number, z: number, n: number): void {
    for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), v = rnd(2, 9); this.air.emit(i % 4 === 0 ? SPEC.slipMust : i % 4 === 2 ? SPEC.slipPink : SPEC.slip, x, 1.3, z, Math.sin(a) * v + this.ctx.player.vx * 0.6, rnd(6, 13), Math.cos(a) * v + this.ctx.player.vz * 0.6, rnd(0.8, 1.35)); }
  }

  private smash(x: number, z: number, vx: number, vz: number, kind: string): void {
    const c = BREAK[kind] ?? BREAK.crate, big = kind === 'fruitcart' || kind === 'chaistall';
    this.air.emit(SPEC.star, x, 1, z, 0, 0, 0, big ? 1.5 : 0.8);
    this.chunk(x, z, vx, vz, c[0], c[1], big ? 14 : 7, big ? 0.42 : 0.3);
    for (let i = 0; i < (big ? 6 : 3); i++) this.air.emit(SPEC.dust, x, 0.5, z, rnd(-3, 3), 0.8, rnd(-3, 3), 1.3);
    if (kind === 'pot') this.decals.emit(SPEC.splatClay, x, 0.05, z, 0, 0, 0, 0.9);
    if (kind === 'chaistall') this.decals.emit(SPEC.splatClay, x, 0.05, z, 0, 0, 0, 1.8);
  }

  private wreck(x: number, z: number, vx: number, vz: number, tyre: boolean): void {
    const A = this.air, G = this.decals;
    A.emit(SPEC.starRed, x, 1.5, z, 0, 0, 0, 3.4); G.emit(SPEC.rays, x, 0.05, z, 0, 0, 0, 6); G.emit(SPEC.ring, x, 0.05, z, 0, 0, 0, 5);
    for (let i = 0; i < 14; i++) { const a = i * 0.449; A.emit(SPEC.smokeInk, x + Math.sin(a), 0.6, z + Math.cos(a), Math.sin(a) * 9, 0.8, Math.cos(a) * 9, rnd(0.6, 1)); }
    for (let i = 0; i < 12; i++) this.lines.emit(SPEC.sparkHot, x, 0.7, z, rnd(-13, 13), 0, rnd(-13, 13), 1.6);
    if (!tyre) return;
    G.emit(SPEC.splat, x, 0.05, z, 0, 0, 0, rnd(2.4, 3));
    this.chunk(x, z, vx, vz, STEEL, INK, 10, 0.34);
    this.tyre.visible = true; this.tyre.position.set(x, 0.4, z); this.tyreT = 0;
    const a = Math.atan2(vx, vz) + rnd(-0.7, 0.7), v = 5 + Math.hypot(vx, vz) * 0.5; this.tyreV.set(Math.sin(a) * v, 9, Math.cos(a) * v); this.tyreSpin = a;
  }

  /** Solid chunks: x y z | v | rot | spin | life, size */
  private chunk(x: number, z: number, vx: number, vz: number, a: THREE.Color, b: THREE.Color, n: number, size: number): void {
    for (let i = 0; i < n; i++) {
      const k = this.debHead; this.debHead = (this.debHead + 1) % DEBRIS; const o = k * 14, d = this.deb;
      d[o] = x + rnd(-0.4, 0.4); d[o + 1] = rnd(0.4, 1.2); d[o + 2] = z + rnd(-0.4, 0.4);
      d[o + 3] = vx * rnd(0.3, 0.9) + rnd(-4, 4); d[o + 4] = rnd(4, 10); d[o + 5] = vz * rnd(0.3, 0.9) + rnd(-4, 4);
      d[o + 6] = rnd(0, 6); d[o + 7] = rnd(0, 6); d[o + 8] = rnd(-14, 14); d[o + 9] = rnd(-14, 14);
      d[o + 10] = rnd(1.8, 3.4); d[o + 11] = size * rnd(0.5, 1); d[o + 12] = size * rnd(0.25, 0.5); d[o + 13] = size * rnd(0.7, 1.7);
      this.debris.setColorAt(k, i % 3 ? a : b);
    }
    this.debris.instanceColor!.needsUpdate = true; this.debLive = 1;
  }

  /** Every chunk down to nothing: moveDebris leaves the slots it does not need alone. */
  private bare(): void { const m = this.debris.instanceMatrix; (m.array as Float32Array).fill(0); m.addUpdateRange(0, m.array.length); m.needsUpdate = true; }

  reset(): void {
    this.skids.clear(); this.decals.clear(); this.lines.clear(); this.air.clear(); this.deb.fill(0); this.bare(); this.debLive = 1; this.tyre.visible = false;
    this.slots.fill(null); this.seen.clear(); this.wreckT = 0; this.lx = this.ctx.player.x; this.lz = this.ctx.player.z;
  }

  /** Once per rendered frame. px, pz, ph are the interpolated player pose. dt is scaled by slow motion. */
  update(ctx: GameCtx, px: number, pz: number, ph: number, dt: number): void {
    this.ground.begin(); this.airMarks.begin(); this.plates(ctx, px, pz); this.aloft(ctx, px, pz, ph);
    if (dt > 0) { this.player(ctx, px, pz, ph, dt); this.chasers(ctx, dt); this.moveDebris(dt); this.moveTyre(dt); }
    this.items(ctx, dt);
    this.decals.update(dt); this.lines.update(dt); this.air.update(dt);
    this.skids.flush(); this.ground.end(); this.airMarks.end();
    if (impact.holding) this.airMarks.mesh.visible = false; // stars and smoke would hide the silhouettes; they come up as it lifts
  }

  /** First into the buffer, so skids, rings and stamps all print over them. Lamplight takes over after dark. */
  private plates(ctx: GameCtx, px: number, pz: number): void {
    const night = PRINT.uNight.value, lit = 1 - 0.7 * smoothstep(0.6, 1, night), p = ctx.player;
    for (const c of ctx.chasers) {
      if (c.dead || c.state === 'sleep' || c.state === 'wrecked' || Math.abs(c.x - px) + Math.abs(c.z - pz) > 70) continue;
      const r = c.kind === 'dogs' ? 0.9 : c.kind === 'uncle' ? 2.2 : 1.45;
      this.ground.add(S.plate, FLAT, lerp(c.px, c.x, FRAME.mix), 0.05, lerp(c.pz, c.z, FRAME.mix), 0, r, r, (c.id * 0.37) % 1, PLATE[c.kind], INK, 0.16 * (c.kind === 'dogs' ? 1 : lit));
    }
    if (ctx.run.phase !== 'summary') { const r = 1.55 / (1 + Math.max(0, p.y) * 0.25); this.ground.add(S.plate, FLAT, px, 0.05, pz, 0, r, r, 0, PAPER, INK, 0.11 * lit); }
  }

  /** Under the wheels of a jump, stretched along it, so you can read where it will come down. */
  private aloft(ctx: GameCtx, x: number, z: number, h: number): void {
    const p = ctx.player, under = ctx.map.groundY(x, z), high = p.y - under; if (p.grounded || high < 0.25) return;
    const t = clamp(high / 3.2, 0, 1), back = 0.2 + t * 0.8;
    this.ground.add(S.aloft, FLAT, x - Math.sin(h) * back, under + 0.05, z - Math.cos(h) * back, h, 0.72 + t * 0.35, 1.5 + t * 1.5 + p.speed * 0.02, 0, INK, INK, t);
  }

  private player(ctx: GameCtx, x: number, z: number, h: number, dt: number): void {
    const p = ctx.player, fx = Math.sin(h), fz = Math.cos(h), slip = Math.abs(p.slip), surf = ctx.map.surface(x, z), loose = surf === 'dust' || surf === 'sand', A = this.air;
    this.sparkT -= dt;
    let load = !p.grounded ? 0 : loose ? clamp(p.speed / 26, 0, 0.6) + clamp(slip / 16, 0, 0.4) : slip > SKID_AT ? clamp((slip - SKID_AT) / 6 + 0.45, 0, 1) : 0;
    if (!p.alive && p.speed > 2 && !loose) load = 0.8;
    const kind = loose ? RUT : RUBBER;
    this.skids.lay(0, x + fx * WHEEL, z + fz * WHEEL, 0.15, load * 0.8, kind, 0.24); this.skids.lay(1, x - fx * WHEEL, z - fz * WHEEL, 0.25, load, kind, 0.24);

    // Off a kicker. A hop over a speed breaker stays too low for any of this.
    const up = !p.grounded && p.y > 0.7;
    if (up && !this.wasUp && p.vy > 0) {
      const bx = x - fx * 1.2, bz = z - fz * 1.2;
      for (let i = 0; i < 10; i++) { const o = i % 2 ? 1 : -1; A.emit(i % 3 ? SPEC.dust : SPEC.smoke, bx - fz * o * 0.5, p.y * 0.6, bz + fx * o * 0.5, -fx * rnd(1, 5) - fz * o * rnd(2, 6), rnd(0.2, 1.4), -fz * rnd(1, 5) + fx * o * rnd(2, 6), rnd(0.7, 1.35)); }
      for (let i = 0; i < 6; i++) this.lines.emit(i % 2 ? SPEC.spark : SPEC.sparkHot, bx, p.y, bz, -fx * rnd(5, 12) + rnd(-3, 3), 0, -fz * rnd(5, 12) + rnd(-3, 3), 1.2);
    }
    this.wasUp = up;
    if (up && (this.streakT -= dt) <= 0) { this.streakT = 0.12; const o = rnd(1.1, 2.1) * (Math.random() < 0.5 ? 1 : -1); this.lines.emit(SPEC.whip, x - fz * o - fx, p.y + 0.4, z + fx * o - fz, p.vx * 0.25, 0, p.vz * 0.25, 0.7); }

    const moved = Math.hypot(x - this.lx, z - this.lz); this.lx = x; this.lz = z;
    const rx = x - fx * WHEEL, rz = z - fz * WHEEL;
    if (load > 0 && moved < 5) {
      this.smokeD += moved * (loose ? 0.24 + slip * 0.05 : 0.3 + load * 0.4);
      const side = p.slip > 0 ? 1 : -1; // smoke is thrown to the outside of the slide, clear of the rider
      while (this.smokeD > 1) {
        this.smokeD--;
        A.emit(loose ? (surf === 'sand' ? SPEC.sand : SPEC.dust) : SPEC.smoke, rx - fx * 0.3 + rnd(-0.4, 0.4), 0.2, rz - fz * 0.3 + rnd(-0.4, 0.4), p.vx * 0.1 - fz * side * slip * 0.12 + rnd(-1.8, 1.8), rnd(0.3, 1), p.vz * 0.1 + fx * side * slip * 0.12 + rnd(-1.8, 1.8), Math.random() < 0.35 ? rnd(0.85, 1.3) : rnd(0.35, 0.65));
      }
    }
    // The rear wheel tells you when letting go will kick.
    const at = CFG.scooter.boostAt, hot = p.charge >= at[1] ? 2 : p.charge >= at[0] ? 1 : 0;
    if (hot > this.wasHot) this.decals.emit(hot > 1 ? SPEC.ringPink : SPEC.ring, rx, 0.05, rz, 0, 0, 0, 1.1 + hot * 0.4);
    this.wasHot = hot;
    if (p.charge > 0.08 && this.sparkT <= 0) {
      this.sparkT = hot ? 0.028 : 0.05;
      this.lines.emit(hot > 1 ? SPEC.sparkPink : hot ? SPEC.sparkHot : SPEC.spark, rx, 0.25, rz, -fx * rnd(5, 9) + rnd(-3, 3), 0, -fz * rnd(5, 9) + rnd(-3, 3), 0.8 + hot * 0.4);
    }
    if (p.nitro > 0 || p.boost > 0) {
      this.flameT -= dt;
      while (this.flameT <= 0) { this.flameT += 0.03; const o = rnd(-0.12, 0.12); this.lines.emit(SPEC.flame, x - fx * 1.7 - fz * o, 0.55, z - fz * 1.7 + fx * o, p.vx * 0.72, 0, p.vz * 0.72, (p.nitro > 0 ? 1.25 : 0.8) * rnd(0.8, 1.15)); }
    }
    // A bust leaves the scooter whole; a wreck smokes thinly enough to see the wheel spin.
    if (ctx.run.ended === 'wrecked' || (ctx.run.scooterHp === 1 && ctx.run.phase === 'playing')) {
      this.wreckT -= dt;
      if (this.wreckT <= 0) { this.wreckT = 0.2; A.emit(SPEC.soot, x + rnd(-0.2, 0.2), 1, z + rnd(-0.2, 0.2), rnd(0.2, 1.2), 2.4, rnd(-0.6, 0.6), p.alive ? 0.7 : 0.8); }
    }
  }

  private chasers(ctx: GameCtx, dt: number): void {
    this.dustT -= dt; const puff = this.dustT <= 0; if (puff) this.dustT = 0.18;
    for (let i = 0; i < 8; i++) { const c = this.slots[i]; if (c && (c.dead || !ctx.chasers.includes(c))) { this.slots[i] = null; this.skids.lift(2 + i * 2); this.skids.lift(3 + i * 2); } }
    for (const c of ctx.chasers) {
      if (c.dead || c.state === 'sleep') continue;
      const sp = Math.hypot(c.vx, c.vz), surf = ctx.map.surface(c.x, c.z), loose = surf === 'dust' || surf === 'sand';
      if (Math.abs(c.x - ctx.player.x) + Math.abs(c.z - ctx.player.z) > 75) continue;
      if (c.kind === 'dogs') {
        if (puff && sp > 4 && Math.random() < 0.45) this.air.emit(surf === 'sand' ? SPEC.sand : SPEC.dust, c.x, 0.15, c.z, c.vx * 0.15, 0.5, c.vz * 0.15, 0.6);
        if (puff && sp > 3 && loose) this.decals.emit(SPEC.paw, c.x + rnd(-0.15, 0.15), 0.05, c.z + rnd(-0.15, 0.15), c.vx * 0.001, 0, c.vz * 0.001);
        continue;
      }
      let slot = this.slots.indexOf(c); if (slot < 0) { slot = this.slots.indexOf(null); if (slot < 0) continue; this.slots[slot] = c; }
      const fx = Math.sin(c.h), fz = Math.cos(c.h), slip = Math.abs(c.vx * -fz + c.vz * fx), car = c.kind === 'uncle';
      const load = c.y > 0.1 ? 0 : c.state === 'wrecked' ? clamp(sp / 8, 0, 1) : slip > 3 ? clamp(slip / 9 + 0.2, 0, 1) : loose ? clamp(sp / 34, 0, 0.45) : 0;
      const o = car ? 0.72 : 0, b = car ? 1.2 : WHEEL, k = loose ? RUT : RUBBER, w = car ? 0.24 : 0.18;
      this.skids.lay(2 + slot * 2, c.x - fx * b - fz * o, c.z - fz * b + fx * o, w, load, k, 0.5);
      if (car) this.skids.lay(3 + slot * 2, c.x - fx * b + fz * o, c.z - fz * b - fx * o, w, load, k, 0.5);
      if (puff && load > 0.15) this.air.emit(loose ? SPEC.dust : SPEC.smoke, c.x - fx * b, 0.3, c.z - fz * b, c.vx * 0.2 + rnd(-1, 1), 0.7, c.vz * 0.2 + rnd(-1, 1), car ? 1.2 : 0.9);
      if (puff && c.state === 'wrecked') this.air.emit(SPEC.soot, c.x, 1, c.z, 0.6, 2.2, rnd(-0.5, 0.5), 1);
    }
  }

  private moveDebris(dt: number): void {
    if (!this.debLive) return;
    const d = this.deb; let live = 0;
    for (let i = 0; i < DEBRIS; i++) {
      const o = i * 14; let k = 0;
      if (d[o + 10] <= 0 && d[o + 11] === 0) continue; // already put away
      if (d[o + 10] > 0) {
        live = i + 1; d[o + 10] -= dt; d[o + 4] -= 24 * dt;
        d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt; d[o + 6] += d[o + 8] * dt; d[o + 7] += d[o + 9] * dt;
        if (d[o + 1] < 0.1) { d[o + 1] = 0.1; const hard = d[o + 4] < -3; d[o + 4] = hard ? d[o + 4] * -0.38 : 0; d[o + 3] *= 0.6; d[o + 5] *= 0.6; d[o + 8] *= hard ? 0.6 : 0; d[o + 9] *= hard ? 0.6 : 0; if (!hard) d[o + 6] = Math.round(d[o + 6] / 1.5708) * 1.5708; }
        k = clamp(d[o + 10] * 4, 0, 1);
      }
      this.e.set(d[o + 6], d[o + 7], 0); this.q.setFromEuler(this.e);
      this.m.compose(this.v.set(d[o], d[o + 1], d[o + 2]), this.q, this.s.set(d[o + 11] * k, d[o + 12] * k, d[o + 13] * k));
      this.debris.setMatrixAt(i, this.m);
      if (k === 0) d[o + 11] = d[o + 12] = d[o + 13] = 0;
    }
    this.debris.count = live; this.debris.visible = !!live; this.debLive = live;
    const buf = this.debris.instanceMatrix; if (live) { buf.addUpdateRange(0, live * 16); buf.needsUpdate = true; }
  }

  private moveTyre(dt: number): void {
    if (!this.tyre.visible) return;
    const t = this.tyre, v = this.tyreV; this.tyreT += dt;
    v.y -= 24 * dt; t.position.addScaledVector(v, dt);
    const roll = this.tyreT < 1.6, floor = roll ? 0.48 : 0.17;
    if (t.position.y < floor) { t.position.y = floor; v.y = v.y < -3 ? v.y * -0.5 : 0; }
    if (this.ctx.map.tileAt(t.position.x + v.x * 0.05, t.position.z + v.z * 0.05) < 0) { v.x *= -0.6; v.z *= -0.6; this.tyreSpin += Math.PI; }
    const f = Math.exp(-(roll ? 0.5 : 5) * dt); v.x *= f; v.z *= f;
    // Rolls away, then topples and rattles round like a dropped coin.
    const fall = clamp((this.tyreT - 1.2) / 0.5, 0, 1), rattle = fall * Math.max(0, 1 - (this.tyreT - 1.7)) * 0.3;
    t.rotation.set(fall * 1.571 + Math.sin(this.tyreT * 30) * rattle, this.tyreSpin + 1.571 + Math.cos(this.tyreT * 30) * rattle, 0, 'YXZ');
  }

  private items(ctx: GameCtx, dt: number): void {
    for (const p of this.props) p.mesh.count = 0;
    for (const it of ctx.items) {
      const age = (this.seen.get(it.id) ?? 0) + dt; this.seen.set(it.id, age);
      const pop = Math.min(1, age / 0.16), end = clamp(it.ttl / 0.4, 0, 1), sz = (pop < 1 ? pop * (2 - pop) * 1.1 : 1) * end;
      if (it.kind === 'oil') { this.ground.add(S.oil, FLAT, it.x, 0.05, it.z, it.id * 1.7, it.r * 1.1, it.r * 0.95, (it.id * 0.37) % 1, OIL, OILHI, sz); continue; }
      const p = this.props.find((q) => q.kind === it.kind)!; if (p.mesh.count >= p.mesh.instanceMatrix.count) continue;
      const big = it.kind === 'decoy' ? 1.15 : 1.5, hop = it.kind === 'decoy' ? Math.abs(Math.sin(age * 5)) * 0.18 : 0;
      this.ground.add(S.ring, FLAT, it.x, 0.05, it.z, age, it.r * (0.75 + 0.25 * ((age * 0.8) % 1)), it.r * (0.75 + 0.25 * ((age * 0.8) % 1)), 0.3, it.kind === 'decoy' ? PINK : PAPER, PAPER, 0.35 + 0.6 * ((age * 0.8) % 1));
      this.e.set(0, it.id * 1.3 + age * (it.y > 0 ? 9 : 0), 0); this.q.setFromEuler(this.e);
      this.m.compose(this.v.set(it.x, it.y + hop, it.z), this.q, this.s.setScalar(Math.max(0.01, sz * big)));
      p.mesh.setMatrixAt(p.mesh.count++, this.m);
    }
    for (const p of this.props) { p.mesh.visible = p.mesh.count > 0; if (p.mesh.count) { const buf = p.mesh.instanceMatrix; buf.clearUpdateRanges(); buf.addUpdateRange(0, p.mesh.count * 16); buf.needsUpdate = true; } }
    if (this.seen.size > ctx.items.length + 40) {
      this.stale.length = 0; for (const id of this.seen.keys()) if (!ctx.items.some((i) => i.id === id)) this.stale.push(id);
      for (const id of this.stale) this.seen.delete(id);
    }
  }
}
