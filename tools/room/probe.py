"""python3 tools/room/probe.py: a 360 degree picture of the room from above the table, one per light group. The site uses it for reflections."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
import bpy, numpy as np
import scene as S
S.load(); S.lights(); S.world()
s = bpy.context.scene
for o in bpy.data.objects:
    if o.type == 'MESH' and o['kind'] == 'occ': o.hide_render = True
    if o.type == 'MESH' and o['kind'] == 'close': o.visible_camera = True
    if o.type == 'LIGHT': o.visible_camera = True
c = bpy.data.cameras.new('c'); c.type = 'PANO'; c.panorama_type = 'EQUIRECTANGULAR'; c.clip_start = 0.001
o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o
o.location = S.at(-60, 230, 330); o.rotation_euler = (np.pi / 2, 0, 0)
s.render.resolution_x, s.render.resolution_y = 512, 256
s.cycles.samples = 256; s.cycles.use_denoising = True; s.cycles.sample_clamp_indirect = 8
s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '32'
for g in ('lamp', 'room', 'strip'):
    S.only([g]); s.render.filepath = f'/tmp/room/probe-{g}.exr'; bpy.ops.render.render(write_still=True)
    i = bpy.data.images.load(f'/tmp/room/probe-{g}.exr'); a = np.empty(512 * 256 * 4, 'f4'); i.pixels.foreach_get(a); a = a.reshape(256, 512, 4)[::-1]
    np.save(f'/tmp/room/probe-{g}.npy', a); print(g, a[..., :3].max(), a[..., :3].mean())
