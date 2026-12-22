/** Every rig, sculpted in code. Parts share the rig's space (nose +Z, wheels on y = 0); BONES says where each one hinges. */
import { COLOURS as K } from '../game/config';
import { Sculpt, type Ink, type V3 } from './models-sculpt';
import type { RigKind } from './models';

/** A model key: the rig kind, plus variants that share its skeleton. */
export type KitKey = RigKind | 'pedestrian2' | 'pedestrian3';
export type Bone = [name: string, parent: string | null, pivot: V3];
export type Parts = Record<string, Sculpt>;

const bike = (front: V3, wf: V3, wr: V3, rider: V3, head: V3, more: Bone[] = []): Bone[] => [
  ['chassis', null, [0, 0, 0]], ['front', 'chassis', front], ['wheelF', 'front', wf], ['wheelR', 'chassis', wr],
  ['rider', 'chassis', rider], ['head', 'rider', head], ...more,
];
const four = (r: number, x: number, zf: number, zr: number, more: Bone[] = []): Bone[] => [
  ['chassis', null, [0, 0, 0]], ['body', 'chassis', [0, r, 0]], ['wheelF', 'chassis', [x, r, zf]], ['wheelF2', 'chassis', [-x, r, zf]], ['wheelR', 'chassis', [0, r, zr]], ...more,
];

export const BONES: Record<RigKind, Bone[]> = {
  player: bike([0, 0.8, 0.66], [0, 0.31, 0.86], [0, 0.31, -0.72], [0, 0.9, -0.16], [0, 1.5, -0.08], [['box', 'chassis', [0, 0.98, -0.78]]]),
  rival: bike([0, 0.8, 0.66], [0, 0.31, 0.88], [0, 0.31, -0.74], [0, 0.9, -0.1], [0, 1.44, 0.06], [['box', 'chassis', [0, 0.98, -0.78]]]),
  cop: bike([0, 0.85, 0.62], [0, 0.36, 0.95], [0, 0.36, -0.8], [0, 0.95, -0.2], [0, 1.6, -0.14]),
  bike: bike([0, 0.8, 0.6], [0, 0.33, 0.82], [0, 0.33, -0.72], [0, 0.88, -0.1], [0, 1.48, -0.02]),
  cyclist: bike([0, 0.8, 0.5], [0, 0.36, 0.72], [0, 0.36, -0.66], [0, 1.0, -0.2], [0, 1.6, -0.02], [['legL', 'chassis', [0.13, 0.98, -0.2]], ['legR', 'chassis', [-0.13, 0.98, -0.2]]]),
  car: four(0.33, 0.78, 1.2, -1.2),
  uncle: four(0.34, 0.76, 1.12, -1.1, [['rider', 'body', [-0.86, 1.05, 0.05]], ['head', 'rider', [-0.86, 1.2, 0.05]], ['arm', 'rider', [-0.98, 1.05, 0.5]]]),
  auto: four(0.27, 0, 1.02, -0.8, [['rider', 'body', [0, 0.7, 0.2]]]),
  bus: four(0.5, 1.12, 2.5, -2.3),
  tempo: four(0.36, 0.76, 1.35, -1.2),
  dog: [['chassis', null, [0, 0, 0]], ['body', 'chassis', [0, 0.5, 0]], ['head', 'body', [0, 0.72, 0.38]], ['earL', 'head', [0.13, 0.96, 0.5]], ['earR', 'head', [-0.13, 0.96, 0.5]], ['jaw', 'head', [0, 0.72, 0.62]], ['tail', 'body', [0, 0.66, -0.42]],
    ['fl', 'body', [0.15, 0.45, 0.3]], ['fr', 'body', [-0.15, 0.45, 0.3]], ['bl', 'body', [0.15, 0.45, -0.32]], ['br', 'body', [-0.15, 0.45, -0.32]]],
  pedestrian: [['chassis', null, [0, 0, 0]], ['body', 'chassis', [0, 0.85, 0]], ['head', 'body', [0, 1.45, 0]], ['armL', 'body', [0.27, 1.36, 0]], ['armR', 'body', [-0.27, 1.36, 0]], ['legL', 'chassis', [0.12, 0.8, 0]], ['legR', 'chassis', [-0.12, 0.8, 0]]],
  cow: [['chassis', null, [0, 0, 0]], ['body', 'chassis', [0, 0.95, 0]], ['head', 'body', [0, 1.3, 0.85]], ['jaw', 'head', [0, 1.12, 1.25]], ['tail', 'body', [0, 1.35, -0.98]],
    ['fl', 'chassis', [0.26, 0.8, 0.6]], ['fr', 'chassis', [-0.26, 0.8, 0.6]], ['bl', 'chassis', [0.26, 0.8, -0.65]], ['br', 'chassis', [-0.26, 0.8, -0.65]]],
  train: [['chassis', null, [0, 0, 0]]],
};

const INK = K.ink, TYRE = 0x35295f, GLASS = 0x4b4388, PINKD = 0xc9175a, SKIN = 0xb9764c, SKIN2 = 0x9a5d3c, STEEL = 0xb9aecb, TAIL = K.danger, LAMP = 0xffe9a8;
const X = Math.PI / 2;

interface RiderOpts { z: number; hip: number; hands: V3; foot: V3; jacket: Ink; arms: Ink; pants: Ink; shoes: Ink; glove: Ink; w?: number; lean?: number }
function rider(s: Sculpt, o: RiderOpts): void {
  const w = o.w ?? 0.5, ln = o.lean ?? 0.08, sh: V3 = [w / 2 + 0.01, o.hip + 0.5, o.z + ln], [hx, hy, hz] = o.hands;
  s.slab(o.jacket, w * 0.92, 0.64, 0.38, [0, o.hip - 0.02, o.z], { r: 0.16, b: 0.09, top: [1.12, 0.92], shift: ln });
  for (const k of [1, -1]) {
    const elbow: V3 = [k * (hx + 0.06), (sh[1] + hy) / 2 - 0.05, (sh[2] + hz) / 2 - 0.04];
    s.limb(o.arms, [k * sh[0], sh[1], sh[2]], elbow, 0.105, 0.09).limb(o.arms, elbow, [k * hx, hy, hz], 0.09, 0.075);
    s.ball(o.glove, 0.09, 0.085, 0.1, [k * hx, hy + 0.01, hz], 7, 5);
    const knee: V3 = [k * (o.foot[0] + 0.05), o.hip - 0.02, o.z + 0.44];
    s.limb(o.pants, [k * 0.13, o.hip, o.z], knee, 0.135, 0.11).limb(o.pants, knee, [k * o.foot[0], o.foot[1] + 0.1, o.foot[2]], 0.11, 0.085);
    s.slab(o.shoes, 0.17, 0.14, 0.34, [k * o.foot[0], o.foot[1], o.foot[2] + 0.05], { r: 0.07, b: 0.04, q: 1 });
  }
}
function helmet(s: Sculpt, c: V3, r: number, shell: Ink, stripe: Ink, visor: Ink = INK): void {
  const [x, y, z] = c;
  s.ball(shell, r, r * 0.97, r * 1.06, c, 16, 11);
  s.ball(stripe, r * 0.36, r * 1.025, r * 1.115, c, 8, 14);
  s.ball(visor, r * 0.86, r * 0.42, r * 0.7, [x, y - r * 0.08, z + r * 0.48], 12, 7);
  s.slab(shell, r * 1.5, 0.05, r * 0.6, [x, y + r * 0.26, z + r * 0.82], { r: 0.12, b: 0.02, rot: [0.25, 0, 0] }); // peak
}
function bars(s: Sculpt, w: number, y: number, z: number, grip: Ink, mirror: Ink | null): void {
  s.limb(STEEL, [-w * 0.8, y, z], [w * 0.8, y, z], 0.04, 0.04, 5);
  for (const k of [1, -1]) {
    s.limb(grip, [k * w * 0.66, y, z], [k * w, y, z - 0.04], 0.062, 0.062, 6);
    if (mirror !== null) { s.limb(INK, [k * w * 0.62, y, z + 0.03], [k * w * 0.86, y + 0.24, z + 0.1], 0.022, 0.022, 4); s.ball(mirror, 0.125, 0.085, 0.045, [k * w * 0.92, y + 0.28, z + 0.1], 8, 5, [-0.5, 0, 0]); }
  }
}

/** Scooter chassis and fork shared by the player and the rival. */
function scooter(p: Parts, main: Ink, dark: Ink, seat: Ink, trim: Ink, sporty: boolean): void {
  const c = p.chassis, f = p.front, zf = sporty ? 0.88 : 0.86;
  c.slab(dark, 0.5, 0.13, 0.95, [0, 0.33, 0.08], { r: 0.1 });
  c.slab(trim, 0.4, 0.03, 0.56, [0, 0.455, 0.2], { r: 0.06, b: 0.01, q: 1 });
  // The big soft haunches.
  c.body(main, sporty
    ? [[-1.2, 0.86, 0.12, 0.1], [-1.05, 0.78, 0.36, 0.28], [-0.7, 0.66, 0.6, 0.48], [-0.35, 0.62, 0.56, 0.52], [-0.12, 0.58, 0.4, 0.44]]
    : [[-1.3, 0.6, 0.26, 0.2], [-1.2, 0.61, 0.56, 0.42], [-0.92, 0.63, 0.8, 0.56], [-0.55, 0.64, 0.82, 0.58], [-0.2, 0.62, 0.6, 0.52], [-0.06, 0.6, 0.4, 0.42]], 14);
  c.body(seat, [[-0.92, 0.92, 0.3, 0.08], [-0.8, 0.94, 0.46, 0.15], [-0.4, 0.93, 0.48, 0.16], [-0.06, 0.9, 0.34, 0.13], [0.02, 0.88, 0.2, 0.06]], 10);
  c.slab(TAIL, 0.34, 0.12, 0.08, [0, 0.62, sporty ? -1.17 : -1.29], { r: 0.03, b: 0.02, q: 1 });
  for (const k of [1, -1]) c.ball(K.marigold, 0.07, 0.06, 0.05, [k * (sporty ? 0.24 : 0.33), 0.66, sporty ? -1.08 : -1.18], 6, 4);
  // Leg shield, bowed like a sail.
  c.slab(main, sporty ? 0.72 : 0.84, 0.66, 0.13, [0, 0.34, 0.44], { r: 0.06, b: 0.05, top: [0.74, 1], shift: 0.13 });
  c.slab(trim, 0.42, 0.34, 0.03, [0, 0.52, 0.42], { r: 0.015, b: 0.01, top: [0.8, 1], shift: 0.07, q: 1 });
  p.wheelR.wheel(0.31, 0.24, [0, 0.31, sporty ? -0.74 : -0.72], TYRE, K.cream);
  c.limb(INK, [-0.24, 0.3, -0.55], [-0.27, 0.36, -1.1], 0.075, 0.09); // exhaust
  // Fork, fender, headset.
  p.wheelF.wheel(0.31, 0.22, [0, 0.31, zf], TYRE, K.cream);
  f.limb(STEEL, [0, 0.9, 0.62], [0, 0.52, 0.78], 0.09, 0.09);
  f.body(main, [[zf - 0.4, 0.42, 0.24, 0.1], [zf - 0.28, 0.55, 0.32, 0.18], [zf, 0.62, 0.34, 0.2], [zf + 0.26, 0.54, 0.3, 0.2], [zf + 0.4, 0.4, 0.18, 0.12]], 10);
  f.body(main, [[0.44, 1.06, 0.26, 0.16], [0.54, 1.08, 0.44, 0.27], [0.7, 1.07, 0.42, 0.3], [0.8, 1.05, 0.3, 0.26]], 12);
  f.cyl(LAMP, 0.125, 0.11, 0.08, [0, 1.05, 0.83], [X, 0, 0], 12);
  bars(f, sporty ? 0.48 : 0.54, 1.11, 0.54, INK, main);
}

function pillarCar(p: Parts, o: { w: number; l: number; h0: number; h1: number; cab: [z: number, l: number, h: number]; r: number; x: number; zf: number; zr: number; paint: Ink; dark: Ink; roof: Ink; hub: number }): void {
  const b = p.body, y0 = o.r * 0.75, [cz, cl, ch] = o.cab;
  b.slab(o.dark, o.w, o.h0, o.l, [0, y0, 0], { r: 0.28, b: 0.07 });
  b.slab(o.paint, o.w * 0.99, o.h1, o.l * 0.985, [0, y0 + o.h0 - 0.04, 0], { r: 0.3, b: 0.1, top: [0.93, 0.95], q: 3 });
  const yc = y0 + o.h0 + o.h1 - 0.07;
  b.slab(GLASS, o.w * 0.87, ch, cl, [0, yc, cz], { r: 0.16, b: 0.03, top: [0.84, 0.72] });
  b.slab(o.roof, o.w * 0.76, 0.1, cl * 0.72, [0, yc + ch - 0.04, cz], { r: 0.16, b: 0.045 });
  for (const kx of [1, -1]) for (const kz of [1, -1]) b.limb(o.roof, [kx * o.w * 0.415, yc, cz + kz * cl * 0.46], [kx * o.w * 0.355, yc + ch, cz + kz * cl * 0.345], 0.05, 0.045, 5);
  for (const kx of [1, -1]) {
    b.ball(o.paint, 0.12, 0.08, 0.07, [kx * (o.w / 2 + 0.05), yc + 0.08, cz + cl * 0.4], 7, 5);
    b.slab(TAIL, 0.3, 0.13, 0.08, [kx * o.w * 0.34, y0 + o.h0 + 0.04, -o.l / 2 + 0.02], { r: 0.03, b: 0.02, q: 1 });
    b.cyl(LAMP, 0.14, 0.13, 0.1, [kx * o.w * 0.33, y0 + o.h0 + 0.1, o.l / 2 - 0.05], [X, 0, 0], 10);
  }
  for (const k of [1, -1]) b.slab(STEEL, o.w * 0.94, 0.15, 0.16, [0, y0 + 0.02, k * (o.l / 2 + 0.02)], { r: 0.06, b: 0.04, q: 1 });
  p.wheelF.wheel(o.r, 0.24, [o.x, o.r, o.zf], TYRE, o.hub, 12); p.wheelF2.wheel(o.r, 0.24, [-o.x, o.r, o.zf], TYRE, o.hub, 12);
  p.wheelR.wheel(o.r, 0.24, [o.x, o.r, o.zr], TYRE, o.hub, 12).wheel(o.r, 0.24, [-o.x, o.r, o.zr], TYRE, o.hub, 12);
}

const BUILD: Record<KitKey, (p: Parts) => void> = {
  player(p) {
    scooter(p, K.pink, PINKD, INK, K.cream, false);
    rider(p.rider, { z: -0.16, hip: 0.96, hands: [0.45, 1.14, 0.5], foot: [0.23, 0.47, 0.24], jacket: K.offwhite, arms: K.offwhite, pants: INK, shoes: K.pink, glove: K.pink });
    p.rider.slab(K.pink, 0.52, 0.13, 0.4, [0, 1.16, -0.12], { r: 0.16, b: 0.03 }); // chest band
    p.head.cyl(SKIN, 0.12, 0.12, 0.14, [0, 1.52, -0.07]);
    helmet(p.head, [0, 1.82, -0.05], 0.38, K.pink, K.offwhite);
    const b = p.box;
    b.slab(INK, 0.6, 0.07, 0.66, [0, 0.96, -0.8], { r: 0.06, b: 0.02, q: 1 });
    b.slab(K.cream, 0.84, 0.7, 0.84, [0, 1.02, -0.82], { r: 0.1, b: 0.055, top: [1.04, 1.04] });
    b.slab(K.pink, 0.94, 0.14, 0.94, [0, 1.54, -0.82], { r: 0.13, b: 0.03 });
    b.slab(K.offwhite, 0.88, 0.05, 0.88, [0, 1.67, -0.82], { r: 0.11, b: 0.025 });
    b.mark(K.pink, 0.88, [0, 1.72, -0.82], [0, Math.PI, 0], INK, K.marigold);
    b.mark(K.pink, 0.5, [0, 1.3, -1.25], [-X, Math.PI, 0], K.marigold);
  },
  rival(p) {
    scooter(p, K.rival, 0xd99a10, INK, INK, true);
    rider(p.rider, { z: -0.12, hip: 0.96, hands: [0.4, 1.12, 0.5], foot: [0.23, 0.47, 0.2], jacket: INK, arms: 0x4a3d7a, pants: 0x4a3d7a, shoes: K.rival, glove: K.rival, lean: 0.24 });
    helmet(p.head, [0, 1.72, 0.12], 0.36, K.rival, INK, INK);
    // Mohawk fins: the show-off of the trade.
    for (let i = 0; i < 4; i++) p.head.slab(INK, 0.09, 0.24 - i * 0.015, 0.16, [0, 2.0 - i * i * 0.028, 0.24 - i * 0.15], { r: 0.02, b: 0.01, top: [0.6, 0.35], shift: -0.08, q: 1 });
    const b = p.box;
    b.slab(INK, 0.84, 0.66, 0.8, [0, 0.99, -0.8], { r: 0.08, b: 0.05, top: [1.06, 1.04] });
    b.slab(K.rival, 0.92, 0.12, 0.87, [0, 1.55, -0.8], { r: 0.1, b: 0.03 });
    const bolt: [number, number][] = [[0.13, -0.34], [-0.13, 0.03], [0.13, -0.03], [-0.13, 0.34]];
    b.ribbon(INK, bolt, 0.13, [0, 1.67, -0.8], [0, Math.PI, 0]);
    b.ribbon(K.rival, bolt.map(([x, z]) => [x * 0.7, z * 0.7]), 0.1, [0, 1.27, -1.215], [-X, Math.PI, 0]);
  },
  cop(p) {
    const c = p.chassis, f = p.front, W = K.offwhite;
    c.body(INK, [[-0.75, 0.55, 0.16, 0.2], [-0.4, 0.5, 0.34, 0.4], [0.2, 0.5, 0.38, 0.44], [0.5, 0.6, 0.2, 0.2]], 8);
    c.body(W, [[-0.16, 0.92, 0.26, 0.2], [0.06, 0.95, 0.46, 0.32], [0.36, 0.98, 0.5, 0.36], [0.56, 0.96, 0.3, 0.24]], 12); // tank
    c.slab(K.beacon, 0.12, 0.03, 0.42, [0, 1.13, 0.28], { r: 0.04, b: 0.01, q: 1 });
    c.body(INK, [[-0.86, 0.96, 0.34, 0.1], [-0.6, 0.93, 0.46, 0.16], [-0.2, 0.9, 0.38, 0.16], [-0.06, 0.9, 0.2, 0.08]], 8);
    c.body(W, [[-1.24, 0.5, 0.2, 0.1], [-1.1, 0.68, 0.28, 0.2], [-0.8, 0.78, 0.32, 0.18], [-0.5, 0.74, 0.24, 0.14]], 8);
    for (const k of [1, -1]) { // panniers
      c.slab(W, 0.28, 0.42, 0.62, [k * 0.36, 0.5, -0.82], { r: 0.08, b: 0.05 });
      c.slab(K.beacon, 0.3, 0.12, 0.64, [k * 0.36, 0.64, -0.82], { r: 0.08, b: 0.01 });
      c.limb(STEEL, [k * 0.22, 0.34, 0.2], [k * 0.3, 0.32, -1.1], 0.06, 0.08);
      f.limb(STEEL, [k * 0.13, 0.95, 0.62], [k * 0.13, 0.4, 0.93], 0.045, 0.045, 5);
    }
    c.slab(INK, 0.3, 0.1, 0.24, [0, 0.98, -1.04], { r: 0.04, b: 0.02, q: 1 });
    c.limb(STEEL, [0, 1.02, -1.08], [0, 1.42, -1.12], 0.035, 0.035, 5);
    c.cyl(W, 0.19, 0.17, 0.08, [0, 1.45, -1.12], undefined, 12);
    c.slab(TAIL, 0.2, 0.1, 0.06, [0, 0.66, -1.24], { r: 0.02, b: 0.015, q: 1 });
    p.wheelR.wheel(0.36, 0.22, [0, 0.36, -0.8], TYRE, STEEL); p.wheelF.wheel(0.36, 0.2, [0, 0.36, 0.95], TYRE, STEEL);
    f.body(W, [[0.58, 0.55, 0.16, 0.08], [0.72, 0.7, 0.26, 0.16], [0.98, 0.76, 0.28, 0.12], [1.24, 0.62, 0.22, 0.12], [1.34, 0.48, 0.12, 0.06]], 8);
    f.slab(W, 0.56, 0.46, 0.07, [0, 1.06, 0.7], { r: 0.03, b: 0.03, top: [0.66, 1], shift: -0.16 }); // fairing screen
    f.cyl(LAMP, 0.16, 0.14, 0.14, [0, 1.02, 0.8], [X, 0, 0], 12);
    bars(f, 0.56, 1.14, 0.48, INK, W);
    rider(p.rider, { z: -0.24, hip: 0.98, hands: [0.46, 1.17, 0.44], foot: [0.27, 0.42, 0.2], jacket: K.khaki, arms: K.khaki, pants: 0xa9874a, shoes: 0x6b4326, glove: W, w: 0.6 });
    p.rider.slab(0x6b4326, 0.6, 0.09, 0.42, [0, 1.0, -0.24], { r: 0.16, b: 0.02 });
    const h = p.head;
    h.ball(SKIN, 0.24, 0.24, 0.25, [0, 1.76, -0.1], 10, 7);
    h.ball(W, 0.37, 0.34, 0.39, [0, 1.92, -0.16], 16, 11).ball(K.beacon, 0.13, 0.352, 0.405, [0, 1.92, -0.16], 8, 14).ball(K.beacon, 0.37, 0.075, 0.39, [0, 1.88, -0.16], 14, 5);
    h.slab(W, 0.46, 0.05, 0.26, [0, 1.86, 0.2], { r: 0.1, b: 0.015, rot: [0.2, 0, 0] });
    // The moustache. It is most of the character.
    for (const k of [1, -1]) h.limb(INK, [0, 1.7, 0.17], [k * 0.2, 1.7, 0.16], 0.075, 0.06, 6).limb(INK, [k * 0.2, 1.7, 0.16], [k * 0.33, 1.83, 0.12], 0.055, 0.02, 5);
  },
  bike(p) {
    const c = p.chassis, f = p.front;
    c.body(INK, [[-0.6, 0.5, 0.18, 0.2], [-0.2, 0.48, 0.32, 0.38], [0.3, 0.5, 0.28, 0.36]], 8);
    c.body('panel', [[-0.1, 0.86, 0.22, 0.14], [0.1, 0.88, 0.4, 0.26], [0.4, 0.9, 0.42, 0.28], [0.54, 0.88, 0.24, 0.18]], 10);
    c.body(INK, [[-0.95, 0.88, 0.3, 0.1], [-0.6, 0.86, 0.36, 0.14], [-0.02, 0.82, 0.24, 0.1]], 8);
    c.body('panel', [[-1.08, 0.62, 0.2, 0.12], [-0.7, 0.72, 0.28, 0.16], [-0.3, 0.7, 0.3, 0.2]], 8);
    c.slab(TAIL, 0.2, 0.1, 0.06, [0, 0.68, -1.08], { r: 0.02, b: 0.015, q: 1 });
    p.wheelR.wheel(0.33, 0.18, [0, 0.33, -0.72], TYRE, STEEL, 12); p.wheelF.wheel(0.33, 0.16, [0, 0.33, 0.82], TYRE, STEEL, 12);
    f.limb(STEEL, [0, 0.95, 0.6], [0, 0.45, 0.8], 0.09, 0.07); f.body('panel', [[0.55, 0.62, 0.18, 0.08], [0.85, 0.7, 0.22, 0.1], [1.12, 0.56, 0.16, 0.08]], 6);
    f.cyl(LAMP, 0.13, 0.12, 0.12, [0, 0.98, 0.72], [X, 0, 0], 8);
    bars(f, 0.44, 1.06, 0.5, INK, null);
    rider(p.rider, { z: -0.08, hip: 0.92, hands: [0.38, 1.09, 0.48], foot: [0.22, 0.4, 0.2], jacket: 'panelLight', arms: 'panelLight', pants: 0x5a4c8a, shoes: INK, glove: SKIN });
    // Pillion with the shopping.
    p.rider.slab(K.lilac, 0.44, 0.58, 0.32, [0, 0.92, -0.56], { r: 0.14, b: 0.08 }).ball(INK, 0.22, 0.22, 0.23, [0, 1.66, -0.58], 8, 6).ball(SKIN, 0.17, 0.18, 0.18, [0, 1.62, -0.5], 8, 6);
    p.rider.slab(K.mint, 0.22, 0.34, 0.36, [-0.38, 0.62, -0.5], { r: 0.06, b: 0.03, q: 1 });
    helmet(p.head, [0, 1.72, 0.02], 0.29, STEEL, 'panel');
  },
  cyclist(p) {
    const c = p.chassis, f = p.front;
    for (const [a, b] of [[[0, 0.36, -0.66], [0, 0.95, -0.2]], [[0, 0.4, 0], [0, 0.95, -0.2]], [[0, 0.4, 0], [0, 0.9, 0.48]], [[0, 0.88, -0.2], [0, 0.95, 0.46]], [[0, 0.36, -0.66], [0, 0.4, 0]]] as [V3, V3][]) c.limb('panelDark', a, b, 0.045, 0.045, 5);
    c.slab(INK, 0.2, 0.08, 0.3, [0, 0.97, -0.24], { r: 0.07, b: 0.03, q: 1 });
    // Two fat milk cans on the carrier.
    c.slab(INK, 0.5, 0.05, 0.34, [0, 0.78, -0.66], { r: 0.04, b: 0.01, q: 1 });
    for (const k of [1, -1]) c.cyl(STEEL, 0.21, 0.2, 0.46, [k * 0.3, 0.72, -0.64], undefined, 10).cyl(K.offwhite, 0.13, 0.12, 0.13, [k * 0.3, 1.0, -0.64], undefined, 8);
    p.wheelR.wheel(0.36, 0.1, [0, 0.36, -0.66], TYRE, K.cream, 12); p.wheelF.wheel(0.36, 0.1, [0, 0.36, 0.72], TYRE, K.cream, 12);
    f.limb('panelDark', [0, 1.05, 0.48], [0, 0.4, 0.71], 0.045, 0.045, 5); bars(f, 0.32, 1.1, 0.44, INK, null);
    f.slab(K.sand, 0.4, 0.26, 0.28, [0, 0.86, 0.76], { r: 0.05, b: 0.02, top: [1.15, 1.15], q: 1 });
    const r = p.rider;
    r.slab('panelLight', 0.44, 0.62, 0.32, [0, 1.0, -0.2], { r: 0.14, b: 0.08, shift: 0.16 });
    for (const k of [1, -1]) r.limb('panelLight', [k * 0.23, 1.5, -0.06], [k * 0.3, 1.14, 0.38], 0.09, 0.07).ball(SKIN2, 0.075, 0.07, 0.08, [k * 0.3, 1.13, 0.42], 6, 5);
    for (const [n, k] of [['legL', 1], ['legR', -1]] as const) p[n].limb(K.concrete, [k * 0.13, 0.98, -0.2], [k * 0.15, 0.72, 0.16], 0.11, 0.09).limb(K.concrete, [k * 0.15, 0.72, 0.16], [k * 0.15, 0.36, 0.02], 0.09, 0.06).slab(INK, 0.13, 0.08, 0.26, [k * 0.15, 0.27, 0.06], { r: 0.05, b: 0.02, q: 1 });
    p.head.ball(SKIN2, 0.2, 0.22, 0.21, [0, 1.76, 0.02], 9, 7).ball(K.offwhite, 0.3, 0.16, 0.29, [0, 1.9, 0], 10, 6).ball(K.terracotta, 0.12, 0.1, 0.12, [0.05, 2.03, 0], 6, 5); // turban
  },
  car(p) {
    pillarCar(p, { w: 1.8, l: 3.95, h0: 0.32, h1: 0.36, cab: [-0.2, 2.15, 0.46], r: 0.33, x: 0.78, zf: 1.2, zr: -1.2, paint: 'panel', dark: 'panelDark', roof: 'panelLight', hub: K.concrete });
    p.body.slab('panelDark', 0.9, 0.03, 0.05, [0, 0.9, 1.35], { r: 0.01, b: 0.01, q: 1 });
    p.body.limb(INK, [0.4, 1.32, -0.75], [0.46, 1.66, -1.0], 0.02, 0.015, 4);
  },
  uncle(p) {
    const red = 0xb8322f;
    pillarCar(p, { w: 1.78, l: 3.6, h0: 0.36, h1: 0.4, cab: [-0.28, 2.3, 0.52], r: 0.34, x: 0.76, zf: 1.12, zr: -1.1, paint: K.terracotta, dark: red, roof: K.cream, hub: K.cream });
    const b = p.body;
    for (const k of [1, -1]) b.limb(INK, [k * 0.72, 1.06, 1.66], [k * 0.24, 0.93, 1.74], 0.08, 0.07, 6); // scowling brows over the lamps
    b.slab(INK, 0.6, 0.15, 0.08, [0, 0.62, 1.76], { r: 0.03, b: 0.02, q: 1 });
    // Roof rack: a suitcase, a bedroll, a pressure cooker that is not amused.
    for (const z of [0.2, -0.75]) b.slab(INK, 1.3, 0.05, 0.07, [0, 1.6, z], { r: 0.02, b: 0.01, q: 1 });
    b.slab(0x8a5a3a, 0.68, 0.26, 0.95, [0.26, 1.65, -0.28], { r: 0.08, b: 0.04 }).slab(K.sand, 0.7, 0.27, 0.1, [0.26, 1.65, -0.05], { r: 0.03, b: 0.02, q: 1 }).slab(K.sand, 0.7, 0.27, 0.1, [0.26, 1.65, -0.52], { r: 0.03, b: 0.02, q: 1 });
    b.limb(K.mint, [-0.34, 1.78, 0.02], [-0.34, 1.78, -0.62], 0.17, 0.17, 8);
    const s = p.rider;
    s.slab(K.offwhite, 0.46, 0.34, 0.44, [-0.8, 0.95, 0.05], { r: 0.15, b: 0.08 });
    p.head.ball(0xd08a5c, 0.31, 0.34, 0.32, [-1.04, 1.54, 0.08], 14, 10).ball(K.offwhite, 0.335, 0.14, 0.31, [-1.04, 1.5, -0.02], 12, 6); // bald, with a fringe
    for (const k of [1, -1]) p.head.limb(INK, [-1.04, 1.46, 0.4], [-1.04 + k * 0.23, 1.4, 0.34], 0.095, 0.05, 6).limb(INK, [-1.04 + k * 0.06, 1.62, 0.39], [-1.04 + k * 0.22, 1.71, 0.32], 0.05, 0.045, 5);
p.arm.limb(K.offwhite, [-0.92, 1.05, 0.5], [-1.4, 1.15, 0.72], 0.11, 0.1).limb(0xd08a5c, [-1.4, 1.15, 0.72], [-1.5, 1.55, 0.78], 0.085, 0.08).ball(0xd08a5c, 0.16, 0.16, 0.16, [-1.51, 1.7, 0.8], 8, 6);
  },
  auto(p) {
    const b = p.body, GR = K.foliageDark;
    b.slab(GR, 1.36, 0.5, 1.7, [0, 0.27, -0.42], { r: 0.2, b: 0.07 });
    b.body(GR, [[0.36, 0.56, 1.2, 0.56, 4], [0.8, 0.56, 0.86, 0.52, 3.4], [1.16, 0.55, 0.5, 0.42, 3], [1.28, 0.54, 0.3, 0.28, 3]], 12);
    b.slab(K.marigold, 1.38, 0.09, 1.72, [0, 0.72, -0.42], { r: 0.2, b: 0.03 });
    b.slab(GLASS, 1.16, 0.62, 1.5, [0, 0.78, -0.42], { r: 0.14, b: 0.02, top: [0.95, 0.92] });
    b.slab(GLASS, 0.96, 0.7, 0.07, [0, 0.78, 0.72], { r: 0.03, b: 0.02, top: [0.95, 1], shift: -0.3, q: 1 });
    // Soft canopy, sagging between its hoops.
    b.body('panel', [[-1.3, 1.24, 1.2, 0.3, 4], [-1.24, 1.38, 1.36, 0.46, 4], [-0.8, 1.44, 1.42, 0.46, 3.6], [-0.4, 1.41, 1.4, 0.42, 3.6], [0.05, 1.44, 1.4, 0.44, 3.6], [0.48, 1.42, 1.3, 0.34, 3.6], [0.62, 1.38, 1.16, 0.18, 4]], 14, undefined, undefined, 0.3);
    for (const z of [-0.8, 0.05]) b.body('panelDark', [[z - 0.04, 1.45, 1.45, 0.47, 3.6], [z + 0.04, 1.45, 1.45, 0.47, 3.6]], 14);
    b.slab(INK, 0.5, 0.16, 0.04, [0, 1.02, -1.2], { r: 0.015, b: 0.01, q: 1 });
    for (const k of [1, -1]) {
      b.limb(INK, [k * 0.5, 0.8, 0.72], [k * 0.52, 1.36, 0.5], 0.04, 0.04, 5);
      b.slab(TAIL, 0.2, 0.12, 0.07, [k * 0.5, 0.52, -1.28], { r: 0.03, b: 0.02, q: 1 });
      b.ball(INK, 0.08, 0.1, 0.05, [k * 0.68, 1.12, 0.72], 6, 5);
    }
    b.cyl(LAMP, 0.15, 0.13, 0.1, [0, 0.66, 1.28], [X, 0, 0], 10);
    p.rider.slab(K.khaki, 0.44, 0.5, 0.3, [-0.02, 0.72, 0.25], { r: 0.12, b: 0.06, q: 1 }).ball(SKIN2, 0.17, 0.19, 0.17, [0, 1.3, 0.34], 7, 5);
    p.wheelF.wheel(0.27, 0.18, [0, 0.27, 1.02], TYRE, K.cream, 12);
    p.wheelF2.slab(GR, 0.28, 0.1, 0.5, [0, 0.5, 1.04], { r: 0.1, b: 0.04 });
    p.wheelR.wheel(0.27, 0.18, [0.6, 0.27, -0.8], TYRE, K.cream, 12).wheel(0.27, 0.18, [-0.6, 0.27, -0.8], TYRE, K.cream, 12);
  },
  bus(p) {
    const b = p.body, W = 2.5, L = 8;
    b.slab('panelDark', W, 0.6, L, [0, 0.42, 0], { r: 0.32, b: 0.06 });
    b.slab('panel', W * 0.995, 0.6, L * 0.998, [0, 0.98, 0], { r: 0.32, b: 0.02 });
    b.slab(K.cream, W * 1.01, 0.14, L * 1.003, [0, 1.2, 0], { r: 0.32, b: 0.02 });
    b.slab(GLASS, W * 0.96, 0.78, L * 0.985, [0, 1.56, 0], { r: 0.3, b: 0.02 });
    for (let i = 0; i < 6; i++) for (const k of [1, -1]) b.slab('panel', 0.08, 0.8, 0.16, [k * 1.2, 1.55, -3.1 + i * 1.22], { r: 0.02, b: 0.005, q: 1 });
    b.slab('panel', W, 0.3, L, [0, 2.3, 0], { r: 0.34, b: 0.1, q: 3 }).slab(K.cream, W * 0.84, 0.06, L * 0.93, [0, 2.58, 0], { r: 0.26, b: 0.03 });
    // Roof luggage: what makes it a bus and not a brick.
    for (const x of [0.85, -0.85]) b.slab(INK, 0.06, 0.16, 4.2, [x, 2.62, -1.3], { r: 0.02, b: 0.01, q: 1 });
    for (let i = 0; i < 5; i++) b.slab(INK, 1.76, 0.05, 0.07, [0, 2.7, -3.3 + i], { r: 0.02, b: 0.01, q: 1 });
    b.slab(0x8a5a3a, 0.8, 0.4, 1.1, [0.32, 2.66, -2.6], { r: 0.08, b: 0.05 }).slab(K.mustard, 0.6, 0.5, 0.7, [-0.42, 2.66, -2.4], { r: 0.16, b: 0.12 }).slab(K.mint, 0.9, 0.34, 0.6, [-0.2, 2.66, -1.3], { r: 0.1, b: 0.05 }).ball(K.terracotta, 0.4, 0.3, 0.44, [0.4, 2.88, -0.5], 8, 6);
    b.slab(STEEL, 0.9, 0.14, 0.9, [0, 2.6, 2.0], { r: 0.12, b: 0.05 });
    b.slab(K.mustard, 1.5, 0.3, 0.08, [0, 2.24, 3.98], { r: 0.03, b: 0.02, q: 1 });
    for (const k of [1, -1]) {
      b.cyl(LAMP, 0.19, 0.18, 0.12, [k * 0.88, 0.86, 4.0], [X, 0, 0], 10).slab(TAIL, 0.3, 0.24, 0.08, [k * 0.95, 0.8, -4.0], { r: 0.03, b: 0.02, q: 1 });
      b.limb(INK, [k * 1.15, 2.0, 3.8], [k * 1.42, 1.95, 4.1], 0.04, 0.04, 4).ball(INK, 0.1, 0.22, 0.07, [k * 1.44, 1.8, 4.1], 6, 5);
      b.slab(STEEL, W * 0.96, 0.2, 0.18, [0, 0.42, k * 4.0], { r: 0.06, b: 0.04, q: 1 });
    }
    p.wheelF.wheel(0.5, 0.34, [1.08, 0.5, 2.5], TYRE, K.concrete); p.wheelF2.wheel(0.5, 0.34, [-1.08, 0.5, 2.5], TYRE, K.concrete);
    p.wheelR.wheel(0.5, 0.34, [1.08, 0.5, -2.3], TYRE, K.concrete).wheel(0.5, 0.34, [-1.08, 0.5, -2.3], TYRE, K.concrete);
  },
  tempo(p) {
    const b = p.body, wood = 0xb9794a;
    b.slab(INK, 1.3, 0.2, 4.0, [0, 0.36, -0.1], { r: 0.08, b: 0.03, q: 1 });
    b.slab('panel', 1.76, 0.74, 1.25, [0, 0.42, 1.42], { r: 0.24, b: 0.08 }).slab(GLASS, 1.64, 0.6, 1.1, [0, 1.12, 1.36], { r: 0.18, b: 0.03, top: [0.94, 0.84], shift: -0.06 }).slab('panelLight', 1.66, 0.2, 1.08, [0, 1.66, 1.26], { r: 0.22, b: 0.08 });
    b.slab(wood, 1.86, 0.12, 2.6, [0, 0.62, -0.72], { r: 0.05, b: 0.02, q: 1 });
    for (const k of [1, -1]) for (let i = 0; i < 2; i++) b.slab(i ? 'panel' : 'panelDark', 0.08, 0.2, 2.6, [k * 0.91, 0.72 + i * 0.24, -0.72], { r: 0.02, b: 0.015, q: 1 });
    for (let i = 0; i < 2; i++) b.slab(i ? 'panel' : 'panelDark', 1.86, 0.2, 0.08, [0, 0.72 + i * 0.24, -2.02], { r: 0.02, b: 0.015, q: 1 });
    b.slab('panel', 1.86, 0.7, 0.08, [0, 0.72, 0.56], { r: 0.02, b: 0.015, q: 1 });
    // A load of sacks and one green mountain of bananas.
    b.slab(K.sand, 0.85, 0.44, 0.7, [-0.42, 0.74, 0.1], { r: 0.2, b: 0.14, rot: [0, 0.15, 0] }).slab(K.sand, 0.82, 0.42, 0.72, [0.44, 0.74, 0.08], { r: 0.2, b: 0.14 }).slab(K.peach, 0.84, 0.4, 0.7, [0.02, 1.06, 0.12], { r: 0.2, b: 0.14, rot: [0, -0.3, 0] });
    b.ball(K.foliage, 0.44, 0.44, 0.5, [-0.4, 0.92, -0.82], 9, 6).ball(0x9ab84a, 0.42, 0.38, 0.46, [0.4, 0.92, -0.76], 9, 6).slab(K.terracotta, 0.8, 0.42, 0.52, [0.4, 0.74, -1.6], { r: 0.04, b: 0.02, q: 1 }).slab(K.mustard, 0.72, 0.36, 0.52, [-0.44, 0.74, -1.6], { r: 0.04, b: 0.02, q: 1 });
    for (const k of [1, -1]) { b.cyl(LAMP, 0.14, 0.13, 0.1, [k * 0.6, 0.78, 2.05], [X, 0, 0], 10).slab(TAIL, 0.2, 0.12, 0.06, [k * 0.75, 0.5, -2.04], { r: 0.02, b: 0.015, q: 1 }); b.ball(INK, 0.07, 0.15, 0.06, [k * 1.0, 1.3, 1.85], 6, 5); }
    b.slab(STEEL, 1.7, 0.16, 0.14, [0, 0.36, 2.06], { r: 0.05, b: 0.03, q: 1 });
    p.wheelF.wheel(0.36, 0.24, [0.74, 0.36, 1.35], TYRE, K.cream, 12); p.wheelF2.wheel(0.36, 0.24, [-0.74, 0.36, 1.35], TYRE, K.cream, 12);
    p.wheelR.wheel(0.36, 0.28, [0.72, 0.36, -1.2], TYRE, K.cream, 12).wheel(0.36, 0.28, [-0.72, 0.36, -1.2], TYRE, K.cream, 12);
  },
  dog(p) {
    p.body.body('panel', [[-0.52, 0.6, 0.16, 0.2], [-0.43, 0.58, 0.36, 0.38], [-0.12, 0.6, 0.33, 0.33], [0.18, 0.62, 0.44, 0.48], [0.4, 0.68, 0.36, 0.42], [0.52, 0.74, 0.2, 0.24]], 10);
    p.body.body('panelDark', [[-0.42, 0.72, 0.22, 0.16], [-0.12, 0.735, 0.26, 0.13], [0.16, 0.79, 0.32, 0.18], [0.36, 0.86, 0.2, 0.08]], 8); // saddle patch
    p.head.limb('panel', [0, 0.72, 0.38], [0, 0.9, 0.52], 0.16, 0.16, 8).ball('panel', 0.26, 0.23, 0.26, [0, 0.98, 0.58], 11, 8);
    p.head.body(K.cream, [[0.7, 0.92, 0.26, 0.2], [0.9, 0.89, 0.21, 0.16], [1.0, 0.89, 0.14, 0.1]], 8).ball(INK, 0.08, 0.065, 0.06, [0, 0.95, 1.01], 7, 5);
    for (const k of [1, -1]) p.head.ball(INK, 0.042, 0.055, 0.04, [k * 0.13, 1.05, 0.79], 6, 4);
    p.jaw.slab(0xd9485f, 0.13, 0.06, 0.26, [0, 0.765, 0.82], { r: 0.05, b: 0.025, q: 1 });
    for (const [n, k] of [['earL', 1], ['earR', -1]] as const) p[n].slab('panelDark', 0.21, 0.32, 0.09, [k * 0.16, 1.08, 0.52], { r: 0.04, b: 0.03, top: [0.2, 0.6], q: 1, rot: [0, 0, -k * 0.4] });
    p.tail.limb('panel', [0, 0.66, -0.44], [0, 0.92, -0.64], 0.075, 0.07, 6).limb('panel', [0, 0.92, -0.64], [0, 1.12, -0.5], 0.07, 0.055, 6).ball(K.cream, 0.08, 0.09, 0.08, [0, 1.16, -0.45], 6, 5);
    for (const [n, x, z] of [['fl', 0.15, 0.3], ['fr', -0.15, 0.3], ['bl', 0.15, -0.32], ['br', -0.15, -0.32]] as const) p[n].limb('panel', [x, 0.48, z], [x, 0.14, z], z < 0 ? 0.115 : 0.095, 0.065, 6).slab(K.cream, 0.16, 0.11, 0.2, [x, 0, z + 0.03], { r: 0.06, b: 0.04, q: 1 });
  },
  pedestrian(p) { walker(p, 'panel', 0x5a4c8a, INK, SKIN); p.head.ball(INK, 0.235, 0.17, 0.235, [0, 1.79, -0.03], 9, 6); p.armR.slab(K.sand, 0.12, 0.3, 0.3, [-0.34, 0.6, 0.02], { r: 0.03, b: 0.02, q: 1 }); },
  pedestrian2(p) { // sari, bun and a marigold
    walker(p, 'panelLight', 'panel', 0x8a5a3a, SKIN2);
    p.body.slab('panel', 0.56, 0.78, 0.46, [0, 0.12, 0], { r: 0.2, b: 0.04, top: [0.72, 0.72] }).limb('panelDark', [0.2, 1.42, 0.02], [-0.16, 0.92, 0.17], 0.09, 0.1, 5).slab('panelDark', 0.24, 0.75, 0.07, [0.17, 0.66, -0.2], { r: 0.03, b: 0.02, q: 1 });
    p.head.ball(INK, 0.23, 0.19, 0.23, [0, 1.76, -0.04], 9, 6).ball(INK, 0.13, 0.12, 0.12, [0, 1.76, -0.26], 7, 5).ball(K.marigold, 0.15, 0.05, 0.05, [0, 1.84, -0.25], 6, 4);
  },
  pedestrian3(p) { // grandpa: cap, lungi, umbrella
    walker(p, K.offwhite, 'panel', 0x8a5a3a, SKIN);
    p.body.slab('panel', 0.5, 0.52, 0.4, [0, 0.36, 0], { r: 0.16, b: 0.04, top: [0.9, 0.9] });
    p.head.slab(K.offwhite, 0.4, 0.14, 0.46, [0, 1.8, -0.02], { r: 0.16, b: 0.03 }).ball(0xd9d2e4, 0.15, 0.09, 0.08, [0, 1.55, 0.17], 7, 5);
    p.armL.limb(INK, [0.34, 0.92, 0.12], [0.34, 0.12, 0.2], 0.045, 0.025, 5);
  },
  cow(p) {
    const W = K.offwhite, B = 0xc58a5c;
    p.body.body(W, [[-1.02, 1.12, 0.3, 0.4], [-0.9, 1.08, 0.66, 0.72], [-0.4, 1.0, 0.82, 0.8], [0.15, 1.02, 0.78, 0.78], [0.55, 1.1, 0.68, 0.76], [0.85, 1.16, 0.44, 0.56], [0.98, 1.2, 0.26, 0.36]], 12);
    p.body.ball(W, 0.24, 0.28, 0.3, [0, 1.5, 0.5], 9, 7); // the hump
    p.body.ball(B, 0.36, 0.26, 0.42, [0.18, 1.24, -0.42], 9, 6).ball(B, 0.26, 0.24, 0.26, [-0.24, 1.22, 0.16], 8, 6);
    p.body.slab(W, 0.1, 0.4, 0.5, [0, 0.62, 0.78], { r: 0.04, b: 0.03, q: 1 });
    p.body.ball(0xf0a89a, 0.2, 0.14, 0.24, [0, 0.62, -0.5], 7, 5);
    // Marigold garland. Somebody's favourite.
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; p.body.ball(i % 2 ? K.marigold : K.terracotta, 0.09, 0.09, 0.09, [Math.cos(a) * 0.3, 1.2 + Math.sin(a) * 0.36, 0.86 - Math.sin(a) * 0.08], 5, 4); }
    const h = p.head;
    h.limb(W, [0, 1.25, 0.85], [0, 1.5, 1.1], 0.2, 0.18, 7).body(W, [[1.0, 1.52, 0.26, 0.24], [1.12, 1.52, 0.4, 0.36], [1.32, 1.44, 0.32, 0.3], [1.5, 1.36, 0.26, 0.22]], 9).body(0xf0a89a, [[1.48, 1.35, 0.28, 0.22], [1.6, 1.33, 0.26, 0.2], [1.64, 1.33, 0.16, 0.12]], 8);
    for (const k of [1, -1]) {
      h.limb(K.sand, [k * 0.13, 1.66, 1.08], [k * 0.36, 1.8, 1.05], 0.07, 0.055, 6).limb(K.terracotta, [k * 0.36, 1.8, 1.05], [k * 0.34, 2.04, 1.12], 0.055, 0.02, 6);
      h.slab(B, 0.34, 0.06, 0.18, [k * 0.35, 1.5, 1.05], { r: 0.07, b: 0.02, rot: [0.3, 0, -k * 0.3] }).ball(INK, 0.04, 0.05, 0.04, [k * 0.18, 1.55, 1.26], 5, 4);
    }
    p.jaw.slab(0xe0948a, 0.2, 0.08, 0.3, [0, 1.16, 1.42], { r: 0.06, b: 0.03, q: 1 });
    p.tail.limb(W, [0, 1.32, -1.0], [0, 0.72, -1.12], 0.05, 0.035, 5).ball(INK, 0.08, 0.15, 0.08, [0, 0.62, -1.13], 6, 5);
    for (const [n, x, z] of [['fl', 0.26, 0.6], ['fr', -0.26, 0.6], ['bl', 0.26, -0.65], ['br', -0.26, -0.65]] as const) p[n].limb(W, [x, 0.85, z], [x, 0.2, z], 0.15, 0.085, 6).slab(INK, 0.2, 0.16, 0.22, [x, 0, z + 0.01], { r: 0.07, b: 0.03, q: 1 });
  },
  train(p) {
    const b = p.chassis, W = 3, L = 18, A = 0xa83e3a;
    b.slab(INK, W * 0.86, 0.5, L * 0.97, [0, 0.5, 0], { r: 0.1, b: 0.03, q: 1 });
    b.slab(A, W, 0.95, L, [0, 0.95, 0], { r: 0.2, b: 0.06 }).slab(K.cream, W * 1.005, 0.2, L * 1.001, [0, 1.62, 0], { r: 0.2, b: 0.02 }).slab(GLASS, W * 0.97, 0.75, L * 0.99, [0, 1.86, 0], { r: 0.18, b: 0.01 });
    for (let i = 0; i < 11; i++) for (const k of [1, -1]) b.slab(A, 0.08, 0.76, 0.5, [k * 1.47, 1.85, -7.9 + i * 1.58], { r: 0.02, b: 0.005, q: 1 });
    b.body(K.cream, [[-L / 2, 2.6, W * 0.94, 0.3, 3], [-L / 2 + 0.12, 2.68, W, 0.62, 3], [L / 2 - 0.12, 2.68, W, 0.62, 3], [L / 2, 2.6, W * 0.94, 0.3, 3]], 14, undefined, undefined, 0.15);
    for (let i = 0; i < 9; i++) { const z = -7.6 + i * 1.9; if (i % 2) b.slab(STEEL, 1.1, 0.18, 0.9, [0, 2.94, z], { r: 0.1, b: 0.05 }); else for (const k of [1, -1]) b.cyl(INK, 0.2, 0.16, 0.2, [k * 0.62, 2.98, z], undefined, 8); }
    for (const x of [0.98, -0.98]) b.slab(A, 0.12, 0.06, L * 0.96, [x, 2.9, 0], { r: 0.02, b: 0.01, q: 1 });
    for (const z of [-6.6, -5, 5, 6.6]) for (const k of [1, -1]) b.wheel(0.46, 0.2, [k * 1.05, 0.46, z], INK, STEEL, 12);
  },
};

function walker(p: Parts, shirt: Ink, pants: Ink, shoes: Ink, skin: number): void {
  p.body.slab(shirt, 0.48, 0.66, 0.32, [0, 0.82, 0], { r: 0.14, b: 0.08, top: [1.06, 0.95] });
  p.head.cyl(skin, 0.09, 0.09, 0.14, [0, 1.48, 0], undefined, 6).ball(skin, 0.21, 0.23, 0.215, [0, 1.7, 0.02], 10, 7).ball(skin, 0.045, 0.045, 0.05, [0, 1.68, 0.24], 5, 4);
  for (const [n, k] of [['armL', 1], ['armR', -1]] as const) p[n].limb(shirt, [k * 0.27, 1.38, 0], [k * 0.33, 1.14, 0], 0.095, 0.085).limb(skin, [k * 0.33, 1.12, 0], [k * 0.34, 0.9, 0.05], 0.065, 0.06);
  for (const [n, k] of [['legL', 1], ['legR', -1]] as const) p[n].limb(pants, [k * 0.12, 0.82, 0], [k * 0.12, 0.2, 0], 0.125, 0.085).slab(shoes, 0.16, 0.13, 0.32, [k * 0.12, 0, 0.05], { r: 0.06, b: 0.04, q: 1 });
}

export const KIT_KEYS = Object.keys(BUILD) as KitKey[];
export const baseKind = (k: KitKey): RigKind => (k.startsWith('pedestrian') ? 'pedestrian' : k as RigKind);

export function buildKit(key: KitKey): Parts {
  const p: Parts = {};
  for (const [n] of BONES[baseKind(key)]) p[n] = new Sculpt();
  BUILD[key](p);
  return p;
}
