"""Builds the snow globe and exports blender/out/snow-globe.glb plus one blender/out/scene-<name>.glb per agenda scene.

Run:  npm run model   (builds here, then compresses into public/models/snow-globe.glb)
Preview render:  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/snow_globe.py -- preview.png [scene]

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
def mat(name, color, rough=0.5, metal=0.0, transmission=0.0, image=None, coat=0.0, emit=0.0):
    m = bpy.data.materials.new(name)
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Coat Weight"].default_value = coat
    if emit:  # exported as glTF emissive (glowing bulbs)
        bsdf.inputs["Emission Color"].default_value = (*color, 1)
        bsdf.inputs["Emission Strength"].default_value = emit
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
    "metal": mat("Metal", (0.55, 0.57, 0.6), rough=0.3, metal=1.0),
    "wood": mat("Wood", (0.42, 0.25, 0.12), rough=0.7),
    "ice": mat("Ice", (0.6, 0.82, 0.96), rough=0.06, coat=0.8),
    "crack": mat("Crack", (0.1, 0.28, 0.48), rough=0.3),
    "plank": mat("Plank", (0.5, 0.31, 0.16), rough=0.65),
    "groove": mat("Groove", (0.26, 0.15, 0.07), rough=0.8),
    "bulb": mat("Bulb", (1.0, 0.78, 0.4), rough=0.3, emit=4.0),
    "turkey": mat("Turkey", (0.62, 0.32, 0.1), rough=0.35, coat=0.6),
    "cup": mat("Cup", (0.75, 0.1, 0.12), rough=0.4),
    "berry": mat("Berry", (0.85, 0.08, 0.1), rough=0.4),
    "frame": mat("Frame", (0.06, 0.06, 0.08), rough=0.5),
    "screen": mat("Screen", (0.55, 0.32, 0.95), rough=0.4, emit=2.5),  # the app paints "Wrapped '26" over this
    "blindfold": mat("Blindfold", (0.015, 0.015, 0.018), rough=0.85),
    "black": mat("BlackCloth", (0.012, 0.012, 0.014), rough=0.7),
    "lens": mat("Lens", (0.62, 0.33, 0.1), rough=0.12, coat=1.0),
    "hair_black": mat("HairBlack", (0.02, 0.016, 0.014), rough=0.55, coat=0.15),
    "neon_blue": mat("NeonBlue", (0.35, 0.5, 1.0), rough=0.3, emit=3.5),
    "neon_pink": mat("NeonPink", (1.0, 0.35, 0.75), rough=0.3, emit=3.5),
    "vinyl": mat("Vinyl", (0.02, 0.02, 0.025), rough=0.25, coat=0.6),
}
HAIR = [mat(f"Hair_{i}", c, rough=0.8) for i, c in enumerate([(0.2, 0.11, 0.05), (0.08, 0.06, 0.05), (0.42, 0.24, 0.1)])]
COATS = [mat(f"Coat_{i}", c, rough=0.75) for i, c in enumerate([
    (0.6, 0.2, 0.2), (0.45, 0.62, 0.85), (0.12, 0.42, 0.22),
    (0.8, 0.4, 0.12), (0.18, 0.5, 0.28), (0.5, 0.3, 0.2)])]
ACCENTS = [mat(f"Accent_{i}", c, rough=0.85) for i, c in enumerate([
    (0.92, 0.72, 0.15), (0.75, 0.12, 0.15), (0.2, 0.5, 0.3), (0.95, 0.55, 0.1)])]


# ---------- mesh helpers ----------
def new_obj(name, bm, materials, recalc=True):
    if recalc:  # skip for open surfaces whose winding is set on purpose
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
def snow_z(x, y):
    """Height of the snow surface at (x, y): the dome plus the same bumps the mesh gets."""
    r = math.hypot(x, y)
    z = GROUND + 0.035 * (1 - (r / edge) ** 2)
    return z + 0.014 * noise.noise(Vector((x * 6, y * 6, 0.3))) * max(0, min(1, (edge - r) * 8)) if r < edge - 0.03 else z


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
# material slots: 0 skin, 1 jeans, 2 coat, 3 accent (scarf/hat), 4 boots, 5 eye, 6 wool, 7 accent2 (mittens/rim),
# 8 metal, 9 wood (tools). hands=(left, right) local positions overrides the pose; tool(bm) adds a held tool.
def person(name, pos, facing, coat, accent, accent2, pose, stride, hands=None, tool=None, lean=0.0, stand_z=None,
           sit=False, hair=None, blindfold=False, slick=False, moustache=False, glasses=None, legs=None, scarf=True,
           headphones=False):
    """hair: hair material (bare head) — slick=True combs it back with no fringe. moustache uses the hair material.
    glasses: lens material. legs: trouser material (default jeans). scarf=False leaves the neck bare."""
    bm = bmesh.new()
    for s in (-1, 1):
        hip = Vector((s * 0.016, 0, 0.095))
        foot = Vector((s * 0.018, stride * s * 0.022, 0.016))
        if sit:  # thigh forward on the seat, shin straight down
            knee = Vector((s * 0.018, -0.055, 0.095))
            foot = Vector((s * 0.018, -0.06, 0.016))
            cyl(bm, hip, knee, 0.0135, 0.0125, 1, seg=10)
            ball(bm, knee, 0.0125, 1, seg=10)
            cyl(bm, knee, foot, 0.0125, 0.012, 1, seg=10)
        else:
            cyl(bm, hip, foot, 0.0135, 0.012, 1, seg=10)
        ball(bm, foot + Vector((0, -0.007, -0.005)), 0.015, 4, scale=(1, 1.5, 0.75))
    cyl(bm, (0, 0, 0.082), (0, 0, 0.176), 0.037, 0.028, 2, seg=16)  # coat
    ball(bm, (0, 0, 0.172), 0.031, 2, scale=(1.1, 0.85, 0.45))  # shoulders
    for z in (0.115, 0.14):
        ball(bm, (0, -0.0335 + (z - 0.115) * 0.08, z), 0.0035, 5, seg=8)  # buttons
    if scarf:
        torus(bm, 0.021, 0.0085, 0.184, 3, seg=16)
        cyl(bm, (0.012, -0.024, 0.182), (0.017, -0.033, 0.135), 0.0065, 0.006, 3, seg=8)
    else:  # collar
        torus(bm, 0.019, 0.005, 0.18, 2, seg=16)
    ball(bm, (0, 0, 0.212), 0.026, 0)  # head
    for s in (-1, 1):
        ball(bm, (s * 0.009, -0.0235, 0.214), 0.0028, 5, seg=8)
    ball(bm, (0, -0.026, 0.206), 0.004, 0, seg=8)  # nose
    if hair and slick:  # combed straight back: smooth cap, a raised sweep on top, nothing over the forehead
        ball(bm, (0, 0.007, 0.223), 0.0276, 11, scale=(1.02, 1.08, 0.7))
        ball(bm, (0, 0.0, 0.234), 0.019, 11, scale=(0.95, 1.4, 0.6))
    elif hair:  # bare head: a cap of hair over the top and back, a little fringe at the front
        ball(bm, (0, 0.004, 0.222), 0.0275, 11, scale=(1.02, 1.05, 0.72))
        ball(bm, (0, -0.016, 0.229), 0.012, 11, scale=(1.6, 0.7, 0.5))
    else:
        ball(bm, (0, 0, 0.223), 0.0272, 3, scale=(1, 1, 0.78))  # beanie
        torus(bm, 0.0255, 0.0055, 0.214, 7, seg=20)
        ball(bm, (0, 0, 0.252), 0.009, 6, seg=10)  # pompom
    if moustache:
        ball(bm, (0, -0.0258, 0.1995), 0.0058, 11, scale=(2.0, 0.6, 0.55), seg=12)
    if glasses:  # two round tinted lenses, a bridge and arms back to the ears
        for sx in (-1, 1):
            cyl(bm, (sx * 0.0095, -0.0262, 0.2145), (sx * 0.0095, -0.0278, 0.2145), 0.0068, 0.0068, 12, seg=16)
            cyl(bm, (sx * 0.0162, -0.026, 0.2155), (sx * 0.0255, -0.008, 0.215), 0.0011, 0.0011, 5, seg=4)
        cyl(bm, (-0.003, -0.0272, 0.2155), (0.003, -0.0272, 0.2155), 0.0011, 0.0011, 5, seg=4)
    if headphones:  # band arching over the head, a cushioned cup over each ear
        arc = [Vector((0.031 * math.cos(a), 0.002, 0.214 + 0.031 * math.sin(a))) for a in np.linspace(0.05, math.pi - 0.05, 9)]
        for a, b in zip(arc, arc[1:]):
            cyl(bm, a, b, 0.0032, 0.0032, 10, seg=6)
        for sx in (-1, 1):
            cyl(bm, (sx * 0.024, 0.002, 0.212), (sx * 0.034, 0.002, 0.212), 0.0115, 0.0105, 10, seg=14)
    if blindfold:  # black band over the eyes, knotted at the back with two short tails
        torus(bm, 0.0262, 0.0058, 0.2135, 10, seg=24)
        ball(bm, (0, 0.029, 0.2135), 0.006, 10, seg=8)
        for sx in (-1, 1):
            cyl(bm, (sx * 0.002, 0.031, 0.212), (sx * 0.008, 0.036, 0.192), 0.003, 0.0025, 10, seg=6)
    for s in (-1, 1):
        sh = Vector((s * 0.034, 0, 0.165))
        up = pose == 2 or (pose == 1 and s == 1)
        if hands:
            hand = Vector(hands[0 if s < 0 else 1])
            elbow = (sh + hand) / 2 + Vector((s * 0.014, 0.006, -0.012))
        elif up:
            elbow = sh + Vector((s * 0.022, -0.004, 0.03))
            hand = elbow + Vector((s * 0.006, -0.006, 0.036))
        else:
            elbow = sh + Vector((s * 0.01, 0.004, -0.038))
            hand = elbow + Vector((s * 0.002, -0.012, -0.032))
        cyl(bm, sh, elbow, 0.0105, 0.0095, 2, seg=10)
        ball(bm, elbow, 0.0095, 2, seg=10)
        cyl(bm, elbow, hand, 0.0095, 0.0085, 2, seg=10)
        ball(bm, hand, 0.0095, 7, seg=10)
    if tool:
        tool(bm)
    ob = new_obj(name, bm, [M["skin"], legs or M["jeans"], coat, accent, M["boots"], M["eye"], M["white"], accent2,
                            M["metal"], M["wood"], M["blindfold"], hair or M["boots"], glasses or M["eye"]])
    ob.location = (pos[0], pos[1], (snow_z(*pos) - 0.004) if stand_z is None else stand_z)
    ob.rotation_euler = (math.radians(lean), 0, math.radians(facing))  # lean > 0 tips the body forward
    ob.scale = (1.2, 1.2, 1.2)
    return ob


PEOPLE = [  # (x, y), facing degrees, pose: 0 arms down / 1 waving / 2 both up, stride
    ((-0.5, -0.2), -25, 0, 1), ((-0.24, -0.5), 15, 0, -1), ((-0.08, -0.12), -50, 2, 0),
    ((0.1, -0.14), 55, 1, 0.5), ((0.3, -0.52), -20, 0, 1), ((0.5, -0.12), 25, 1, -0.6),
]
for i, (p, face, pose, stride) in enumerate(PEOPLE):
    person(f"Person_{i + 1}", p, face, COATS[i], ACCENTS[i % 4], ACCENTS[(i + 2) % 4], pose, stride)

# ---------- agenda scenes: alternative figures, exported to their own GLB and swapped in by the app ----------
def box(bm, center, size, rot, idx):
    before = set(bm.faces)
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation(center) @ rot @ Matrix.Diagonal((*size, 1)))
    tag(bm, before, idx, smooth=False)


def pickaxe(grip, top):
    def add(bm):
        g, t = Vector(grip), Vector(top)
        cyl(bm, g - (t - g) * 0.3, t, 0.0045, 0.0045, 9, seg=8)  # handle, a little past the hands
        perp = (t - g).normalized().cross(Vector((1, 0, 0))).normalized()
        cyl(bm, t, t + perp * 0.05, 0.009, 0.0015, 8, seg=8)  # pick point
        cyl(bm, t, t - perp * 0.036, 0.009, 0.003, 8, seg=8)  # adze end
    return add


def shovel(top, tip):
    def add(bm):
        t, p = Vector(top), Vector(tip)
        d = (p - t).normalized()
        cyl(bm, t, p - d * 0.028, 0.004, 0.004, 9, seg=8)
        cyl(bm, t + Vector((-0.009, 0, 0)), t + Vector((0.009, 0, 0)), 0.003, 0.003, 9, seg=6)  # grip
        box(bm, p - d * 0.016, (0.026, 0.004, 0.034), Vector((0, 0, 1)).rotation_difference(d).to_matrix().to_4x4(), 8)
    return add


SCENES = {}  # scene name -> objects, exported as blender/out/scene-<name>.glb

# Icebreaker & Getting to Know Each Other: two people swing pickaxes over a cracked patch of ice, four dig with shovels.
ICE_C = (0.0, -0.24)
ICE_Z = max(snow_z(ICE_C[0] + 0.15 * math.cos(a), ICE_C[1] + 0.15 * math.sin(a)) for a in np.linspace(0, 6.3, 24)) + 0.006
bm = bmesh.new()
cyl(bm, (ICE_C[0], ICE_C[1], ICE_Z - 0.03), (ICE_C[0], ICE_C[1], ICE_Z), 0.17, 0.16, 0, seg=40)
for k in range(9):  # radial cracks
    a = k * 2 * math.pi / 9 + random.uniform(-0.25, 0.25)
    L = random.uniform(0.07, 0.15)
    box(bm, Vector((ICE_C[0] + math.cos(a) * L / 2, ICE_C[1] + math.sin(a) * L / 2, ICE_Z + 0.0005)),
        (L, 0.005, 0.002), Matrix.Rotation(a, 4, "Z"), 1)
for k in range(7):  # broken slabs tipped up around the hole
    a = k * 2 * math.pi / 7 + random.uniform(-0.3, 0.3)
    r = random.uniform(0.05, 0.13)
    rot = Matrix.Rotation(a, 4, "Z") @ Matrix.Rotation(random.uniform(0.2, 0.6), 4, "X")
    box(bm, Vector((ICE_C[0] + math.cos(a) * r, ICE_C[1] + math.sin(a) * r, ICE_Z + 0.006)),
        (random.uniform(0.03, 0.05), random.uniform(0.02, 0.035), 0.008), rot, 0)
SCENES["icebreaker"] = [new_obj("Ice_Patch", bm, [M["ice"], M["crack"]])]

ICE_PEOPLE = [  # (x, y), tool, stride
    ((-0.11, -0.14), "pick", 0.6), ((0.11, -0.15), "pick", -0.6),
    ((-0.28, -0.33), "shovel", 1), ((0.27, -0.35), "shovel", -1),
    ((-0.5, -0.16), "shovel", 0.5), ((0.49, -0.13), "shovel", -0.5),
]
for i, (p, kind, stride) in enumerate(ICE_PEOPLE):
    facing = math.degrees(math.atan2(ICE_C[0] - p[0], -(ICE_C[1] - p[1])))  # local front is -y; turn it to the ice
    if kind == "pick":  # both hands overhead, pickaxe raised behind the head
        hands, tool, lean = ((-0.008, -0.034, 0.238), (0.008, -0.036, 0.23)), pickaxe((0, -0.035, 0.234), (0, -0.006, 0.31)), -6
    else:  # top hand at the hip, lower hand down the shaft, blade in the snow ahead
        top, tip = Vector((0.026, -0.02, 0.12)), Vector((-0.004, -0.1, 0.004))
        hands, tool, lean = (tuple(top + (tip - top) * 0.3), tuple(top)), shovel(top, tip), 12
    SCENES["icebreaker"].append(person(f"Ice_Person_{i + 1}", p, facing, COATS[(i + 3) % 6], ACCENTS[(i + 1) % 4],
                                       ACCENTS[(i + 3) % 4], 0, stride, hands=hands, tool=tool, lean=lean))

# Class Performances: a little wooden stage with fairy lights; dancers on it, a clapping crowd around it.
ST_X, ST_Y0, ST_Y1 = 0.23, -0.34, -0.1  # half width, front edge, back edge (clear of the logo's feet)
ST_TOP = max(snow_z(x, y) for x in np.linspace(-ST_X, ST_X, 9) for y in np.linspace(ST_Y0, ST_Y1, 5)) + 0.045
ST_CY = (ST_Y0 + ST_Y1) / 2
I4 = Matrix.Identity(4)


def stage(name, garland=False):
    """Wooden stage with front steps and fairy lights; garland=True swags greenery and berries along the front."""
    bm = bmesh.new()
    box(bm, Vector((0, ST_CY, ST_TOP - 0.05)), (2 * ST_X, ST_Y1 - ST_Y0, 0.1), I4, 0)  # deck, sunk into the snow
    for k in range(1, 8):  # plank grooves across the top
        y = ST_Y0 + k * (ST_Y1 - ST_Y0) / 8
        box(bm, Vector((0, y, ST_TOP + 0.0005)), (2 * ST_X - 0.004, 0.002, 0.002), I4, 1)
    for k, (w, h) in enumerate([(0.12, 0.03), (0.12, 0.015)]):  # two steps down at the front
        box(bm, Vector((0, ST_Y0 - 0.017 - k * 0.03, ST_TOP - 0.045 + h / 2)), (w, 0.034, 0.045 + h), I4, 0)
    lights = [(x, ST_Y0 - 0.002) for x in np.linspace(-ST_X, ST_X, 15)] + \
        [(sx * (ST_X + 0.002), y) for sx in (-1, 1) for y in np.linspace(ST_Y0 + 0.03, ST_Y1, 6)]
    for x, y in lights:  # fairy lights along the front and sides, just under the lip
        ball(bm, (x, y, ST_TOP - 0.008), 0.0055, 2, seg=8)
    if garland:  # greenery swags under the lights on both halves of the front, berries dotted through
        for side in (-1, 1):
            for k, t in enumerate(np.linspace(0, 1, 11)):
                x = side * (0.07 + t * (ST_X - 0.075))
                z = ST_TOP - 0.02 - 0.014 * math.sin(math.pi * ((t * 2) % 1))
                ball(bm, (x, ST_Y0 - 0.006, z), 0.009, 3, seg=8)
                if k % 2:
                    ball(bm, (x + 0.004, ST_Y0 - 0.014, z - 0.002), 0.0038, 4, seg=6)
    return new_obj(name, bm, [M["plank"], M["groove"], M["bulb"], M["pine"], M["berry"]])


SCENES["performance"] = [stage("Stage")]

ARMS_OUT = ((-0.075, -0.01, 0.19), (0.075, -0.01, 0.19))
CLAP = ((-0.004, -0.045, 0.16), (0.004, -0.045, 0.165))
DANCERS = [  # (x, y), facing, pose (0-2 or explicit hands), stride
    ((-0.16, -0.16), 15, 2, 0.6), ((-0.07, -0.26), -10, ARMS_OUT, -0.8), ((0.03, -0.15), 5, 2, 0.4),
    ((0.12, -0.25), 20, 1, -0.6), ((0.17, -0.14), -20, ARMS_OUT, 0.7),
]
for i, (p, facing, pose, stride) in enumerate(DANCERS):
    hands = pose if isinstance(pose, tuple) else None
    SCENES["performance"].append(person(f"Dance_Person_{i + 1}", p, facing, COATS[(i + 1) % 6], ACCENTS[i % 4],
                                        ACCENTS[(i + 2) % 4], 0 if hands else pose, stride, hands=hands, stand_z=ST_TOP))
CROWD = [(-0.4, -0.36), (-0.47, -0.13), (0.4, -0.38), (0.47, -0.14), (-0.28, -0.53), (0.31, -0.55)]
for i, p in enumerate(CROWD):
    facing = math.degrees(math.atan2(0 - p[0], -(ST_CY - p[1])))  # watch the stage
    SCENES["performance"].append(person(f"Crowd_Person_{i + 1}", p, facing, COATS[(i + 4) % 6], ACCENTS[(i + 3) % 4],
                                        ACCENTS[(i + 1) % 4], 0, 0.3 * (-1) ** i, hands=CLAP))

# Dinner & Lucky Draw: a long wooden table with a garland, food and a lantern; eight people seated around it.
TB_CX, TB_CY, TB_HX, TB_HY = 0.0, -0.3, 0.25, 0.06  # centre, half length, half depth (in front of the logo)
TB_FLOOR = max(snow_z(x, y) for x in np.linspace(-TB_HX, TB_HX, 7) for y in (TB_CY - TB_HY, TB_CY + TB_HY))
TB_TOP = TB_FLOOR + 0.14
K = 1.2  # people are built at 1/1.2 scale; chairs match them


def chair(bm, x, y, facing, floor=None):
    """Wooden chair under a seated person at (x, y) facing `facing` degrees (local -y is the front)."""
    R = Matrix.Rotation(math.radians(facing), 4, "Z")
    z0 = (snow_z(x, y) - 0.004) if floor is None else floor
    at = lambda lx, ly, lz: Vector((x, y, z0)) + (R @ Vector((lx, ly, lz))) * K
    box(bm, at(0, 0.004, 0.084), (0.075 * K, 0.07 * K, 0.008 * K), R, 0)  # seat
    for lx in (-0.03, 0.03):
        for ly in (-0.027, 0.033):
            cyl(bm, at(lx, ly, 0.08), at(lx, ly, -0.02), 0.004 * K, 0.004 * K, 0, seg=6)
        cyl(bm, at(lx, 0.035, 0.084), at(lx, 0.038, 0.2), 0.004 * K, 0.004 * K, 0, seg=6)  # back posts
    box(bm, at(0, 0.037, 0.18), (0.068 * K, 0.006 * K, 0.03 * K), R, 0)  # back rest


bm = bmesh.new()
box(bm, Vector((TB_CX, TB_CY, TB_TOP - 0.006)), (2 * TB_HX, 2 * TB_HY, 0.012), I4, 0)  # table top
for sx in (-1, 1):
    for sy in (-1, 1):
        x, y = TB_CX + sx * (TB_HX - 0.02), TB_CY + sy * (TB_HY - 0.015)
        cyl(bm, (x, y, TB_TOP - 0.01), (x, y, TB_FLOOR - 0.02), 0.006, 0.006, 0, seg=8)
for k, x in enumerate(np.linspace(-TB_HX + 0.01, TB_HX - 0.01, 26)):  # garland swagging along the front edge
    z = TB_TOP - 0.012 - 0.012 * math.sin(math.pi * ((k % 6) / 5))
    ball(bm, (x, TB_CY - TB_HY - 0.004, z), 0.0085, 1, seg=8)
    if k % 2:
        ball(bm, (x + 0.004, TB_CY - TB_HY - 0.012, z - 0.002), 0.0035, 2, seg=6)
ball(bm, (TB_CX - 0.02, TB_CY, TB_TOP + 0.022), 0.032, 3, scale=(1.35, 1, 0.75))  # roast turkey
for sx in (-1, 1):
    cyl(bm, (TB_CX - 0.02 + sx * 0.03, TB_CY - 0.01, TB_TOP + 0.02), (TB_CX - 0.02 + sx * 0.05, TB_CY - 0.03, TB_TOP + 0.035),
        0.009, 0.006, 3, seg=8)
cyl(bm, (TB_CX - 0.02, TB_CY, TB_TOP), (TB_CX - 0.02, TB_CY, TB_TOP + 0.004), 0.05, 0.05, 4, seg=24)  # platter
lx, ly = TB_CX + 0.09, TB_CY + 0.01  # lantern: dark frame, warm glow inside
box(bm, Vector((lx, ly, TB_TOP + 0.004)), (0.03, 0.03, 0.008), I4, 5)
box(bm, Vector((lx, ly, TB_TOP + 0.052)), (0.032, 0.032, 0.008), I4, 5)
for sx in (-1, 1):
    for sy in (-1, 1):
        cyl(bm, (lx + sx * 0.013, ly + sy * 0.013, TB_TOP + 0.008), (lx + sx * 0.013, ly + sy * 0.013, TB_TOP + 0.048), 0.002, 0.002, 5, seg=4)
ball(bm, (lx, ly, TB_TOP + 0.028), 0.011, 6, seg=10)
gx, gy = TB_CX - 0.19, TB_CY + 0.015  # lucky-draw present
box(bm, Vector((gx, gy, TB_TOP + 0.02)), (0.04, 0.04, 0.04), Matrix.Rotation(0.3, 4, "Z"), 7)
box(bm, Vector((gx, gy, TB_TOP + 0.02)), (0.042, 0.01, 0.042), Matrix.Rotation(0.3, 4, "Z"), 8)
box(bm, Vector((gx, gy, TB_TOP + 0.02)), (0.01, 0.042, 0.042), Matrix.Rotation(0.3, 4, "Z"), 8)

DINERS = [  # (x, y, facing): back row faces the camera, front row has its back to it, one at each end
    (-0.15, -0.19, 0), (-0.05, -0.19, 0), (0.05, -0.19, 0), (0.15, -0.19, 0),
    (-0.12, -0.415, 180), (0.12, -0.415, 180), (-0.335, -0.3, 90), (0.335, -0.3, -90),
]
plates, cups = [], []
for x, y, facing in DINERS:
    chair(bm, x, y, facing)
    f = Matrix.Rotation(math.radians(facing), 4, "Z") @ Vector((0, -1, 0))  # towards the table
    px, py = x + f.x * 0.085, y + f.y * 0.085
    cyl(bm, (px, py, TB_TOP), (px, py, TB_TOP + 0.003), 0.019, 0.019, 4, seg=16)  # plate
for k, (x, y) in enumerate([(-0.1, -0.27), (0.0, -0.33), (0.2, -0.27), (-0.22, -0.33)]):
    cyl(bm, (x, y, TB_TOP), (x, y, TB_TOP + 0.022), 0.0075, 0.009, 7, seg=10)  # cups
SCENES["dinner"] = [new_obj("Dinner_Table", bm, [M["wood"], M["pine"], M["berry"], M["turkey"], M["white"],
                                                  M["metal"], M["bulb"], M["cup"], M["gold"]])]


def raised_cup(hand):
    def add(bm):
        h = Vector(hand)
        cyl(bm, h + Vector((0, 0, -0.012)), h + Vector((0, 0, 0.016)), 0.008, 0.0095, 3, seg=10)  # accent-colour mug
    return add


ON_TABLE = ((-0.028, -0.07, 0.125), (0.028, -0.07, 0.125))
for i, (x, y, facing) in enumerate(DINERS):
    toast = i in (1, 3, 6)  # a few raise a cup
    hands = ((-0.028, -0.07, 0.125), (0.04, -0.05, 0.215)) if toast else ON_TABLE
    SCENES["dinner"].append(person(f"Dinner_Person_{i + 1}", (x, y), facing, COATS[(i + 2) % 6], ACCENTS[(i + 1) % 4],
                                   ACCENTS[(i + 2) % 4], 0, 0, hands=hands, sit=True,
                                   tool=raised_cup(hands[1]) if toast else None))

# Pinecone Wrapped '26: everyone watching the year's recap on a big screen. The app draws the screen's picture
# onto the "Wrapped_Screen" quad (UV 0..1, viewed from the front), so the GLB only carries a glowing placeholder.
SC_W, SC_H, SC_Y = 0.25, 0.27, -0.12  # half width, height, depth position (just in front of the logo)
SC_FLOOR = snow_z(0, SC_Y)
SC_Z0 = SC_FLOOR + 0.2  # bottom of the picture, above the audience's heads
bm = bmesh.new()
box(bm, Vector((0, SC_Y + 0.012, SC_Z0 + SC_H / 2)), (2 * SC_W + 0.03, 0.02, SC_H + 0.03), I4, 0)  # bezel
for sx in (-1, 1):
    x = sx * SC_W * 0.6
    cyl(bm, (x, SC_Y + 0.015, SC_FLOOR - 0.02), (x, SC_Y + 0.015, SC_Z0), 0.008, 0.008, 0, seg=8)  # legs
    box(bm, Vector((x, SC_Y + 0.015, SC_FLOOR + 0.004)), (0.02, 0.09, 0.01), I4, 0)  # feet
    spk = Vector((sx * (SC_W + 0.09), SC_Y - 0.01, snow_z(sx * (SC_W + 0.09), SC_Y)))  # speakers either side
    box(bm, spk + Vector((0, 0, 0.07)), (0.07, 0.06, 0.14), Matrix.Rotation(-sx * 0.25, 4, "Z"), 0)
    for dz, r in ((0.1, 0.017), (0.045, 0.024)):
        cyl(bm, spk + Vector((sx * 0.008, -0.031, dz)), spk + Vector((sx * 0.009, -0.034, dz)), r, r * 0.6, 1, seg=16)
SCENES["wrapped"] = [new_obj("Wrapped_Stand", bm, [M["frame"], M["metal"]])]
bm = bmesh.new()  # the picture: one front-facing quad with 0..1 UVs (left-right, bottom-top as seen from the camera)
uv = bm.loops.layers.uv.verify()
vs = [bm.verts.new(v) for v in [(-SC_W, SC_Y, SC_Z0), (SC_W, SC_Y, SC_Z0), (SC_W, SC_Y, SC_Z0 + SC_H), (-SC_W, SC_Y, SC_Z0 + SC_H)]]
f = bm.faces.new(vs)  # counter-clockwise seen from -y, so the normal faces the camera
for loop, c in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
    loop[uv].uv = c
SCENES["wrapped"].append(new_obj("Wrapped_Screen", bm, [M["screen"]], recalc=False))


def bench(bm, x0, x1, y):
    zs = [snow_z(x, y) for x in (x0, x1)]
    top = max(zs) - 0.004 + 0.085 * K  # seat height of a seated person
    box(bm, Vector(((x0 + x1) / 2, y + 0.004, top - 0.006)), (x1 - x0, 0.07, 0.012), I4, 0)
    for x in (x0 + 0.02, x1 - 0.02):
        box(bm, Vector((x, y + 0.004, (top + min(zs)) / 2 - 0.01)), (0.012, 0.06, top - min(zs) + 0.02), I4, 0)


ROWS = [(-0.33, [-0.18, -0.06, 0.06, 0.18]), (-0.49, [-0.12, 0.0, 0.12])]
bm = bmesh.new()
for y, xs in ROWS:
    bench(bm, xs[0] - 0.06, xs[-1] + 0.06, y)
SCENES["wrapped"].append(new_obj("Wrapped_Benches", bm, [M["wood"]]))
KNEES = ((-0.02, -0.06, 0.11), (0.02, -0.06, 0.11))
n = 0
for y, xs in ROWS:
    for x in xs:
        n += 1
        cheer = n in (2, 6)  # a couple of them throw an arm up at the big reveal
        hands = ((-0.02, -0.06, 0.11), (0.045, -0.02, 0.24)) if cheer else KNEES
        SCENES["wrapped"].append(person(f"Watch_Person_{n}", (x, y), 180, COATS[n % 6], ACCENTS[n % 4], ACCENTS[(n + 2) % 4],
                                        0, 0, hands=hands, sit=True))
for x, y, pose in ((-0.42, -0.3, 2), (0.43, -0.32, 1)):  # standing fans at the sides
    n += 1
    facing = math.degrees(math.atan2(0 - x, -(SC_Y - y)))
    SCENES["wrapped"].append(person(f"Watch_Person_{n}", (x, y), facing, COATS[n % 6], ACCENTS[n % 4],
                                    ACCENTS[(n + 1) % 4], pose, 0.5))

# Class Performance Awards: on the garlanded stage a presenter hands the winner a gold trophy, everyone claps.
SCENES["awards"] = [stage("Award_Stage", garland=True)]
TR = Vector((0.0, -0.215, ST_TOP + 0.2))  # trophy base, held up between the two of them
TR_SCALE = 1.6
bm = bmesh.new()
lathe(bm, [(0.002, 0), (0.016, 0), (0.016, 0.008), (0.011, 0.011), (0.004, 0.016), (0.004, 0.03), (0.008, 0.034),
           (0.017, 0.042), (0.021, 0.056), (0.022, 0.068), (0.002, 0.068)], 0, seg=32, caps=True)  # base, stem, cup
for sx in (-1, 1):  # handles
    lathe(bm, [(0.0075 + 0.0035 * math.cos(a), 0.0035 * math.sin(a)) for a in np.linspace(0, 6.28, 10, endpoint=False)],
          0, seg=12, closed=True)
    for v in bm.verts[-120:]:
        v.co = Matrix.Rotation(math.pi / 2, 3, "X") @ v.co + Vector((sx * 0.022, 0, 0.055))
for v in bm.verts:
    v.co = v.co * TR_SCALE + TR
SCENES["awards"].append(new_obj("Award_Trophy", bm, [M["gold"]]))

HOLD = ((-0.012, -0.06, 0.185), (0.012, -0.06, 0.19))  # both hands forward, lifting the trophy
for i, (x, facing) in enumerate([(-0.075, 90), (0.075, -90)]):  # presenter (left) and winner (right) face each other
    SCENES["awards"].append(person(f"Award_Person_{i + 1}", (x, -0.215), facing + (-25 if x < 0 else 25), COATS[(i + 4) % 6],
                                   ACCENTS[(i + 1) % 4], ACCENTS[(i + 3) % 4], 0, 0.3, hands=HOLD, stand_z=ST_TOP))
SCENES["awards"].append(person("Award_Person_3", (0.16, -0.15), -15, COATS[2], ACCENTS[0], ACCENTS[2], 0, -0.4,
                               hands=CLAP, stand_z=ST_TOP))  # clapping on stage
AUDIENCE = [(-0.42, -0.3, 0), (-0.36, -0.46, 2), (-0.24, -0.56, 0), (0.25, -0.57, 0), (0.36, -0.47, 1), (0.44, -0.31, 0),
            (-0.5, -0.12, 0), (0.5, -0.12, 2)]
for i, (x, y, pose) in enumerate(AUDIENCE):
    facing = math.degrees(math.atan2(0 - x, -(ST_CY - y)))
    SCENES["awards"].append(person(f"Award_Person_{i + 4}", (x, y), facing, COATS[i % 6], ACCENTS[(i + 2) % 4],
                                   ACCENTS[i % 4], pose, 0.3 * (-1) ** i, hands=None if pose else CLAP))

# Dately: three blindfolded people on chairs on the stage, the crowd around them cheering them on.
SCENES["dately"] = [stage("Dately_Stage")]
bm = bmesh.new()
SEATS = [-0.11, 0.0, 0.11]
for x in SEATS:
    chair(bm, x, -0.2, 0, floor=ST_TOP)
SCENES["dately"].append(new_obj("Dately_Chairs", bm, [M["wood"]]))
ON_KNEES = ((-0.022, -0.06, 0.11), (0.022, -0.06, 0.11))
for i, x in enumerate(SEATS):
    SCENES["dately"].append(person(f"Dately_Person_{i + 1}", (x, -0.2), 0, COATS[(i + 1) % 6], ACCENTS[i % 4],
                                   ACCENTS[(i + 2) % 4], 0, 0, hands=ON_KNEES, sit=True, stand_z=ST_TOP,
                                   hair=HAIR[i], blindfold=True))
FANS = [(-0.42, -0.3, 2), (-0.34, -0.45, 0), (-0.22, -0.55, 1), (0.23, -0.56, 2), (0.35, -0.46, 0), (0.43, -0.3, 1),
        (-0.5, -0.12, 0), (0.5, -0.13, 2)]
for i, (x, y, pose) in enumerate(FANS):
    facing = math.degrees(math.atan2(0 - x, -(ST_CY - y)))
    SCENES["dately"].append(person(f"Dately_Person_{i + 4}", (x, y), facing, COATS[(i + 3) % 6], ACCENTS[(i + 1) % 4],
                                   ACCENTS[(i + 3) % 4], pose, 0.3 * (-1) ** i, hands=None if pose else CLAP))

# Artist Cili: the singer on stage — all black, slicked-back hair, moustache, brown-tinted glasses — singing into a
# handheld mic with his other arm out, a mic stand beside him, fans jumping and cheering around the stage.
SCENES["cili"] = [stage("Cili_Stage")]
bm = bmesh.new()  # mic stand at his right, angled boom with a mic on the end
MS = Vector((0.085, -0.25, ST_TOP))
cyl(bm, MS, MS + Vector((0, 0, 0.004)), 0.022, 0.022, 0, seg=16)
cyl(bm, MS, MS + Vector((0, 0, 0.2)), 0.0028, 0.0028, 0, seg=8)
cyl(bm, MS + Vector((0, 0, 0.2)), MS + Vector((-0.03, -0.02, 0.215)), 0.0025, 0.0025, 0, seg=8)
cyl(bm, MS + Vector((-0.03, -0.02, 0.215)), MS + Vector((-0.04, -0.026, 0.222)), 0.004, 0.0055, 0, seg=8)
ball(bm, MS + Vector((-0.043, -0.028, 0.224)), 0.0065, 1, seg=10)
SCENES["cili"].append(new_obj("Cili_MicStand", bm, [M["black"], M["metal"]]))


def handheld_mic(hand):
    def add(bm):
        h = Vector(hand)
        cyl(bm, h + Vector((0, 0.002, -0.012)), h + Vector((-0.008, -0.012, 0.014)), 0.0045, 0.0055, 10, seg=10)
        ball(bm, h + Vector((-0.011, -0.015, 0.019)), 0.0072, 8, seg=10)
    return add


SING = ((-0.08, -0.02, 0.17), (0.02, -0.04, 0.172))  # left arm out to the crowd, right hand mic to his mouth
SCENES["cili"].append(person("Cili_Person_1", (0.0, -0.22), 0, M["black"], M["black"], M["skin"], 0, 0.5,
                             hands=SING, stand_z=ST_TOP, hair=M["hair_black"], slick=True, moustache=True,
                             glasses=M["lens"], legs=M["black"], scarf=False, tool=handheld_mic(SING[1])))
FANS2 = [(-0.42, -0.3, 2), (-0.36, -0.46, 1), (-0.26, -0.57, 2), (-0.55, -0.27, 0), (0.55, -0.28, 2), (0.27, -0.58, 1),
         (0.37, -0.47, 2), (0.43, -0.3, 0), (-0.5, -0.12, 2), (0.5, -0.13, 1)]  # kept to the sides so the stage shows
for i, (x, y, pose) in enumerate(FANS2):
    facing = math.degrees(math.atan2(0 - x, -(ST_CY - y)))
    SCENES["cili"].append(person(f"Cili_Dance_Person_{i + 1}", (x, y), facing, COATS[(i + 2) % 6], ACCENTS[i % 4],
                                 ACCENTS[(i + 2) % 4], pose, 0.4 * (-1) ** i, hands=None if pose else CLAP))

# DJ Party: a DJ booth on the stage (glowing front, two turntables, a mixer, a laptop), the DJ in headphones
# behind it with one hand on the decks and one in the air, and everyone dancing around the stage.
SCENES["dj"] = [stage("DJ_Stage")]
BOOTH = Vector((0.0, -0.25, ST_TOP))
BT_HX, BT_HY, BT_H = 0.12, 0.035, 0.155  # half width, half depth, height of the booth top
bm = bmesh.new()  # slots: 0 frame, 1 vinyl, 2 metal, 3 neon blue, 4 neon pink
box(bm, BOOTH + Vector((0, 0, BT_H / 2)), (2 * BT_HX, 2 * BT_HY, BT_H), I4, 0)
box(bm, BOOTH + Vector((0, -BT_HY - 0.001, BT_H * 0.62)), (2 * BT_HX - 0.02, 0.003, 0.014), I4, 3)  # light strips
box(bm, BOOTH + Vector((0, -BT_HY - 0.001, BT_H * 0.35)), (2 * BT_HX - 0.05, 0.003, 0.008), I4, 4)
top = BOOTH + Vector((0, 0, BT_H))
for sx in (-1, 1):  # turntables: platter, label, tone arm
    c = top + Vector((sx * 0.07, 0.002, 0))
    box(bm, c + Vector((0, 0, 0.004)), (0.065, 0.06, 0.008), I4, 0)
    cyl(bm, c + Vector((0, 0, 0.008)), c + Vector((0, 0, 0.012)), 0.025, 0.025, 1, seg=24)
    cyl(bm, c + Vector((0, 0, 0.012)), c + Vector((0, 0, 0.013)), 0.008, 0.008, 4 if sx > 0 else 3, seg=12)
    cyl(bm, c + Vector((sx * 0.026, 0.022, 0.014)), c + Vector((sx * 0.006, -0.004, 0.014)), 0.0015, 0.0015, 2, seg=4)
box(bm, top + Vector((0, 0.002, 0.006)), (0.05, 0.055, 0.012), I4, 0)  # mixer
for k in range(6):  # glowing knobs
    ball(bm, top + Vector((-0.015 + (k % 3) * 0.015, -0.012 + (k // 3) * 0.02, 0.014)), 0.003, 3 if k % 2 else 4, seg=6)
lap = top + Vector((-0.17, 0.0, 0))  # laptop on a little side table, screen up
cyl(bm, lap + Vector((0, 0, -BT_H)), lap, 0.004, 0.004, 0, seg=6)
box(bm, lap + Vector((0, 0, 0.003)), (0.06, 0.045, 0.006), I4, 2)
box(bm, lap + Vector((0, 0.024, 0.026)), (0.06, 0.004, 0.045), Matrix.Rotation(-0.25, 4, "X"), 2)
box(bm, lap + Vector((0, 0.021, 0.026)), (0.052, 0.002, 0.037), Matrix.Rotation(-0.25, 4, "X"), 3)  # glowing screen
SCENES["dj"].append(new_obj("DJ_Booth", bm, [M["frame"], M["vinyl"], M["metal"], M["neon_blue"], M["neon_pink"]]))

SPIN = ((-0.03, -0.065, 0.13), (0.06, -0.02, 0.255))  # left hand on the decks, right hand waving high
SCENES["dj"].append(person("DJ_Person_1", (0.0, -0.17), 0, M["black"], M["black"], M["skin"], 0, 0.4, hands=SPIN,
                           stand_z=ST_TOP, hair=HAIR[0], headphones=True, legs=M["black"], scarf=False))
PARTY = [(-0.42, -0.3, 2), (-0.36, -0.46, 1), (-0.26, -0.57, 2), (-0.55, -0.27, 2), (0.55, -0.28, 2), (0.27, -0.58, 1),
         (0.37, -0.47, 2), (0.43, -0.3, 2), (-0.5, -0.12, 1), (0.5, -0.13, 2)]
for i, (x, y, pose) in enumerate(PARTY):
    facing = math.degrees(math.atan2(0 - x, -(ST_CY - y)))
    SCENES["dj"].append(person(f"DJ_Dance_Person_{i + 1}", (x, y), facing, COATS[(i + 4) % 6], ACCENTS[(i + 1) % 4],
                               ACCENTS[(i + 3) % 4], pose, 0.5 * (-1) ** i))

# ---------- snowflake template (instanced and animated in three.js) ----------
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.008)  # round enough to look soft up close (zoomed reveal)
for f in bm.faces:
    f.smooth = True
flake = new_obj("Snowflake", bm, [M["white"]])
flake.location = (0, 0, 0.7)

# ---------- export ----------
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "blender/snow_globe.blend"))
OUT = os.path.join(ROOT, "blender/out")
os.makedirs(OUT, exist_ok=True)
scene_objs = {o for objs in SCENES.values() for o in objs}


def export(path, objs):
    for o in scene.objects:
        o.select_set(o in objs)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_apply=True, use_selection=True)


export(os.path.join(OUT, "snow-globe.glb"), [o for o in scene.objects if o not in scene_objs])
for name, objs in SCENES.items():
    export(os.path.join(OUT, f"scene-{name}.glb"), objs)

# ---------- optional preview render (flakes, floor, lights are preview-only) ----------
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if argv:
    shown = SCENES.get(argv[1], []) if len(argv) > 1 else []  # e.g. -- preview.png icebreaker
    for o in scene_objs:
        o.hide_render = o not in shown
    for o in scene.objects:
        if o.name.startswith("Person_") and shown:
            o.hide_render = True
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
