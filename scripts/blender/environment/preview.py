import bpy, sys, math
from mathutils import Vector
out = sys.argv[sys.argv.index('--') + 1]
sc = bpy.context.scene
try: sc.render.engine = 'BLENDER_EEVEE'
except TypeError: sc.render.engine = 'BLENDER_EEVEE_NEXT'
sc.render.resolution_percentage = 60
sc.eevee.taa_render_samples = 16
def shot(name, loc, at):
    cam = sc.camera if name == 'landing' else None
    if cam is None:
        d = bpy.data.cameras.new(name); d.lens = 24; d.clip_end = 5000
        cam = bpy.data.objects.new(name, d); sc.collection.objects.link(cam)
        cam.location = loc
        cam.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam
    sc.render.filepath = f'{out}/env-{name}.jpg'
    sc.render.image_settings.file_format = 'JPEG'
    bpy.ops.render.render(write_still=True)
shot('landing', None, None)
shot('aerial', (130, -280, 120), (0, -110, 12))
shot('walk', (6, -150, 15), (-20, -95, 16))
