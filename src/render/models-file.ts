import * as THREE from 'three';

const JSON_CHUNK = 0x4e4f534a;
interface Gltf {
  nodes: { name: string; mesh?: number; matrix?: unknown; translation?: unknown; rotation?: unknown; scale?: unknown }[];
  meshes: { primitives: { attributes: Record<string, number>; indices?: number }[] }[];
  accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string; normalized?: boolean }[];
  bufferViews: { byteOffset?: number; byteLength: number; byteStride?: number }[];
}
const ARRAYS = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array } as const;
const WIDTH: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/**
 * Reads our own kit.glb: one tightly packed primitive a mesh, one mesh a node, no transforms, materials or images.
 * That is all tools/blender ever writes, so the general loader (and its download) is not needed. Anything else throws, and the caller falls back.
 */
export function readKit(file: ArrayBuffer): Map<string, THREE.BufferGeometry> {
  const head = new DataView(file);
  if (head.getUint32(0, true) !== 0x46546c67 || head.getUint32(16, true) !== JSON_CHUNK) throw new Error('not a kit');
  const size = head.getUint32(12, true), doc = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, size))) as Gltf, bin = 28 + size;
  const read = (i: number): THREE.BufferAttribute => {
    const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], Kind = ARRAYS[a.componentType as keyof typeof ARRAYS], width = WIDTH[a.type];
    if (!Kind || !width || v.byteStride) throw new Error('unknown kit layout');
    return new THREE.BufferAttribute(new Kind(file, bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), a.count * width), width, a.normalized ?? false);
  };
  const out = new Map<string, THREE.BufferGeometry>();
  for (const n of doc.nodes) {
    if (n.mesh === undefined) continue;
    if (n.matrix || n.translation || n.rotation || n.scale || doc.meshes[n.mesh].primitives.length > 1) throw new Error('unknown kit layout');
    const { attributes: a, indices } = doc.meshes[n.mesh].primitives[0], g = new THREE.BufferGeometry();
    if (a.COLOR_0 === undefined || a.NORMAL === undefined) continue;
    g.setAttribute('position', read(a.POSITION)); g.setAttribute('normal', read(a.NORMAL)); g.setAttribute('color', read(a.COLOR_0));
    if (indices === undefined) { out.set(n.name, g); continue; }
    g.setIndex(read(indices)); out.set(n.name, g.toNonIndexed());
  }
  return out;
}
