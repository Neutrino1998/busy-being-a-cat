"""Build an orthographic garden with surrounding trees. Export reusable geometry for WebGL."""

import json
from functools import lru_cache
from math import atan, cos, pi, sin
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


def wood_center(t, trunk=False):
    return Vector((0.4 * sin(2 * pi * t), -sin(pi * t) * (0.43 if trunk else 0.92), t))


def wood(b, shape):
    # Tapered sections share a curved centre line. Only the foot flares into buttress roots.
    trunk = shape == 'trunk'
    sides, steps = {'trunk': (18, 12), 'branch': (7, 5), 'twig': (4, 2)}[shape]
    last = None
    for j in range(steps + 1):
        t = j / steps
        radius = 1 - (0.46 if trunk else 0.64) * t + 0.14 * (1 - t) ** 6
        center = wood_center(t, trunk)
        ring = []
        for i in range(sides):
            a = 2 * pi * i / sides + 0.26 * t
            root = (0.55 + 0.59 * cos(5 * a) + 0.21 * sin(3 * a)) * (1 - t) ** 14 if trunk else 0
            r = radius + root + 0.035 * sin(3 * a - t)
            ring.append(b.verts.new(center + Vector((r * cos(a), r * sin(a), 0))))
        if last:
            for i in range(sides):
                b.faces.new((last[i - 1], last[i], ring[i], ring[i - 1]))
        else:
            b.faces.new(ring[::-1])
        last = ring
    b.faces.new(last)


def leaf_fan(b):
    # One reusable spray. Curl the tips out of the fan plane so the silhouette
    # still reads from a low sun angle. All the petioles meet at the joint.
    stem = b.verts.new((0, 0, 0))
    for i in range(9):
        a = 2.4 * i + 0.3 * cos(1.3 * i)
        tilt = 0.95 - 0.19 * i
        axis = Matrix.Rotation(a, 3, 'Z') @ Matrix.Rotation(-tilt, 3, 'Y')
        length = 0.40 + 0.095 * sin(4 * a) + 0.014 * i
        width = length * (0.27 + 0.045 * cos(a))
        last = None
        for u, w in [(0.24, 0.59), (0.52, 1), (0.79, 0.68)]:
            row = []
            for k in (-1, 0, 1):
                lift = 0.15 * sin(pi * u) - 0.11 * u * u - 0.08 * abs(k) * w
                sweep = 0.5 * sin(a) * u ** 2
                row.append(b.verts.new(axis @ Vector((length * u, width * (w * k + sweep), length * lift))))
            for k in (0, 1):
                face = (last[k], row[k], row[k + 1], last[k + 1]) if last else (stem, row[k], row[k + 1])
                b.faces.new(face)
            last = row
        tip = b.verts.new(axis @ Vector((length, 0.5 * width * sin(a), -0.14 * length)))
        for k in (0, 1):
            b.faces.new((last[k], tip, last[k + 1]))


@lru_cache(None)
def mesh(shape, color):
    out = bpy.data.meshes.new(shape + color)
    b = bmesh.new()
    if shape in ('petal', 'blade', 'fallen'):
        # Sections run from the stem to the tip. Petals cup up at the rim,
        # leaves fold down on either side of a raised midrib.
        if shape == 'petal':
            profile = [(0, 0.10), (0.26, 0.43), (0.58, 0.91), (0.76, 1), (0.90, 0.84), (0.98, 0.48), (1, 0.04)]
        elif shape == 'fallen':
            # Narrow petiole at the heel, curled tip and a central rib at y=0.
            profile = [
                (-0.45, 0.01), (-0.29, 0.01), (-0.2, 0.14), (-0.06, 0.19),
                (0.1, 0.165), (0.26, 0.08), (0.36, 0.005),
            ]
        else:
            profile = [(0, 0.04), (0.2, 0.72), (0.46, 1), (0.7, 0.9), (0.88, 0.54), (0.96, 0.25), (1, 0.015)]
        last = None
        for u, w in profile:
            section = []
            for side in (-1, 0, 1):
                if shape == 'petal':
                    lift = 0.27 * u**2 + 0.082 * w * abs(side)
                elif shape == 'fallen':
                    lift = 0.27 * u**2 + 0.26 * w * abs(side)
                else:
                    lift = 0.19 * sin(pi * u) - 0.095 * w * abs(side)
                section.append(b.verts.new((u, side * w, lift)))
            if last:
                for j in (0, 1):
                    b.faces.new((last[j], section[j], section[j + 1], last[j + 1]))
            last = section
    elif shape == 'box':
        bmesh.ops.create_cube(b, size=2)
    elif shape in ('trunk', 'branch', 'twig'):
        wood(b, shape)
    elif shape == 'leaf_fan':
        leaf_fan(b)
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
    out['shape'] = shape
    out.materials.append(palette(color))
    return out


# Height of the soil or branch attachment. Rigid props keep the default zero.
wind_root = 0


@lru_cache(None)
def collection(name):
    parts = bpy.data.collections.new(name)
    scene.collection.children.link(parts)
    return parts


def put(shape, pos, size, color, rot=0):
    return place(mesh(shape, color), pos, size, rot)


def place(data, pos, size, rot):
    o = bpy.data.objects.new(group, data)
    if group.startswith('Orchard'):
        o.visible_camera = False
    if wind_root:
        o['wind_root'] = wind_root
    collection(group).objects.link(o)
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


# Ground contacts in garden coordinates. Include the overhang that would hide the ball.
bounds = {'angle': angle, 'origin': garden(0, 0, 0)[1], 'pots': []}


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
# Size the stiles and panels from the opening. Keep both rows clear of the
# horizontal lock rail even when the lever height changes.
group = 'Entry'
door_x, door_w, door_h = 2.94, 3.06, 5.55
sill = 0.31
stile = 0.39
latch_x = door_x + (door_w - stile) / 2
latch_z = sill + 0.48 * door_h
rail = latch_z - 0.08
middle = sill + door_h / 2
step_width, step_depth = door_w + 0.86, 1.33
bounds['step'] = [door_x - step_width / 2, -0.26 - step_depth / 2, door_x + step_width / 2, 0]
solid(door_x, -0.26, 0.107, step_width, step_depth, 0.214, 'B6987C')
solid(door_x, -0.24, 0.247, door_w + 0.68, 0.96, 0.093, 'F2D6AC')
solid(door_x, -0.14, middle, door_w + 0.54, 0.24, door_h + 0.27, 'FFDFA6')
solid(door_x, -0.27, middle, door_w + 0.20, 0.15, door_h + 0.08, '254D4B')
for side in (-1, 1):
    x = door_x + side * (door_w / 2 + 0.145)
    solid(x, -0.331, middle, 0.19, 0.135, door_h + 0.16, 'FFE9BB')
    solid(x, -0.35, 0.58, 0.235, 0.17, 0.65, 'F7D8AC')


# Extrude the door and its moulding from the same cat-ear profile. The
# opening continues all the way through the leaf to the recessed dark back.
def millwork(outline, front, depth, color):
    data = bpy.data.meshes.new(group)
    data['shape'] = data.name
    n = len(outline)
    vertices = [(x, y, z) for y in (0, depth) for x, z in outline]
    faces = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, i + n, j + n, j))
    data.from_pydata(vertices, [], faces)
    data.materials.append(palette(color))
    place(data, garden(door_x, front, sill), (1, 1, 1), angle)


opening = 1.67


def archway(scale):
    half = [
        (1, 0), (1, 0.63), (0.98, 0.78), (0.91, 0.93),
        (0.89, 1.18), (0.86, 1.24), (0.81, 1.26), (0.75, 1.24),
        (0.45, 1.064), (0.22, 1.10),
    ]
    path = [(-x, z) for x, z in half] + [(0, 1.115)] + half[::-1]
    return [(x * opening * 0.5 * scale, z * scale) for x, z in path]


group = 'Door leaf'
w = door_w / 2
millwork([(-w, 0), *archway(1.07), (w, 0), (w, door_h), (-w, door_h)], -0.456, 0.11, '3B8076')
group = 'Cat door'
solid(door_x, -0.349, sill + 0.68, opening + 0.20, 0.006, 1.36, '242931')
millwork(archway(1) + archway(1.11)[::-1], -0.575, 0.221, '864E2B')
millwork(archway(1.045) + archway(1.115)[::-1], -0.598, 0.049, 'EAB265')
solid(door_x, -0.491, sill + 0.042, opening + 0.24, 0.32, 0.10, 'BB733D')
solid(door_x, -0.511, sill + 0.098, opening + 0.28, 0.33, 0.04, 'F2BE78')

group = 'Door panels'
panel_width = (door_w - 2 * stile - 0.19) / 2
for side in (-1, 1):
    x = door_x + side * (panel_width + 0.19) / 2
    for bottom, top in [(sill + 1.51, rail - 0.37), (rail + 0.37, sill + door_h - 0.37)]:
        z, h = (top + bottom) / 2, top - bottom
        solid(x, -0.465, z, panel_width, 0.027, h, '25534E')
        solid(x, -0.483, z, panel_width - 0.068, 0.022, h - 0.068, '4F9989')
        solid(x, -0.505, z, panel_width - 0.13, 0.033, h - 0.13, '36766B')
        solid(x, -0.534, z, panel_width - 0.23, 0.034, h - 0.23, '418778')
for z in (sill + 0.59, rail, sill + door_h - 0.59):
    put('circle', garden(door_x - w, -0.47, z), (0.034, 0.034, 0.115), 'AB6B39')
for j in range(2):
    solid(door_x, -0.423, 0.304 + j * 0.061, door_w + 0.10, 0.18, 0.051, '987646' if j == 0 else '28564D')

group = 'Latch'
solid(latch_x, -0.502, latch_z - 0.132, 0.221, 0.091, 0.54, '79432B')
solid(latch_x, -0.553, latch_z - 0.119, 0.175, 0.025, 0.505, 'D39243')


def latch(dx, depth, dz=0):
    return garden(latch_x + dx, -depth, latch_z + dz)


twig(latch(0, 0.57), latch(0, 0.63), 0.094, 'A36B33')
twig(latch(0, 0.617), latch(0, 0.767), 0.055, 'E8A24B')
twig(latch(0, 0.765), latch(-0.5, 0.765), 0.061, 'F4BD5E')
for dx in (-0.5, 0):
    put('2', latch(dx, 0.765), (0.07, 0.065, 0.071), 'F4BD5E')
twig(latch(0, 0.577, -0.205), latch(0, 0.566, -0.205), 0.039, '482F2B')
solid(latch_x, -0.572, latch_z - 0.25, 0.039, 0.023, 0.082, '482F2B')

group = 'Coir mat'
solid(2.94, -1.84, 0.028, 2.96, 1.62, 0.056, '965634')
solid(2.94, -1.84, 0.06, 2.83, 1.49, 0.012, 'D69A53')
for side in (-1, 1):
    for dist, width in [(0.59, 0.046), (0.51, 0.021)]:
        solid(2.94, -1.84 + side * dist, 0.068, 2.83, width, 0.01, 'A35A34')
    for i in range(13):
        solid(2.94 + side * 1.53, -2.5 + i * 0.11, 0.024, 0.12, 0.054, 0.021, 'B37446')

group = 'Porch light'
lamp_x = door_x - w - 0.65
lamp = garden(lamp_x, -0.54, 2.67)
solid(lamp_x, -0.25, 2.695, 0.165, 0.43, 0.374, '29444B')
put('circle', garden(lamp_x, -0.54, 2.39), (0.182, 0.182, 0.038), '2C4344')
put('circle', lamp, (0.17, 0.17, 0.25), 'FFE1A0')
put('pot', garden(lamp_x, -0.54, 2.964), (0.268, 0.268, 0.078), '2C4647', (pi, 0, 0))
put('2', garden(lamp_x, -0.54, 3.076), (0.082, 0.082, 0.084), 'BB7533')
for i in range(4):
    put(
        'circle',
        garden(lamp_x + cos(i * pi / 2) * 0.17, -0.54 + sin(i * pi / 2) * 0.17, 2.67),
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


def blade(point, heading, length, width, slope, color):
    put('blade', point, (length, width, length), color, (rand(-0.43, 0.43), -slope, heading))


def bloom(center, r, color, count=6):
    # Tip the whole corolla, then fan petals in its own tangent plane.
    axis = Matrix.Rotation(rand(0.51, 1.12), 3, 'X') @ Matrix.Rotation(rand(-0.62, 0.62), 3, 'Y')
    phase = rand(0, 2 * pi)
    for i in range(count):
        a = phase + 2 * pi * i / count + rand(-0.05, 0.05)
        facing = axis @ Matrix.Rotation(a, 3, 'Z') @ Matrix.Rotation(rand(-0.13, 0.06), 3, 'Y')
        put('petal', center, (r * rand(0.91, 1.08), r * 1.99 / count, r), color, facing.to_euler())
    disk = Vector(center) + axis @ Vector((0, 0, 0.105 * r))
    put('2', disk, (0.255 * r, 0.255 * r, 0.148 * r), 'FFB43C', axis.to_euler())


for u, v, r, h, flowers in [
    (0.41, -1.23, 0.61, 1.21, 'FFF5BB'),
    (5.43, -1.15, 0.73, 1.34, 'E5492E'),
    (6.65, -1.0, 0.42, 0.82, 'FFF1C4'),
]:
    x, y, _ = garden(u, v, 0)
    rim = r * 1.045
    bounds['pots'].append([x, y, rim])
    put('circle', (x + 0.028, y + 0.007, 0.012), (r * 0.9, r * 0.9, 0.009), 'A37F65')
    put('pot', (x, y, h * 0.5), (r, r, h * 0.5), 'CB6241')
    put('circle', (x, y, h * 0.845), (rim, rim, 0.095 * h), 'EA8350')
    put('circle', (x, y, h * 1.008), (r * 0.889, r * 0.889, 0.013), '734336')
    put('circle', (x, y, h * 0.135), (r * 0.805, r * 0.805, 0.03), 'B35237')
    wind_root = h
    for i in range(18):
        a = i * 2.40
        blade(
            (x + 0.11 * cos(a), y + 0.11 * sin(a), h),
            a,
            rand(0.86, 1.37) * r,
            0.296 * r,
            rand(0.04, 1.13),
            rng.choice(['358159', '338567', '36825D', '91B34B']),
        )
    # Stagger foreground and background stems so the faces don't merge.
    for i, (dx, dy, rise) in enumerate(
        [
            (-0.69, 0.12, 1.02),
            (-0.08, 0.35, 1.53),
            (0.62, 0.18, 1.17),
            (-0.38, -0.34, 0.73),
            (0.31, -0.42, 0.93),
        ]
    ):
        tip = (x + dx * r, y + dy * r, h + rise * r)
        twig((x, y, h), tip, 0.022, '528441')
        blade(Vector((x, y, h)).lerp(Vector(tip), 0.57), i * 2.4, 0.55 * r, 0.132 * r, 0.68, '719443')
        bloom(tip, r * rand(0.32, 0.402), flowers, 5 if flowers == 'E5492E' else 7)
    wind_root = 0

group = 'Garden bed'
bed_left, bed_front = 8.18, -3.54
bounds['bed'] = [bed_left - 0.2, bed_front - 0.21, 16.7, 0]
solid(12.48, -1.76, 0.16, 8.28, 3.38, 0.32, '85624D')
for j in range(9):
    solid(8.59 + j * 0.951, -3.52, 0.24, 0.925, 0.34, 0.48, 'BE6244' if j % 3 else 'C96948')
    solid(8.59 + j * 0.951, bed_front, 0.50, 0.94, 0.42, 0.092, 'EE8553')
for j in range(4):
    solid(8.18, -0.49 - j * 0.817, 0.24, 0.33, 0.796, 0.48, 'B25C40')
    solid(bed_left, -0.49 - j * 0.817, 0.50, 0.4, 0.805, 0.09, 'E98453')
wind_root = 0.55
# Overlapping fans of leaves with deeper colors inside the bed.
for row, (depth, scale) in enumerate([(-0.85, 1.32), (-1.88, 1.05), (-2.78, 0.81)]):
    for j in range(10):
        u = 8.67 + j * 0.63 + 0.18 * (row % 2)
        root = garden(u, depth + rand(-0.18, 0.18), 0.54)
        span = scale * rand(0.78, 1.16)
        for i in range(13):
            a = i * 2.4 + u
            slope = 0.19 + i * 0.085
            color = rng.choice(
                ['245D4B', '327256', '39795A']
                if row == 0
                else ['3C8459', '5C974D', '478862', '79A44E']
                if row == 1
                else ['338567', '6B974B', '528441', '8CAB48']
            )
            blade(root, a, span * rand(0.78, 1.18), span * rand(0.21, 0.32), slope, color)
for j, u in enumerate([8.78, 9.54, 10.08, 11.17, 12.01, 12.55, 13.07]):
    x, y, z = garden(u, -1.62 + rand(-0.16, 0.16), 0.56)
    for k in range(3):
        t = 2 * pi * k / 3 + j
        tip = (x + 0.23 * cos(t), y + 0.22 * sin(t), z + rand(1.01, 1.44) + 0.14 * sin(2 * j))
        twig((x, y, z), tip, 0.021, '528441')
        bloom(tip, rand(0.18, 0.26), 'B6A3D4' if k else '967DB7', 5)

# Match the two planes used by the jump solver, in fractions of the camera gate.
wind_root = 0
group = 'Painted bench'
front = 3.25 / sin(pitch)
deep = 1.4 / sin(pitch)
seat = 1.45 / cos(pitch)
bench_x, bench_width = 9.32, 4.96
covered = front + deep + seat * cos(pitch) / sin(pitch)
bounds['bench'] = [bench_x - bench_width / 2, front, bench_x + bench_width / 2, covered]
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
        bench_x,
        front + (j + 0.5) * deep / 4,
        seat - 0.121,
        bench_width,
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

# Leave the centre and front edge clear for landing. An enamel watering
# can sits on the last board with its spout pointing back across the seat.
group = 'Watering can'
x, y = 11.04, front + deep - 0.39
enamel, rim = '4C968F', '286760'
put('circle', (x, y, seat + 0.30), (0.343, 0.343, 0.30), enamel)
for z in (0.044, 0.58):
    put('circle', (x, y, seat + z), (0.359, 0.359, 0.031), rim)
put('circle', (x, y, seat + 0.608), (0.329, 0.329, 0.018), '76B4A5')
put('circle', (x + 0.06, y, seat + 0.63), (0.204, 0.204, 0.009), '254D4B')
put('circle', (x, y, seat + 0.436), (0.346, 0.346, 0.024), 'F4D995')


def arch(center, radii, start, end):
    previous = None
    for i in range(13):
        a = start + (end - start) * i / 12
        point = (x + center[0] + radii[0] * cos(a), y, seat + center[1] + radii[1] * sin(a))
        if previous is not None:
            twig(previous, point, 0.04, rim)
        put('2', point, (0.041,) * 3, rim)
        previous = point


arch((0, 0.57), (0.298, 0.44), 0, pi)
arch((0.30, 0.31), (0.31, 0.214), -pi / 2, pi / 2)
spout = Vector((x - 0.924, y, seat + 0.578))
axis = Vector((-0.82, 0, 0.57)).normalized()
twig((x - 0.218, y, seat + 0.093), spout, 0.073, enamel)
put('pot', spout, (0.118, 0.118, 0.098), 'B77936', axis.to_track_quat('Z', 'Y').to_euler())
twig(spout + axis * 0.086, spout + axis * 0.128, 0.156, 'EDB755')

# Dry leaves share a mesh with the ones blown across the courtyard.
group = 'Fallen leaves'
for x, y, a, scale, color in [
    (0.89, 8.58, 0.88, 0.91, 'D96837'),
    (2.79, 3.7, 2.27, 0.81, 'D9A931'),
    (5.02, 3.02, 0.71, 0.94, 'DC9330'),
    (6.04, 9.02, 1.25, 0.83, 'D96837'),
    (8.68, 5.48, -0.83, 0.85, 'D9A931'),
    (11.48, 5.92, 0.69, 0.94, 'D96837'),
    (0.86, 9.51, 2.39, 0.73, 'D89035'),
    (8.19, 12.13, 2.93, 0.77, 'D89035'),
]:
    put('fallen', (x, y, 0.021), (scale,) * 3, color, a)

# Rooted trees surround the camera gate. The whole tree casts into the yard,
# including the trunk when the sun is low. Keep foreground foliage off the lens.
bark = '745340'


def limb(a, b, radius, shape='branch'):
    axis = b - a
    rot = axis.to_track_quat('Z', 'Y').to_euler()
    return put(shape, a, (radius, radius, axis.length), bark, rot)


def radial(angle, length, rise):
    return Vector((length * cos(angle), length * sin(angle), rise))


def spray(base, direction, size):
    # Shape the volume of each crown lobe first, then break up its rim with small fans.
    for i in range(5):
        a = direction + i * 2.4
        height = 0.64 - 0.21 * i + rand(-0.1, 0.1)
        tip = base + radial(a, size * rand(0.29, 0.62), size * height)
        limb(base, tip, 0.041 * size, 'twig')
        color = rng.choice(['779C48', '6FAA4A'] if i < 2 else ['327256', '477F58', '639B5B'])
        span = size * rand(0.79, 1.22)
        put('leaf_fan', tip, (span, span, span), color, (rand(-0.4, 0.4), -height * 0.6, a))


def tree(x, y, scale, phase, spread, count):
    # Low stone tree pit with soil above paving level.
    put('circle', (x, y, 0.064), (1.43, 1.43, 0.073), 'B89870')
    put('circle', (x, y, 0.136), (1.44, 1.44, 0.038), 'F1CEA1')
    put('circle', (x, y, 0.172), (1.26, 1.26, 0.02), '8D644A')
    root = Vector((x, y, 0.17))
    fork = root + radial(phase + 0.65, 0.56, 2.5 * scale)
    crown = fork + radial(phase - 1.57, 0.53, 1.36 * scale)
    limb(root, fork, 0.44 * scale, 'trunk')
    leader = limb(fork, crown, 0.25 * scale)
    # Spread forks vertically instead of radiating all limbs from the same knot.
    axis = leader.rotation_euler.to_matrix() @ Matrix.Diagonal(leader.scale)
    for i in range(count):
        a = phase + i * 2.4 + rand(-0.24, 0.24)
        level = i / (count - 1)
        progress = round(level * 5) / 5
        start = fork + axis @ wood_center(progress)
        reach = spread * rand(2.75, 3.68) * (1 - 0.76 * level ** 2)
        bend = start + radial(a, reach * 0.51, scale * rand(0.72, 1.42))
        limb(start, bend, 0.18 * scale)
        for side in (-1, 1):
            angle = a + side * rand(0.28, 0.82)
            end = bend + radial(angle, reach * rand(0.33, 0.63), scale * rand(0.46, 1.48))
            limb(bend, end, 0.109 * scale)
            for turn in (-1, 1):
                heading = angle + turn * rand(0.6, 1.52)
                tip = end + radial(heading, rand(0.42, 0.93), rand(-0.28, 0.71))
                limb(end, tip, 0.073 * scale, 'twig')
                spray(tip, heading, rand(0.85, 1.18))
        if i % 2:
            inner = bend + radial(a + 0.9, 0.67, 0.72)
            limb(bend, inner, 0.087 * scale)
            spray(inner, a, 1.08)
    for i in range(5):
        a = 2.4 * i
        base = root + radial(a, 0.81, 0.032)
        for k in range(4):
            blade(base, a + k * 1.56, rand(0.23, 0.49), 0.086, rand(0.22, 1.15), '639B5B')


# Short white flowers and overhanging leaves grow along the front edge.
group = 'Garden leaves'
wind_root = 0.55
for u in [8.67, 9.28, 10.36, 10.95, 11.77, 12.43]:
    x, y, z = garden(u, -2.98, 0.55)
    for i in range(6):
        blade(
            (x, y, z),
            -pi + i * 0.56,
            0.73,
            0.136,
            rand(-0.23, 0.54),
            rng.choice(['32835D', '719443', 'A1BD51', '4A8E59']),
        )
    for i in range(2):
        tip = (x + (i - 0.5) * 0.29, y + rand(-0.23, 0.14), 1.49 - 0.17 * i + rand(-0.14, 0.14))
        twig((x, y, z), tip, 0.015, '528441')
        bloom(tip, rand(0.12, 0.17), 'FFF1C4')

# Add a routed slat edge and pegs across the face of the seat apron.
group = 'Seat trim'
wind_root = 0
box(9.32, front + 0.102, seat - 0.349, 4.45, 0.069, 0.065, '327065')
for x in [7.27, 11.32]:
    for y in [front + 0.24, front + deep - 0.29]:
        box(x, y, 0.16, 0.344, 0.356, 0.138, '2E5352')

wind_root = 3.6
group = 'Orchard West'
tree(-4.49, 5.85, 1.13, -0.38, 1.18, 10)
group = 'Orchard East'
tree(16.05, 7.84, 1.04, 2.46, 1.27, 9)
group = 'Orchard South'
tree(8.48, -4.88, 0.96, 1.32, 0.98, 8)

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
    kind = ob.data['shape']
    if kind in ('blade', 'leaf_fan', 'petal', 'fallen'):
        tag = {'blade': 1, 'leaf_fan': 1, 'petal': 5, 'fallen': 6}[kind]
    if ob.modifiers:
        kind = ob.data.name
    root = ob.get('wind_root', 0)
    key = (ob.visible_camera, kind, root)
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
        groups[key] = [ob.visible_camera, verts, faces, [], root]
    groups[key][3].extend([round(v, 5) for row in ob.matrix_world[:3] for v in row] + rgb + [tag])
(here / 'garden.js').write_text(
    f'const yardPitch = {pitch}\nconst porchLamp = {[round(c, 5) for c in lamp]}\n'
    f'const yardBounds = {json.dumps(bounds)}\nconst gardenMeshes='
    + json.dumps(list(groups.values()), separators=(',', ':'))
    + '\n'
)
print('Groups', len(groups), 'meshes', sum(len(g[3]) // 16 for g in groups.values()))
