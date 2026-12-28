"""Build the orthographic veranda layout for the mascot's two play surfaces."""
import sys
from math import cos, radians, sin
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 4
scene.cycles.use_denoising = False
scene.render.resolution_x, scene.render.resolution_y = 1200, 1000
scene.render.resolution_percentage = 100
scene.world = bpy.data.worlds.new('Forest light')
scene.world.color = (.56, .68, .79)

# 12 × 10 camera gate. Coordinates in the player are fractions of that gate.
pitch = radians(18)
bpy.ops.object.camera_add(location=(0, 0, 1.75 / cos(pitch)), rotation=(radians(90) - pitch, 0, 0))
cam = scene.camera = bpy.context.object
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 12
cam.location += cam.rotation_euler.to_matrix() @ Vector((0, 0, 40))
bpy.ops.object.light_add(type='SUN', rotation=(radians(-48), radians(-29), 0))
sun = bpy.context.object.data
sun.energy, sun.angle = 4, .15
sun.color = (1, .83, .56)


def timber(name, center, size, color, bevel=.025):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    mat = bpy.data.materials.get(color)
    if not mat:
        mat = bpy.data.materials.new(color)
        mat.diffuse_color = (*[(v / 255) ** 2.2 for v in bytes.fromhex(color)], 1)
    obj.data.materials.append(mat)
    edge = obj.modifiers.new('Soft worn edges', 'BEVEL')
    edge.width, edge.segments = bevel, 3


for i in range(-8, 7):
    timber('Cedar boards', (0, i * 1.55, -.12), (14, 1.546, .24), ('A9774E', 'B48459', 'B7895F')[i % 3])
for x in (-5.14, 5.24):
    timber('Column', (x, 8, 4), (.57, .6, 8), '624334')
    timber('Column foot', (x, 8, .22), (.73, .76, .44), '453B35')
    timber('Brace', (x, 8, 3.92), (1.06, .81, .32), '80583D')
timber('Eaves', (0, 8, 4.64), (14, .86, .86), '5B4236')

# Front edge over the floor origin. The landing line is halfway back across the top.
left = (.57 - .5) * 12
high, depth = .145 * 10 / cos(pitch), .14 * 10 / sin(pitch)
for i in range(4):
    timber('Bench top', (left + 3, (i + .5) * depth / 4, high - .16),
           (6, depth / 4 - .006, .32), ('BE8F62', 'B6885F')[i % 2])
timber('Apron', (left + 3, .33, high - .55), (5.6, .24, .46), '845133')
for x in (left + .49, 5.67):
    for y in (.47, depth - .47):
        timber('Bench leg', (x, y, (high - .32) / 2), (.5, .5, high - .32), '69492F')
    timber('Runner', (x, depth / 2, .26), (.38, depth - .86, .22), '664A37')
timber('Distant garden', (0, 15, 0), (24, .1, 30), 'B8C6A9')

# With no plate, render the lighting and layout guide for the painter.
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if not args:
    scene.render.filepath = str(ROOT / 'layout.png')
else:
    # Project the painted plate through a fixed projector. The render camera stays editable.
    projector = bpy.data.objects.new('Painting projector', None)
    scene.collection.objects.link(projector)
    projector.location, projector.rotation_euler = cam.location, cam.rotation_euler
    paint = bpy.data.materials.new('Veranda • painted light')
    paint.use_nodes = True
    nodes, links = paint.node_tree.nodes, paint.node_tree.links
    nodes.clear()
    coords = nodes.new('ShaderNodeTexCoord')
    coords.object = projector
    uv = nodes.new('ShaderNodeVectorMath')
    uv.operation = 'MULTIPLY_ADD'
    # Register the painted bench's left edge and landing line with the guide.
    sx, sy = .552 / .57, .451 / .46
    uv.inputs[1].default_value = (sx / 12, sy / 10, 0)
    uv.inputs[2].default_value = (sx / 2, 1 - sy / 2, 0)
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(str(Path(args[0]).resolve()))
    tex.image.pack()
    tex.image.filepath = '//painting.webp'
    light = nodes.new('ShaderNodeEmission')
    out = nodes.new('ShaderNodeOutputMaterial')
    for i, node in enumerate((coords, uv, tex, light, out)):
        node.location.x = i * 320
    links.new(coords.outputs['Object'], uv.inputs[0])
    links.new(uv.outputs[0], tex.inputs[0])
    links.new(tex.outputs[0], light.inputs[0])
    links.new(light.outputs[0], out.inputs[0])
    for obj in scene.objects:
        if obj.type == 'MESH':
            obj.data.materials[0] = paint
    scene.view_settings.view_transform = 'Standard'
    scene.render.resolution_x, scene.render.resolution_y = 1536, 1280
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.quality = 94
    scene.render.filepath = '//veranda.webp'
    bpy.ops.object.select_all(action='DESELECT')
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.overlay.show_overlays = False
            view.region_3d.view_perspective = 'CAMERA'
            view.shading.type = 'MATERIAL'
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'veranda.blend'), compress=True)
bpy.ops.render.render(write_still=True)
