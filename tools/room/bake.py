"""python3 tools/room/bake.py [size] [samples]: works out the light for every still surface and writes
/tmp/room/{flat,solid}-{lamp,room,strip}.exr plus baked.glb, whose second UV set points into those pictures."""
import sys, os, time, math; sys.path.insert(0, os.path.dirname(__file__))
import bpy
import scene as S
SIZE = int(sys.argv[1]) if len(sys.argv) > 1 else 2048
SPP = int(sys.argv[2]) if len(sys.argv) > 2 else 96
t0 = time.time()
S.load(); S.lights(); S.world()
s = bpy.context.scene
s.cycles.samples = SPP; s.cycles.max_bounces = 8; s.cycles.sample_clamp_indirect = 6
s.render.bake.margin = 6; s.render.bake.use_clear = True
def activate(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = o.data.name = name
    return o
flat = [o for o in bpy.data.objects if o.type == 'MESH' and o['kind'] == 'flat']
solid = [o for o in bpy.data.objects if o.type == 'MESH' and o['kind'] == 'solid']
for o in flat + solid:
    if not o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
    o.data.uv_layers[0].name = 'UVMap'
    for m in o.data.materials:
        b = m.node_tree.nodes.get('Principled BSDF')
        if b: b['metal'] = b.inputs['Metallic'].default_value; b.inputs['Metallic'].default_value = 0

# Flat surfaces: straight-on UVs, packed by hand. name: axes (u, v), pixels per mm at 2048
K = {'desk': ('x', '-z', 0.55), 'toolsL': ('x', 'y', 0.56), 'badges': ('x', 'y', 0.56), 'back': ('x', 'y', 0.36), 'left': ('-z', 'y', 0.3), 'floor': ('x', '-z', 0.21), 'right': ('z', 'y', 0.2), 'corner': ('x', '-z', 0.42), 'toolsM': ('x', 'y', 0.56)}
axis = {'x': lambda p: p.x * 1000, 'y': lambda p: p.z * 1000, 'z': lambda p: -p.y * 1000}
val = lambda p, a: -axis[a[1]](p) if a[0] == '-' else axis[a](p)
X = Y = row = 4
for n in K:
    o = next(o for o in flat if o.name.split('.')[0] == n)
    a, b, k = K[n]
    U = [val(v.co, a) for v in o.data.vertices]; W = [val(v.co, b) for v in o.data.vertices]
    u0, w0 = min(U), min(W)
    w, h = (max(U) - u0) * k, (max(W) - w0) * k
    if X + w + 8 > 2048: X = 4; Y += row + 8; row = 0
    print(n, round(X), round(Y), round(w), round(h))
    lm = o.data.uv_layers.new(name='LM')
    for l in o.data.loops: lm.data[l.index].uv = ((X + (U[l.vertex_index] - u0) * k) / 2048, (Y + (W[l.vertex_index] - w0) * k) / 2048)
    X += w + 8; row = max(row, h)
assert Y + row < 2048, Y + row
flat = join(flat, 'flat')

solid = join(solid, 'solid')
activate(solid)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=0.00002)
bpy.ops.object.mode_set(mode='OBJECT')
solid.data.uv_layers.new(name='LM'); solid.data.uv_layers.active = solid.data.uv_layers['LM']
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0006, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')
print('solid tris', len(solid.data.loop_triangles) or len(solid.data.polygons), 'uv', time.time() - t0)
import numpy as np
c = np.empty(len(solid.data.loops) * 2, 'f4'); solid.data.uv_layers['LM'].data.foreach_get('uv', c); c = c.reshape(-1, 2); print('uv range', c.min(0), c.max(0))

for o in (flat, solid):
    o.data.uv_layers['LM'].active_render = True
    img = bpy.data.images.new(o.name, SIZE, SIZE, float_buffer=True, alpha=True)
    for m in {m for m in o.data.materials}:
        # The surface pictures use the first UV set, the bake writes to the second.
        for n in list(m.node_tree.nodes):
            if n.type == 'UVMAP': n.uv_map = 'UVMap'
            if n.type == 'TEX_IMAGE' and not n.inputs[0].is_linked:
                uv = m.node_tree.nodes.new('ShaderNodeUVMap'); uv.uv_map = 'UVMap'; m.node_tree.links.new(uv.outputs[0], n.inputs[0])
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = img; t.name = 'bake'
for group in ('lamp', 'room', 'strip'):
    S.only([group])
    for o in (flat, solid):
        activate(o); o.data.uv_layers.active = o.data.uv_layers['LM']
        img = bpy.data.images[o.name]
        for m in o.data.materials:
            nt = m.node_tree
            t = next((n for n in nt.nodes if n.type == 'TEX_IMAGE' and n.name.startswith('bake') and n.image == img), None)
            if not t: t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; t.name = 'bake'
            for n in nt.nodes: n.select = False
            t.select = True; nt.nodes.active = t
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, uv_layer='LM')
        a = np.empty(SIZE * SIZE * 4, 'f4'); img.pixels.foreach_get(a)
        np.save(f'/tmp/room/{o.name}-{group}.npy', a.reshape(SIZE, SIZE, 4)[::-1])
        print(group, o.name, 'max', a.max(), 'mean', a[a > 0].mean(), round(time.time() - t0), 's', flush=True)
for o in (flat, solid):
    for m in o.data.materials:
        b = m.node_tree.nodes.get('Principled BSDF'); b.inputs['Metallic'].default_value = b.get('metal', 0)
        for n in [n for n in m.node_tree.nodes if n.type == 'TEX_IMAGE']: m.node_tree.nodes.remove(n)
bpy.ops.object.select_all(action='DESELECT')
for o in (flat, solid):
    o.data.uv_layers['UVMap'].active_render = True
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath='/tmp/room/baked.glb', use_selection=True, export_texcoords=True, export_normals=True, export_materials='EXPORT', export_yup=True, export_animations=False)
print('done', time.time() - t0)
