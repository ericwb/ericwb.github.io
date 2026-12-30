"""Render the Grumpy Worm creatures and props as sprites.

  GW_ASSETS=dir Blender -b -P creatures.py -- OUTDIR name[,name...]
"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

OUT, names = sys.argv[sys.argv.index("--") + 1:][:2]
os.makedirs(OUT, exist_ok=True)
rng = random.Random(5); npr = np.random.default_rng(5)

def studio():
    """A fresh scene in soft forest light."""
    global rng, npr
    rng = random.Random(5); npr = np.random.default_rng(5)
    s = reset(); import common; common._lib.clear(); common._leaves.clear()
    world(f"{A}/h/forest_slope.hdr", 1.25, 2.2); sun((.5, .75, -1), 4.2, (1, .92, .8), 6)
    return s

def ball(r, loc, mat, rot=(0, 0, 0), seg=64, fn=None):
    """Ellipsoid with radii r; fn(unit points) -> radial scale."""
    a, b = np.meshgrid(np.linspace(0, 2 * np.pi, seg + 1), np.linspace(0, np.pi, seg // 2 + 1))
    p = np.stack([np.cos(b), np.sin(b) * np.cos(a), np.sin(b) * np.sin(a)], 2).reshape(-1, 3)
    if fn: p = p * np.asarray(fn(p)).reshape(-1, 1)
    me = mesh("ball", p * np.array(r), grid(seg + 1, seg // 2 + 1)[:, ::-1], None, mat)
    return put(me, loc, rot)

def tube(pts, radii, mat):
    cu = bpy.data.curves.new("tube", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = 1; cu.bevel_resolution = 5; cu.use_fill_caps = True
    sp = cu.splines.new("NURBS"); sp.points.add(len(pts) - 1); sp.order_u = 3; sp.use_endpoint_u = True; sp.resolution_u = 8
    for q, p, r in zip(sp.points, pts, radii): q.co = (*p, 1); q.radius = r
    cu.materials.append(mat); return put(cu, (0, 0, 0))

def hairs(ob, n, length, width, mat, only=None):
    """Fine bristles, which sell the scale of a small animal."""
    me = ob.data; me.update(); vs = []; fs = []
    for k in npr.choice(len(me.vertices), n):
        v = me.vertices[int(k)]; p = ob.matrix_world @ v.co; d = (ob.matrix_world.to_3x3() @ v.normal).normalized()
        if only and not only(p): continue
        d = (d + Vector((-.7, 0, .1)) + Vector(npr.normal(0, .25, 3))).normalized(); l = length * rng.uniform(.5, 1.2)
        side = d.cross(Vector((0, 1, 0))).normalized() * width; b = len(vs)
        vs += [p - side, p + side, p + d * l]; fs.append((b, b + 1, b + 2))
    me = bpy.data.meshes.new("hair"); me.from_pydata(vs, [], fs); me.materials.append(mat); return put(me, (0, 0, 0))

def chitin(name, stops, scale=6, rough=.3, metal=0, film=0):
    m = Mat(name, Roughness=rough, Metallic=metal, Coat_Weight=.6, Coat_Roughness=.12, Subsurface_Weight=.08 if not metal else 0, Subsurface_Scale=.03)
    o = m.coord("Object", scale); m.to(m.ramp(m.noise(1, 6, .6, o), stops), "Base Color")
    m.to(m.bump(m.noise(14, 5, .7, o), .18, .01), "Normal")
    if film: m.set("Thin_Film_Thickness", film).set("Thin_Film_IOR", 1.5)
    return m

def gait(ph):
    """Foot offset along x (1 front .. -1 back) and lift for a phase 0..1."""
    ph %= 1
    if ph < .6: return 1 - 2 * ph / .6, 0
    f = (ph - .6) / .4; return -1 + 2 * f, math.sin(f * math.pi)

def leg(hip, foot, knee_up, r, mat, out):
    h, f = Vector(hip), Vector(foot); k = h.lerp(f, .42) + Vector((0, out, knee_up)); a = h.lerp(f, .86) + Vector((0, 0, knee_up * .14))
    tube([h, h.lerp(k, .5) + Vector((0, 0, .015)), k, k, k.lerp(a, .5), a, a.lerp(f, .6), f], [r, r * 1.35, r * .95, r * .85, r * .7, r * .5, r * .42, r * .3], mat)

def ant(t):
    red = chitin("red", [(.3, (.10, .018, .006)), (.7, (.30, .065, .018))]).m
    blk = chitin("blk", [(.3, (.008, .005, .004)), (.7, (.035, .016, .010))]).m
    hm = Mat("hair", Roughness=.4); hm.set("Base_Color", (.55, .38, .2, 1)); bob = .008 * math.sin(4 * math.pi * t)
    z = .235 + bob
    ga = ball((.215, .15, .15), (-.27, 0, z + .035), blk, (0, .18, 0), 96, lambda p: 1 + .018 * np.sign(np.sin(p[:, 0] * 11)) * np.abs(np.sin(p[:, 0] * 11)) ** .3 - .12 * p[:, 0].clip(0))
    ball((.03, .035, .065), (-.055, 0, z + .01), red); ball((.09, .062, .068), (.035, 0, z + .02), red); ball((.085, .072, .078), (.135, 0, z + .045), red)
    he = ball((.115, .105, .098), (.285, 0, z + .04), red, (0, .55, 0), 64, lambda p: 1 - .16 * p[:, 0].clip(0) + .06 * (-p[:, 0]).clip(0) * np.abs(p[:, 1]))
    ey = Mat("eye", Roughness=.05, Coat_Weight=1); ey.set("Base_Color", (.004, .004, .004, 1)); ball((.028, .02, .034), (.285, -.092, z + .065), ey.m); ball((.028, .02, .034), (.285, .092, z + .065), ey.m)
    bpy.context.view_layer.update(); hairs(ga, 420, .05, .0016, hm.m); hairs(he, 160, .035, .0014, hm.m)
    for s in (-1, 1):
        w = .05 * math.sin(2 * math.pi * t + s)
        tube([(.34, s * .05, z + .07), (.40, s * .10, z + .16), (.44, s * .12, z + .19), (.50, s * .12, z + .13 + w), (.57, s * .11, z + .05 + w)], [.011, .011, .011, .012, .009], red)
        tube([(.36, s * .04, z - .03), (.41, s * .06, z - .055), (.425, s * .015, z - .08)], [.017, .015, .004], blk)
        for i, (hx, fx) in enumerate(((.17, .30), (.10, .06), (.04, -.24))):
            dx, up = gait(t + (.5 if (i % 2 == 0) == (s > 0) else 0)); leg((hx, s * .05, z), (fx + dx * .075, s * (.24 if i == 1 else .2), up * .06), .13, .017, red, s * .06)

def beetle(t, flip=False):
    sh = chitin("shell", [(.3, (.012, .014, .05)), (.7, (.03, .05, .11))], 3, .22, .75, 420)
    o = sh.node("ShaderNodeTexCoord"); sp = sh.node("ShaderNodeSeparateXYZ"); sh.link(o.outputs["Object"], sp.inputs[0])
    st = sh.math("ABSOLUTE", sh.math("SINE", sh.math("MULTIPLY", sp.outputs[1], 62)))
    sh.to(sh.bump(sh.math("POWER", st, .35), .55, .02, sh.bump(sh.noise(60, 4, .6, o.outputs["Object"]), .12, .01)), "Normal")
    bk = chitin("bk", [(.3, (.006, .006, .010)), (.7, (.022, .018, .03))], 6, .28, .2, 300).m
    un = chitin("un", [(.3, (.02, .012, .02)), (.7, (.06, .03, .045))], 6, .35, .3, 350).m
    z = .25
    ob = ball((.40, .27, .27), (-.12, 0, z), sh.m, (0, 0, 0), 160, lambda p: np.where(p[:, 2] < 0, 1 - .45 * np.abs(p[:, 2]), 1) * (1 - .06 * np.exp(-(p[:, 1] / .018) ** 2) * (p[:, 2] > 0)))
    ball((.38, .25, .10), (-.12, 0, z - .11), un, (0, 0, 0), 96, lambda p: 1 + .02 * np.sin(p[:, 0] * 22))
    ball((.17, .245, .20), (.27, 0, z - .01), bk, (0, .12, 0), 96); ball((.12, .13, .10), (.44, 0, z - .06), bk, (0, .2, 0))
    ey = Mat("eye", Roughness=.05, Coat_Weight=1); ey.set("Base_Color", (.01, .006, .004, 1))
    hm = Mat("hair", Roughness=.4); hm.set("Base_Color", (.3, .16, .07, 1))
    for s in (-1, 1):
        ball((.03, .02, .03), (.47, s * .11, z - .04), ey.m); w = .03 * math.sin(2 * math.pi * t + s)
        tube([(.52, s * .07, z - .03), (.60, s * .13, z + .05 + w), (.66, s * .15, z + .03 + w)], [.012, .009, .012], bk); ball((.035, .014, .024), (.68, s * .15, z + .02 + w), un)
        tube([(.52, s * .05, z - .09), (.59, s * .06, z - .12), (.60, s * .01, z - .13)], [.024, .018, .005], bk)
        for i, (hx, fx) in enumerate(((.26, .42), (.04, .04), (-.16, -.42))):
            if flip: dx, up = .9 * math.sin(2 * math.pi * (t + i * .21 + (s > 0) * .37)), .9 + .5 * math.sin(2 * math.pi * (t * 2 + i * .3 + (s > 0) * .2))
            else: dx, up = gait(t + (.5 if (i % 2 == 0) == (s > 0) else 0))
            leg((hx, s * .15, z - .12), (fx + dx * .08, s * .38, (up * .07 if not flip else -.02 - .1 * up)), .12, .028, bk, s * .1)
    if flip:
        bpy.context.view_layer.update(); R = Matrix.Translation((0, 0, .5)) @ Matrix.Rotation(math.pi, 4, "X") @ Matrix.Rotation(.06 * math.sin(2 * math.pi * t), 4, "Y")
        for ob in list(bpy.context.scene.collection.objects):
            if ob.type in ("MESH", "CURVE"): ob.matrix_world = R @ ob.matrix_world

def robin(gape):
    """An American robin stooping straight down, beak tip at the origin."""
    # spine: distance along the bird, radius, centre x
    S = np.array([[0.78, .20, 0], [.95, .42, .01], [1.25, .62, .06], [1.65, .73, .14], [2.1, .72, .24], [2.6, .74, .34], [3.3, 1.02, .46], [4.3, 1.45, .6], [5.6, 1.75, .8], [8, 1.8, 1.0], [11, 1.7, 1.2]])
    R = lambda z: np.interp(z, S[:, 0], S[:, 1]); C = lambda z: np.interp(z, S[:, 0], S[:, 2])
    zz = np.linspace(.74, 10.9, 160); k = np.exp(-((zz[:, None] - zz[None]) / .22) ** 2); k /= k.sum(1, keepdims=True); rr, cc = k @ R(zz), k @ C(zz)
    R = lambda z: np.interp(z, zz, rr); C = lambda z: np.interp(z, zz, cc)
    def surf(z, a): r = R(z); return np.stack([C(z) + r * np.cos(a), .86 * r * np.sin(a), z], -1)
    sk = Mat("skin", Roughness=1); sk.set("Base_Color", (.02, .018, .017, 1))
    a, z = np.meshgrid(np.linspace(0, 2 * np.pi, 60), zz); put(mesh("skin", (surf(z, a) * [1, 1, 1]).reshape(-1, 3), grid(60, len(zz)), None, sk.m), (0, 0, 0))
    n = 260000; z = .76 + 9.8 * npr.random(n) ** 2.1; a = npr.uniform(np.pi * .9, np.pi * 2.1, n)     # only the side we see
    P = surf(z, a); e = .01; Tz = surf(z + e, a) - P; Tz /= np.linalg.norm(Tz, axis=1, keepdims=True); Ta = surf(z, a + e) - P; Ta /= np.linalg.norm(Ta, axis=1, keepdims=True)
    Nn = np.cross(Ta, Tz); Nn *= np.sign((Nn * (P - np.stack([C(z), 0 * z, z], -1))).sum(1))[:, None]
    ln = np.interp(z, [.76, 1.2, 2.2, 3.5, 6], [.07, .13, .22, .36, .55]) * npr.uniform(.75, 1.25, n); wd = ln * np.interp(z, [.8, 2, 4], [.055, .07, .095])
    ang = npr.normal(0, .16, n)[:, None]; D = Tz * np.cos(ang) + Ta * np.sin(ang); W = np.cross(Nn, D)
    eye = np.array([C(1.5) - .04, -.60, 1.5]); dist = np.linalg.norm((P - eye) * [1, .5, 1], axis=1); keep = dist > .185
    front = -np.cos(a)            # 1 = throat and breast side, -1 = back
    head = np.array([.028, .026, .027]); back = np.array([.13, .118, .105]); rust = np.array([.52, .135, .025]); white = np.array([.75, .72, .66])
    f = np.clip((z - 2.3 + .5 * (front - .2)) / .55, 0, 1)[:, None]; bf = np.clip((front + .28 + .1 * npr.normal(0, 1, n)) * 3, 0, 1)[:, None]
    col = head * (1 - f) + (back * (1 - bf) + rust * bf) * f
    th = (front > .72) & (z < 2.3) & (np.sin(a * 34 + z) > .1); col[th] = white * .8
    ea = np.arctan2(P[:, 2] - eye[2], P[:, 0] - eye[0]); ring = (dist < .29) & (np.abs(np.sin(ea)) > .42); col[ring] = white
    ln = np.where(dist < .32, ln * .5, ln); col *= npr.uniform(.8, 1.2, (n, 1))
    # each feather is a tapering, cupped blade of 8 points
    prof = [(0, .35, .0), (.35, 1, .07), (.75, .8, .10), (1, .12, .07)]; V = np.zeros((n, 8, 3)); lift = npr.uniform(.6, 1.6, n)
    for i, (u, w, h) in enumerate(prof):
        c0 = P + D * (ln * u)[:, None] + Nn * (ln * h * lift + .012)[:, None]; w_ = W * (wd * w)[:, None]; V[:, 2 * i] = c0 - w_; V[:, 2 * i + 1] = c0 + w_
    V = V[keep]; col = col[keep]; m_ = len(V); b = np.arange(m_)[:, None, None] * 8
    F = (np.array([[0, 1, 3, 2], [2, 3, 5, 4], [4, 5, 7, 6]])[None] + b).reshape(-1, 4)
    fm = Mat("feather", Roughness=.62, Sheen_Weight=.25); at = fm.node("ShaderNodeAttribute", attribute_name="col"); fm.to(at.outputs["Color"], "Base Color"); translucent(fm.t, fm.p, .15)
    me = bpy.data.meshes.new("feathers"); me.vertices.add(m_ * 8); me.vertices.foreach_set("co", V.astype("f").ravel()); me.loops.add(len(F) * 4); me.loops.foreach_set("vertex_index", F.ravel().astype("i"))
    me.polygons.add(len(F)); me.polygons.foreach_set("loop_start", np.arange(len(F), dtype="i") * 4); me.update(calc_edges=True)
    ca = me.attributes.new("col", "FLOAT_COLOR", "POINT"); shade = np.array([.55, .55, .9, .9, 1.05, 1.05, 1.2, 1.2])
    ca.data.foreach_set("color", np.concatenate([col[:, None] * shade[None, :, None], np.ones((m_, 8, 1))], 2).astype("f").ravel())
    me.materials.append(fm.m); me.polygons.foreach_set("use_smooth", [True] * len(F)); put(me, (0, 0, 0))
    em = Mat("eye", Roughness=.03, Coat_Weight=1); em.set("Base_Color", (.018, .008, .004, 1)); ball((.20, .12, .20), tuple(eye + [0, .055, 0]), em.m)
    bm = Mat("beak", Roughness=.33, Subsurface_Weight=.2, Subsurface_Scale=.05); o = bm.coord("Object"); sx = bm.node("ShaderNodeSeparateXYZ"); bm.link(o, sx.inputs[0])
    g = bm.math("ADD", sx.outputs[2], bm.math("MULTIPLY", bm.noise(9, 5, .6, bm.coord("Object", (3, 3, .6))), .25)); bm.to(bm.ramp(g, [(.1, (.06, .035, .015)), (.32, (.62, .30, .03)), (.95, (.72, .42, .05))]), "Base Color"); bm.to(bm.bump(bm.noise(12, 5, .6, bm.coord("Object", (4, 4, .4))), .15, .02), "Normal")
    for s, g_ in ((1, gape * .22), (-1, -gape * .5)):      # upper and lower mandible
        v = []; N = 28; K = 20
        for i in range(N):
            f = i / (N - 1); z = f * .98; r = .02 + .25 * f ** .72
            for j in range(K):
                q = math.pi * j / (K - 1); x = s * (r * math.sin(q) * (1.05 if s > 0 else .72)) + (.05 * (1 - f) ** 3 * -1 if s > 0 else 0); y = r * .8 * math.cos(q)
                c_, s_ = math.cos(g_ * .6), math.sin(g_ * .6); dz = z - .98; v.append((x * c_ - dz * s_, y, .98 + x * s_ + dz * c_ + (0 if s > 0 else .05 * (1 - f))))
        put(mesh("beak", v, grid(K, N), None, bm.m), (0, 0, 0))
    if gape:
        mo = Mat("mouth", Roughness=.3); mo.set("Base_Color", (.55, .16, .05, 1)); ball((.10, .10, .30), (-.02, 0, .86), mo.m)

def berry(_):
    m = Mat("berry", Roughness=.16, Subsurface_Weight=.5, Subsurface_Scale=.08, Coat_Weight=.8, Coat_Roughness=.05); m.set("Subsurface_Radius", (1, .15, .08))
    o = m.coord("Object"); m.to(m.ramp(m.noise(7, 6, .6, o), [(.3, (.32, .004, .006)), (.7, (.72, .02, .015))]), "Base Color"); m.to(m.bump(m.noise(40, 3, .5, o), .06, .01), "Normal")
    ball((.15, .15, .145), (0, 0, .15), m.m, seg=96)
    c = Mat("calyx", Roughness=.7); c.set("Base_Color", (.10, .07, .025, 1)); g = Mat("stalk", Roughness=.5); g.set("Base_Color", (.18, .24, .05, 1))
    for k in range(5):
        a = k * 1.2566; tube([(0, -.02, .295), (.03 * math.cos(a), -.02 + .03 * math.sin(a), .305), (.06 * math.cos(a), -.02 + .06 * math.sin(a), .325)], [.012, .011, .003], c.m)
    tube([(0, -.02, .29), (.01, 0, .33), (.04, 0, .37)], [.008, .007, .007], g.m)

def acorn(_):
    n = Mat("nut", Roughness=.22, Coat_Weight=.6, Coat_Roughness=.1); o = n.coord("Object", (9, 9, .7)); n.to(n.ramp(n.noise(2, 7, .65, o), [(.25, (.20, .075, .018)), (.55, (.46, .21, .05)), (.8, (.66, .38, .12))]), "Base Color")
    put(lathe("nut", [(0, -.03), (.012, -.02), (.02, .0)] + [(.17 * math.sin(math.pi * .5 * min(1, k / 9)) ** .7, .012 + .034 * k) for k in range(1, 13)], 96, n.m), (0, 0, .02), (0, .22, 0))
    c = Mat("cup", Roughness=.8); c.to(c.ramp(c.noise(8, 5, .6, c.coord("Object")), [(.3, (.12, .07, .03)), (.7, (.36, .24, .12))]), "Base Color")
    def w(a, i, r, z): q = 1 + .09 * abs(math.sin(a * 11 + (i % 2) * math.pi / 2)) * (r > .03); return r * q, z + (.008 if i % 2 else 0)
    put(lathe("cup", [(.165, .33), (.205, .335)] + [(.21 * math.cos(k / 14 * 1.5), .35 + .135 * math.sin(k / 14 * 1.5)) for k in range(15)] + [(.018, .50), (.014, .57), (0, .575)], 240, c.m, w), (0, 0, .02), (0, .22, 0))

def bouncer(_):
    for m in mushroom("red", .95 / CT, .62, rng, .02): put(m, (0, 0, 0), (0, 0, .4))

def clod(seed, r=1):
    m = bpy.data.materials.get("clod")
    if not m:
        k = Mat("clod", Roughness=.8); o = k.coord("Object"); k.to(k.ramp(k.noise(3, 8, .7, o), [(.3, (.030, .016, .009)), (.7, (.115, .066, .037))]), "Base Color"); k.to(k.bump(k.noise(6, 9, .8, o), 1, .12), "Normal"); m = k.m
    return ball((1, .95, .9), (0, 0, -50), m, seg=48, fn=lambda p: 1 + .3 * fbm(p[:, 0] * 1.3 + seed * 9, p[:, 1] * 1.3 + p[:, 2] * 1.7, seed, 5) + .12 * fbm(p[:, 0] * 5 + p[:, 2] * 4, p[:, 1] * 5, seed + 3, 3)).data

def mound(_):
    cs = [clod(k) for k in range(5)]
    for k in range(260):
        x = rng.triangular(-.62, .62, 0); h = .24 * (1 - (x / .64) ** 2); put(rng.choice(cs), (x, rng.uniform(-.25, .25), h * rng.random() ** .5 - .02), (rng.uniform(0, 6),) * 3, rng.uniform(.03, .085))

def cast(_):
    m = Mat("cast", Roughness=.42, Coat_Weight=.35, Coat_Roughness=.2); o = m.coord("Object"); m.to(m.ramp(m.noise(6, 8, .7, o), [(.3, (.035, .018, .010)), (.7, (.12, .068, .038))]), "Base Color"); m.to(m.bump(m.noise(16, 8, .75, o), .8, .04), "Normal")
    p = []; q = []
    for k in range(150):
        f = k / 149; a = f * 26; r = .25 * (1 - f) ** .75 + .02 * math.sin(a * 2.3); p.append((r * math.cos(a), r * math.sin(a) * .9, .045 + .30 * f + .012 * math.sin(a * 3.1))); q.append((.048 * (1 + .15 * math.sin(k * 1.7)) * (1 - .4 * f)))
    q[-1] = .008; tube(p, q, m.m)

def leaf(i):
    v = [leaves(s, rng, 1) for s in ("027", "028", "030", "011")]; me = [v[0][0], v[0][3], v[1][1], v[1][4], v[2][2], v[3][1]][i]; put(me, (0, 0, .5), (math.pi / 2 - TILT, 0, .3), .85)

def mole(t):
    """A mole swimming through the soil toward +x: velvet fur, a bare snout and spades for hands."""
    S = np.array([[-.98, .06, -.02], [-.9, .24, 0], [-.7, .40, .01], [-.35, .475, .02], [.05, .47, .01], [.35, .40, -.01], [.58, .30, -.05], [.76, .185, -.09], [.88, .10, -.12]])
    xx = np.linspace(-.98, .88, 120); k = np.exp(-((xx[:, None] - xx[None]) / .07) ** 2); k /= k.sum(1, keepdims=True)
    rr, cc = k @ np.interp(xx, S[:, 0], S[:, 1]), k @ np.interp(xx, S[:, 0], S[:, 2]); sq = .02 * math.sin(2 * math.pi * t)
    def surf(x, a): r = np.interp(x, xx, rr); return np.stack([x * (1 + sq), .92 * r * np.sin(a), np.interp(x, xx, cc) + r * np.cos(a) * (1 - sq)], -1)
    sk = Mat("under", Roughness=1); sk.set("Base_Color", (.012, .010, .010, 1))
    a, x = np.meshgrid(np.linspace(0, 2 * np.pi, 60), xx * .96); put(mesh("under", surf(x, a).reshape(-1, 3), grid(60, 120), None, sk.m), (0, 0, 0))
    n = 210000; x = npr.uniform(-.975, .875, n); a = npr.uniform(np.pi * .9, np.pi * 2.1, n); P = surf(x, a); e = .004     # the side we see
    Tx = surf(x - e, a) - P; Tx /= np.linalg.norm(Tx, axis=1, keepdims=True); Ta = surf(x, a + e) - P; Ta /= np.linalg.norm(Ta, axis=1, keepdims=True)
    N = np.cross(Tx, Ta); N *= np.sign((N * (P - np.stack([x, 0 * x, np.interp(x, xx, cc)], -1))).sum(1))[:, None]
    ln = np.interp(x, [-.95, -.3, .5, .75, .875], [.10, .105, .08, .04, .02]) * npr.uniform(.7, 1.25, n)
    clump = np.sin(P[:, 0] * 23 + 5 * np.sin(P[:, 2] * 9)) * .16 + npr.normal(0, .13, n); D = Tx * .8 + N * .55 + Ta * clump[:, None]; D /= np.linalg.norm(D, axis=1, keepdims=True)
    W = np.cross(N, D) * .0042; V = np.stack([P - W, P + W, P + D * (ln * .6)[:, None] + W * .8, P + D * (ln * .6)[:, None] - W * .8, P + D * ln[:, None] - N * (ln * .22)[:, None]], 1)
    b = np.arange(n)[:, None] * 5; L = np.concatenate([b + [0, 1, 2, 3], b + [3, 2, 4]], 1).ravel()
    me = bpy.data.meshes.new("fur"); me.vertices.add(n * 5); me.vertices.foreach_set("co", V.astype("f").ravel()); me.loops.add(n * 7); me.loops.foreach_set("vertex_index", L.astype("i"))
    me.polygons.add(n * 2); st = np.stack([np.arange(n) * 7, np.arange(n) * 7 + 4], 1).ravel(); me.polygons.foreach_set("loop_start", st.astype("i")); me.update(calc_edges=True)
    tone = npr.uniform(.6, 1.35, (n, 1, 1)); col = np.array([.062, .050, .046]) * tone * np.array([.35, .35, .9, .9, 1.7])[None, :, None]
    dust = (npr.random(n) < .05)[:, None, None]; col = np.where(dust, np.array([.17, .10, .06]), col); col = np.broadcast_to(col, (n, 5, 3))
    ca = me.attributes.new("col", "FLOAT_COLOR", "POINT"); ca.data.foreach_set("color", np.concatenate([col, np.ones((n, 5, 1))], 2).astype("f").ravel())
    fm = Mat("fur", Roughness=.42, Sheen_Weight=.5, Sheen_Roughness=.35); at = fm.node("ShaderNodeAttribute", attribute_name="col"); fm.to(at.outputs["Color"], "Base Color"); me.materials.append(fm.m); put(me, (0, 0, 0))
    pk = Mat("pink", Roughness=.42, Subsurface_Weight=.5, Subsurface_Scale=.06, Coat_Weight=.25, Coat_Roughness=.3); pk.set("Subsurface_Radius", (1, .3, .2))
    o = pk.coord("Object"); pk.to(pk.ramp(pk.noise(7, 7, .65, o), [(.3, (.33, .12, .095)), (.7, (.66, .33, .27))]), "Base Color"); pk.to(pk.bump(pk.noise(26, 6, .7, o), .5, .02), "Normal")
    cl = Mat("claw", Roughness=.3, Subsurface_Weight=.2, Subsurface_Scale=.03); cl.set("Base_Color", (.62, .50, .36, 1))
    nod = .02 * math.sin(4 * math.pi * t)
    tube([(.66, 0, -.09), (.86, 0, -.117 + nod * .4), (.97, 0, -.115 + nod), (1.04, 0, -.10 + nod)], [.10, .088, .060, .048], pk.m); ball((.038, .056, .050), (1.05, 0, -.098 + nod), pk.m)
    dk = Mat("dark", Roughness=.5); dk.set("Base_Color", (.02, .006, .006, 1))
    for q in (-1, 1): ball((.010, .011, .013), (1.083, q * .022, -.094 + nod), dk.m)
    tube([(.70, 0, -.235), (.82, 0, -.225), (.92, 0, -.195)], [.07, .045, .018], pk.m); tube([(.76, -.055, -.19), (.86, -.045, -.178), (.94, -.02, -.165)], [.016, .014, .008], dk.m)
    for k in range(4): tube([(.82 + k * .03, -.05 + k * .008, -.165), (.822 + k * .03, -.053 + k * .008, -.205)], [.009, .002], cl.m)
    wh = Mat("whisker", Roughness=.3); wh.set("Base_Color", (.5, .42, .34, 1))
    for k in range(26):
        b_ = Vector((rng.uniform(.80, .96), -.07, rng.uniform(-.17, -.07))); d = Vector((rng.uniform(-.1, .22), -rng.uniform(.06, .16), rng.uniform(-.13, .13))); tube([b_, b_ + d * .6, b_ + d + Vector((0, 0, -.02))], [.0022, .0018, .0006], wh.m)
    for s, y in ((0, -.40), (.5, .34)):       # the great digging hands, one after the other
        ph = 2 * math.pi * (t + s); sw = math.sin(ph); px_, pz = .50 + .13 * math.cos(ph), -.20 + .11 * sw; an = -.55 + .5 * math.cos(ph)
        R = Matrix.Translation((px_, y, pz)) @ Matrix.Rotation(an, 4, "Y")
        new_ = [ball((.165, .06, .14), (.04, .01, 0), pk.m, seg=48), ball((.12, .07, .11), (-.09, .05, .015), pk.m, seg=32)]
        for k in range(5):
            f = (k - 2) / 2; z = -f * .105; new_ += [tube([(.10, -.012, z), (.20 - .035 * f * f, -.022, z * 1.18), (.235 - .04 * f * f, -.02, z * 1.25)], [.036, .031, .022], pk.m), tube([(.215 - .04 * f * f, -.024, z * 1.22), (.31 - .05 * f * f, -.032, z * 1.36), (.40 - .07 * f * f, -.012, z * 1.42)], [.024, .019, .004], cl.m)]
        for ob in new_: ob.matrix_world = R @ ob.matrix_world
    ph = 2 * math.pi * t; kx = -.80 + .06 * math.sin(ph); ball((.13, .045, .05), (kx, -.33, -.40), pk.m, (0, -.25, 0), 32)
    for k in range(4): tube([(kx - .09, -.35, -.375 - .02 * k), (kx - .17, -.36, -.385 - .026 * k), (kx - .22, -.355, -.40 - .032 * k)], [.018, .013, .003], pk.m if k == 9 else cl.m)
    tube([(-.94, 0, .0), (-1.04, 0, .05 + .02 * math.sin(ph)), (-1.12, 0, .07 + .04 * math.sin(ph)), (-1.13, 0, .072 + .04 * math.sin(ph))], [.045, .032, .014, .002], pk.m)

def stone(i):
    """A scanned forest rock, squeezed to fill a two-unit circle so it matches its collision."""
    n = ("rock_moss_set_01_rock02", "rock_moss_set_01_rock04", "rock_moss_set_02_rock09", "rock_moss_set_02_rock11")[i]; me = model(n.rsplit("_", 1)[0])[n]
    v = np.empty(len(me.vertices) * 3, "f"); me.vertices.foreach_get("co", v); v = v.reshape(-1, 3) @ np.array(Euler((.5 * i, .9 + i, .4 * i)).to_matrix()).T; v -= (v.min(0) + v.max(0)) / 2; v /= np.abs(v).max(0)
    l = np.linalg.norm(v, axis=1, keepdims=True); q = v / np.maximum(l, 1e-6); v = q * (.62 + .38 * np.clip(l, 0, 1.15)); v = v / np.linalg.norm(v[:, [0, 2]], axis=1).max()
    me.vertices.foreach_set("co", (v * .5).astype("f").ravel()); me.update(); put(me, (0, 0, 0))

JOBS = {  # name: (builder, frames, width, height, anchor x, anchor y (px from left / bottom), samples)
 "ant": (lambda i: ant(i / 8), 8, 120, 64, 52, 8, 64), "beetle": (lambda i: beetle(i / 8), 8, 144, 80, 66, 12, 64), "flipped": (lambda i: beetle(i / 6, True), 6, 144, 84, 66, 10, 64),
 "robin": (robin, 2, 460, 760, 190, 14, 80), "berry": (berry, 1, 40, 44, 20, 4, 64), "acorn": (acorn, 1, 60, 72, 24, 6, 64), "bouncer": (bouncer, 1, 150, 124, 75, 14, 96),
 "mound": (mound, 1, 150, 52, 75, 14, 64), "cast": (cast, 1, 76, 56, 38, 12, 64), "leaf": (leaf, 6, 100, 100, 50, 1, 48), "mole": (lambda i: mole(i / 6), 6, 250, 130, 125, 65, 64), "stone": (stone, 4, 108, 108, 54, 54, 64), "clod": (lambda i: put(clod(i), (0, 0, 0), (0, 0, 0), .11), 4, 28, 28, 14, 14, 32)}
for name in names.split(","):
    fn, frames, w, h, ax, ay, sp = JOBS[name]
    for i in range(frames):
        studio(); fn(i); camera(w / 2 - ax, h / 2 - ay, w, h, 2); render(f"{OUT}/{name}-{i}.png", sp)
    print("SPRITE", name, flush=True)
