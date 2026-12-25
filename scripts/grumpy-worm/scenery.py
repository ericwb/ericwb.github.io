"""Build one Grumpy Worm level in Blender, export its exact collision and render its tiles.

  GW_ASSETS=dir Blender -b -P scenery.py -- LEVEL OUTDIR [--tiles 0,1] [--pass main|front|both]
                                            [--scale 2] [--samples 64] [--terrain-only]
"""
import sys, os, json, argparse, random, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from mathutils.bvhtree import BVHTree

ap = argparse.ArgumentParser(); ap.add_argument("level", type=int); ap.add_argument("out")
ap.add_argument("--tiles"); ap.add_argument("--pass", dest="pas", default="both")
ap.add_argument("--scale", type=float, default=2); ap.add_argument("--samples", type=int, default=64)
ap.add_argument("--terrain-only", action="store_true")
o = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../dist/grumpy-worm")
L = json.load(open(f"{ROOT}/levels.json"))[o.level]
rng = random.Random(100 + o.level); nr = np.random.default_rng(100 + o.level)
TILE_W, TILE_H = 1024, 1000
T = {
 "pine": dict(hdr="forest_slope", rot=2.2, amb=1.15, sun=((.55, .5, -.95), 7.5, (1, .86, .66)), ground="forrest_ground_01", tint=(.44, .45, .27), sets=["011", "012"], leaves=1100, moss=26000, grass=260, ferns=48, flowers=60, wet=False, soil=(.62, .5, .4)),
 "autumn": dict(hdr="autumn_forest_04", rot=.6, amb=1.0, sun=((-.8, .5, -.62), 7, (1, .7, .4)), ground="leaves_forest_ground", tint=(.34, .25, .18), sets=["027", "028", "030", "011", "021"], leaves=6200, moss=4200, grass=60, ferns=8, flowers=0, wet=False, soil=(.4, .32, .26)),
 "rain": dict(hdr="misty_pines", rot=0, amb=1.15, sun=((.2, .5, -1), .6, (.8, .9, 1)), ground="brown_mud_leaves_01", tint=(.42, .42, .36), sets=["011", "012", "030"], leaves=1500, moss=20000, grass=230, ferns=46, flowers=25, wet=True, soil=(.36, .3, .26)),
}[L["theme"]]
scene = reset()
cols = {k: bpy.data.collections.new(k) for k in ("main", "front")}
for c in cols.values(): scene.collection.children.link(c)
MAIN, FRONT = cols["main"], cols["front"]
X0, X1 = -7.5, L["length"] / 100 + 7.5

# ---------- ground shape, in Blender units ----------
gp = np.array(L["ground"], float) / 100
def base(x):
    x = np.asarray(x, float); i = np.clip(np.searchsorted(gp[:, 0], x) - 1, 0, len(gp) - 2)
    a, b = gp[i], gp[i + 1]; f = np.clip((x - a[..., 0]) / (b[..., 0] - a[..., 0]), 0, 1)
    return (a[..., 1] + (b[..., 1] - a[..., 1]) * f * f * (3 - 2 * f)) / CT
def sm(x, a, b): f = np.clip((x - a) / (b - a), 0, 1); return f * f * (3 - 2 * f)
def pit(x, y):
    r = np.zeros(np.broadcast(x, y).shape)
    for a, b in L["pits"]:
        w = .1 * vnoise(np.asarray(y) * 1.7, a, 5); m, hw = (a + b) / 200 + w, (b - a) / 200 + .06
        u = np.clip(np.abs((x - m) / hw), 0, 1); r = np.maximum(r, (1 - u ** 2.6) ** 1.25)
    return r * (1 - sm(y + .25 * vnoise(x * 1.5, 3, 8), 1.5, 2.3))
def height(x, y):
    x, y = np.asarray(x, float), np.asarray(y, float)
    far = sm(y, .5, 3.5)
    z = base(x) + fbm(x * .9, y * .9, 1) * .05 + far * (.35 + .3 * fbm(x * .35, y * .35, 7)) - .9 * sm(y, 4.6, 6.5)
    return z - 1.25 * pit(x, y) * (1 + .12 * fbm(x * 2.5, y * 2.5, 41))
water = [(a / 100, b / 100, float(min(base(a / 100), base(b / 100))) - .3) for a, b in L["pits"]]
def clear(x, y, m=.25): return all(not (a - m < x < b + m) or y > 2.5 for a, b, _ in water)
goal = L["goal"] / 100

# ---------- ground meshes ----------
xs = np.arange(X0, X1, .04)
ys = np.concatenate([np.linspace(-.55, 1, 40), np.linspace(1.04, 6.5, 55)])
X, Y = np.meshgrid(xs, ys); Z = height(X, Y)
Z -= .16 * np.clip((-.42 - Y) / .13, 0, 1) ** 2 + np.clip(-.3 - Y, 0, 1) * .3 * fbm(X * 2.2, 4, 31)
g = Mat("ground", Roughness=.8)
t = f"{A}/t/{T['ground']}_"
c = g.tex(t + "diff.jpg"); c = g.mix(1.0, c, T["tint"], "MULTIPLY")
pos = g.coord("Object"); big = g.noise(.55, 4, .6, pos)
c = g.mix(g.math("MULTIPLY", big, .55), c, (.02, .014, .008), "MIX") if T["wet"] else c
g.to(c, "Base Color")
nm = g.node("ShaderNodeNormalMap"); nm.inputs[0].default_value = 1.3; g.link(g.tex(t + "nor.jpg", data=True), nm.inputs[1])
g.to(nm.outputs[0], "Normal")
rg = g.tex(t + "rough.jpg", data=True)
if T["wet"]:
    g.to(g.ramp(big, [(.36, (.16,) * 3), (.55, (.7,) * 3)]), "Roughness"); g.set("Coat_Weight", .12).set("Coat_Roughness", .15)
else: g.to(rg, "Roughness")
sc = 1 / 4.5
put(mesh("ground", np.stack([X, Y, Z], 2).reshape(-1, 3), grid(len(xs), len(ys)), np.stack([X * sc, Y * sc + X * .02], 2).reshape(-1, 2), g.m), (0, 0, 0), coll=MAIN)

# soil cut away at the front edge
d = np.concatenate([np.linspace(0, .3, 10), np.linspace(.34, 6, 80)])
XS, D = np.meshgrid(xs, d); top = height(xs, -.55) - .16 - .075 * fbm(xs * 2.2, 4, 31)
ZS = top[None, :] - D + .03 * fbm(XS * 3, D * 3, 3)
ZS[0] = top
YS = -.55 - .14 * np.minimum(D * 5, 1) * (1 + .9 * fbm(XS * 1.6, D * 2.2, 11, 5)) + .1 * np.minimum(D, 1.5)
s = Mat("soil", Roughness=.35 if T["wet"] else .92)
st = f"{A}/t/excavated_soil_wall_"; mud = f"{A}/t/mud_forest_"
c1 = s.mix(1.0, s.tex(st + "diff.jpg"), T["soil"], "MULTIPLY"); c2 = s.mix(1.0, s.tex(mud + "diff.jpg"), (.9, .75, .62), "MULTIPLY")
at = s.node("ShaderNodeAttribute", attribute_name="depth")
c = s.mix(s.ramp(at.outputs["Fac"], [(.0, (0,) * 3), (.14, (.85,) * 3)]), c2, c1)
c = s.mix(1.0, c, s.ramp(at.outputs["Fac"], [(0, (.75,) * 3), (.25, (.6,) * 3), (.75, (.12,) * 3)]), "MULTIPLY"); s.to(c, "Base Color")
nm = s.node("ShaderNodeNormalMap"); nm.inputs[0].default_value = 1.2; s.link(s.tex(st + "nor.jpg", data=True), nm.inputs[1])
s.to(s.bump(s.noise(9, 10, .75, s.coord("Object")), .8, .12, nm.outputs[0]), "Normal")
sm_ = mesh("soil", np.stack([XS, YS, ZS], 2).reshape(-1, 3), grid(len(xs), len(d))[:, ::-1], np.stack([XS / 4, -D / 4], 2).reshape(-1, 2), s.m)
sm_.attributes.new("depth", "FLOAT", "POINT").data.foreach_set("value", np.clip(D / 4, 0, 1).ravel().astype("f"))
put(sm_, (0, 0, 0), coll=MAIN)

# puddles
wm = Mat("water", Roughness=.03, IOR=1.33); wm.to(wm.ramp(wm.noise(1.6, 6, .6, wm.coord("Object", (1, 1, 2.5))), [(.3, (.012, .009, .005)), (.7, (.045, .034, .019))]), "Base Color")
wm.set("Alpha", .9)
wm.to(wm.bump(wm.noise(3.5, 3, .5, wm.coord("Object")), .12, .05), "Normal")
for a, b, lv in water:
    v = [(a - .3, -.5, lv), (b + .3, -.5, lv), (b + .3, 2.6, lv), (a - .3, 2.6, lv), (a - .3, -.5, lv - 1.25), (b + .3, -.5, lv - 1.25)]
    put(mesh("water", v, [(0, 1, 2, 3), (4, 5, 1, 0)], mat=wm.m, smooth=False), (0, 0, 0), coll=MAIN)

# ---------- solids and platforms, with exact profiles ----------
def bvh(ob):
    m = ob.matrix_world; me = ob.data
    v = np.empty(len(me.vertices) * 3, "f"); me.vertices.foreach_get("co", v)
    v = v.reshape(-1, 3) @ np.array(m.to_3x3()).T + np.array(m.translation)
    return BVHTree.FromPolygons([tuple(p) for p in v], [tuple(p.vertices) for p in me.polygons]), v
def profile(ob, step):
    t, v = bvh(ob); r = []
    for x in np.arange(math.ceil(v[:, 0].min() * 100 / step) * step, v[:, 0].max() * 100, step):
        z = [h[0].z for y in (-.08, 0, .08) if (h := t.ray_cast(Vector((x / 100, y, 30)), Vector((0, 0, -1))))[0]]
        if z: r.append((float(x), max(z) * CT * 100))
    return r
def place(me, x, y, h, rz, coll=MAIN, top=None, sx=1.0, sink=.12, sy=1.0):
    v = np.empty(len(me.vertices) * 3, "f"); me.vertices.foreach_get("co", v); v = v.reshape(-1, 3)
    lo, hi = v.min(0), v.max(0); s_ = h / 100 / (hi[2] - lo[2]) * (1 + sink)
    z = float(height(x / 100, y)) - lo[2] * s_ - h / 100 * sink if top is None else top - hi[2] * s_
    R = Matrix.Rotation(math.radians(rz), 4, "Z"); mid = R @ Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, 0)) * s_
    M = Matrix.Translation((x / 100 - mid.x * sx, y - mid.y * sy, z)) @ Matrix.Diagonal((1, sy, 1, 1)) @ R @ Matrix.Diagonal((s_ * sx, s_, s_, 1))
    return put(me, None, coll=coll, matrix=M)
STEP = 4
N = L["length"] // STEP + 1
hx = np.arange(N) * STEP
H = height(hx / 100, 0.0) * CT * 100; ground_only = H.copy(); hard = np.zeros(N, int)
def rock(n): return model(n.rsplit("_", 1)[0])[n]
for n, x, h, rz in L["rocks"]:
    ob = place(rock(n), x, .22, h, rz, sink=.25, sy=.62)
    for px, pz in profile(ob, STEP):
        i = int(px // STEP)
        if 0 <= i < N and pz > H[i] + 2: H[i] = pz; hard[i] = 1
plats = []
for x, h, r in L["shrooms"]:
    z = float(height(x / 100, 0)); obs = [put(m, (x / 100, 0, z), (0, 0, rng.uniform(0, 6)), coll=MAIN) for m in mushroom("brown", h / 100 / CT, r / 100, rng)]
    bpy.context.view_layer.update()
    plats.append({"kind": "shroom", "pts": profile(obs[0], 6)})
    for k in range(rng.randint(1, 3)):   # little siblings at the foot
        r2 = rng.uniform(.12, .28); x2 = x / 100 + rng.choice((-1, 1)) * rng.uniform(.3, .75); y2 = rng.uniform(.3, .9)
        if clear(x2, y2):
            for m in mushroom("brown", rng.uniform(.35, .85), r2, rng): put(m, (x2, y2, float(height(x2, y2))), (rng.uniform(-.15, .15), rng.uniform(-.2, .2), 0), coll=MAIN)
for x0, x1, up in L["logs"]:
    me = model("dead_tree_trunk")["dead_tree_trunk"]; top = float(max(base(x0 / 100), base(x1 / 100))) + up / 100 / CT
    ob = place(me, (x0 + x1) / 2, .1, 46, 0, top=top, sx=(x1 - x0) / 305.1 / (46 / 29) )
    bpy.context.view_layer.update(); plats.append({"kind": "log", "pts": profile(ob, 6)})
    for x in (x0 + 25, x1 - 25):
        z = float(height(x / 100, .5)); r = rock("rock_moss_set_01_rock04")
        place(r, x, .55, (top - .34 - z) * 100, rng.uniform(0, 360), sink=.06)
bounce = [[x, round(float(height(x / 100, 0)) * CT * 100, 1), h, r] for x, h, r in L["bouncers"]]
os.makedirs(o.out, exist_ok=True)
json.dump({"step": STEP, "tile": [TILE_W, TILE_H], "tiles": math.ceil(L["length"] / TILE_W),
  "h": [round(float(v), 1) for v in H], "hard": "".join(map(str, hard)),
  "plats": [{"kind": p["kind"], "pts": [[round(a), round(b, 1)] for a, b in p["pts"]]} for p in plats],
  "bouncers": bounce, "water": [[round(a * 100), round(b * 100), round(lv * CT * 100, 1)] for a, b, lv in water]},
  open(f"{ROOT}/terrain-{o.level}.json", "w"), separators=(",", ":"))
print("TERRAIN written", N, "columns", len(plats), "platforms")
if o.terrain_only: sys.exit()

# ---------- the burrow at the end ----------
gz = float(height(goal, .1)); dm = Mat("mound", Roughness=.9 if not T["wet"] else .4)
dm.to(dm.mix(1.0, dm.tex(st + "diff.jpg", dm.coord("Object", .5), box=True), tuple(v * .8 for v in T["soil"]), "MULTIPLY"), "Base Color")
dm.to(dm.bump(dm.noise(7, 10, .8, dm.coord("Object")), 1, .15), "Normal")
clods = []
for k in range(5):       # crumbs of worked soil
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=1); q = bpy.context.object; me = q.data; bpy.data.objects.remove(q)
    v = np.empty(len(me.vertices) * 3, "f"); me.vertices.foreach_get("co", v); v = v.reshape(-1, 3)
    f = 1 + .3 * fbm(v[:, 0] * 1.3 + k * 9, v[:, 1] * 1.3 + v[:, 2] * 1.7, k, 5) + .1 * fbm(v[:, 0] * 5 + v[:, 2] * 4, v[:, 1] * 5, k + 3, 3)
    me.vertices.foreach_set("co", (v * f[:, None]).astype("f").ravel()); me.materials.append(dm.m)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons)); clods.append(me)
for k in range(900):
    f = rng.random() ** .8; r_ = .43 + f * .85; a_ = rng.uniform(0, 6.283); z = .58 * math.sin(math.pi * min(1, .3 + f * .7)) * rng.random() ** .4
    if r_ * math.sin(a_) < -.62: continue
    put(rng.choice(clods), (goal + r_ * math.cos(a_), .1 + r_ * math.sin(a_), gz + z), tuple(rng.uniform(0, 6) for _ in range(3)), rng.uniform(.04, .13) * (1.25 - .7 * f), MAIN)
blk = Mat("black", Roughness=1); blk.set("Base_Color", (.004, .003, .002, 1))
put(lathe("hole", [(0, .06), (.46, .06)], 40, blk.m), (goal, .1, gz), coll=MAIN)

# ---------- scatter ----------
def slope(x, y):
    e = .12; zx = float(height(x + e, y) - height(x - e, y)) / (2 * e); zy = float(height(x, y + e) - height(x, y - e)) / (2 * e)
    return Vector((-zx, -zy, 1)).normalized()
def lay(me, x, y, s_, coll, up=0.0, tilt=.0, z=None):
    q = slope(x, y).to_track_quat("Z", "Y") @ Euler((rng.gauss(0, tilt), rng.gauss(0, tilt), rng.uniform(0, 6.283))).to_quaternion()
    return put(me, None, coll=coll, matrix=Matrix.Translation((x, y, (float(height(x, y)) if z is None else z) + up)) @ q.to_matrix().to_4x4() @ Matrix.Scale(s_, 4))
def stand(me, x, y, s_, coll): return put(me, (x, y, float(height(x, y)) - .03), (rng.gauss(0, .1), rng.gauss(0, .1), rng.uniform(0, 6.283)), s_, coll)
rx = lambda: rng.uniform(X0 + .2, X1 - .2)
bare = lambda x, m=1.2: abs(x - goal) > m
# moss carpets in drifts
ms = [m for m in model("moss_01").values()]; n = 0
while n < T["moss"]:
    x, y = rx(), rng.uniform(-.5, 4.5) if rng.random() < .6 else rng.uniform(-.5, 1.2)
    if float(fbm(x * .55, y * .7, 21)) + (.25 if .35 < y else -.05) < .12 or not clear(x, y, .05) or not bare(x): n += .15; continue
    n += 1; lay(rng.choice(ms), x, y, rng.uniform(5, 10) * (.7 if y < .3 else 1), FRONT if y < -.2 else MAIN, tilt=.25)
# fallen leaves
lv = [m for k in T["sets"] for m in leaves(k, rng, 3, T["wet"])]
for _ in range(T["leaves"]):
    y = rng.triangular(-.5, 4.8, .8); x = rx()
    if not clear(x, y, .1) or not bare(x, .8): continue
    lay(rng.choice(lv), x, y, rng.uniform(.38, .85) * (1 if abs(y) > .3 else .72), FRONT if y < -.3 else MAIN, up=rng.uniform(0, .07), tilt=.22)
for a, b, z in water:   # a few float on the puddles
    for _ in range(4): put(rng.choice(lv), (rng.uniform(a + .4, b - .4), rng.uniform(.4, 1.6), z), (0, 0, rng.uniform(0, 6)), rng.uniform(.35, .6), MAIN)
for n_, x, h, rz in L["rocks"]:   # leaves drift against the rocks
    for _ in range(9): lay(rng.choice(lv), x / 100 + rng.uniform(-1, 1) * h / 80, rng.uniform(-.5, -.38), rng.uniform(.3, .5), MAIN, up=rng.uniform(.02, .12), tilt=.4)
# pebbles, twigs, bark
pb = list(model("rock_moss_set_02").values()) + list(model("rock_moss_set_01").values())
pb = [m for m in pb if not m.name.startswith(("rock_moss_set_02_rock07", "rock_moss_set_02_rock13"))]   # scans with open undersides
for _ in range(420):   # none on the front ledge, where they would leave a dark print
    x, y = rx(), rng.uniform(-.2, 4)
    if clear(x, y, .1): lay(rng.choice(pb), x, y, rng.uniform(.03, .11) if y < .6 else rng.uniform(.05, .3), MAIN, up=-.015, tilt=.1)
tw = list(model("dry_branches_medium_01").values()) + list(model("bark_debris_01").values())
for _ in range(110):
    x, y = rx(), rng.uniform(.4, 3.8)
    if clear(x, y, .6): lay(rng.choice(tw), x, y, rng.uniform(.8, 2.4), MAIN, up=.02, tilt=.08)
for _ in range(9): lay(rng.choice(pb), rx(), rng.uniform(2.6, 4.2), rng.uniform(.6, 1.1), MAIN, up=-.1)
# grass, ferns, flowers
gr = [m for k, m in list(model("grass_medium_01").items()) + list(model("grass_medium_02").items()) if "tiny" not in k]
small = [m for k, m in model("grass_medium_01").items() if "tiny" in k or "small" in k]
for _ in range(T["grass"]):
    x, y = rx(), rng.uniform(.75, 4.6)
    if clear(x, y, .1) and bare(x, .6): stand(rng.choice(gr), x, y, rng.uniform(4, 8), MAIN)
for _ in range(T["grass"] * 2):
    x = rx(); y = rng.uniform(-.5, -.3) if rng.random() < .35 else rng.uniform(.3, 1)
    if clear(x, y, .1) and bare(x): stand(rng.choice(small), x, y, rng.uniform(2.2, 4) if y > 0 else rng.uniform(1.5, 3), FRONT if y < 0 else MAIN)
fe = list(model("fern_02").values())
for _ in range(T["ferns"]):
    x, y = rx(), rng.uniform(2.6, 4.8)
    if clear(x, y, .5): stand(rng.choice(fe), x, y, rng.uniform(3, 5.5), MAIN)
fl = list(model("dandelion_01").values()) + list(model("celandine_01").values())
for _ in range(T["flowers"]):
    x, y = rx(), rng.uniform(.9, 3.6)
    if clear(x, y, .2): stand(rng.choice(fl), x, y, rng.uniform(4, 7.5), MAIN)
# stones buried in the soil face, and rootlets
for _ in range(330):
    x, dd = rx(), rng.uniform(.25, 3.4) ** 1.0
    if clear(x, 0, .2) or dd > 2.2:
        put(rng.choice(pb), (x, -.62, float(height(x, -.55)) - dd), (rng.gauss(.5, .25), rng.gauss(0, .3), rng.uniform(0, 6)), rng.uniform(.03, .15), MAIN)
rt = Mat("root", Roughness=.8); rt.to(rt.ramp(rt.noise(6, 6, .6, rt.coord("Object")), [(.3, (.10, .05, .025)), (.7, (.34, .21, .12))]), "Base Color")
for _ in range(150):
    x = rx()
    if not clear(x, 0, .3): continue
    cu = bpy.data.curves.new("root", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = rng.uniform(.006, .028); cu.bevel_resolution = 2
    sp = cu.splines.new("POLY"); K = 26; sp.points.add(K - 1); p = Vector((x, -.66, float(height(x, -.55)) - rng.uniform(.1, .5))); a = rng.uniform(-2.4, -.7)
    for k in range(K):
        sp.points[k].co = (*p, 1); sp.points[k].radius = 1 - .85 * k / K
        a += rng.gauss(0, .28); a = min(-.2, max(-2.9, a)); p = p + Vector((math.cos(a), rng.gauss(0, .1), math.sin(a))) * .07; p.y = max(-.86, min(-.64, p.y))
    cu.materials.append(rt.m); put(cu, (0, 0, 0), coll=MAIN)

# ---------- light ----------
world(f"{A}/h/{T['hdr']}.hdr", T["amb"], T["rot"]); sun(*T["sun"], angle=1.2)
if T["sun"][1] > 1:   # leaves overhead dapple the sunlight
    gm = Mat("gobo"); gm.set("Base_Color", (0, 0, 0, 1))
    n_ = gm.noise(.42, 5, .62, gm.coord("Object")); gm.to(gm.ramp(n_, [(.47, (0,) * 3), (.6, (.8,) * 3)]), "Alpha")
    gb = put(mesh("gobo", [(X0 - 30, -30, 0), (X1 + 30, -30, 0), (X1 + 30, 30, 0), (X0 - 30, 30, 0)], [(0, 1, 2, 3)], mat=gm.m), (0, 0, 16), coll=MAIN)
    gb.visible_camera = gb.visible_diffuse = gb.visible_glossy = gb.visible_transmission = False

lc = bpy.context.view_layer.layer_collection.children
tiles = range(math.ceil(L["length"] / TILE_W)) if not o.tiles else map(int, o.tiles.split(","))
for i in tiles:
    camera(TILE_W * (i + .5), TILE_H / 2, TILE_W, TILE_H, o.scale, fstop=.9)
    for p in (("main", "front") if o.pas == "both" else (o.pas,)):
        lc["main"].indirect_only = p == "front"; lc["front"].indirect_only = p == "main"
        render(f"{o.out}/{p}-{o.level}-{i}.png", o.samples)
        print("TILE", p, i, flush=True)
