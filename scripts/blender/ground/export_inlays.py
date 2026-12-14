"""The brass inlays' geometry alone for the site (it shades them itself, from public/assets/ground/brass_*).
    blender -b asset-src/ground-plaza/plaza_ground.blend -P scripts/blender/ground/export_inlays.py -- out.glb"""
import bpy, sys
out = sys.argv[sys.argv.index('--') + 1]
bpy.ops.object.select_all(action='DESELECT')
ob = bpy.data.objects['brass_inlays']
ob.select_set(True)
bpy.context.view_layer.objects.active = ob
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_yup=True, export_materials='NONE',
                          export_normals=True, export_texcoords=True, export_lights=False, export_cameras=False)
