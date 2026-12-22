import * as THREE from 'three';
import { COLOURS } from '../game/config';
import { inkMaterial, printMaterial } from './print';
import { pacer } from './breathe';
import { readKit } from './models-file';
import { baseKind, BONES, buildKit, KIT_KEYS, type KitKey } from './models-kit';
import { buildProp, PROP_KINDS } from './models-props';
import { castCoarse, coarse, sunMaterial } from './models-lod';
import { tinted } from './models-sculpt';

export type RigKind = 'player' | 'cop' | 'rival' | 'uncle' | 'dog' | 'car' | 'auto' | 'bus' | 'tempo' | 'cyclist' | 'bike' | 'pedestrian' | 'cow' | 'train';
export type PropKind = 'crate' | 'cone' | 'chair' | 'drum' | 'pot' | 'barrier' | 'fruitcart' | 'chaistall' | 'umbrella' | 'bench' | 'signal' | 'lamp' | 'palm' | 'banyan' | 'bush' | 'deliverybag' | 'biscuits' | 'bone';

export interface RigPose {
  speed: number; // forward m/s
  steer: number; // -1..1, positive is right
  lean: number;  // radians, positive leans right
  slip: number;  // sideways m/s
  /** 0 normal, 1 wrecked on its side */
  wreck: number;
  /** chase intensity 0..1; the cop's beacon, the uncle's headlights and the dogs' gait use it */
  alert: number;
  /** pedestrians, dogs: seated or lying down */
  rest: boolean;
}
export const REST_POSE: RigPose = { speed: 0, steer: 0, lean: 0, slip: 0, wreck: 0, alert: 0, rest: false };

/** A poseable model. The caller owns root.position and root.rotation.y; everything else is the rig's job. */
export interface Rig { readonly kind: RigKind; readonly root: THREE.Group; update(pose: RigPose, dt: number): void }

/** GLB meshes named `kind__part` (or `prop__kind`), in rig space, with rgba vertex colour. Alpha 0 marks a tintable panel. */
const glb = new Map<string, THREE.BufferGeometry>();

/** The build ships the kit gzipped (a third of the size), because hosts do not compress .glb files. The plain file is the way back. */
async function fetchKit(): Promise<ArrayBuffer> {
  const dir = `${import.meta.env.BASE_URL}models/`, get = async (name: string) => { const r = await fetch(dir + name); if (!r.ok) throw new Error(name); return r.arrayBuffer(); };
  if (import.meta.env.PROD) try {
    const b = await get('kit.pack'), head = new Uint8Array(b, 0, 2);
    if (head[0] !== 0x1f || head[1] !== 0x8b) return b; // the host already unpacked it
    return await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  } catch { /* old browser or missing pack */ }
  return get('kit.glb');
}

/** Loads the GLB kit. Always resolves: whatever is missing falls back to the code-built shape. */
export async function loadModels(): Promise<void> {
  // Phones have no Impact, so the painted boards fall back to our own display face; it has to be here before they are painted.
  const face = Promise.race([document.fonts.load('88px "Passion One"').catch(() => []), new Promise((ok) => setTimeout(ok, 1500))]);
  try {
    const file = await Promise.race([fetchKit(), new Promise<never>((_, no) => setTimeout(() => no(new Error('kit timed out')), 8000))]);
    for (const [name, g] of readKit(file)) glb.set(name, g);
  } catch { /* the code-built kit is complete on its own */ }
  await face;
  // Sculpt everything now, so nothing hitches when a new face turns up mid-chase, but in slices, so the loading screen keeps moving.
  const pause = pacer();
  for (const k of KIT_KEYS) { base(k); await pause(); }
  for (const k of PROP_KINDS) { propGeometry(k); await pause(); }
  glb.clear(); // the fused copies are the ones in use
}

interface Base { full: number; cast: number; geo: THREE.BufferGeometry; ink: THREE.BufferAttribute; sphere: THREE.Sphere }
const bases = new Map<KitKey, Base>();
const skins = new Map<string, Base>();

/** All parts of a model fused into one skinned geometry, one rigid bone per part: a whole rig is one draw call. */
function base(key: KitKey): Base {
  const found = bases.get(key);
  if (found) return found;
  const bones = BONES[baseKind(key)], fromFile = bones.some(([n]) => glb.has(`${key}__${n}`));
  // The parcel carries the brand mark, which changed after the kit was baked, so it is always sculpted from code.
  const code = !fromFile || key === 'player' ? buildKit(key) : null;
  const parts: [THREE.BufferGeometry, number][] = [];
  let n = 0;
  bones.forEach(([name], i) => {
    const g = code && (!fromFile || name === 'box') ? code[name].raw() : glb.get(`${key}__${name}`);
    if (g?.attributes.position.count) { parts.push([g, i]); n += g.attributes.position.count; }
  });
  let pos = new Float32Array(n * 3), si = new Uint8Array(n * 4), o = 0;
  const full = n, nor0 = new Float32Array(n * 3), ink0 = new Float32Array(n * 4);
  for (const [g, bone] of parts) {
    const { position: p, normal: q, color: c } = g.attributes;
    for (let i = 0; i < p.count; i++, o++) {
      pos[o * 3] = p.getX(i); pos[o * 3 + 1] = p.getY(i); pos[o * 3 + 2] = p.getZ(i);
      nor0[o * 3] = q.getX(i); nor0[o * 3 + 1] = q.getY(i); nor0[o * 3 + 2] = q.getZ(i);
      ink0[o * 4] = c.getX(i); ink0[o * 4 + 1] = c.getY(i); ink0[o * 4 + 2] = c.getZ(i); ink0[o * 4 + 3] = c.itemSize === 4 ? c.getW(i) : 1;
      si[o * 4] = bone;
    }
  }
  const big = key === 'bus' || key === 'train', low = coarse(pos, big ? 0.24 : key === 'dog' ? 0.11 : 0.15, si), cast = low.bone.length;
  const grow = <T extends Float32Array | Uint8Array>(a: T, size: number): T => { const r = new (a.constructor as new (k: number) => T)(size); r.set(a); return r; };
  n += cast; pos = grow(pos, n * 3); si = grow(si, n * 4); pos.set(low.pos, full * 3); low.bone.forEach((b, i) => { si[(full + i) * 4] = b; });
  const nor = grow(nor0, n * 3), ink = grow(ink0, n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) sw[i * 4] = 1;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  geo.computeBoundingSphere();
  const sphere = geo.boundingSphere!.clone(); sphere.radius += 0.8;
  const made = { full, cast, geo, ink: new THREE.BufferAttribute(ink, 4), sphere }; bases.set(key, made);
  return made;
}

/** A tint of a model: its own colours, everything else shared. */
function skin(key: KitKey, colour: number): Base {
  const id = `${key}-${colour}`, found = skins.get(id);
  if (found) return found;
  const b = base(key), geo = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) geo.setAttribute(k, b.geo.attributes[k]);
  geo.setAttribute('color', new THREE.BufferAttribute(tinted(b.ink, new THREE.Color(colour)), 3));
  const made = { full: b.full, cast: b.cast, geo, ink: b.ink, sphere: b.sphere }; skins.set(id, made);
  return made;
}

/** Repaints the player's scooter, helmet and box lid in place. The box mark, gloves and shoes stay Sijjy pink. */
export function paintPlayer(l: { body: number; dark: number; helmet: number; stripe: number; lid: number; top: number }): void {
  const { geo, ink } = skin('player', DEFAULTS.player ?? 0xffffff), out = geo.attributes.color as THREE.BufferAttribute;
  const { position, skinIndex } = geo.attributes, names = BONES.player.map(([n]) => n), to = new THREE.Color();
  const from = [COLOURS.pink, 0xc9175a, COLOURS.offwhite].map((c) => new THREE.Color(c));
  for (let i = 0; i < ink.count; i++) {
    const hue = from.findIndex((c) => Math.abs(ink.getX(i) - c.r) + Math.abs(ink.getY(i) - c.g) + Math.abs(ink.getZ(i) - c.b) < 0.03);
    if (hue < 0) continue;
    const bone = names[skinIndex.getX(i)], y = position.getY(i);
    const c = bone === 'head' ? (hue === 2 ? l.stripe : l.helmet) : bone === 'box' ? (y < 1.53 || position.getZ(i) < -1.31 ? null : hue === 2 ? l.top : hue === 0 && y < 1.69 ? l.lid : null)
      : bone === 'chassis' || bone === 'front' ? (hue === 0 ? l.body : hue === 1 ? l.dark : null) : null;
    if (c === null) continue;
    to.set(c); out.setXYZ(i, to.r, to.g, to.b);
  }
  out.needsUpdate = true;
}

/** A damped spring; k is stiffness, c damping. */
class Spring {
  x = 0; v = 0;
  constructor(private k: number, private c: number) {}
  step(to: number, dt: number): number {
    for (let t = Math.min(dt, 0.1); t > 0; t -= 1 / 90) { const h = Math.min(t, 1 / 90); this.v += ((to - this.x) * this.k - this.v * this.c) * h; this.x += this.v * h; }
    return this.x;
  }
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const DOG_COATS = [COLOURS.dog, 0xf0d3a4, 0xe0b483, 0xc9a07a, 0xe8b06a];
const SHIRTS = [COLOURS.mint, COLOURS.lilac, COLOURS.mustard, COLOURS.peach, COLOURS.sky, COLOURS.terracotta];
const DEFAULTS: Partial<Record<RigKind, number>> = { car: COLOURS.lilac, auto: COLOURS.marigold, bus: COLOURS.terracotta, tempo: COLOURS.mustard, bike: COLOURS.mint, cyclist: COLOURS.sea };
const RADIUS: Partial<Record<RigKind, number>> = { player: 0.31, rival: 0.31, cop: 0.36, bike: 0.33, cyclist: 0.36, car: 0.33, uncle: 0.34, auto: 0.27, bus: 0.5, tempo: 0.36 };
/** Exaggeration on top of real size: the cast has to read at 24 px per metre. */
const SCALE: Partial<Record<RigKind, number>> = { player: 1.12, rival: 1.12, cop: 1.12, dog: 1.12, pedestrian: 1.08, bike: 1.05, cyclist: 1.05 };
let made = 0;

abstract class BaseRig implements Rig {
  readonly root = new THREE.Group();
  protected readonly b: Record<string, THREE.Bone> = {};
  protected readonly rest: Record<string, THREE.Vector3> = {};
  protected t: number;
  /** 0 at rest; positive squashes the model down */
  protected squash = new Spring(260, 15);
  protected pitch = new Spring(120, 12);
  protected roll = new Spring(150, 13);
  private lastY = 0; private vy = 0; private lastSpeed = 0;
  protected accel = 0;
  protected readonly seed: number;

  constructor(readonly kind: RigKind, key: KitKey, colour: number) {
    this.seed = (made++ * 0.618) % 1; this.t = this.seed * 20;
    const { geo, sphere, full, cast } = skin(key, colour), bones: THREE.Bone[] = [], inv: THREE.Matrix4[] = [];
    let first: THREE.Bone | null = null;
    for (const [name, parent, p] of BONES[kind]) {
      const bone = new THREE.Bone(), o = parent ? BONES[kind].find((q) => q[0] === parent)![2] : [0, 0, 0];
      bone.position.set(p[0] - o[0], p[1] - o[1], p[2] - o[2]);
      if (parent) this.b[parent].add(bone); else first = bone;
      this.b[name] = bone; this.rest[name] = bone.position.clone();
      bones.push(bone); inv.push(new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2]));
    }
    // The colour is a hair off white so skinned rigs keep a material, and a compiled program, to themselves.
    const mesh = new THREE.SkinnedMesh(geo, printMaterial({ dots: 'none', color: 0xfffffe }));
    mesh.add(first!); mesh.bind(new THREE.Skeleton(bones, inv), new THREE.Matrix4());
    mesh.boundingSphere = sphere; mesh.castShadow = true; mesh.customDepthMaterial = sunMaterial('skinned'); castCoarse(mesh, full, cast);
    first!.visible = false; // nothing hangs on these bones until spot() does, so neither the camera nor the sun need look through them
    mesh.scale.setScalar(SCALE[kind] ?? 1);
    this.root.add(mesh);
  }

  /** Flat spot-ink extra pinned to a bone; position in rig space. */
  protected spot(bone: string, g: THREE.BufferGeometry, colour: number, at: [number, number, number], opacity = 1): THREE.Mesh {
    const p = BONES[this.kind].find((q) => q[0] === bone)![2], m = new THREE.Mesh(g, inkMaterial(colour, opacity));
    m.position.set(at[0] - p[0], at[1] - p[1], at[2] - p[2]); m.visible = false;
    this.b[bone].add(m); this.b.chassis.visible = true; return m;
  }

  update(p: RigPose, dt: number): void {
    if (dt > 0) {
      this.t += dt;
      const y = this.root.position.y, vy = (y - this.lastY) / dt;
      if (this.vy < -2 && vy > this.vy * 0.4) this.squash.v += clamp(-this.vy, 0, 12) * 0.55; // landed
      this.vy = Math.abs(y - this.lastY) > 2 ? 0 : vy; this.lastY = y;
      const a = (p.speed - this.lastSpeed) / dt; this.lastSpeed = p.speed;
      if (Math.abs(a) > 160 && Math.abs(a) * dt > 3) this.squash.v += 2.6; // hit something
      this.accel += (clamp(a, -40, 40) - this.accel) * ease(14, dt);
      this.squash.step(0, dt);
    }
    this.pose(p, dt);
  }
  /** Volume-keeping squash on the chassis. */
  protected squish(amount = 1): void { const s = clamp(this.squash.x * amount, -0.25, 0.4); this.b.chassis.scale.set(1 + s * 0.5, 1 - s, 1 + s * 0.5); }
  protected abstract pose(p: RigPose, dt: number): void;
}

/** Anything on two wheels with somebody on it. */
class BikeRig extends BaseRig {
  private wobble = new Spring(170, 7); private wobbleP = new Spring(190, 8); private look = 0; private dir = 1; private spin = 0; private pedal = 0;
  private beacon: THREE.Mesh | null = null; private halo: THREE.Mesh | null = null;
  constructor(kind: RigKind, key: KitKey, colour: number) {
    super(kind, key, colour);
    if (kind === 'cop') {
      this.beacon = this.spot('chassis', new THREE.SphereGeometry(0.17, 10, 7).scale(1, 0.9, 1), COLOURS.beacon, [0, 1.56, -1.12]);
      this.halo = this.spot('chassis', new THREE.RingGeometry(0.3, 0.46, 18).rotateX(-Math.PI / 2), COLOURS.beacon, [0, 1.6, -1.12], 0.75);
      this.beacon.visible = true;
    }
  }
  protected pose(p: RigPose, dt: number): void {
    const { b, rest, t } = this, r = RADIUS[this.kind]!, fast = clamp(Math.abs(p.speed) / 14, 0, 1), w = clamp(p.wreck, 0, 1), up = 1 - w;
    const drift = Math.atan2(p.slip, Math.max(4, Math.abs(p.speed)));
    this.roll.step(p.lean + p.slip * 0.012, dt); this.pitch.step(clamp(-this.accel * 0.007, -0.16, 0.16), dt);
    const lean = this.roll.x, c = b.chassis;
    // Falls on whichever side it was leaning.
    if (w < 0.05) this.dir = lean < 0 ? -1 : 1;
    const bounce = Math.sin(w * Math.PI) * 0.7, hum = Math.sin(t * 47) * 0.006 * (1 - fast) + Math.sin(t * 19 + Math.sin(t * 7)) * 0.018 * fast;
    c.position.set(this.dir * w * 0.3, hum * up + w * 0.2 + bounce, 0);
    c.rotation.set(this.pitch.x * up, w * this.dir * 0.5, lean * up + w * this.dir * 1.42);
    this.squish();
    this.spin += (w > 0.5 ? 15 : p.speed / r) * dt;
    b.wheelR.rotation.x = this.spin; b.wheelF.rotation.x = this.spin;
    b.front.rotation.y = -p.steer * 0.42 * (1 - fast * 0.35) * up + drift * -0.5 * up + w * 0.7;
    b.wheelR.position.y = rest.wheelR.y - this.pitch.x * 0.1;
    // The rider stays more upright than the machine, hangs off in a slide and looks where they are going.
    const rd = b.rider;
    rd.rotation.set(-this.pitch.x * 1.3 + fast * 0.1 + (this.kind === 'player' ? p.alert * 0.24 : 0) + w * 0.4, -drift * 0.3, -lean * 0.55 * up + drift * 0.25);
    rd.position.set(rest.rider.x - (lean * 0.1 + drift * 0.12) * up, rest.rider.y + Math.max(0, -this.squash.x) * 0.5 + hum * 1.6 + w * 0.12, rest.rider.z - this.pitch.x * 0.3);
    this.look += (clamp(p.steer * 0.45 + drift * 1.1, -1, 1) - this.look) * ease(9, dt);
    b.head.rotation.set(this.pitch.x * -0.5 + Math.sin(t * 11) * 0.02 * fast, -this.look * up, -lean * 0.35 * up + w * 0.5);
    if (b.box) {
      this.wobble.step(lean * 0.5 + drift * 0.55, dt); this.wobbleP.step(clamp(this.accel * 0.006, -0.12, 0.12), dt);
      b.box.rotation.set(-this.wobbleP.x, 0, (this.wobble.x - lean * 0.5) * -0.7 + Math.sin(t * 23) * 0.012 * fast);
      const s = clamp(this.squash.x, -0.2, 0.3); b.box.position.y = rest.box.y + Math.max(0, this.wobbleP.x * 0.3) - s * 0.2; b.box.scale.set(1 + s * 0.3, 1 - s * 0.5, 1 + s * 0.3);
    }
    if (b.legL) {
      this.pedal += p.speed * 1.1 * dt; b.legL.rotation.x = Math.sin(this.pedal) * 0.32; b.legR.rotation.x = -Math.sin(this.pedal) * 0.32;
      rd.rotation.z += Math.sin(this.pedal) * 0.05;
    }
    if (this.beacon && this.halo) {
      const on = p.alert > 0.02 && w < 0.5, f = (t * 3.2) % 1;
      this.halo.visible = on && f < 0.62; this.halo.scale.setScalar(0.7 + f * 1.9); this.beacon.scale.setScalar(on ? 1.05 + 0.35 * (f < 0.5 ? 1 : 0) : 0.8);
    }
  }
}

/** Cars, autos, buses, tempos and one very angry hatchback. */
class CarRig extends BaseRig {
  private spin = 0; private steer = 0; private lamps: THREE.Mesh[] = []; private steam: THREE.Mesh[] = [];
  constructor(kind: RigKind, key: KitKey, colour: number) {
    super(kind, key, colour);
    if (kind === 'uncle') {
      const disc = new THREE.CylinderGeometry(0.21, 0.21, 0.06, 12).rotateX(Math.PI / 2), beam = new THREE.CircleGeometry(4.6, 10, -Math.PI / 2 - 0.2, 0.4).rotateX(-Math.PI / 2);
      for (const k of [1, -1]) this.lamps.push(this.spot('body', disc, 0xfff1a8, [k * 0.587, 0.72, 1.8]), this.spot('chassis', beam, 0xfff1a8, [k * 0.58, 0.09, 1.7], 0.38));
      const puff = new THREE.IcosahedronGeometry(0.15, 1);
      for (let i = 0; i < 3; i++) this.steam.push(this.spot('chassis', puff, COLOURS.cream, [0, 1.2, 1.2]));
    }
  }
  protected pose(p: RigPose, dt: number): void {
    const { b, rest, t } = this, heavy = this.kind === 'bus' ? 0.35 : this.kind === 'auto' ? 1.5 : 1, w = clamp(p.wreck, 0, 1), fast = clamp(Math.abs(p.speed) / 12, 0, 1);
    this.steer += (p.steer - this.steer) * ease(10, dt);
    this.roll.step(-this.steer * 0.11 * fast * heavy - p.slip * 0.01, dt); this.pitch.step(clamp(-this.accel * 0.006, -0.09, 0.09) * heavy, dt);
    this.spin += (w > 0.5 ? 2.4 : p.speed / RADIUS[this.kind]!) * dt;
    b.wheelF.rotation.set(this.spin, 0, 0, 'YXZ'); b.wheelR.rotation.x = this.spin; b.wheelF.rotation.y = -this.steer * 0.45;
    if (this.kind === 'auto') b.wheelF2.rotation.y = -this.steer * 0.45; else { b.wheelF2.rotation.set(this.spin, 0, 0, 'YXZ'); b.wheelF2.rotation.y = -this.steer * 0.45; }
    const c = b.chassis, putter = this.kind === 'auto' || this.kind === 'tempo' ? Math.sin(t * 43 + this.seed * 9) * 0.012 : 0;
    c.position.set(0, w * 0.75 + Math.sin(w * Math.PI) * 0.6, 0); c.rotation.set(0, 0, w * 1.5); this.squish(0.6);
    let shake = 0, hop = 0;
    if (this.kind === 'uncle') {
      const rage = clamp(p.alert, 0, 1) * (1 - w); shake = Math.sin(t * 58) * 0.035 * rage; hop = Math.abs(Math.sin(t * 13)) * 0.09 * rage * rage;
      const flash = rage > 0.6 && (t * 5) % 1 < 0.55; for (const l of this.lamps) l.visible = flash;
      b.arm.rotation.set(Math.sin(t * 17) * 0.55 * (0.25 + rage), 0, Math.sin(t * 17 + 1) * 0.2 * rage);
      b.head.rotation.set(Math.sin(t * 15) * 0.16 * rage, clamp(-this.steer, -1, 1) * 0.5, Math.sin(t * 21) * 0.14 * rage); b.head.position.x = rest.head.x - 0.12 * rage;
      this.steam.forEach((m, i) => { const f = (t * 1.7 + i / 3) % 1; m.visible = rage > 0.45; m.position.set((i - 1) * 0.42, 1.0 + f * 1.3, 1.45 - f * 0.9); m.scale.setScalar(Math.sin(f * Math.PI) * 1.5 + 0.05); });
    }
    b.body.position.set(shake, rest.body.y + hop + putter + Math.sin(t * 9 + this.seed * 6) * 0.012 * fast, 0);
    b.body.rotation.set(this.pitch.x, shake * 0.3, this.roll.x + shake * 0.6);
  }
}

class DogRig extends BaseRig {
  private ph = this.seed * 6.28; private low = 0; private ears = new Spring(140, 7); private turn = 0;
  protected pose(p: RigPose, dt: number): void {
    const { b, rest, t } = this, v = Math.abs(p.speed), w = clamp(p.wreck, 0, 1), run = clamp(v / 7, 0, 1), go = clamp(v / 1.2, 0, 1);
    this.ph += (4 + v * 1.55) * go * dt; this.low += ((p.rest && v < 1 ? 1 : 0) - this.low) * ease(7, dt);
    const lie = this.low, st = 1 - lie, g = this.ph, amp = go * (0.45 + run * 0.6) * st, breathe = Math.sin(t * 2.4) * 0.012;
    this.turn += (p.steer - this.turn) * ease(8, dt);
    // Gallop: the back legs drive, the spine rocks, everybody is briefly in the air.
    b.fl.rotation.x = Math.sin(g) * amp - lie * 1.45; b.fr.rotation.x = Math.sin(g + 0.55 + (1 - run) * 2.5) * amp - lie * 1.35;
    b.bl.rotation.x = Math.sin(g + 2.6) * amp + lie * 1.4 ; b.br.rotation.x = Math.sin(g + 3.1 + (1 - run) * 2.6) * amp + lie * 1.3;
    b.body.position.y = rest.body.y + Math.max(0, Math.sin(g + 0.8)) * 0.17 * run * st - lie * 0.36 + breathe;
    b.body.rotation.set(Math.sin(g + 1.5) * 0.17 * run * st, 0, this.turn * 0.25 * run + lie * 0.12);
    const c = b.chassis; c.rotation.set(0, 0, w * 1.5); c.position.y = w * 0.2 + Math.sin(w * Math.PI) * 0.6; this.squish(1.2);
    this.ears.step(Math.sin(g + 2) * 0.5 * run - run * 0.55, dt);
    b.earL.rotation.set(this.ears.x, 0, -0.1 + lie * -0.3); b.earR.rotation.set(this.ears.x, 0, 0.1 + lie * 0.3 + (Math.sin(t * 0.9 + this.seed * 6) > 0.97 ? 0.4 : 0));
    b.head.rotation.set(-Math.sin(g + 1.5) * 0.14 * run + lie * 0.42 - p.alert * 0.1 * st, -this.turn * 0.5 + Math.sin(t * 0.7 + this.seed * 9) * 0.3 * lie, 0); b.head.position.y = rest.head.y - lie * 0.06;
    const bark = p.alert > 0.2 ? Math.max(0, Math.sin(t * 13 + this.seed * 9)) : 0; b.jaw.rotation.x = (0.2 * run + bark * 0.5) * st; b.jaw.position.y = rest.jaw.y - bark * 0.03;
    b.tail.rotation.set(-0.3 * run + lie * -0.9, Math.sin(t * (lie > 0.5 ? 3 : 15) + this.seed * 6) * (0.55 - run * 0.2) * (lie > 0.5 ? 0.3 : 1), 0);
  }
}

class WalkerRig extends BaseRig {
  private ph = this.seed * 6.28; private low = 0; private panic = 0;
  protected pose(p: RigPose, dt: number): void {
    const { b, rest, t } = this, v = Math.abs(p.speed), go = clamp(v / 0.8, 0, 1), run = clamp((v - 1.8) / 2.5, 0, 1), w = clamp(p.wreck, 0, 1);
    this.ph += v * (3.6 - run) * dt; this.low += ((p.rest ? 1 : 0) - this.low) * ease(8, dt); this.panic += ((p.alert > 0.5 || run > 0.6 ? 1 : 0) - this.panic) * ease(10, dt);
    const sit = this.low, s = Math.sin(this.ph) * go * (1 - sit), a = 0.55 + run * 0.4;
    b.legL.rotation.x = s * a - sit * 1.45; b.legR.rotation.x = -s * a - sit * 1.45;
    b.armL.rotation.set(-s * a - sit * 0.5 - this.panic * 2.7, 0, 0.08 + this.panic * 0.3 + Math.sin(t * 22) * 0.25 * this.panic); b.armR.rotation.set(s * a - sit * 0.5 - this.panic * 2.7, 0, -0.08 - this.panic * 0.3 + Math.sin(t * 22 + 1) * 0.25 * this.panic);
    b.chassis.position.y = Math.abs(Math.cos(this.ph)) * 0.07 * go - sit * 0.38 + w * 0.2; b.chassis.rotation.set(w * -1.4, 0, Math.sin(this.ph) * 0.05 * go); this.squish();
    b.body.position.y = rest.body.y + Math.sin(t * 2 + this.seed * 6) * 0.008; b.body.rotation.set(run * 0.22, s * 0.14, 0);
    b.head.rotation.set(0, Math.sin(t * 0.6 + this.seed * 9) * 0.45 * (1 - go * 0.7), -Math.sin(this.ph) * 0.05 * go);
  }
}

class CowRig extends BaseRig {
  private ph = 0; private low = 0;
  protected pose(p: RigPose, dt: number): void {
    const { b, rest, t } = this, v = Math.abs(p.speed), go = clamp(v / 0.5, 0, 1);
    this.ph += v * 2.6 * dt; this.low += ((p.rest ? 1 : 0) - this.low) * ease(3, dt);
    const l = this.low, a = 0.4 * go * (1 - l);
    b.fl.rotation.x = Math.sin(this.ph) * a - l * 1.4; b.br.rotation.x = Math.sin(this.ph + 0.4) * a + l * 1.4; b.fr.rotation.x = -Math.sin(this.ph) * a - l * 1.4; b.bl.rotation.x = -Math.sin(this.ph + 0.4) * a + l * 1.4;
    b.body.position.y = rest.body.y - l * 0.5 + Math.sin(t * 1.4) * 0.012; b.body.rotation.z = Math.sin(this.ph) * 0.04 * go; this.squish(0.7);
    const chew = t * 5.5, turn = Math.sin(t * 0.31 + this.seed * 7);
    b.jaw.position.set(Math.sin(chew) * 0.045, rest.jaw.y - Math.abs(Math.cos(chew)) * 0.035, rest.jaw.z);
    b.head.rotation.set(Math.sin(t * 0.43) * 0.12 + 0.06 + p.alert * -0.25, clamp(turn * 2, -1, 1) * 0.45, 0);
    const f = Math.pow(Math.max(0, Math.sin(t * 0.9 + this.seed * 5)), 8); b.tail.rotation.set(0.1 + f * 0.6, 0, Math.sin(t * 9) * f * 0.9 + Math.sin(t * 1.1) * 0.12);
  }
}

class TrainRig extends BaseRig {
  protected pose(p: RigPose): void { const k = clamp(Math.abs(p.speed) / 12, 0, 1); this.b.chassis.rotation.z = Math.sin(this.t * 5 + this.seed * 6) * 0.007 * k; this.b.chassis.position.y = Math.abs(Math.sin(this.t * 9)) * 0.02 * k; }
}

/** Rigs made while loading, until the street takes over the ones the warm-up has drawn and let go of. */
let early: { rig: Rig; key: string }[] | null = [];
export const rigKey = (kind: RigKind, colour?: number): string => `${kind}-${colour ?? ''}`;
/** Rigs whose buffers and bone textures the driver already holds, and that nobody is using. Only the first call finds any. */
export function spareRigs(): { rig: Rig; key: string }[] {
  const free = (early ?? []).filter(({ rig }) => rig.root.parent && !rig.root.parent.parent && !(rig.root.parent as THREE.Scene).isScene);
  early = null; return free;
}

/** Nose points down +Z, wheels on y = 0, 1 unit = 1 metre. colour tints traffic panels, shirts and dog coats. */
export function makeRig(kind: RigKind, colour?: number): Rig {
  const rig = build(kind, colour);
  early?.push({ rig, key: rigKey(kind, colour) });
  return rig;
}

function build(kind: RigKind, colour?: number): Rig {
  const pick = <T,>(a: T[]): T => a[made % a.length];
  switch (kind) {
    case 'player': case 'cop': case 'rival': case 'bike': case 'cyclist': return new BikeRig(kind, kind, colour ?? DEFAULTS[kind] ?? 0xffffff);
    case 'car': case 'auto': case 'bus': case 'tempo': case 'uncle': return new CarRig(kind, kind, colour ?? DEFAULTS[kind] ?? 0xffffff);
    case 'dog': return new DogRig(kind, kind, colour ?? pick(DOG_COATS));
    case 'pedestrian': return new WalkerRig(kind, pick<KitKey>(['pedestrian', 'pedestrian2', 'pedestrian3', 'pedestrian2', 'pedestrian']), colour ?? pick(SHIRTS));
    case 'cow': return new CowRig(kind, kind, 0xffffff);
    case 'train': return new TrainRig(kind, kind, 0xffffff);
  }
}

const props = new Map<PropKind, THREE.BufferGeometry>();
/** Merged vertex-coloured geometry for instancing, base at y = 0, non-indexed. Use with printMaterial(). */
export function propGeometry(kind: PropKind): THREE.BufferGeometry {
  let g = props.get(kind);
  if (!g) {
    const src = glb.get(`prop__${kind}`) ?? buildProp(kind).raw();
    g = new THREE.BufferGeometry();
    g.setAttribute('position', src.attributes.position); g.setAttribute('normal', src.attributes.normal);
    g.setAttribute('color', new THREE.BufferAttribute(tinted(src.attributes.color, new THREE.Color(0xffffff)), 3));
    g.computeBoundingSphere(); g.computeBoundingBox();
    props.set(kind, g);
  }
  return g;
}
