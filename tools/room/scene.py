"""The room in Blender: surfaces, lamps and strips. Used by preview.py and bake.py. Units are metres, z up."""
import bpy, math, os, json, re
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
TEX = os.path.join(ROOT, 'public/room/surface')
CUT = os.path.join(ROOT, 'public/room')
L = {}
src = re.sub(r'//[^\n]*', '', open(os.path.join(ROOT, 'src/scripts/room/layout.js')).read())
for k, v in re.findall(r'export const (\w+) = (.*?);', src):
    L[k] = json.loads(re.sub(r'(\w+):', r'"\1":', v))
at = lambda x, y, z: Vector((x, -z, y)) / 1000  # from the site's axes to Blender's


def surfaces():
    for m in bpy.data.materials:
        if not m.node_tree: continue
        nt = m.node_tree
        b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not b: continue
        kind, _, name = re.sub(r'\.\d{3}$', '', m.name).partition(':')
        if kind not in ('tex', 'cut'): continue
        img = nt.nodes.new('ShaderNodeTexImage')
        img.image = bpy.data.images.load(f'{TEX}/{name}.webp' if kind == 'tex' else f'{CUT}/{name}.webp', check_existing=True)
        out = img.outputs[0]
        if kind == 'cut':  # the site reads these pictures the other way up
            uv, flip = nt.nodes.new('ShaderNodeUVMap'), nt.nodes.new('ShaderNodeMapping'); uv.name = 'flip'
            flip.inputs['Scale'].default_value[1] = -1; flip.inputs['Location'].default_value[1] = 1
            nt.links.new(uv.outputs[0], flip.inputs[0]); nt.links.new(flip.outputs[0], img.inputs[0])
        if kind == 'tex':
            tint = nt.nodes.new('ShaderNodeMix'); tint.data_type = 'RGBA'; tint.blend_type = 'MULTIPLY'
            tint.inputs[0].default_value = 1
            nt.links.new(out, tint.inputs[6]); tint.inputs[7].default_value = b.inputs['Base Color'].default_value
            out = tint.outputs[2]
            b.inputs['Roughness'].default_value = 0.6
        nt.links.new(out, b.inputs['Base Color'])


def load(d='/tmp/room'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.render.threads_mode = 'AUTO'
    for f in ('room', 'occ'):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=f'{d}/{f}.glb')
        new = [o for o in bpy.data.objects if o not in before]
        for o in [o for o in new if o.type == 'MESH']:
            top = o
            while top.parent: top = top.parent
            names = []
            p = o
            while p: names.append(p.name); p = p.parent
            o['kind'] = 'occ' if f == 'occ' else 'flat' if any(n.startswith('flat') for n in names) else 'solid'
            w = o.matrix_world.copy(); o.parent = None
            if o.data.users > 1: o.data = o.data.copy()
            o.matrix_world = w
            o.data.transform(w); o.matrix_world.identity()
            for v in o.data.vertices: v.co /= 1000
        for o in new:
            if o.type != 'MESH': bpy.data.objects.remove(o)
    surfaces()
    # Close the room, so light bounces the way it would.
    def quad(name, pts, c):
        me = bpy.data.meshes.new(name); me.from_pydata([at(*p) for p in pts], [], [(0, 1, 2, 3)])
        o = bpy.data.objects.new(name, me); o['kind'] = 'close'
        m = bpy.data.materials.new(name); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*c, 1); m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.9
        me.materials.append(m); s.collection.objects.link(o); o.visible_camera = False
    a, b, f, c, w, n = L['LEFT'], L['RIGHT'], L['FLOOR'], L['CEILING'], L['WALL'], 3300
    quad('ceiling', [(a, c, w), (b, c, w), (b, c, n), (a, c, n)], (0.6, 0.58, 0.55))
    quad('front', [(a, f, n), (b, f, n), (b, c, n), (a, c, n)], (0.16, 0.15, 0.14))
    for x in (a, b): quad('side', [(x, f, 1700), (x, f, n), (x, c, n), (x, c, 1700)], (0.4, 0.38, 0.35))
    quad('floor2', [(a, f, 2100), (b, f, 2100), (b, f, n), (a, f, n)], (0.08, 0.08, 0.09))


def glow(name, size, pos, colour, power, group, rot=(0, 0, 0)):
    """A soft rectangular light. Size in mm, power in watts."""
    d = bpy.data.lights.new(name, 'AREA'); d.shape = 'RECTANGLE'; d.size, d.size_y = size[0] / 1000, size[1] / 1000
    d.color = colour; d.energy = power
    o = bpy.data.objects.new(name, d); o.location = at(*pos); o.rotation_euler = rot; o['group'] = group
    bpy.context.scene.collection.objects.link(o)
    return o


def lights():
    """Three groups, each worked out on its own: `lamp`, `room` (everything that stays on) and `strip` (white; the site tints it)."""
    warm, soft, cold = (1, 0.68, 0.38), (1, 0.89, 0.76), (0.72, 0.85, 1)
    x, y, z = (a + b for a, b in zip(L['LAMP'], L['LAMP_HEAD']))
    d = bpy.data.lights.new('bulb', 'POINT'); d.energy = 15; d.color = warm; d.shadow_soft_size = 0.022
    o = bpy.data.objects.new('bulb', d); o['group'] = 'lamp'
    tilt = Vector((0, -66, 0)); from mathutils import Euler
    o.location = at(x, y, z) + (Vector((0.030, 0.018, -0.056)))
    bpy.context.scene.collection.objects.link(o)
    glow('over', (1500, 700), (-150, L['CEILING'] - 60, 760), soft, 34, 'room')
    # Screen, printer and the strip behind the name
    m = L['MONITOR']
    glow('screen', (560, 320), (m['x'], 256, m['z'] + 22), cold, 2.4, 'room', (math.pi / 2, 0, m['turn']))
    p = L['PRINTER']; c = L['CORNER']
    glow('chamber', (300, 60), (p['x'], c['y'] + 398, p['z'] + 20), cold, 2.2, 'room', (0, 0, p['turn']))
    X, Y = L['SIGN']
    glow('name', (840, 60), (X + 440, Y + 60, L['WALL'] + 20), (1, 0.55, 0.22), 2.6, 'room', (-math.pi / 2, 0, 0))
    # Strips stuck 12 mm off the wall behind the boards, clock, shelf and table, shining at the wall
    def frame(cx, cy, w, h, put, k):
        for sx, sy, W, H in ((0, 1, w, 10), (0, -1, w, 10), (1, 0, 10, h), (-1, 0, 10, h)):
            put((cx + sx * w / 2, cy + sy * h / 2), (W, H), k * max(W, H) / 1000)
    back = lambda c, s, e: glow('strip', s, (c[0], c[1], L['WALL'] + 14), (1, 1, 1), e, 'strip', (-math.pi / 2, 0, 0))
    side = lambda c, s, e: glow('strip', (s[1], s[0]), (L['LEFT'] + 14, c[1], c[0]), (1, 1, 1), e, 'strip', (0, math.pi / 2, 0))
    tx, ty = L['TOOLS']
    frame((tx - 470 - 280 + L['BADGES'][0] + 280) / 2, ty, 1500 - 60, 560 - 60, back, 17)
    k = L['CLOCK']; frame(k['z'], k['y'], 973 - 80, 419 - 80, side, 15)
    s = L['SHELF']; back((s['x'], s['y'] - 22), (s['w'] - 60, 10), 9)


def only(groups):
    for o in bpy.data.objects:
        if o.type == 'LIGHT': o.hide_render = o['group'] not in groups


def world(v=0.0):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[1].default_value = v
