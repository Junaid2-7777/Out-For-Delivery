import * as THREE from 'three';
import { impact } from './impact';
import { makeRig, type RigKind } from './models';
import { PRINT } from './print';
import { breathe, pacer } from './breathe';
import { dressForSun } from './models-lod';
import type { Stage } from './scene';

/** Never longer than this for the driver to catch up at the end. */
const WAIT = 1500;

/**
 * Draws one of everything behind the loader. Programs, shadow programs and vertex buffers are only truly built at the
 * first draw, so without this the first dog, the first wreck and the first bus each cost a visible stutter.
 * It goes in small batches with a breath between them, so the loading screen keeps moving.
 */
export async function warmUp(stage: Stage, camera: THREE.Camera, tints: Partial<Record<RigKind, readonly number[]>>, progress: (share: number) => void = () => {}): Promise<void> {
  const { scene, renderer } = stage, cast = new THREE.Group(), pause = pacer();
  for (const k of ['cop', 'rival', 'uncle', 'dog', 'cow', 'train'] as const) { cast.add(makeRig(k).root); await pause(); }
  for (const [k, list] of Object.entries(tints)) for (const c of list) { cast.add(makeRig(k as RigKind, c).root); await pause(); }
  for (let i = 0; i < 5; i++) cast.add(makeRig('dog').root); // every coat
  scene.add(cast); dressForSun(scene);

  // Shadows and lights stay as they are in play, so every batch builds the very programs the ride will ask for.
  await compile(stage, camera);
  const things: THREE.Mesh[] = [];
  scene.traverse((o) => { if ('material' in o) things.push(o as THREE.Mesh); });
  // One of each material first: that is where the time goes. Then the buffers of everything else, by weight.
  const seen = new Set<string>(), first: THREE.Mesh[] = [], rest: THREE.Mesh[] = [];
  for (const m of things) {
    const key = `${[m.material].flat().map((x) => x.uuid).join()}${m.type}${(m as THREE.InstancedMesh).isInstancedMesh ? !!(m as THREE.InstancedMesh).instanceColor : ''}${m.castShadow}`;
    (seen.has(key) ? rest : first).push(m); seen.add(key);
  }
  const queue = [...first, ...rest], { style } = renderer.domElement, small = stage.composer.inputBuffer.clone(); small.setSize(96, 54);
  style.visibility = 'hidden'; // half a city is nobody's business
  for (let i = 0, size = 8; i < queue.length;) {
    const t = performance.now(), batch = new Set<THREE.Object3D>(queue.slice(i, i + size)); i += size;
    show(scene, batch, () => { renderer.setRenderTarget(small); renderer.render(scene, camera); renderer.setRenderTarget(null); });
    const took = performance.now() - t; size = took < 60 ? size * 3 : took > 120 ? Math.max(4, size >> 1) : size;
    progress(Math.min(1, i / queue.length) * 0.9); await breathe();
  }
  // The whole frame last, through the real chain, for the print and the edge smoothing.
  show(scene, null, () => stage.composer.render(0));
  await settle(renderer.getContext() as WebGL2RenderingContext);
  small.dispose(); progress(1);
  scene.remove(cast); style.visibility = ''; camera.updateMatrixWorld();
}

/** The parts of a postprocessing pass that its types keep to themselves. */
interface Printed {
  enabled: boolean; renderToScreen: boolean; scene: THREE.Scene; camera: THREE.Camera; fullscreenMaterial: THREE.Material | null;
  effects?: { edgeDetectionPass?: Printed; weightsPass?: Printed; renderTargetEdges?: THREE.WebGLRenderTarget; renderTargetWeights?: THREE.WebGLRenderTarget }[];
}

/** Asks for every program at once and lets the driver build them side by side while the page goes on. */
async function compile({ scene, renderer, composer }: Stage, camera: THREE.Camera): Promise<void> {
  // For the target each is really drawn to, or every program is built twice.
  const jobs: Promise<unknown>[] = [], ask = (what: THREE.Object3D, by: THREE.Camera, to: THREE.WebGLRenderTarget | null) => { renderer.setRenderTarget(to); jobs.push(renderer.compileAsync(what, by).catch(() => {})); };
  ask(scene, camera, composer.inputBuffer);
  for (const pass of composer.passes as unknown as Printed[]) {
    if (!pass.enabled || !pass.scene || !pass.fullscreenMaterial) continue; // the city's own pass has no sheet
    ask(pass.scene, pass.camera, pass.renderToScreen ? null : composer.outputBuffer);
    for (const e of pass.effects ?? []) for (const [inner, to] of [[e.edgeDetectionPass, e.renderTargetEdges], [e.weightsPass, e.renderTargetWeights]] as const) if (inner && to) ask(inner.scene, inner.camera, to);
  }
  renderer.setRenderTarget(null);
  await Promise.all(jobs);
}

/** Draws with only this batch in the scene (null: all of it). Everything is put back before returning, so nothing else ever sees the scene half hidden. */
function show(scene: THREE.Scene, batch: Set<THREE.Object3D> | null, render: () => void): void {
  const back: (() => void)[] = [];
  scene.traverse((o) => {
    if (!('material' in o)) { const { visible } = o; if (!visible) { o.visible = true; back.push(() => { o.visible = false; }); } return; }
    const m = o as THREE.InstancedMesh, { visible, frustumCulled } = o, count = m.count, mask = o.layers.mask, on = !batch || batch.has(o);
    o.visible = true; if (!on) o.layers.mask = 0; else { o.frustumCulled = false; if (m.isInstancedMesh && !count) m.count = 1; }
    back.push(() => { o.visible = visible; o.frustumCulled = frustumCulled; o.layers.mask = mask; if (m.isInstancedMesh) m.count = count; });
  });
  PRINT.uBlowBy.value.z = impact.u.uBlow.value = 1; // the first big hit must not be the first time its branch runs
  render();
  PRINT.uBlowBy.value.z = impact.u.uBlow.value = 0;
  for (const f of back) f();
}

/** Waits for the driver to finish what it was given, without holding up the page. */
function settle(gl: WebGL2RenderingContext): Promise<void> {
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t = performance.now(); gl.flush();
  return new Promise((ok) => {
    const look = (): void => {
      if (sync && !gl.isContextLost() && gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED && performance.now() - t < WAIT) { setTimeout(look, 2); return; }
      if (sync) gl.deleteSync(sync); ok();
    };
    setTimeout(look, 0);
  });
}
