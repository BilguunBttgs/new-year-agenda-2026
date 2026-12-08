"""Builds the snow globe and exports blender/snow-globe.raw.glb.

Run:  npm run model   (builds here, then compresses into public/models/snow-globe.glb)
Preview render:  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/snow_globe.py -- preview.png

Blender is Z-up; glTF/three.js is Y-up (Blender -Y = three.js +Z = toward the camera).
Movable nodes for the web app: Logo, Person_1..6, Snowflake (template for instancing).
"""
import math, os, random, sys
import bpy, bmesh, numpy as np
from mathutils import Matrix, Vector, noise

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GROUND = -0.5  # snow surface height; globe radius is 1
STRIPES, TWIST = 8, 1.2  # candy base: stripe pairs around, how far they twist
random.seed(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection


# ---------- materials ----------
def mat(name, color, rough=0.5, metal=0.0, transmission=0.0, image=None, coat=0.0):
    m = bpy.data.materials.new(name)
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Coat Weight"].default_value = coat
    if transmission:
        bsdf.inputs["Transmission Weight"].default_value = transmission
        bsdf.inputs["IOR"].default_value = 1.45
    if image:
        tex = m.node_tree.nodes.new("ShaderNodeTexImage")
        tex.image = image
        m.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    return m


def stripes_image():
    W, H = 1024, 256
    u = np.arange(W) / W
    v = np.arange(H) / H
    t = (u[None, :] * STRIPES + v[:, None] * TWIST) % 1
    red = t < 0.5
    px = np.ones((H, W, 4), np.float32)
    px[..., 0] = np.where(red, 0.78, 0.96)
    px[..., 1] = np.where(red, 0.03, 0.95)
    px[..., 2] = np.where(red, 0.05, 0.93)
    img = bpy.data.images.new("CandyStripes", W, H)
    img.pixels.foreach_set(px.ravel())
    img.pack()
    return img


M = {
    "glass": mat("Glass", (1, 1, 1), rough=0.0, transmission=1.0),
    "snow": mat("Snow", (0.94, 0.95, 0.98), rough=0.85),
    "logo": mat("Logo", (0.012, 0.012, 0.014), rough=0.45),
    "gold": mat("Gold", (1.0, 0.74, 0.36), rough=0.22, metal=1.0),
    "candy": mat("Candy", (1, 1, 1), rough=0.18, image=stripes_image(), coat=0.6),
    "pine": mat("Pine", (0.07, 0.3, 0.17), rough=0.75),
    "trunk": mat("Trunk", (0.25, 0.13, 0.06), rough=0.8),
    "skin": mat("Skin", (0.86, 0.62, 0.48), rough=0.6),
    "jeans": mat("Jeans", (0.2, 0.35, 0.6), rough=0.75),
    "boots": mat("Boots", (0.12, 0.08, 0.06), rough=0.7),
    "eye": mat("Eye", (0.02, 0.02, 0.02), rough=0.3),
    "white": mat("Wool", (0.95, 0.94, 0.9), rough=0.9),
}
COATS = [mat(f"Coat_{i}", c, rough=0.75) for i, c in enumerate([
    (0.6, 0.2, 0.2), (0.45, 0.62, 0.85), (0.12, 0.42, 0.22),
    (0.8, 0.4, 0.12), (0.18, 0.5, 0.28), (0.5, 0.3, 0.2)])]
ACCENTS = [mat(f"Accent_{i}", c, rough=0.85) for i, c in enumerate([
    (0.92, 0.72, 0.15), (0.75, 0.12, 0.15), (0.2, 0.5, 0.3), (0.95, 0.55, 0.1)])]


# ---------- mesh helpers ----------
def new_obj(name, bm, materials):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in materials:
        me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    return ob


def tag(bm, before, idx, smooth=True):
    for f in set(bm.faces) - before:
        f.material_index = idx
        f.smooth = smooth


def cyl(bm, a, b, r1, r2, idx, seg=12):
    """Tapered cylinder from point a to point b."""
    a, b = Vector(a), Vector(b)
    d = b - a
    rot = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
    before = set(bm.faces)
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r1, radius2=r2,
                          depth=d.length, matrix=Matrix.Translation((a + b) / 2) @ rot)
    tag(bm, before, idx)


def ball(bm, c, r, idx, scale=(1, 1, 1), seg=16):
    before = set(bm.faces)
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(6, seg * 5 // 8), radius=r,
                              matrix=Matrix.Translation(c) @ Matrix.Diagonal((*scale, 1)))
    tag(bm, before, idx)


def lathe(bm, prof, idx, seg=64, closed=False, caps=False, cap_idx=0, bump=None):
    """Revolve [(radius, z)] around Z. UVs: u = angle, v = profile position.
    bump(u, v) -> extra radius, for relief that follows the UVs."""
    uv = bm.loops.layers.uv.verify()
    n = len(prof)
    rings = []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        ring = []
        for k, (r, z) in enumerate(prof):
            r += bump(i / seg, k / (n - 1)) if bump else 0
            ring.append(bm.verts.new((r * math.cos(a), r * math.sin(a), z)))
        rings.append(ring)
    for i in range(seg):
        j = (i + 1) % seg
        for k in range(n if closed else n - 1):
            k2 = (k + 1) % n
            f = bm.faces.new((rings[i][k], rings[j][k], rings[j][k2], rings[i][k2]))
            f.material_index, f.smooth = idx, True
            for loop, (uu, vv) in zip(f.loops, [(i, k), (i + 1, k), (i + 1, k2), (i, k2)]):
                loop[uv].uv = (uu / seg, vv / (n - 1))
    if caps:
        for k in (0, n - 1):
            f = bm.faces.new([rings[i][k] for i in range(seg)])
            f.material_index = cap_idx


def torus(bm, R, r, z, idx, seg=96, scale_z=1.0):
    lathe(bm, [(R + r * math.cos(t), z + r * scale_z * math.sin(t))
               for t in np.linspace(0, 2 * math.pi, 20, endpoint=False)], idx, seg=seg, closed=True)


def bevel(ob, width, segments=4):
    m = ob.modifiers.new("Bevel", "BEVEL")
    m.width, m.segments, m.limit_method, m.harden_normals = width, segments, "ANGLE", True
    for p in ob.data.polygons:
        p.use_smooth = True


# ---------- glass ----------
bm = bmesh.new()
bmesh.ops.create_uvsphere(bm, u_segments=96, v_segments=48, radius=1.0)
for f in bm.faces:
    f.smooth = True
new_obj("Glass", bm, [M["glass"]])

# ---------- candy-cane base: twisted rope relief + gold trim ----------
bm = bmesh.new()
body = [(0.73 + 0.085 * math.sin(math.pi * s) - 0.035 * s, -1.21 + 0.40 * s) for s in np.linspace(0, 1, 28)]
rope = lambda u, v: 0.022 * math.sin(math.pi * ((2 * (u * STRIPES + v * TWIST)) % 1))
lathe(bm, body, 0, seg=256, caps=True, cap_idx=1, bump=rope)
torus(bm, 0.70, 0.042, -0.80, 1)  # top ring the glass sits in
lathe(bm, [(0.64, -0.86), (0.66, -0.80), (0.67, -0.76)], 1, seg=96)  # collar
torus(bm, 0.77, 0.05, -1.21, 1)  # bottom ring
lathe(bm, [(0.002, -1.31), (0.78, -1.31), (0.81, -1.30), (0.825, -1.28), (0.815, -1.25), (0.002, -1.25)],
      1, seg=96, caps=True, cap_idx=1)  # plate
new_obj("Base", bm, [M["candy"], M["gold"]])

# ---------- snow: bumpy domed surface filling the globe bottom, plus drifts ----------
bm = bmesh.new()
RS = 0.965
edge = math.sqrt(RS ** 2 - GROUND ** 2)
wall = [(RS * math.cos(t), RS * math.sin(t)) for t in np.linspace(-math.pi / 2 + 0.02, math.asin(GROUND / RS), 14)]
top = [(r, GROUND + 0.035 * (1 - (r / edge) ** 2)) for r in np.linspace(edge, 0.003, 24)[1:]]
lathe(bm, wall + top, 0, seg=128, caps=True)
for v in bm.verts:
    r = math.hypot(v.co.x, v.co.y)
    if v.co.z > GROUND - 0.01 and r < edge - 0.03:
        v.co.z += 0.014 * noise.noise(Vector((v.co.x * 6, v.co.y * 6, 0.3))) * min(1, (edge - r) * 8)
for x, y, sx, sy in [(-0.32, 0.02, 0.22, 0.14), (0.32, 0.02, 0.22, 0.14), (0, 0.05, 0.2, 0.12),
                     (-0.6, 0.3, 0.2, 0.15), (0.58, 0.32, 0.2, 0.15)]:
    ball(bm, (x, y, GROUND - 0.015), 1, 0, scale=(sx, sy, 0.06), seg=24)
new_obj("Snow", bm, [M["snow"]])

# ---------- logo: traced from the brand mark (1932px artwork, centre 966, y down) ----------
def fillet(poly, radii, n=14):
    """Round each corner of a 2D polygon by its radius (0 = keep sharp)."""
    out = []
    for i, (p, r) in enumerate(zip(poly, radii)):
        p = Vector(p)
        if not r:
            out.append(p)
            continue
        u1 = (Vector(poly[i - 1]) - p).normalized()
        u2 = (Vector(poly[(i + 1) % len(poly)]) - p).normalized()
        half = u1.angle(u2) / 2
        c = p + (u1 + u2).normalized() * (r / math.sin(half))
        a, b = p + u1 * (r / math.tan(half)) - c, p + u2 * (r / math.tan(half)) - c
        a0 = math.atan2(a.y, a.x)
        da = (math.atan2(b.y, b.x) - a0 + math.pi) % (2 * math.pi) - math.pi
        out += [c + Vector((math.cos(a0 + da * k / n), math.sin(a0 + da * k / n))) * r for k in range(n + 1)]
    return out


# left half: sharp corners of the underlying shape, then fillet radii (px)
LOGO_PX = [(885, 483), (623, 483), (369, 966), (623, 1449), (885, 1449),
           (885, 1369), (829, 1369), (617, 966), (829, 563), (885, 563)]
LOGO_R = [0, 160, 240, 160, 0, 0, 85, 200, 85, 0]
LOGO_H, DEPTH = 1.1, 0.15  # world height of the mark, extrusion depth
LOGO_BOTTOM = GROUND - 0.06  # bottom tabs sink slightly into the snow
k = LOGO_H / 966
outline = [((x - 966) * k, LOGO_BOTTOM + (1449 - y) * k) for x, y in fillet(LOGO_PX, LOGO_R)]
bm = bmesh.new()
for side in (1, -1):
    vs = [bm.verts.new((side * x, -DEPTH / 2, z)) for x, z in outline]
    face = bm.faces.new(vs if side > 0 else vs[::-1])
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, vec=(0, DEPTH, 0), verts=[v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)])
    caps = [f for f in bm.faces if len(f.verts) > 4]
    bmesh.ops.triangulate(bm, faces=caps, ngon_method="EAR_CLIP")  # concave caps
logo = new_obj("Logo", bm, [M["logo"]])
bevel(logo, 0.018, 4)

# ---------- pine trees with snow-dusted tiers ----------
bm = bmesh.new()
for x, y, h in [(-0.56, 0.2, 0.34), (-0.4, 0.42, 0.27), (0.54, 0.26, 0.34), (0.64, 0.02, 0.26)]:
    cyl(bm, (x, y, GROUND - 0.03), (x, y, GROUND + h * 0.18), 0.022, 0.018, 1, seg=10)
    tiers = 5
    for t in range(tiers):
        f = t / tiers
        z0 = GROUND + h * (0.12 + 0.17 * t)
        rad = h * (0.36 - 0.25 * f)
        cyl(bm, (x, y, z0), (x, y, z0 + h * 0.34), rad, 0.0, 0, seg=16)
        cyl(bm, (x, y, z0 + h * 0.13), (x, y, z0 + h * 0.345), rad * 0.62, 0.0, 2, seg=16)  # frosting
new_obj("Trees", bm, [M["pine"], M["trunk"], M["snow"]])


# ---------- people (one object each so they can move independently) ----------
# material slots: 0 skin, 1 jeans, 2 coat, 3 accent (scarf/hat), 4 boots, 5 eye, 6 wool, 7 accent2 (mittens/rim)
def person(name, pos, facing, coat, accent, accent2, pose, stride):
    bm = bmesh.new()
    for s in (-1, 1):
        hip = Vector((s * 0.016, 0, 0.095))
        foot = Vector((s * 0.018, stride * s * 0.022, 0.016))
        cyl(bm, hip, foot, 0.0135, 0.012, 1, seg=10)
        ball(bm, foot + Vector((0, -0.007, -0.005)), 0.015, 4, scale=(1, 1.5, 0.75))
    cyl(bm, (0, 0, 0.082), (0, 0, 0.176), 0.037, 0.028, 2, seg=16)  # coat
    ball(bm, (0, 0, 0.172), 0.031, 2, scale=(1.1, 0.85, 0.45))  # shoulders
    for z in (0.115, 0.14):
        ball(bm, (0, -0.0335 + (z - 0.115) * 0.08, z), 0.0035, 5, seg=8)  # buttons
    torus(bm, 0.021, 0.0085, 0.184, 3, seg=16)  # scarf
    cyl(bm, (0.012, -0.024, 0.182), (0.017, -0.033, 0.135), 0.0065, 0.006, 3, seg=8)
    ball(bm, (0, 0, 0.212), 0.026, 0)  # head
    for s in (-1, 1):
        ball(bm, (s * 0.009, -0.0235, 0.214), 0.0028, 5, seg=8)
    ball(bm, (0, -0.026, 0.206), 0.004, 0, seg=8)  # nose
    ball(bm, (0, 0, 0.223), 0.0272, 3, scale=(1, 1, 0.78))  # beanie
    torus(bm, 0.0255, 0.0055, 0.214, 7, seg=20)
    ball(bm, (0, 0, 0.252), 0.009, 6, seg=10)  # pompom
    for s in (-1, 1):
        sh = Vector((s * 0.034, 0, 0.165))
        up = pose == 2 or (pose == 1 and s == 1)
        if up:
            elbow = sh + Vector((s * 0.022, -0.004, 0.03))
            hand = elbow + Vector((s * 0.006, -0.006, 0.036))
        else:
            elbow = sh + Vector((s * 0.01, 0.004, -0.038))
            hand = elbow + Vector((s * 0.002, -0.012, -0.032))
        cyl(bm, sh, elbow, 0.0105, 0.0095, 2, seg=10)
        ball(bm, elbow, 0.0095, 2, seg=10)
        cyl(bm, elbow, hand, 0.0095, 0.0085, 2, seg=10)
        ball(bm, hand, 0.0095, 7, seg=10)
    ob = new_obj(name, bm, [M["skin"], M["jeans"], coat, accent, M["boots"], M["eye"], M["white"], accent2])
    ob.location = (pos[0], pos[1], GROUND - 0.005)
    ob.rotation_euler.z = math.radians(facing)
    ob.scale = (1.2, 1.2, 1.2)
    return ob


PEOPLE = [  # (x, y), facing degrees, pose: 0 arms down / 1 waving / 2 both up, stride
    ((-0.5, -0.2), -25, 0, 1), ((-0.24, -0.5), 15, 0, -1), ((-0.08, -0.12), -50, 2, 0),
    ((0.1, -0.14), 55, 1, 0.5), ((0.3, -0.52), -20, 0, 1), ((0.5, -0.12), 25, 1, -0.6),
]
for i, (p, face, pose, stride) in enumerate(PEOPLE):
    person(f"Person_{i + 1}", p, face, COATS[i], ACCENTS[i % 4], ACCENTS[(i + 2) % 4], pose, stride)

# ---------- snowflake template (instanced and animated in three.js) ----------
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.008)  # round enough to look soft up close (zoomed reveal)
for f in bm.faces:
    f.smooth = True
flake = new_obj("Snowflake", bm, [M["white"]])
flake.location = (0, 0, 0.7)

# ---------- export ----------
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "blender/snow_globe.blend"))
bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, "blender/snow-globe.raw.glb"),
                          export_format="GLB", export_apply=True)

# ---------- optional preview render (flakes, floor, lights are preview-only) ----------
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if argv:
    # a solid sphere renders as a ball lens; a real globe is a thin shell (three.js gets thin-walled transmission)
    shell = bpy.data.objects["Glass"].modifiers.new("Shell", "SOLIDIFY")
    shell.thickness, shell.offset = 0.012, -1
    for _ in range(260):
        while True:
            p = Vector((random.uniform(-0.9, 0.9), random.uniform(-0.9, 0.9), random.uniform(GROUND + 0.05, 0.9)))
            if p.length < 0.9:
                break
        d = flake.copy()
        d.location, d.scale = p, (random.uniform(0.5, 1.1),) * 3
        col.objects.link(d)
    floor = bpy.data.objects.new("Floor", bpy.data.meshes.new("Floor"))
    floor.data.from_pydata([(-20, -20, -1.31), (20, -20, -1.31), (20, 20, -1.31), (-20, 20, -1.31)], [], [(0, 1, 2, 3)])
    floor.data.materials.append(mat("Floor", (0.92, 0.92, 0.92), rough=0.9))
    col.objects.link(floor)

    target = bpy.data.objects.new("Target", None)
    target.location = (0, 0, -0.17)
    col.objects.link(target)
    cam = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
    cam.data.lens = 55
    cam.location = (0, -6.2, 0.05)
    cam.constraints.new("TRACK_TO").target = target
    col.objects.link(cam)
    scene.camera = cam
    for loc, energy, size in [((-3, -4, 5), 600, 4), ((4, -2, 2), 220, 3), ((0, 4, 3), 200, 4)]:
        light = bpy.data.objects.new("Light", bpy.data.lights.new("Light", "AREA"))
        light.data.energy, light.data.size = energy, size
        light.location = loc
        light.rotation_euler = (-Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        col.objects.link(light)
    world = bpy.data.worlds.new("World")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.92, 0.92, 0.93, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.75
    scene.world = world
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 128
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1200, 1000
    scene.render.filepath = argv[0]
    bpy.ops.render.render(write_still=True)
