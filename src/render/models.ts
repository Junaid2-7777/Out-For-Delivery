import * as THREE from 'three';
import { COLOURS } from '../game/config';
import { printMaterial } from './print';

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

/** Loads any GLB kit. Must resolve even when files are missing (falls back to code-built shapes). */
export async function loadModels(): Promise<void> {}

/** Nose points down +Z, wheels on y = 0, 1 unit = 1 metre. */
export function makeRig(kind: RigKind, colour?: number): Rig {
  const root = new THREE.Group();
  const s = kind === 'bus' ? [2.5, 2.8, 8] : kind === 'car' || kind === 'uncle' ? [1.8, 1.5, 3.8] : kind === 'dog' ? [0.4, 0.6, 1] : [0.7, 1.5, 1.8];
  const m = new THREE.Mesh(new THREE.BoxGeometry(s[0], s[1], s[2]), printMaterial({ dots: 'none', vertexColors: false, color: colour ?? (kind === 'player' ? COLOURS.pink : COLOURS.offwhite) }));
  m.position.y = s[1] / 2; m.castShadow = true;
  root.add(m);
  return { kind, root, update: (p) => { m.rotation.z = -p.lean + (p.wreck > 0.5 ? 1.4 : 0); } };
}

/** Merged vertex-coloured geometry for instancing, base at y = 0. Use with printMaterial(). */
export function propGeometry(_kind: PropKind): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(0.8, 0.8, 0.8).translate(0, 0.4, 0);
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.8), 3));
  return g;
}
