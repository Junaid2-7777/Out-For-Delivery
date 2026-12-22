import * as THREE from 'three';

/**
 * Shadows are blurred over half a metre, so the sun does not need the sculpted model. A coarse copy is
 * appended to the same buffers and only the shadow pass draws it: no second mesh, no second draw call.
 * Vertices are merged on a grid (per bone, so nothing tears), then flattened and doubled triangles go.
 */
export function coarse(pos: ArrayLike<number>, cell: number, bone?: ArrayLike<number>): { pos: number[]; bone: number[] } {
  const ids = new Map<string, number>(), sum: number[] = [], who: number[] = [], n = pos.length / 3, id = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], b = bone ? bone[i * 4] : 0;
    const k = `${b},${Math.round(x / cell)},${Math.round(y / cell)},${Math.round(z / cell)}`;
    let c = ids.get(k); if (c === undefined) { ids.set(k, (c = who.length)); who.push(b); sum.push(0, 0, 0, 0); }
    id[i] = c; sum[c * 4] += x; sum[c * 4 + 1] += y; sum[c * 4 + 2] += z; sum[c * 4 + 3]++;
  }
  const seen = new Set<string>(), out: number[] = [], bones: number[] = [];
  for (let i = 0; i < n; i += 3) {
    const a = id[i], b = id[i + 1], c = id[i + 2];
    if (a === b || b === c || a === c) continue;
    const k = a < b && a < c ? `${a},${b},${c}` : b < c ? `${b},${c},${a}` : `${c},${a},${b}`; // same triangle, same winding
    if (seen.has(k)) continue;
    seen.add(k);
    for (const v of [a, b, c]) { const w = sum[v * 4 + 3]; out.push(sum[v * 4] / w, sum[v * 4 + 1] / w, sum[v * 4 + 2] / w); bones.push(who[v]); }
  }
  return { pos: out, bone: bones };
}

/** Copies a non-indexed geometry with its coarse twin on the end. Every attribute grows; only position and part data matter for the twin. */
export function withCoarse(g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  const p = g.attributes.position, n = p.count, low = coarse(p.array, cell), m = low.pos.length / 3, out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    const src = a.array as Float32Array, arr = new (src.constructor as Float32ArrayConstructor)((n + m) * a.itemSize); arr.set(src);
    if (name === 'position') arr.set(low.pos, n * 3);
    out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize, a.normalized));
  }
  out.boundingSphere = g.boundingSphere?.clone() ?? null; out.boundingBox = g.boundingBox?.clone() ?? null;
  out.setDrawRange(0, n); out.userData.cast = m;
  return out;
}

const inSun = new Map<string, THREE.MeshDepthMaterial>();
/**
 * three draws every shadow with one material, and looks its program up again whenever a plain, a skinned and an instanced mesh take turns.
 * One each and nothing is looked up. The colour of a shadow map is never read, so none is written.
 */
export function sunMaterial(kind: 'plain' | 'skinned' | 'many' | 'inked'): THREE.MeshDepthMaterial {
  let m = inSun.get(kind); if (!m) { inSun.set(kind, (m = new THREE.MeshDepthMaterial())); m.colorWrite = false; }
  return m;
}
/** Gives everything in a scene that throws a shadow, and has no way of its own to, the material for its kind. */
export function dressForSun(scene: THREE.Object3D): void {
  scene.traverse((o) => {
    const m = o as THREE.InstancedMesh; if (!m.isMesh || !m.castShadow) return;
    if (m.customDepthMaterial) { m.customDepthMaterial.colorWrite = false; return; }
    m.customDepthMaterial = sunMaterial((o as THREE.SkinnedMesh).isSkinnedMesh ? 'skinned' : m.isInstancedMesh ? (m.instanceColor ? 'inked' : 'many') : 'plain');
  });
}

/** The camera sees the first `full` vertices, the sun sees the `cast` ones after them. */
export function castCoarse(mesh: THREE.Mesh, full: number, cast: number): void {
  mesh.geometry.setDrawRange(0, full);
  if (!cast) return;
  mesh.onBeforeShadow = () => { mesh.geometry.setDrawRange(full, cast); };
  mesh.onAfterShadow = () => { mesh.geometry.setDrawRange(0, full); };
}
