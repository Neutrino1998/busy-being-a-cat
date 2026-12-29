"""Generate the editable Blender rig and the static WebGL buffers from one bind pose."""

import base64
import json
import struct
import subprocess
import sys
from math import cos, exp, pi, sin, sqrt, tau
from pathlib import Path

import bpy
import bmesh
from mathutils import Quaternion, Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parent
MOTION = ROOT.parent / 'motion-lab'


def rest_pose():
    js = '\n'.join(path.read_text() for path in
                   [MOTION / 'math.js', MOTION / 'motion.js', ROOT / 'skeleton.js'])
    # Bind the tail straight so uncoiling it doesn't scallop the inside of the bend.
    js += """
    const p = new Animator('stand').pose
    p.angles = [0, 0, 0]
    const hip = skeleton(p).Spine0
    p.tail = p.tail.map((_, i) => add(hip.origin, scaleBy(hip.axes[1], -11 - i * 13.6)))
    console.log(JSON.stringify(skeleton(p)))
    """
    return json.loads(subprocess.check_output(['node', '-e', js]))


def blender(p):
    return Vector((p[0], -p[2], p[1]))


def web(v):
    return [v.x, v.z, -v.y]


def armature():
    data = bpy.data.armatures.new('Mascot')
    obj = bpy.data.objects.new('Mascot', data)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    for key, ref in rest_pose().items():
        b = data.edit_bones.new(key)
        b.head, b.tail = blender(ref['origin']), blender(ref['end'])
        b.align_roll(blender(ref['axes'][2]))
        if ref['parent']:
            b.parent = data.edit_bones[ref['parent']]
            # Spine0 and Tail0 share their heads and point in opposite directions.
            if key.startswith('Tail') and key != 'Tail0':
                b.use_connect = True
    bpy.ops.object.mode_set(mode='OBJECT')
    data.display_type = 'STICK'
    return obj


def material(key, hex_code):
    mat = bpy.data.materials.new(key)
    mat.diffuse_color = [((v / 255 + .055) / 1.055)**2.4 for v in bytes.fromhex(hex_code)] + [1]
    return mat


def loft(name, rings, mat, part, loop=False, levels=1):
    """Join closed cross sections. Each sample carries its own bone weights."""
    count = len(rings[0])
    faces = []
    for j in range(len(rings) if loop else len(rings)-1):
        a, b = count*j, count*((j+1) % len(rings))
        for i in range(count):
            k = (i+1) % count
            faces.append((a+i, a+k, b+k, b+i))
    if not loop:
        faces.extend([tuple(range(count)), tuple(range(count*(len(rings)-1), count*len(rings)))])
    mesh = bpy.data.meshes.new(name)
    samples = [s for ring in rings for s in ring]
    mesh.from_pydata([p for p, _ in samples], [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    for poly in mesh.polygons:
        poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent = rig
    obj['part'] = part
    groups = {}
    for i, (_, weights) in enumerate(samples):
        for key, weight in weights.items():
            if key not in groups:
                groups[key] = obj.vertex_groups.new(name=key)
            if weight > 0:
                groups[key].add([i], weight, 'REPLACE')
    if levels:
        sub = obj.modifiers.new('Catmull-Clark', 'SUBSURF')
        sub.levels = sub.render_levels = levels
    obj.modifiers.new('Deform', 'ARMATURE').object = rig
    return obj


def circle(n):
    return [tau*i/n for i in range(n)]


def tube(key, radii, part, n=16):
    bones = [rig.data.bones[key+str(i)] for i in range(len(radii)-1)]
    rings = []
    for i, radius in enumerate(radii):
        first, last = i == 0, i == len(bones)
        before, after = bones[max(0, i-1)], bones[min(i, len(bones)-1)]
        weights = {before.name: 1} if before == after else {before.name: .5, after.name: .5}
        axes = before.matrix_local.to_3x3() + after.matrix_local.to_3x3()
        x, tangent, z = (v.normalized() for v in axes.col)
        center = before.tail_local if last else after.head_local
        cap = [-1.42, -1.03, -.53, 0] if first else [0, .53, 1.03, 1.42] if last else [0]
        for a in cap:
            origin = center + tangent * (radius*sin(a))
            rings.append([(origin + (x*cos(u) + z*sin(u))*(radius*cos(a)), weights) for u in circle(n)])
    loft(key, rings, fur, part)


def torso():
    """Shape the rump, waist and rib cage independently, with a continuous flank."""
    bones = [rig.data.bones[f'Spine{i}'] for i in range(5)]
    centers = [-(b.head_local.y + b.tail_local.y) / 2 for b in bones]
    # Forward position, half width, underside and dorsal height, in model space.
    sections = [
        (-41, 3, 38, 45), (-40, 9, 32, 51), (-35, 16, 24, 59),
        (-27, 21, 21, 63), (-19, 20, 23, 63), (-11, 17, 27, 60),
        (-4, 16, 26, 59), (5, 18, 21, 60), (14, 20, 18, 62),
        (22, 19, 18, 61), (30, 16, 22, 57), (37, 9, 30, 50),
        (39, 3, 36, 44),
    ]
    rings = []
    for z, width, low, high in sections:
        # Smooth overlap keeps the waist continuous when the spine folds upright.
        factors = [exp(-.5 * ((z - center) / 6.5) ** 2) for center in centers]
        total = sum(factors)
        weights = {b.name: w / total for b, w in zip(bones, factors)}
        mid, radius = (low + high) / 2, (high - low) / 2
        rings.append([(blender([width * cos(a), mid + radius * sin(a), z]), weights)
                      for a in circle(28)])
    loft('Spine', rings, fur, 1)


def head():
    # One continuous surface from cheek to ear. The underside flattens towards the jaw.
    rings = []
    origin = rig.data.bones['Head'].head_local
    tip_height = 35.55
    # Horizontal sections: height, half width, half depth. The ear lift is zero at the cheek.
    profile = [(-22.6,3,3),(-22.5,10,9),(-21.4,16,15),(-19,22,20),(-15,27,24.7),
               (-10,29.8,27),(-4,30.9,27.8),(1,30.3,27.2),(6,28.5,25.7),
               (10,25.6,23.2),(11,25.1,22.5),(12,24.5,21.8),(13,23.7,21),
               (14,22.9,20),(15,22,19),(16,21,18),(17,19.6,17),(18,18.1,15.7),
               (19,16.5,14),(20,14.5,12),(21,12,10),(22,9,7.4),(22.6,5,4),(22.8,2,1.8)]
    for level, width, depth in profile:
        ring = []
        for u in circle(72):
            x, z = width*sin(u), depth*cos(u)
            peak = tip_height - 1.33 * (sqrt((abs(x)-19.8)**2+1.9)-1.38)
            mask = exp(-((z+4.5)/9.2)**2)
            lift = max(0, peak-level)*min(1, max(0, (level-10)/6)**.66)*mask
            # Offset the outer edge of each ear, leaving a small notch at the temple.
            x += (1 if x > 0 else -1)*lift*min(.29,max(0,(abs(x)-19.2)*.064))
            y = level + lift
            # Sweep the tip forward and bow the rear edge, keeping the front nearly straight.
            lateral = min(1, max(0, (abs(x) - 6) / 8))
            height = max(0, (y - 12) / (tip_height - 12))
            rear = min(1, max(0, -(z + 1) / 6))
            z += lateral * (3.35 * height**2 - .75 * rear * sin(pi * height))
            ear = min(1, max(0, (y-15)/14)) * lateral
            weights = {'Head': 1-ear, 'EarL' if x < 0 else 'EarR': ear}
            ring.append((origin + blender([x,y,z]), weights))
        rings.append(ring)
    obj = loft('Head', rings, fur, 2)
    # Blender's solid viewport shows the neutral expression. Animated eyes use face coordinates in GLSL.
    bpy.context.view_layer.update()
    bvh = BVHTree.FromObject(obj, bpy.context.evaluated_depsgraph_get())
    for side in [-1, 1]:
        for j, (r, mat) in enumerate([(10.3, ink), (9.0, cream), (6.6, pupil)]):
            rings = []
            for k in range(1, 9):
                ring = []
                for u in circle(48):
                    pos = origin+blender([side*(12.6-.6*(j == 2))+r*k*cos(u)/8, r*k*sin(u)/8, 42])
                    point, _, _, _ = bvh.ray_cast(pos, Vector((0,1,0)))
                    ring.append((point + blender([0,0,.1+j*.1]), {'Head': 1}))
                rings.append(ring)
            loft('Eye', rings, mat, 0, levels=0)


def scarf():
    pivot = rig.data.bones['Scarf']
    rings = []
    # A continuous inner lip tucks under the jaw. Only the lower edge forms the bib.
    profile = [(3.5, 13.5, 0), (2.5, 18.5, 0), (1, 20.5, 0),
               (-3, 20.5, .78), (-4.5, 19.5, 1), (-3, 15, .78)]
    for h, r, hem in profile:
        ring = []
        for u in circle(64):
            drop = hem * max(0, cos(u)) * (1 - .7 * abs(sin(u)))
            offset = (r * sin(u), h - 13 * drop, r * cos(u) - 1.85 * drop)
            ring.append((pivot.matrix_local @ Vector(offset), {'Scarf': 1}))
        rings.append(ring)
    loft('Bandana', rings, cloth, 3, loop=True)
    rings = []
    for x,y,r in [(-1,0,1), (2,0,3), (8,-2,5.8), (14,-5,4.2), (18,-8,1.1)]:
        rings.append([(rig.data.bones['Knot'].matrix_local @ Vector((x, y+r*cos(a), .74*r*sin(a))),
                       {'Knot': 1}) for a in circle(16)])
    loft('Ribbon', rings, cloth, 9)


def export():
    """Read the actual Blender rest matrices, subdivided meshes and vertex groups."""
    bones = rig.data.bones
    bind = [[b.name, web(b.head_local), [web(v) for v in b.matrix_local.to_3x3().col], b.length]
            for b in bones]
    vertices, indices = bytearray(), bytearray()
    fmt = struct.Struct('<6f4B4B2f')
    graph = bpy.context.evaluated_depsgraph_get()
    for obj in rig.children:
        part = obj['part']
        if not part:
            continue
        mesh = obj.evaluated_get(graph).data
        start = len(vertices)//fmt.size
        mapping = [bones.find(group.name) for group in obj.vertex_groups]
        for v in mesh.vertices:
            influences = sorted(((g.weight, mapping[g.group]) for g in v.groups), reverse=True)[:4]
            total = sum(w for w,_ in influences)
            ids = [i for _,i in influences]
            weights = [round(w*255/total) for w,_ in influences]
            weights[0] += 255-sum(weights)
            along = 0
            if 4 <= part <= 8:
                along = sum(w * int(bones[i].name.removeprefix(obj.name))
                            for w, i in influences) / total
            pad = [0]*(4-len(ids))
            vertices.extend(fmt.pack(*web(v.co), *web(v.normal), *ids, *pad, *weights, *pad, part, along))
        mesh.calc_loop_triangles()
        for tri in mesh.loop_triangles:
            indices.extend(struct.pack('<3H', *(start+i for i in tri.vertices)))
    print(len(bind), 'bones,', len(vertices)//fmt.size, 'vertices,', len(indices)//6, 'triangles')
    model = dict(bind=bind, vertices=base64.b64encode(vertices).decode(),
                 indices=base64.b64encode(indices).decode())
    (ROOT / 'model.js').write_text('// Generated by make_model.py\nconst CAT = ' +
                                   json.dumps(model, separators=(',',':')) + '\n')


if __name__ == '__main__' and '--export' in sys.argv:
    bpy.ops.wm.open_mainfile(filepath=str(ROOT/'mascot.blend'), load_ui=False)
    rig = bpy.data.objects['Mascot']
    rig.data.pose_position = 'REST'
    export()
elif __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rig = armature()
    fur, cloth = material('Charcoal', '2d2927'), material('Cinnamon', 'ac7752')
    ink, cream, pupil = material('Outline', '210b09'), material('Ivory', 'fff5df'), material('Pupil', '211f1d')
    torso()
    # Taper the buried end at the dorsal spine joint so it stays inside the chest.
    tube('Neck', [3,16,15], 1, 24)
    for i, side in enumerate('LR'):
        tube('Arm'+side, [11.5,10.6,9.3,8.3,7.4,6.7,6.35], 4+i)
        tube('Leg'+side, [13.5,13.5,12.5,10.8,8,7.5,7,6.3,6], 6+i)
    tube('Tail', [7.1-.07*i for i in range(14)], 8)
    head()
    scarf()
    export()
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.shading.color_type = 'MATERIAL'
            view.shading.light = 'FLAT'
            view.overlay.show_overlays = False
            view.region_3d.view_perspective = 'ORTHO'
            view.region_3d.view_location = (0,0,55)
            view.region_3d.view_rotation = Quaternion((1,0,0),pi/2)
            view.region_3d.view_distance = 180
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'mascot.blend'), compress=True)
