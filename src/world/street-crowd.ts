import * as THREE from 'three';
import { FRAME } from './frame';
import { lerp, lerpAngle } from '../game/math';
import { across, downward } from '../game/view';
import { applyPrint } from '../render/print';
import { castCoarse, coarse } from '../render/models-lod';
import { BONES, buildKit, type KitKey } from '../render/models-kit';
import { tinted } from '../render/models-sculpt';

/** What the renderer needs to know about one person. */
export interface Walker {
  x: number; y: number; z: number; h: number;
  /** where they stood one step ago: they are drawn in between */
  px: number; py: number; pz: number;
  /** how they stood one step ago: heading, tilt, roll, legs, left arm, right arm, head. A waving arm covers a hand's breadth in a step */
  was: Float64Array;
  /** pitch about the hips: positive falls forward */
  tilt: number;
  roll: number;
  legs: number; armL: number; armR: number; headYaw: number;
  look: number; // which of the three sculpted people
  tint: THREE.Color;
  shown: boolean;
  /** well out of shot when last drawn: keeps walking, but nobody needs to swing its arms */
  off?: boolean;
}

const LOOKS: KitKey[] = ['pedestrian', 'pedestrian2', 'pedestrian3'];
const PART: Record<string, number> = { body: 0, head: 1, armL: 2, armR: 3, legL: 4, legR: 5 };
const SCALE = 1.18;

/** Limbs swing in the vertex shader, so a whole crowd is three draw calls instead of twenty-six skinned rigs. */
const HEAD = /* glsl */ `
  attribute vec4 aPart; attribute vec4 aAnim; attribute vec3 aInk; attribute float aPanel;
  vec3 limb(vec3 p, float isPoint) {
    float a = aPart.w < 1.5 ? 0.0 : aPart.w < 2.5 ? aAnim.y : aPart.w < 3.5 ? aAnim.z : aPart.w < 4.5 ? aAnim.x : -aAnim.x;
    vec3 q = p - aPart.xyz * isPoint;
    if (aPart.w > 0.5 && aPart.w < 1.5) { float c = cos(aAnim.w), s = sin(aAnim.w); q = vec3(c * q.x + s * q.z, q.y, -s * q.x + c * q.z); }
    else { float c = cos(a), s = sin(a); q = vec3(q.x, c * q.y - s * q.z, s * q.y + c * q.z); }
    return q + aPart.xyz * isPoint;
  }`;

function rigged<T extends THREE.Material>(m: T, lit: boolean): T {
  const inner = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    inner.call(m, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <begin_vertex>', 'vec3 transformed = limb(position, 1.0);');
    if (lit) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = limb(normal, 0.0);').replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= mix(vec3(1.0), aInk, aPanel);');
  };
  const key = `crowd-${lit}`;
  m.customProgramCacheKey = () => key;
  return m;
}

function sculpt(key: KitKey): THREE.BufferGeometry {
  const kit = buildKit(key), white = new THREE.Color(1, 1, 1);
  const pos: number[] = [], nor: number[] = [], col: number[] = [], part: number[] = [], panel: number[] = [];
  for (const [name, , pivot] of BONES.pedestrian) {
    if (!(name in PART) || !kit[name]) continue;
    const g = kit[name].raw(), n = g.attributes.position?.count ?? 0;
    if (!n) continue;
    const c = tinted(g.attributes.color, white), p = g.attributes.position, q = g.attributes.normal, a = g.attributes.color;
    for (let i = 0; i < n; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(q.getX(i), q.getY(i), q.getZ(i));
      col.push(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]); part.push(pivot[0], pivot[1], pivot[2], PART[name]); panel.push(a.getW(i) < 0.5 ? 1 : 0);
    }
  }
  // The coarse twin for the sun, limb by limb so it swings with the rest.
  const full = pos.length / 3, tag = new Float32Array(full * 4); for (let i = 0; i < full; i++) tag[i * 4] = part[i * 4 + 3];
  const low = coarse(pos, 0.13, tag), pivots = BONES.pedestrian.filter(([name]) => name in PART);
  for (const v of low.pos) pos.push(v);
  for (const b of low.bone) { const p = pivots.find(([name]) => PART[name] === b)![2]; part.push(p[0], p[1], p[2], b); nor.push(0, 1, 0); col.push(1, 1, 1); panel.push(0); }
  const g = new THREE.BufferGeometry(); g.setDrawRange(0, full); g.userData.cast = low.bone.length;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 4));
  g.setAttribute('aPanel', new THREE.Float32BufferAttribute(panel, 1));
  return g;
}

/** Marks only the first n instances for upload; the rest of the buffer is stale and never drawn. */
export function sendFirst(a: THREE.InstancedBufferAttribute, n: number): void { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }

export class Crowd {
  readonly group = new THREE.Group();
  private meshes: { mesh: THREE.InstancedMesh; anim: THREE.InstancedBufferAttribute; ink: THREE.InstancedBufferAttribute }[] = [];
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ');
  private p = new THREE.Vector3(); private s = new THREE.Vector3(SCALE, SCALE, SCALE); private hip = new THREE.Vector3();

  constructor(max: number) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    applyPrint(mat, { dots: 'none' });
    rigged(mat, true);
    const depth = rigged(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), false);
    for (const look of LOOKS) {
      const g = sculpt(look);
      const anim = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), ink = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
      anim.setUsage(THREE.DynamicDrawUsage); ink.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aAnim', anim); g.setAttribute('aInk', ink);
      const mesh = new THREE.InstancedMesh(g, mat, max);
      castCoarse(mesh, g.drawRange.count, g.userData.cast as number); mesh.customDepthMaterial = depth; mesh.castShadow = true; mesh.frustumCulled = false; mesh.count = 0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(mesh); this.meshes.push({ mesh, anim, ink });
    }
  }

  draw(list: readonly Walker[], cx: number, cz: number): void {
    for (const k of this.meshes) k.mesh.count = 0;
    const tall = FRAME.tall; // an upright phone sees twice as far up the street
    for (let n = 0; n < list.length; n++) {
      const w = list[n], side = Math.abs(across(w.x - cx, w.z - cz)), down = downward(w.x - cx, w.z - cz);
      w.off = side > 70 || down > 34 * tall + 8 || down < -48 * tall - 8;
      if (!w.shown || side > 62 || down > 34 * tall || down < -48 * tall) continue;
      const k = this.meshes[w.look], i = k.mesh.count++;
      // Between the last two steps, like everything else that moves; nobody covers half a metre in one, so that was a respawn.
      const dx = w.px - w.x, dz = w.pz - w.z, back = dx * dx + dz * dz > 0.25 ? 0 : 1 - FRAME.mix, { was } = w;
      this.e.set(lerp(w.tilt, was[1], back), lerpAngle(w.h, was[0], back), lerp(w.roll, was[2], back)); this.q.setFromEuler(this.e);
      // Turn about the hips, not the soles.
      const lift = 0.85 * SCALE;
      this.hip.set(0, -lift, 0).applyQuaternion(this.q);
      this.p.set(w.x + dx * back + this.hip.x, w.y + (w.py - w.y) * back + lift + this.hip.y, w.z + dz * back + this.hip.z);
      k.mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.s));
      k.anim.setXYZW(i, lerp(w.legs, was[3], back), lerp(w.armL, was[4], back), lerp(w.armR, was[5], back), lerp(w.headYaw, was[6], back));
      k.ink.setXYZ(i, w.tint.r, w.tint.g, w.tint.b);
    }
    for (const k of this.meshes) { const n = k.mesh.count; k.mesh.visible = n > 0; if (n) { sendFirst(k.mesh.instanceMatrix, n); sendFirst(k.anim, n); sendFirst(k.ink, n); } }
  }
}
