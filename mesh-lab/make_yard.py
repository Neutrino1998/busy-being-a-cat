"""Build an orthographic garden and its unseen canopy. Export reusable geometry for WebGL."""

import json
from functools import lru_cache
from math import atan, atan2, cos, pi, sin
from pathlib import Path
from random import Random

import bpy

# isort: split
# In standalone Blender Python, importing bpy registers bmesh and mathutils.
import bmesh
from mathutils import Matrix, Vector

here = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.render.resolution_x, scene.render.resolution_y = 1680, 1400
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = 'Standard'
scene.cycles.samples = 9
scene.cycles.max_bounces = 0
scene.cycles.use_denoising = False
scene.render.threads_mode = 'FIXED'
scene.render.threads = 5
rng = Random(71)
rand = rng.uniform
pitch = 0.53
bpy.ops.object.camera_add(rotation=(pi / 2 - pitch, 0, 0))
cam = scene.camera = bpy.context.object
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 12
cam.location = Vector((6, 5 / sin(pitch), 0)) + Vector((0, -cos(pitch), sin(pitch))) * 40
bpy.ops.object.light_add(type='SUN')
sun = bpy.context.object
sun.rotation_euler = Vector((0.98, 0.59, -1)).to_track_quat('-Z', 'Y').to_euler()
sun.data.angle = 0.005
sun.data.energy = pi * 1.46
sun.data.color = (1, 0.82, 0.53)
foliage = {
    'E5492E',
    'FFF5BB',
    'FFF1C4',
    'B6A3D4',
    '967DB7',
    '477F58',
    '327256',
    '478862',
    '779C48',
    '539458',
    '639B5B',
    '6FAA4A',
    'A1BD51',
    '358159',
    '338567',
    '36825D',
    '91B34B',
}


@lru_cache(None)
def palette(code):
    m = bpy.data.materials.new(code)
    rgb = [(n / 255) ** 2.2 for n in bytes.fromhex(code)]
    m.diffuse_color = (*rgb, 1)
    m.cycles.emission_sampling = 'NONE'
    m.use_nodes = True
    tree = m.node_tree
    tree.nodes.clear()
    node = tree.nodes.new
    link = tree.links.new
    area = node('ShaderNodeEmission')
    area.inputs[0].default_value = (*[k * z for k, z in zip(rgb, (0.35, 0.44, 0.59))], 1)
    key = node('ShaderNodeBsdfDiffuse')
    key.inputs[0].default_value = (*[k * (0.22 if code in foliage else 0.65) for k in rgb], 1)
    mix = node('ShaderNodeAddShader')
    link(key.outputs[0], mix.inputs[0])
    link(area.outputs[0], mix.inputs[1])
    link(mix.outputs[0], node('ShaderNodeOutputMaterial').inputs[0])
    return m


@lru_cache(None)
def mesh(shape, color):
    out = bpy.data.meshes.new(shape + color)
    b = bmesh.new()
    if shape == 'box':
        bmesh.ops.create_cube(b, size=2)
    elif shape in ('circle', 'pot'):
        bmesh.ops.create_cone(
            b, cap_ends=True, segments=32, radius1=0.76 if shape == 'pot' else 1, radius2=1, depth=2
        )
    else:
        bmesh.ops.create_icosphere(b, subdivisions=int(shape), radius=1)
    b.to_mesh(out)
    b.free()
    if shape != 'box':
        for f in out.polygons:
            f.use_smooth = len(f.vertices) < 6
    out.materials.append(palette(color))
    return out


def put(shape, pos, size, color, rot=0):
    o = bpy.data.objects.new(group, mesh(shape, color))
    scene.collection.objects.link(o)
    o.location, o.scale = pos, size
    if isinstance(rot, (float, int)):
        o.rotation_euler[2] = rot
    else:
        o.rotation_euler = rot
    return o


def box(x, y, z, w, d, h, col, a=0):
    return put('box', (x, y, z), (w / 2, d / 2, h / 2), col, a)


def twig(a, b, r, color):
    a, b = Vector(a), Vector(b)
    v = b - a
    return put('circle', (a + b) / 2, (r, r, v.length / 2), color, v.to_track_quat('Z', 'Y').to_euler())


angle = atan(0.46)


def garden(x, y, z):
    return (x * cos(angle) - y * sin(angle), 11.42 + x * sin(angle) + y * cos(angle), z)


def solid(x, y, z, w, d, h, col):
    return box(*garden(x, y, z), w, d, h, col, angle)


group = 'Sandstone'
solid(5, -7, -0.12, 42, 27, 0.22, 'B4A897')
for j in range(12):
    for i in range(-8, 8):
        col = rng.choice(['E6D2B0', 'E3D0AF', 'E6D5B6', 'E7D6B7', 'E3D0B1'])
        solid(i * 2.44 + (j % 2) * 1.22, -j * 1.64 - 0.82, -0.055, 2.426, 1.625, 0.11, col)

group = 'Courtyard'
solid(6, 0.32, 3, 20, 0.6, 6, 'F0DDB1')
solid(6, -0.046, 0.215, 20, 0.12, 0.43, 'C88A6F')
solid(6, -0.085, 0.46, 20, 0.16, 0.083, 'DEAA81')
for i in range(19):
    solid(i * 0.85, -0.113, 0.215, 0.021, 0.025, 0.429, '9D7264')
# Leave solid stiles and a full-width lock rail between the panel recesses.
group = 'Entry'
solid(2.94, -0.26, 0.107, 3.32, 1.33, 0.214, 'B6987C')
solid(2.94, -0.24, 0.247, 3.14, 0.96, 0.093, 'F2D6AC')
solid(2.94, -0.14, 2.7, 2.96, 0.24, 4.92, 'FFDFA6')
solid(2.94, -0.27, 2.7, 2.61, 0.15, 4.84, '254D4B')
solid(2.94, -0.386, 2.72, 2.41, 0.14, 4.82, '3B8076')
for x in (1.59, 4.29):
    solid(x, -0.331, 2.7, 0.19, 0.135, 4.96, 'FFE9BB')
    solid(x, -0.35, 0.58, 0.235, 0.17, 0.65, 'F7D8AC')
for x in (2.39, 3.36):
    for z, h in ((1.065, 0.91), (3.44, 2.27)):
        solid(x, -0.465, z, 0.781, 0.027, h + 0.021, '25534E')
        solid(x + 0.009, -0.483, z - 0.016, 0.713, 0.022, h - 0.056, '4F9989')
        solid(x, -0.505, z - 0.008, 0.65, 0.033, h - 0.129, '36766B')
        solid(x, -0.534, z - 0.013, 0.55, 0.034, h - 0.23, '418778')
for z in (0.87, 2.64, 4.39):
    put('circle', garden(1.737, -0.47, z), (0.034, 0.034, 0.115), 'AB6B39')
# Lever, spindle, escutcheon and keyhole, in the door's own coordinate system.
group = 'Latch'
solid(3.88, -0.502, 1.933, 0.221, 0.091, 0.54, '79432B')
solid(3.88, -0.553, 1.946, 0.175, 0.025, 0.505, 'D39243')


def handle(u, v, z, u1, v1, z1, r, col):
    twig(garden(u, v, z), garden(u1, v1, z1), r, col)


handle(3.88, -0.57, 2.065, 3.88, -0.63, 2.065, 0.094, 'A36B33')
handle(3.88, -0.617, 2.065, 3.88, -0.767, 2.065, 0.055, 'E8A24B')
handle(3.88, -0.765, 2.065, 3.384, -0.765, 2.065, 0.061, 'F4BD5E')
for x in (3.38, 3.88):
    put('2', garden(x, -0.765, 2.065), (0.07, 0.065, 0.071), 'F4BD5E')
handle(3.88, -0.577, 1.86, 3.88, -0.566, 1.86, 0.039, '482F2B')
solid(3.88, -0.572, 1.815, 0.039, 0.023, 0.082, '482F2B')
solid(2.87, -1.59, 0.022, 2.05, 1.15, 0.044, '965634')
solid(2.87, -1.59, 0.046, 1.955, 1.065, 0.012, 'D69A53')
for y in (-1.985, -1.195):
    solid(2.87, y, 0.055, 1.94, 0.035, 0.01, '9C5635')
for x in (2.0, 3.74):
    for i in range(8):
        solid(x + (0.195 if x > 3 else -0.195), -1.965 + i * 0.107, 0.014, 0.091, 0.039, 0.013, 'B37446')
group = 'Porch light'
solid(1.04, -0.25, 2.695, 0.165, 0.43, 0.374, '29444B')
put('circle', garden(1.04, -0.54, 2.39), (0.182, 0.182, 0.038), '2C4344')
put('circle', garden(1.04, -0.54, 2.67), (0.17, 0.17, 0.25), 'FFE1A0')
put('pot', garden(1.04, -0.54, 2.964), (0.268, 0.268, 0.078), '2C4647', (pi, 0, 0))
put('2', garden(1.04, -0.54, 3.076), (0.082, 0.082, 0.084), 'BB7533')
for i in range(4):
    put(
        'circle',
        garden(1.04 + cos(i * pi / 2) * 0.17, -0.54 + sin(i * pi / 2) * 0.17, 2.67),
        (0.018, 0.018, 0.252),
        '345051',
    )

group = 'Kitchen window'
solid(7.2, -0.037, 3.3, 3.65, 0.20, 3.26, 'FFF4D3')
solid(7.2, -0.181, 3.3, 3.4, 0.11, 3.1, '5C9893')
for x in [6.43, 7.97]:
    solid(x, -0.321, 3.25, 1.42, 0.063, 2.78, '699494')
    solid(x, -0.365, 3.15, 1.39, 0.049, 0.11, '6FB0A0')
solid(7.2, -0.281, 1.67, 3.91, 0.69, 0.2, 'FFEDCB')
solid(7.2, -0.388, 3.15, 0.134, 0.09, 2.82, '66A08D')
for x in (5.61, 8.79):
    solid(x, -0.355, 3.15, 0.135, 0.11, 2.82, '548B79')
for x in (6.42, 7.97):
    solid(x, -0.395, 2.6, 1.41, 0.09, 0.085, '63A292')
    solid(x, -0.401, 1.842, 1.41, 0.1, 0.128, '497669')
for x in (5.83, 8.5):
    solid(x, -0.17, 1.44, 0.21, 0.345, 0.265, 'DAB685')

group = 'Flower jars'


def leaf(x, y, z, direction, length, width, slope, col):
    put(
        '2',
        (
            x + cos(direction) * length * 0.43,
            y + sin(direction) * length * 0.43,
            z + length * 0.43 * sin(slope),
        ),
        (length * 0.61, width, 0.038),
        col,
        (rand(-0.48, 0.48), -slope, direction),
    )


def pot(u, v, r, h, flowers):
    x, y, _ = garden(u, v, 0)
    put('circle', (x + 0.028, y + 0.007, 0.012), (r * 0.9, r * 0.9, 0.009), 'A37F65')
    put('pot', (x, y, h * 0.5), (r, r, h * 0.5), 'CB6241')
    put('circle', (x, y, h * 0.845), (r * 1.045, r * 1.045, 0.095 * h), 'EA8350')
    put('circle', (x, y, h * 1.008), (r * 0.889, r * 0.889, 0.013), '734336')
    put('circle', (x, y, h * 0.135), (r * 0.805, r * 0.805, 0.03), 'B35237')
    for i in range(27):
        a = i * 2.4
        leaf(
            x + rand(-0.12, 0.12),
            y + rand(-0.12, 0.12),
            h,
            a,
            rand(0.75, 1.38) * r,
            0.25 * r,
            rand(-0.1, 1.28),
            rng.choice(['358159', '338567', '36825D', '91B34B']),
        )
    for i in range(9):
        a = i * 2.4
        xx, yy, zz = x + r * 0.66 * cos(a), y + r * 0.66 * sin(a), h + rand(0.5, 1.38) * r
        twig((x, y, h), (xx, yy, zz), 0.019, '528441')
        for j in range(5):
            put(
                '2',
                (xx + 0.11 * cos(j * 1.257), yy + 0.09 * sin(j * 1.257), zz + 0.053 * sin(j * 1.257)),
                (0.11, 0.104, 0.098),
                flowers,
            )
        put('2', (xx, yy - 0.068, zz + 0.071), (0.072, 0.066, 0.068), 'FFB43C')


pot(0.41, -1.23, 0.61, 1.21, 'FFF5BB')
pot(5.43, -1.15, 0.73, 1.34, 'E5492E')
pot(6.65, -1.0, 0.42, 0.82, 'FFF1C4')

group = 'Garden bed'
solid(12.48, -1.76, 0.16, 8.28, 3.38, 0.32, '85624D')
for j in range(9):
    solid(8.59 + j * 0.951, -3.52, 0.24, 0.925, 0.34, 0.48, 'BE6244' if j % 3 else 'C96948')
    solid(8.59 + j * 0.951, -3.54, 0.50, 0.94, 0.42, 0.092, 'EE8553')
for j in range(4):
    solid(8.18, -0.49 - j * 0.817, 0.24, 0.33, 0.796, 0.48, 'B25C40')
    solid(8.18, -0.49 - j * 0.817, 0.50, 0.4, 0.805, 0.09, 'E98453')
for j in range(53):
    x, y, z = garden(rand(8.65, 14), rand(-2.76, -0.54), 0.55)
    r = rand(0.54, 1.04)
    put(
        '2',
        (x, y, 0.38 + r * 0.43),
        (r, r * 0.9, rand(0.66, 1.32) * r),
        rng.choice(['477F58', '327256', '478862', '779C48', '539458']),
    )
    for i in range(4):
        leaf(
            x,
            y,
            0.92,
            i * 1.49,
            rand(0.52, 0.93),
            0.17,
            rand(0.34, 1.3),
            rng.choice(['639B5B', '6FAA4A', 'A1BD51']),
        )
for j in range(14):
    x, y, z = garden(rand(8.8, 13.65), rand(-2.5, -0.9), rand(1.38, 2.34))
    twig((x, y, 0.6), (x, y, z), 0.025, '639349')
    for i in range(6):
        put(
            '2',
            (x + 0.125 * cos(i * 2.4), y + 0.13 * sin(i * 2.4), z + 0.07 * i),
            (0.142, 0.138, 0.146),
            'B6A3D4' if i % 3 else '967DB7',
        )

# Match the two planes used by the jump solver, in fractions of the camera gate.
group = 'Painted bench'
front = 3.25 / sin(pitch)
deep = 1.4 / sin(pitch)
seat = 1.45 / cos(pitch)
for x in [7.27, 11.32]:
    for y in [front + 0.29, front + deep - 0.29]:
        box(x + 0.04, y + 0.016, 0.005, 0.44, 0.43, 0.008, 'AF967C')
        box(x, y, seat / 2 - 0.12, 0.31, 0.34, seat - 0.24, '326962')
    box(x, front + deep * 0.5, 0.49, 0.19, deep - 0.38, 0.20, '3E8377')
    box(x, front + 0.29, 0.082, 0.326, 0.36, 0.147, '285450')
    sign = 1 if x < 9 else -1
    put('box', (x + 0.33 * sign, front + 0.29, 0.975), (0.084, 0.117, 0.446), '417970', (0, sign * 0.81, 0))
    twig((x, front + 0.11, 1.225), (x, front + 0.095, 1.225), 0.056, 'C79043')
for y in [front + 0.28, front + deep - 0.28]:
    box(9.305, y, seat - 0.41, 4.54, 0.31, 0.40, '448F81')
for j in range(4):
    plank = box(
        9.32,
        front + (j + 0.5) * deep / 4,
        seat - 0.121,
        4.96,
        deep / 4 - 0.03,
        0.242,
        ['C58C56', 'CB925D', 'C58B56', 'D19356'][j],
    )
    plank.data = plank.data.copy()
    plank.data.transform(Matrix.Diagonal([*plank.scale, 1]))
    plank.scale = (1, 1, 1)
    bevel = plank.modifiers.new('Eased edge', 'BEVEL')
    bevel.width, bevel.segments = 0.042, 3
    for x in (7.27, 11.32):
        put('circle', (x, front + (j + 0.5) * deep / 4, seat), (0.047, 0.047, 0.008), '9F683B')

# A few leaves, with plenty of uninterrupted space for running.
group = 'Fallen petals'
for x, y in [
    (1, 8.6),
    (2.6, 3.95),
    (5.2, 3.1),
    (6.1, 9.2),
    (8.68, 5.48),
    (11.54, 5.92),
    (0.92, 9.53),
    (8.3, 12.25),
]:
    a = rand(0, 6.28)
    color = rng.choice(['D89035', 'D96837', 'D9A931'])
    leaf = put('2', (x, y, 0.023), (0.217, 0.105, 0.021), color, a)
    leaf.data = leaf.data.copy()
    for v in leaf.data.vertices:
        v.co.y *= 1 - v.co.x * 0.59
        v.co.z += 1.7 * v.co.x**2
    twig(
        (x - 0.295 * cos(a), y - 0.295 * sin(a), 0.024),
        (x + 0.05 * cos(a), y + 0.05 * sin(a), 0.048),
        0.012,
        '9D6141',
    )

# Deliberately connected masses, tapered branches and paired leaves. Camera invisible.
group = 'Plane tree'


def shade(o):
    o.visible_camera = False


def branch(a, b, w):
    shade(twig(a, b, w, '584732'))


def crown(x, y, z, length, ang):
    x1, y1 = x + length * cos(ang), y + length * sin(ang)
    branch((x, y, z), (x1, y1, z + 0.3), 0.069)
    for j in range(6):
        side = 1 if j % 2 else -1
        a = ang + side * (0.89 - 0.06 * j)
        r = length * (0.53 - 0.049 * j)
        u = x + (x1 - x) * (0.25 + 0.144 * j)
        v = y + (y1 - y) * (0.25 + 0.144 * j)
        h = z + 0.08 + 0.048 * j
        end = (u + r * cos(a), v + r * sin(a), h + 0.03)
        branch((u, v, h), end, 0.036)
        for k in range(3):
            t = a + (0.72 if k == 1 else -0.62 if k == 2 else 0)
            leafLen = rand(0.42, 0.74)
            base = Vector(end).lerp(Vector((u, v, h)), 0.23 * k)
            center = base + Vector((0.61 * leafLen * cos(t), 0.61 * leafLen * sin(t), 0))
            shade(
                put(
                    '2',
                    center,
                    (leafLen, leafLen * rand(0.36, 0.48), 0.056),
                    '487B4E',
                    (rand(-0.45, 0.45), rand(-0.45, 0.45), t),
                )
            )
        shade(put('2', (u, v, h), (0.59, 0.52, 0.18), '487B4E', ang))


for start, end in [
    ((-5, 7, 4.4), (-0.6, 4.6, 4.6)),
    ((-5, 7, 4.4), (-1.1, 9.7, 4.9)),
    ((-4, 2, 4.0), (0.6, 0.7, 4.7)),
    ((9, -4, 4.5), (7.6, -1.2, 4.8)),
    ((16, 9, 4.0), (12.2, 5.6, 4.6)),
    ((16, 9, 4.0), (13.2, 11, 4.6)),
]:
    branch(start, end, 0.15)
    for k in range(4):
        q = Vector(start).lerp(Vector(end), 0.35 + 0.21 * k)
        angle0 = atan2(end[1] - start[1], end[0] - start[0])
        crown(*q, rand(1.37, 2.34), angle0 + (1 if k % 2 else -1) * rand(0.43, 1.23))


# Rounded foliage arranged around stems. Keep plant silhouettes readable at phone size.
def blade(point, heading, span, depth, incline, col):
    leaf = put('2', point, (span, depth, 0.035), col, (rand(-0.46, 0.46), -incline, heading))
    leaf.location += Vector((cos(heading) * span * 0.7, sin(heading) * span * 0.7, span * sin(incline) * 0.67))
    return leaf


group = 'Garden leaves'
for u in [8.85, 9.34, 10.26, 11.24, 12.1, 12.74]:
    x, y, z = garden(u, -2.89, 0.75)
    for i in range(7):
        a = i * 2.40 + u
        blade(
            (x, y, z),
            a,
            rand(0.34, 0.58),
            0.185,
            rand(-0.41, 1.24),
            rng.choice(['32835D', '437847', '719443', 'A1BD51', '6B974B']),
        )
for u in [8.67, 10.05, 10.73, 11.93]:
    x, y, z = garden(u, -2.26, 1.15)
    for i in range(4):
        a = i * 2.4
        blade((x, y, z), a, 0.575, 0.14, 0.85, '6B974B' if i % 2 else '4A8E59')
    for i in range(4):
        dx, dy = x + rand(-0.33, 0.33), y + rand(-0.26, 0.26)
        h = rand(1.4, 1.99)
        twig((x, y, 1.04), (dx, dy, h), 0.017, '528441')
        for k in range(4):
            put(
                '2',
                (dx + 0.059 * cos(k * 1.5), dy + 0.045 * sin(k * 1.5), h + 0.032 * sin(k * 1.5)),
                (0.075, 0.064, 0.076),
                'FFF1C4',
            )
        put('2', (dx, dy - 0.032, h + 0.046), (0.059, 0.045, 0.049), 'FCB244')

# Add a routed slat edge and pegs across the face of the seat apron.
group = 'Seat trim'
box(9.32, front + 0.102, seat - 0.349, 4.45, 0.069, 0.065, '327065')
for x in [7.27, 11.32]:
    for y in [front + 0.24, front + deep - 0.29]:
        box(x, y, 0.16, 0.344, 0.356, 0.138, '2E5352')
group = 'Threshold'
for j in range(2):
    solid(2.96, -0.423, 0.304 + j * 0.061, 2.51, 0.18, 0.051, '987646' if j == 0 else '28564D')
for u in (2.16, 3.55):
    for n in range(3):
        solid(u, -1.46 + n * 0.075, 0.057, 0.19, 0.021, 0.009, 'BF7D3F')

bpy.context.preferences.filepaths.save_version = 0
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        area.spaces.active.overlay.show_overlays = False
        area.spaces.active.region_3d.view_perspective = 'CAMERA'
bpy.ops.wm.save_as_mainfile(filepath=str(here / 'yard.blend'), compress=True)

# Mesh instances keep the scene small. Share geometry even when the paint differs.
bpy.context.view_layer.update()
groups = {}
deps = bpy.context.evaluated_depsgraph_get()
for ob in scene.objects:
    if ob.type != 'MESH':
        continue
    rgb = [round(c ** (1 / 2.2), 4) for c in ob.active_material.diffuse_color[:3]]
    code = ob.active_material.name
    tag = (
        1
        if code in foliage
        else 2
        if code == '699494'
        else 3
        if code == 'FFE1A0'
        else 4
        if code == 'F4BD5E'
        else 0
    )
    kind = ob.data.name[:3]
    if kind not in ('box', 'cir', 'pot'):
        kind = kind[0]
    if ob.modifiers or ob.name.startswith('Fallen petals'):
        kind = ob.data.name
    key = (ob.visible_camera, kind)
    if key not in groups:
        m = ob.evaluated_get(deps).data
        m.calc_loop_triangles()
        verts, faces, seen = [], [], {}
        for tri in m.loop_triangles:
            for i in tri.vertices:
                v = m.vertices[i]
                normal = v.normal if tri.use_smooth else tri.normal
                point = tuple(round(n, 5) for n in (*v.co, *normal))
                if point not in seen:
                    seen[point] = len(seen)
                    verts.extend(point)
                faces.append(seen[point])
        groups[key] = [ob.visible_camera, verts, faces, []]
    groups[key][-1].extend([round(v, 5) for row in ob.matrix_world[:3] for v in row] + rgb + [tag])
(here / 'garden.js').write_text(
    f'const yardPitch = {pitch}\nconst gardenMeshes='
    + json.dumps(list(groups.values()), separators=(',', ':'))
    + '\n'
)
print('Groups', len(groups), 'meshes', sum(len(g[-1]) // 16 for g in groups.values()))
