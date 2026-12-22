// Step 1 of 2: writes the code-sculpted hero parts to JSON for Blender. node tools/blender/dump.mjs <out.json>
// Step 2: run build_kit.py inside Blender with OFD_JSON and OFD_GLB set.
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';
const KEYS = ['player', 'rival', 'cop', 'uncle', 'dog', 'cow', 'auto', 'car', 'bus', 'tempo'];
const vite = await createServer({ configFile: false, server: { middlewareMode: true, ws: false, hmr: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true }, cacheDir: 'node_modules/.vite-dump' });
const { buildKit } = await vite.ssrLoadModule('/src/render/models-kit.ts');
const { buildProp } = await vite.ssrLoadModule('/src/render/models-props.ts');
const out = {}, r = (a, d) => Array.from(a, (v) => +v.toFixed(d));
const put = (name, s) => { const g = s.raw(); if (g.attributes.position.count) out[name] = { p: r(g.attributes.position.array, 4), n: r(g.attributes.normal.array, 3), c: r(g.attributes.color.array, 4) }; };
for (const k of KEYS) for (const [part, s] of Object.entries(buildKit(k))) put(`${k}__${part}`, s);
put('prop__palm', buildProp('palm'));
writeFileSync(process.argv[2], JSON.stringify(out));
console.log(Object.keys(out).length, 'parts');
await vite.close();
