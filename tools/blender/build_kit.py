"""Step 2 of 2 (after dump.mjs): turns the code-sculpted heroes into public/models/kit.glb.

Run inside Blender with JSON_PATH and GLB_PATH defined, for example
    exec(compile(open(script).read(), script, 'exec'), {'JSON_PATH': ..., 'GLB_PATH': ...})

Works only in its own scene, OFD_Kit. Soft forms (jackets, haunches, animals) are voxel-fused so
limbs flow into bodies, smoothed and thinned; hard parts keep their split normals. Then a little
violet occlusion is baked into the vertex colours. Alpha 0 marks a panel that the game tints.
"""
import bpy, bmesh, json, math, random
from collections import defaultdict
from mathutils import Vector
from mathutils.bvhtree import BVHTree

SOFT = {'player': {'chassis': 2, 'front': 1, 'rider': 9}, 'rival': {'chassis': 2, 'front': 1, 'rider': 9}, 'cop': {'chassis': 1, 'rider': 9},
        'cow': {'body': 1, 'head': 1}, 'dog': {'body': 1, 'head': 1, 'tail': 1}}  # part: how many of its largest colour groups to fuse
VOXEL = {'dog': 0.02, 'cow': 0.03}
BUDGET = {'dog': 0.75}
AO_TINT, AO_MAX, AO_DIST = (0.62, 0.50, 0.86), 0.5, 0.45

data = json.load(open(JSON_PATH))
old_scene = next((s for s in bpy.data.scenes if s.name != 'OFD_Kit'), bpy.context.window.scene)
kit = bpy.data.scenes.get('OFD_Kit') or bpy.data.scenes.new('OFD_Kit')
for o in list(kit.objects):
    m = o.data; bpy.data.objects.remove(o)
    if m and m.users == 0: bpy.data.meshes.remove(m)
for m in [m for m in bpy.data.meshes if '__' in m.name and m.users == 0]: bpy.data.meshes.remove(m)
bpy.context.window.scene = kit

def b(p): return (p[0], -p[2], p[1])

def groups(part):
    p, n, c = part['p'], part['n'], part['c']; out = defaultdict(list)
    for v in range(0, len(p) // 3, 3):
        out[tuple(c[v * 4:v * 4 + 4])].append([(b(p[i * 3:i * 3 + 3]), b(n[i * 3:i * 3 + 3])) for i in (v, v + 1, v + 2)])
    return out

def fuse(tris, voxel, budget):
    me = bpy.data.meshes.new('tmp'); bm = bmesh.new()
    for t in tris: bm.faces.new([bm.verts.new(q[0]) for q in t])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('tmp', me); kit.collection.objects.link(ob)
    r = ob.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = voxel
    s = ob.modifiers.new('s', 'SMOOTH'); s.factor = 0.5; s.iterations = 5
    d = ob.modifiers.new('d', 'DECIMATE')
    dg = bpy.context.evaluated_depsgraph_get(); full = sum(len(f.vertices) - 2 for f in ob.evaluated_get(dg).data.polygons)
    d.ratio = min(1, budget / max(1, full)); ob.update_tag(); dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg).to_mesh(); ev.calc_loop_triangles(); out = []
    for t in ev.loop_triangles: out.append([(tuple(ev.vertices[i].co), tuple(ev.vertices[i].normal)) for i in t.vertices])
    ob.evaluated_get(dg).to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    return out

random.seed(7)
RAYS = []
while len(RAYS) < 22:
    v = Vector([random.uniform(-1, 1) for _ in range(3)])
    if 0.1 < v.length < 1: RAYS.append(v.normalized())

models = defaultdict(dict)
for name, part in data.items():
    kind, sub = name.split('__'); g = groups(part); done = []
    ranked = sorted(g, key=lambda k: -len(g[k])); soft = 0
    want = SOFT.get(kind, {}).get(sub, 0)
    if kind in ('player', 'rival') and sub == 'chassis':
        # Floorboard, haunches and leg shield become one moulded shell.
        key = {'player': (1.0, 0.0273, 0.1746), 'rival': (1.0, 0.6445, 0.0137)}[kind]
        near = sorted(g, key=lambda k: sum(abs(x - y) for x, y in zip(k, key)))[0]
        done.append((near, fuse(g.pop(near), 0.026, 1100))); ranked = []; want = 0
    for c in ranked:
        tris = g[c]
        if soft < want and len(tris) > 60:
            soft += 1; done.append((c, fuse(tris, VOXEL.get(kind, 0.022), len(tris) * BUDGET.get(kind, 0.9)))); g.pop(c)
    models[kind][sub] = done + list(g.items())

total = 0
for kind, parts in models.items():
    vs, fs = [], []
    for gl in parts.values():
        for _, tris in gl:
            for t in tris: fs.append((len(vs), len(vs) + 1, len(vs) + 2)); vs.extend(q[0] for q in t)
    tree = BVHTree.FromPolygons(vs, fs); memo = {}
    def ao(p, n):
        k = tuple(round(x, 3) for x in p) + tuple(round(x, 1) for x in n)
        if k in memo: return memo[k]
        nv = Vector(n); o = Vector(p) + nv * 0.015; hit = tot = 0.0
        for r in RAYS:
            d = r if r.dot(nv) > 0 else -r; w = d.dot(nv); tot += w
            loc, hn, _, dist = tree.ray_cast(o, d, AO_DIST)
            if loc and hn.dot(d) < 0: hit += w * (1 - dist / AO_DIST)
        memo[k] = min(AO_MAX, max(0, hit / max(tot, 1e-6) - 0.08) * 1.3); return memo[k]
    for sub, gl in parts.items():
        me = bpy.data.meshes.new(f'{kind}__{sub}'); co, fa, no, cc, seen = [], [], [], [], {}
        for c, tris in gl:
            for t in tris:
                f = []
                for q in t:
                    # Share a vertex only when position, normal and ink all agree.
                    k = (tuple(round(x, 4) for x in q[0]), tuple(round(x, 2) for x in q[1]), c)
                    if k not in seen:
                        a = 0 if kind == 'prop' else ao(*q)
                        seen[k] = len(co); co.append(q[0]); no.append(q[1]); cc.append([c[i] * (1 - a + a * AO_TINT[i]) for i in range(3)] + [c[3]])
                    f.append(seen[k])
                if len(set(f)) == 3: fa.append(f)
        me.from_pydata(co, [], fa); me.normals_split_custom_set_from_vertices(no)
        at = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        for i, c in enumerate(cc): at.data[i].color = c
        me.color_attributes.active_color = at; me.color_attributes.render_color_index = 0
        ob = bpy.data.objects.new(f'{kind}__{sub}', me); kit.collection.objects.link(ob); total += len(fa)

props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
opts = dict(filepath=GLB_PATH, export_format='GLB', use_active_scene=True, export_vertex_color='ACTIVE', export_materials='NONE', export_animations=False, export_yup=True, export_normals=True, export_texcoords=False, export_active_vertex_color_when_no_material=True)
bpy.ops.export_scene.gltf(**{k: v for k, v in opts.items() if k in props})
# Lay the kit out in a row for viewing, after the export.
for i, kind in enumerate(models):
    for sub in models[kind]: kit.objects[f'{kind}__{sub}'].location.x = i * 3.4
bpy.context.window.scene = old_scene
import os
print('triangles', total, 'bytes', os.path.getsize(GLB_PATH))
