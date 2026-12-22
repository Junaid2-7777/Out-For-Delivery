import * as THREE from 'three';
import type { Livery } from '../play/progress';
import { glowMaterial, leafMaterial } from './city-geo';
import { Beam, Birds, makeClouds, makeSea } from './city-life';
import { dressForSun, sunMaterial } from './models-lod';
import { makeRig } from './models';
import { afterDraw, riderShot } from './photo';
import { printMaterial } from './print';
import type { Stage } from './scene';

/*
 * A program takes the driver 0.1 to 0.6 s to build, on threads of its own, and until it is built the first draw with it holds
 * everything up. So each is asked for as soon as the thing that needs it can be made, and the driver works while the city is
 * laid out. Nothing here waits: the warm-up asks for every program again, finds most of them done, and waits for the rest.
 */

/** The parts of a postprocessing pass that its types keep to themselves. */
interface Printed { enabled: boolean; renderToScreen: boolean; scene: THREE.Scene; camera: THREE.Camera; fullscreenMaterial: THREE.Material | null; effects?: Smooth[] }
interface Smooth { edgeDetectionPass?: Printed; weightsPass?: Printed; renderTargetEdges?: THREE.WebGLRenderTarget; renderTargetWeights?: THREE.WebGLRenderTarget }

const ask = (r: THREE.WebGLRenderer, to: THREE.WebGLRenderTarget | null, what: THREE.Object3D, by: THREE.Camera, lit?: THREE.Scene): Promise<unknown> => {
  const was = r.getRenderTarget(); r.setRenderTarget(to); const job = r.compileAsync(what, by, lit).catch(() => {}); r.setRenderTarget(was); return job;
};

/** The print and the edge smoothing, the longest in the game. They need a stage and nothing else. */
export function rehearsePrint({ renderer, composer }: Stage): void {
  for (const pass of composer.passes as unknown as Printed[]) {
    if (!pass.enabled || !pass.scene || !pass.fullscreenMaterial) continue;
    void ask(renderer, pass.renderToScreen ? null : composer.outputBuffer, pass.scene, pass.camera);
    for (const e of pass.effects ?? []) for (const [inner, to] of [[e.edgeDetectionPass, e.renderTargetEdges], [e.weightsPass, e.renderTargetWeights]] as const) if (inner && to) void ask(renderer, to, inner.scene, inner.camera);
  }
}

/** Everything standing in the scene by now, in the light and as a shadow, and a scrap of each thing the city will be made of. */
export function rehearseScene({ renderer, composer, scene }: Stage, cam: THREE.Camera): void {
  const scrap = new THREE.BufferGeometry(), town = new THREE.Group();
  for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2], ['sway', 1]] as const) scrap.setAttribute(name, new THREE.BufferAttribute(new Float32Array(size * 3), size));
  const sign = new THREE.Texture(), ride = printMaterial({ dots: 'none', cutout: true, side: THREE.DoubleSide }), hung = new THREE.InstancedMesh(scrap, ride, 1); hung.setColorAt(0, new THREE.Color()); hung.castShadow = hung.receiveShadow = true;
  town.add(makeSea(), makeSea(scrap), makeClouds(), new Beam(0, 0).mesh, new Birds().mesh, hung);
  for (const m of [printMaterial({ cutout: true }), printMaterial({ color: 0xfffffd }), leafMaterial(), glowMaterial(sign), printMaterial({ map: sign, transparent: true }), ride, new THREE.MeshBasicMaterial({ vertexColors: true })]) { const o = new THREE.Mesh(scrap, m); o.castShadow = o.receiveShadow = true; town.add(o); }
  scene.add(town); dressForSun(scene);
  void ask(renderer, composer.inputBuffer, scene, cam);
  // three only looks for programs on an object's own material, so each caster is asked about again under a copy that wears its shadow.
  const casters: THREE.Object3D[] = [], sides = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
  scene.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh || !m.castShadow || Array.isArray(m.material)) return;
    const shade = (m.customDepthMaterial ?? sunMaterial('plain')) as THREE.MeshDepthMaterial;
    casters.push(Object.create(m, { material: { value: shade }, side: { value: m.material.shadowSide ?? sides[m.material.side] } }) as THREE.Object3D);
  });
  const small = new THREE.WebGLRenderTarget(8, 8);
  for (const side of [THREE.BackSide, THREE.FrontSide, THREE.DoubleSide]) {
    const row = casters.filter((c) => (c as unknown as { side: number }).side === side); if (!row.length) continue;
    for (const c of row) (c as THREE.Mesh<THREE.BufferGeometry, THREE.Material>).material.side = side;
    const line = new THREE.Group(); line.traverse = (f) => { row.forEach(f); }; void ask(renderer, small, line, cam, scene);
  }
  scene.remove(town);
}

/**
 * The turntable of the garage and the last page draws the rider in two materials of its own, and the first look used to stop
 * the page for a third of a second while they were built. Call what this returns at the end of the load, and one still is taken for real.
 */
export function rehearseTurn(r: THREE.WebGLRenderer, cam: THREE.Camera): (worn: Livery) => void {
  const inks = [new THREE.MeshBasicMaterial({ vertexColors: true }), new THREE.MeshNormalMaterial()], to = new THREE.WebGLRenderTarget(8, 8);
  for (const m of inks) {
    const { root } = makeRig('player'); root.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = m; });
    void ask(r, to, root, cam);
  }
  return (worn) => { afterDraw(r, cam, new THREE.Vector3()); riderShot(worn, 1, worn); for (const m of inks) m.dispose(); to.dispose(); };
}
