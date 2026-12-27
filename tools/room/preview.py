"""python3 tools/room/preview.py out.png [groups] [width] [samples]: a quick look at the lighting."""
import sys, os, math; sys.path.insert(0, os.path.dirname(__file__))
import bpy
from mathutils import Vector
import scene as S
out, groups, W, spp = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else 'lamp,room,strip').split(','), int(sys.argv[3]) if len(sys.argv) > 3 else 720, int(sys.argv[4]) if len(sys.argv) > 4 else 48
S.load(); S.lights(); S.world(); S.only(groups)
s = bpy.context.scene
tint = os.environ.get('TINT')
for o in bpy.data.objects:
    if o.type == 'LIGHT' and o['group'] == 'strip': o.data.color = (0.05, 0.22, 1)
a = [float(v) for v in os.environ.get('CAM', '-20,360,0,3300,0.2,0.09,38').split(',')]
at, dist, yaw, pitch, fov = S.at(*a[:3]), a[3] / 1000, a[4], a[5], a[6]
c = bpy.data.cameras.new('c'); c.sensor_fit = 'VERTICAL'; c.angle = math.radians(fov); o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o
d = Vector((math.sin(yaw) * math.cos(pitch), -math.cos(yaw) * math.cos(pitch), math.sin(pitch)))
o.location = at + d * dist; o.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
s.render.resolution_x, s.render.resolution_y = W, int(W * 0.6)
s.cycles.samples = spp; s.cycles.use_denoising = True; s.cycles.max_bounces = 6
s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = float(os.environ.get('EXP', '0'))
s.render.filepath = out; bpy.ops.render.render(write_still=True)
