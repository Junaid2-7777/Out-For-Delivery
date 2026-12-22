import * as THREE from 'three';
import type { GameCtx } from '../types';
import type { FlowField } from '../world/flow';
import { FRAME } from '../world/frame';
import { CFG, COLOURS } from '../game/config';
import { clamp, damp, lerp, lerpAngle } from '../game/math';
import { VIEW } from '../game/view';
import { FACE, FLAT, Marks } from './fx-marks';
import { M, MARKER_HOLE, MARKER_SHAPES } from './markers-shapes';

const PINK = new THREE.Color(COLOURS.pink), BLUE = new THREE.Color(COLOURS.beacon), RED = new THREE.Color(COLOURS.danger), PAPER = new THREE.Color(COLOURS.cream);
const N = 64, GAP = 4.6, FROM = 8, TO = 46;
const STAMPS = ['CASH', 'DELIVERED', 'LATE', 'GOT IT'] as const;

/** A path sampled every metre from where the player stood when it was made. */
class Path {
  readonly x = new Float32Array(N); readonly z = new Float32Array(N); len = 0; gone = 0;
  at(u: number, out: { x: number; z: number }): void {
    const v = clamp(u + this.gone, 0, Math.max(0, this.len - 1.001)), i = v | 0, f = v - i, j = Math.min(i + 1, N - 1);
    out.x = lerp(this.x[i], this.x[j], f); out.z = lerp(this.z[i], this.z[j], f);
  }
}

/** Things painted on the ground for the player: target ring, route chevrons, bust ring, chaser warnings. */
export class Markers {
  readonly group = new THREE.Group();
  private ground = new Marks({ shapes: MARKER_SHAPES, hole: MARKER_HOLE, capacity: 64, look: 'blend', lift: 0.13 });
  private pin = new Marks({ shapes: MARKER_SHAPES, capacity: 2, look: 'hard', over: true });
  private stamp: THREE.Mesh; private stampTex: THREE.CanvasTexture; private stampMat: THREE.MeshBasicMaterial; private stampT = 9; private stampX = 0; private stampZ = 0;
  private a = new Path(); private b = new Path(); private mix = 1; private tick = 0; private flow = 0;
  private raw = { x: new Float32Array(N), z: new Float32Array(N) };
  private p = { x: 0, z: 0 }; private q = { x: 0, z: 0 };
  private t = 0; private born = 0; private key: unknown = null; private leg = ''; private bust = 0; private lane = 0; private lx = 0; private lz = 0;

  constructor(private ctx: GameCtx) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 512;
    const g = c.getContext('2d')!;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 6;
    STAMPS.forEach((s, i) => {
      const y = i * 128 + 64; let px = 86;
      do g.font = `900 ${px}px "Arial Black", Impact, sans-serif`; while (g.measureText(s).width > 430 && (px -= 2) > 20);
      const w = g.measureText(s).width / 2 + 30;
      g.fillStyle = s === 'LATE' ? '#e8342f' : '#ff2e74'; g.fillRect(256 - w, y - 56, w * 2, 112);
      g.fillStyle = g.strokeStyle = '#fff1d8'; g.strokeRect(256 - w + 9, y - 47, w * 2 - 18, 94); g.fillText(s, 256, y + 5);
    });
    this.stampTex = new THREE.CanvasTexture(c); this.stampTex.colorSpace = THREE.SRGBColorSpace; this.stampTex.repeat.set(1, 0.25); this.stampTex.anisotropy = 4;
    this.stampMat = new THREE.MeshBasicMaterial({ map: this.stampTex, transparent: true, depthWrite: false, alphaTest: 0.05 });
    this.stamp = new THREE.Mesh(new THREE.PlaneGeometry(8, 2).rotateX(-Math.PI / 2), this.stampMat); this.stamp.visible = false; this.stamp.renderOrder = 4;
    this.ground.mesh.renderOrder = 3; this.pin.mesh.renderOrder = 10;
    this.group.add(this.ground.mesh, this.pin.mesh, this.stamp);
    ctx.bus.on('orderDone', (e) => { if (e.result.delivered) this.thump(e.result.outcome === 'late' ? 2 : 1, e.result.drop.x, e.result.drop.z); });
    ctx.bus.on('orderPickup', (e) => { if (ctx.run.phase === 'playing' && ctx.run.time > 0.5) this.thump(3, e.order.pickup.x, e.order.pickup.z); });
  }

  private thump(i: number, x: number, z: number): void { this.stampT = 0; this.stampX = x; this.stampZ = z; this.word(i); }
  private word(i: number): void { this.stampTex.offset.y = 0.75 - i * 0.25; }

  reset(): void { this.stampT = 9; this.key = null; this.mix = 1; this.tick = 0; this.a.len = this.b.len = 0; this.bust = this.lane = 0; this.lx = this.ctx.player.x; this.lz = this.ctx.player.z; }

  /** `route` is a flow field aimed at the current target. */
  update(ctx: GameCtx, route: FlowField, px: number, pz: number, dt: number): void {
    this.t += dt; this.ground.begin(); this.pin.begin();
    const o = ctx.run.order, show = ctx.run.phase !== 'title' && ctx.run.phase !== 'summary';
    let cash = false;
    if (o && show && o.stolenBy === null) cash = this.target(ctx, route, px, pz, dt);
    else { this.key = null; this.a.len = this.b.len = 0; }
    this.stampT += dt; this.stamp.rotation.y = VIEW.yaw + 0.12; // a word always reads the right way up, however the picture turns
    if (this.stampT < 1.5) {
      const q = Math.min(1, this.stampT / 0.11), f = this.stampT > 1.2 ? (1.5 - this.stampT) / 0.3 : 1;
      this.stamp.visible = true; this.stamp.position.set(this.stampX, 0.12, this.stampZ); this.stamp.scale.setScalar(2.1 - 1.0 * q * q); this.stampMat.opacity = f;
    } else if (cash) {
      const at = o!.phase === 'toDrop' ? o!.drop : o!.pickup;
      this.word(0); this.stamp.visible = true; this.stamp.position.set(at.x, 0.12, at.z); this.stamp.scale.setScalar(0.85 + 0.05 * Math.sin(this.t * 7));
      this.stampMat.opacity = 1;
    } else this.stamp.visible = false;
    if (show) this.threats(ctx, px, pz, dt);
    this.lx = px; this.lz = pz;
    this.ground.end(); this.pin.end();
  }

  private target(ctx: GameCtx, route: FlowField, px: number, pz: number, dt: number): boolean {
    const o = ctx.run.order!, drop = o.phase === 'toDrop', at = drop ? o.drop : o.pickup;
    if (o !== this.key || o.phase !== this.leg) { this.key = o; this.leg = o.phase; this.born = 0; this.tick = 0; this.a.len = this.b.len = 0; this.mix = 1; }
    this.born += dt;
    const e = clamp(this.born / 0.45, 0, 1), pop = 1 + 2.2 * Math.pow(e - 1, 3) + 1.2 * Math.pow(e - 1, 2); // overshoots, settles
    const R = drop ? (ctx.run.upgrades.includes('longarm') ? CFG.order.longArmRadius : CFG.order.dropRadius) : CFG.order.pickupRadius + 1;
    const left = drop ? clamp(o.timeLeft / o.timeLimit, 0, 1) : 1, cash = drop && o.spec.traits.includes('cash');
    this.ground.raw(M.target, FLAT, at.x, 0.05, at.z, VIEW.yaw + Math.PI, R * 1.3, R * 1.3, 0, PINK.r, PINK.g, PINK.b, left, cash ? clamp(o.stopTimer / CFG.order.cashStop, 0, 1) : 0, Math.max(0.01, pop), left < 0.25 ? 1 : 0);
    const d = Math.hypot(at.x - px, at.z - pz), near = clamp((d - R) / 10, 0, 1);
    for (let i = 0; i < 4; i++) { // hoops climb off the ring and fade out
      const u = (this.t * 0.45 + i / 4) % 1, w = R * (0.92 - u * 0.5);
      this.ground.add(M.hoop, FLAT, at.x, 0.3 + u * 7, at.z, 0, w, w, 0, PINK, PINK, (1 - u) * near * 0.45 * e);
    }
    const hop = Math.abs(Math.sin(this.t * 3.1)), sq = 1 - 0.16 * Math.pow(1 - hop, 6), s = (1.5 + near * 0.55) * Math.max(0.01, pop);
    this.pin.add(M.pin, FACE, at.x, 5.4 + hop * 1.7 + near * 1.5, at.z, 0, s / sq, s * 1.25 * sq, 0, PINK, PAPER, left < 0.25 && Math.sin(this.t * 16) > 0 ? 1 : 0);
    this.chevrons(route, px, pz, at.x, at.z, R, dt);
    return cash;
  }

  private chevrons(route: FlowField, px: number, pz: number, tx: number, tz: number, R: number, dt: number): void {
    this.tick -= dt;
    if (this.tick <= 0) {
      this.tick = 0.1; const old = this.a; this.a = this.b; this.b = old;
      this.sample(route, px, pz, tx, tz, this.b); this.mix = this.a.len > 1 ? 0 : 1;
    }
    this.mix = Math.min(1, this.mix + dt / 0.1);
    if (this.b.len < 4) return;
    this.b.at(2, this.q); this.b.at(0, this.p);
    const dx = this.q.x - this.p.x, dz = this.q.z - this.p.z, l = Math.hypot(dx, dz) || 1, along = clamp(((px - this.lx) * dx + (pz - this.lz) * dz) / l, -3, 3);
    this.a.gone += along; this.b.gone += along;
    // Marks stay put on the road while a slow current carries them toward the target.
    this.flow = (((this.flow - along + dt * 4.5) % GAP) + GAP) % GAP;
    const end = this.b.len - this.b.gone - R - 1.5;
    for (let u = FROM - GAP + this.flow; u < Math.min(TO, end); u += GAP) {
      const f = clamp((u - FROM + 2) / 4, 0, 1) * clamp((TO - u) / 14, 0, 1) * clamp((end - u) / 3, 0, 1);
      if (f <= 0.02) continue;
      this.point(u, this.p); this.point(u + 1.2, this.q);
      const s = 0.75 + 0.4 * f, beat = 1 + 0.14 * Math.max(0, Math.sin(this.t * 7 - u * 0.45));
      this.ground.add(M.chevron, FLAT, this.p.x, 0.05, this.p.z, Math.atan2(this.q.x - this.p.x, this.q.z - this.p.z), 1.2 * s * beat, 1.05 * s * beat, 0, PINK, PAPER, f);
    }
  }

  private point(u: number, out: { x: number; z: number }): void {
    this.b.at(u, out); if (this.mix >= 1) return;
    const x = out.x, z = out.z; this.a.at(u, out); out.x = lerp(out.x, x, this.mix); out.z = lerp(out.z, z, this.mix);
  }

  /** Hops down the flow field, resamples every metre, then rounds the corners off. */
  private sample(route: FlowField, px: number, pz: number, tx: number, tz: number, out: Path): void {
    const { x, z } = this.raw; let cx = px, cz = pz, n = 0, over = 0;
    x[n] = cx; z[n++] = cz;
    for (let hop = 0; hop < 12 && n < N; hop++) {
      let last = false;
      if (route.metres(cx, cz) <= 10 || !route.next(cx, cz, this.p, 4)) { this.p.x = tx; this.p.z = tz; last = true; }
      const dx = this.p.x - cx, dz = this.p.z - cz, l = Math.hypot(dx, dz);
      if (l < 0.5 && !last) break;
      let u = 1 - over; for (; u <= l && n < N; u++) { x[n] = cx + (dx / l) * u; z[n++] = cz + (dz / l) * u; }
      over = l - (u - 1); cx = this.p.x; cz = this.p.z;
      if (last) break;
    }
    for (let i = 0; i < n; i++) {
      const w = Math.min(5, i, n - 1 - i); let sx = 0, sz = 0;
      for (let k = -w; k <= w; k++) { sx += x[i + k]; sz += z[i + k]; }
      out.x[i] = sx / (2 * w + 1); out.z[i] = sz / (2 * w + 1);
    }
    out.len = n; out.gone = 0;
  }

  private threats(ctx: GameCtx, px: number, pz: number, dt: number): void {
    this.bust += (ctx.run.bust - this.bust) * damp(14, dt);
    if (this.bust > 0.01) { const s = 3.1 + 0.15 * Math.sin(this.t * 18) * this.bust; this.ground.add(M.bust, FLAT, px, 0.05, pz, VIEW.yaw + Math.PI, s, s, 0, BLUE, PAPER, this.bust); }
    let charging = false;
    for (const c of ctx.chasers) {
      if (c.dead) continue;
      if (c.kind === 'dogs' && c.state === 'sleep') {
        const f = clamp((30 - Math.hypot(c.x - px, c.z - pz)) / 12, 0, 1);
        if (f > 0) this.ground.add(M.wake, FLAT, c.x, 0.05, c.z, 0, 5, 5, 0, PAPER, PAPER, f * 0.6);
      } else if (c.kind === 'uncle' && c.state === 'chase' && c.alert > 0.9) {
        charging = true; this.lane = Math.min(1, this.lane + dt * 8);
        const L = 12 * this.lane, h = lerpAngle(c.ph, c.h, FRAME.mix), s = Math.sin(h), k = Math.cos(h);
        this.ground.add(M.lane, FLAT, lerp(c.px, c.x, FRAME.mix) + s * (L + 2), 0.05, lerp(c.pz, c.z, FRAME.mix) + k * (L + 2), h, 1.5, L, 0, RED, RED, 0.9 * this.lane);
      }
    }
    if (!charging) this.lane = 0;
  }
}
