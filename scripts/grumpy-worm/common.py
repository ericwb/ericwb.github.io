"""Shared Blender helpers for the Grumpy Worm art: assets, materials, camera, render."""
import bpy, os, math, random
import numpy as np
from mathutils import Matrix, Vector, Euler

A = os.environ["GW_ASSETS"]          # folder filled by fetch-assets.py
TILT = math.radians(12)              # the camera looks slightly down on the path
CT, ST = math.cos(TILT), math.sin(TILT)
PX = 100                             # game pixels per Blender unit

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    p = bpy.context.preferences.addons["cycles"].preferences
    p.compute_device_type = "METAL"; p.get_devices()
    for d in p.devices: d.use = d.type != "CPU"
    c = s.cycles
    c.device = os.environ.get("GW_DEVICE", "GPU"); c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"
    c.denoising_use_gpu = c.device == "GPU"
    c.use_adaptive_sampling = True; c.adaptive_threshold = 0.03
    c.max_bounces = 6; c.transparent_max_bounces = 24; c.transmission_bounces = 4
    c.sample_clamp_indirect = 6
    s.render.film_transparent = True
    s.render.use_persistent_data = True
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = "AgX - Medium High Contrast"
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA"
    return s

def img(path, data=False):
    i = bpy.data.images.load(path, check_existing=True)
    if data: i.colorspace_settings.name = "Non-Color"
    return i

class Mat:
    """Tiny node-building helper around a Principled material."""
    def __init__(self, name, **kw):
        self.m = bpy.data.materials.new(name); self.m.use_nodes = True
        self.t = self.m.node_tree; self.n = self.t.nodes
        self.p = next(x for x in self.n if x.type == "BSDF_PRINCIPLED")
        self.out = next(x for x in self.n if x.type == "OUTPUT_MATERIAL")
        for k, v in kw.items(): self.set(k, v)
    def set(self, k, v): self.p.inputs[k.replace("_", " ")].default_value = v; return self
    def node(self, t, **kw):
        n = self.n.new(t)
        for k, v in kw.items(): setattr(n, k, v)
        return n
    def link(self, a, b): self.t.links.new(a, b)
    def tex(self, path, uv=None, data=False, box=False):
        n = self.node("ShaderNodeTexImage", image=img(path, data))
        if box: n.projection = "BOX"; n.projection_blend = 0.3
        if uv: self.link(uv, n.inputs[0])
        return n.outputs[0]
    def math(self, op, a, b=0.0, c=0.0):
        n = self.node("ShaderNodeMath", operation=op)
        for i, v in enumerate((a, b, c)):
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: self.link(v, n.inputs[i])
        return n.outputs[0]
    def ramp(self, fac, stops):
        n = self.node("ShaderNodeValToRGB"); e = n.color_ramp.elements
        while len(e) < len(stops): e.new(0.5)
        for x, (p, c) in zip(e, stops): x.position = p; x.color = (*c, 1) if len(c) == 3 else c
        self.link(fac, n.inputs[0]); return n.outputs[0]
    def mix(self, fac, a, b, blend="MIX"):
        n = self.node("ShaderNodeMix", data_type="RGBA", blend_type=blend)
        for sock, v in ((n.inputs[0], fac), (n.inputs[6], a), (n.inputs[7], b)):
            if isinstance(v, (int, float)): sock.default_value = v
            elif isinstance(v, tuple): sock.default_value = (*v, 1)
            else: self.link(v, sock)
        return n.outputs[2]
    def noise(self, scale, detail=6, rough=0.6, vec=None, dist=0.0):
        n = self.node("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = scale; n.inputs["Detail"].default_value = detail
        n.inputs["Roughness"].default_value = rough; n.inputs["Distortion"].default_value = dist
        if vec: self.link(vec, n.inputs["Vector"])
        return n.outputs[0]
    def bump(self, height, strength=0.5, dist=0.05, normal=None):
        n = self.node("ShaderNodeBump"); n.inputs["Strength"].default_value = strength
        n.inputs["Distance"].default_value = dist; self.link(height, n.inputs["Height"])
        if normal: self.link(normal, n.inputs["Normal"])
        return n.outputs[0]
    def to(self, sock, k): self.link(sock, self.p.inputs[k]); return self
    def coord(self, kind="Object", scale=1.0):
        c = self.node("ShaderNodeTexCoord"); m = self.node("ShaderNodeMapping")
        s = (scale,) * 3 if isinstance(scale, (int, float)) else scale
        m.inputs["Scale"].default_value = s
        self.link(c.outputs[kind], m.inputs[0]); return m.outputs[0]

def world(hdr, strength, rot=0.0):
    w = bpy.data.worlds.new("w"); bpy.context.scene.world = w; w.use_nodes = True
    t = w.node_tree; bg = next(x for x in t.nodes if x.type == "BACKGROUND")
    e = t.nodes.new("ShaderNodeTexEnvironment"); e.image = img(hdr)
    c = t.nodes.new("ShaderNodeTexCoord"); m = t.nodes.new("ShaderNodeMapping")
    m.inputs["Rotation"].default_value = (0, 0, rot)
    t.links.new(c.outputs["Generated"], m.inputs[0]); t.links.new(m.outputs[0], e.inputs[0])
    t.links.new(e.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = strength

def sun(direction, power, color, angle=2.0):
    l = bpy.data.lights.new("sun", "SUN"); l.energy = power; l.color = color; l.angle = math.radians(angle)
    o = bpy.data.objects.new("sun", l); bpy.context.collection.objects.link(o)
    o.rotation_euler = Vector(direction).to_track_quat("-Z", "Y").to_euler()
    return o

def camera(cx, cy, w, h, scale=2, fstop=None):
    """Orthographic view of the w*h pixel box centred on game point (cx, cy)."""
    s = bpy.context.scene
    if not s.camera:
        c = bpy.data.cameras.new("c"); o = bpy.data.objects.new("c", c)
        s.collection.objects.link(o); s.camera = o
    o = s.camera; c = o.data; c.type = "ORTHO"
    c.ortho_scale = max(w, h) / PX; c.clip_end = 200
    o.rotation_euler = (math.pi / 2 - TILT, 0, 0)
    up, back = Vector((0, ST, CT)), Vector((0, -CT, ST))
    o.location = Vector((cx / PX, 0, 0)) + up * (cy / PX) + back * 40
    if fstop: c.dof.use_dof = True; c.dof.focus_distance = 40; c.dof.aperture_fstop = fstop
    s.render.resolution_x = round(w * scale); s.render.resolution_y = round(h * scale)
    s.render.resolution_percentage = 100

def render(path, samples):
    s = bpy.context.scene; s.cycles.samples = samples; s.render.filepath = path
    bpy.ops.render.render(write_still=True)

_lib = {}
def model(name):
    """Objects of a Poly Haven model, joined transforms applied, kept as mesh data."""
    if name in _lib: return _lib[name]
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f"{A}/m/{name}/{name}.gltf")
    r = {}
    for o in [o for o in bpy.data.objects if o not in before]:
        if o.type == "MESH":
            m = o.data; mw = o.matrix_world.copy(); mw.translation = (0, 0, 0)
            m.transform(mw); r[o.name] = m
        bpy.data.objects.remove(o)
    for m in r.values():
        for mt in m.materials: foliage_fix(mt, name)
    _lib[name] = r
    return r

FOLIAGE = ("fern", "grass", "moss_01", "shrub", "dandelion", "celandine")
def foliage_fix(mt, name):
    if not name.startswith(FOLIAGE) or mt.get("fixed"): return
    mt["fixed"] = 1
    t = mt.node_tree; p = next(x for x in t.nodes if x.type == "BSDF_PRINCIPLED")
    f = f"{A}/m/{name}/alpha"; a = t.nodes.new("ShaderNodeTexImage")   # the glTF export loses the mask
    a.image = img(f + (".png" if os.path.exists(f + ".png") else ".jpg"), True)
    for l in list(p.inputs["Alpha"].links): t.links.remove(l)
    t.links.new(a.outputs[0], p.inputs["Alpha"])
    if name == "moss_01":                # brighter, as if lit from all around
        b = p.inputs["Base Color"].links[0].from_socket; h = t.nodes.new("ShaderNodeHueSaturation")
        h.inputs["Value"].default_value = 1.7; t.links.new(b, h.inputs["Color"]); t.links.new(h.outputs[0], p.inputs["Base Color"])
    translucent(t, p, 0.4)

def translucent(t, p, amount):
    """Let light glow through thin leaves."""
    out = next(x for x in t.nodes if x.type == "OUTPUT_MATERIAL")
    tr = t.nodes.new("ShaderNodeBsdfTranslucent"); mx = t.nodes.new("ShaderNodeMixShader")
    al = t.nodes.new("ShaderNodeBsdfTransparent"); ma = t.nodes.new("ShaderNodeMixShader")
    if p.inputs["Base Color"].links: t.links.new(p.inputs["Base Color"].links[0].from_socket, tr.inputs[0])
    else: tr.inputs[0].default_value = p.inputs["Base Color"].default_value
    mx.inputs[0].default_value = amount
    t.links.new(p.outputs[0], mx.inputs[1]); t.links.new(tr.outputs[0], mx.inputs[2])
    if p.inputs["Alpha"].links:
        t.links.new(p.inputs["Alpha"].links[0].from_socket, ma.inputs[0])
        t.links.remove(p.inputs["Alpha"].links[0]); p.inputs["Alpha"].default_value = 1
    else: ma.inputs[0].default_value = 1
    t.links.new(al.outputs[0], ma.inputs[1]); t.links.new(mx.outputs[0], ma.inputs[2])
    t.links.new(ma.outputs[0], out.inputs[0])

def mesh(name, verts, faces, uvs=None, mat=None, smooth=True):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    if uvs is not None:
        l = m.uv_layers.new(name="uv"); idx = np.empty(len(m.loops), int)
        m.loops.foreach_get("vertex_index", idx)
        l.data.foreach_set("uv", np.asarray(uvs, "f")[idx].ravel())
    if mat: m.materials.append(mat)
    if smooth: m.polygons.foreach_set("use_smooth", [True] * len(m.polygons))
    m.update(); return m

def grid(nx, ny):
    i = np.arange((nx - 1) * (ny - 1)); r, c = np.divmod(i, nx - 1); a = r * nx + c
    return np.stack([a, a + 1, a + nx + 1, a + nx], 1)

def lathe(name, prof, seg=96, mat=None, warp=None):
    """Spin (radius, z) points into a solid; warp(angle, i, r, z) -> (r, z) adds life."""
    n = len(prof); v = []; uv = []
    for j in range(seg + 1):
        a = 2 * math.pi * j / seg
        for i, (r, z) in enumerate(prof):
            if warp: r, z = warp(a % (2 * math.pi), i, r, z)
            v.append((r * math.cos(a), r * math.sin(a), z)); uv.append((j / seg, i / (n - 1)))
    return mesh(name, v, grid(n, seg + 1)[:, ::-1], uv, mat)

def put(data, loc, rot=(0, 0, 0), scale=1.0, coll=None, matrix=None):
    o = bpy.data.objects.new(data.name, data)
    if matrix is not None: o.matrix_world = matrix
    else:
        o.location = loc; o.rotation_euler = rot
        o.scale = (scale,) * 3 if isinstance(scale, (int, float)) else scale
    (coll or bpy.context.scene.collection).objects.link(o); return o

_leaves = {}
def leaves(setid, rng, variants=3, wet=False):
    """Cut every leaf out of an ambientCG leaf atlas and curl it."""
    key = (setid, wet)
    if key in _leaves: return _leaves[key]
    b = f"{A}/l/{setid}/LeafSet{setid}_1K-JPG_"
    op = img(b + "Opacity.jpg", True); W, H = op.size
    px = np.empty(W * H * 4, "f"); op.pixels.foreach_get(px); a = px.reshape(H, W, 4)[:, :, 0] > 0.5
    k = 8; g = a[:H // k * k, :W // k * k].reshape(H // k, k, W // k, k).any((1, 3))
    seen = np.zeros_like(g); boxes = []
    for y, x in zip(*np.nonzero(g)):
        if seen[y, x]: continue
        st = [(y, x)]; seen[y, x] = 1; pts = []
        while st:
            q = st.pop(); pts.append(q)
            for d in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                r = (q[0] + d[0], q[1] + d[1])
                if 0 <= r[0] < g.shape[0] and 0 <= r[1] < g.shape[1] and g[r] and not seen[r]: seen[r] = 1; st.append(r)
        p = np.array(pts)
        if len(p) > 60: boxes.append((p[:, 1].min() * k / W, p[:, 0].min() * k / H, (p[:, 1].max() + 1) * k / W, (p[:, 0].max() + 1) * k / H))
    m = Mat("leaf" + setid, Roughness=0.25 if wet else 0.55)
    col = m.tex(b + "Color.jpg")
    oi = m.node("ShaderNodeObjectInfo"); hs = m.node("ShaderNodeHueSaturation")
    m.link(col, hs.inputs["Color"])
    m.link(m.math("MULTIPLY_ADD", oi.outputs["Random"], 0.55, 0.42 if wet else 0.55), hs.inputs["Value"])
    m.link(m.math("MULTIPLY_ADD", oi.outputs["Random"], 0.05, 0.475), hs.inputs["Hue"])
    m.to(hs.outputs[0], "Base Color"); m.to(m.tex(b + "Opacity.jpg", data=True), "Alpha")
    nm = m.node("ShaderNodeNormalMap"); m.link(m.tex(b + "NormalGL.jpg", data=True), nm.inputs[1]); m.to(nm.outputs[0], "Normal")
    if wet: m.set("Coat_Weight", 0.7).set("Coat_Roughness", 0.06)
    translucent(m.t, m.p, 0.3)
    r = []
    for (x0, y0, x1, y1) in boxes:
        s = 1 / max(x1 - x0, y1 - y0); w, h = (x1 - x0) * s, (y1 - y0) * s
        for _ in range(variants):
            n = 9; u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, n))
            X, Y = (u - .5) * w, (v - .5) * h; c1, c2 = rng.uniform(-.1, .75), rng.uniform(-.2, .5); ph = rng.uniform(0, 6)
            Z = c1 * X ** 2 + c2 * Y ** 2 + .035 * np.sin(5 * X + ph) * np.cos(6 * Y + ph) + .1 * abs(X if w < h else Y)
            Z -= Z.min()
            r.append(mesh("leaf", np.stack([X, Y, Z], 2).reshape(-1, 3), grid(n, n),
                          np.stack([x0 + u * (x1 - x0), y0 + v * (y1 - y0)], 2).reshape(-1, 2), m.m))
    _leaves[key] = r; return r

def vnoise(x, y, seed=0):
    """Smooth value noise on numpy arrays, about -1..1."""
    x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float))
    def h(i, j): 
        n = np.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453; return n - np.floor(n)
    i, j = np.floor(x), np.floor(y); f, g = x - i, y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g)
    return 2 * ((h(i, j) * (1 - f) + h(i + 1, j) * f) * (1 - g) + (h(i, j + 1) * (1 - f) + h(i + 1, j + 1) * f) * g) - 1
def fbm(x, y, seed=0, o=4):
    return sum(vnoise(np.asarray(x) * 2 ** k, np.asarray(y) * 2 ** k, seed + k) / 2 ** k for k in range(o))

def mushroom(kind, h, r, rng, root=.25):
    """Cap top at height h, cap radius r (Blender units). Returns meshes."""
    red = kind == "red"
    t = r * (0.62 if red else 0.5)
    prof = [(0, h)]
    for k in range(1, 25):
        a = k / 24 * math.pi / 2; prof.append((r * math.sin(a), h - t + t * math.cos(a) ** (0.85)))
    prof += [(r * .985, h - t - .05 * r), (r * .93, h - t - .06 * r)]
    for k in range(1, 12): prof.append((r * (.93 - .75 * k / 11), h - t - .04 * r + .12 * r * math.sin(k / 11 * 1.5)))
    ph = rng.uniform(0, 6); capn = 26
    def warp(a, i, rr, z):
        w = 1 + .035 * math.sin(2 * a + ph) + .02 * math.sin(5 * a + ph * 2)
        z += .035 * r * math.sin(3 * a + ph) * (rr / r) ** 2
        if i > capn: z += .035 * r * (1 if int(round(a / (2 * math.pi) * 360)) % 2 else -1) * (.4 + rr / r)
        return rr * w, z
    c = Mat("cap", Roughness=.22 if red else .42, Subsurface_Weight=.25, Subsurface_Scale=.08)
    c.set("Subsurface_Radius", (1, .35, .15)).set("Coat_Weight", .5 if red else .15).set("Coat_Roughness", .12)
    o = c.coord("Object"); n = c.noise(3.5, 8, .65, o)
    geo = c.node("ShaderNodeNewGeometry"); sep = c.node("ShaderNodeSeparateXYZ"); c.link(o, sep.inputs[0])
    under = c.math("LESS_THAN", sep.outputs[2], h - t - .035 * r)
    if red: base = c.ramp(n, [(.25, (.30, .008, .004)), (.55, (.55, .018, .006)), (.8, (.72, .09, .012))])
    else: base = c.ramp(n, [(.25, (.13, .045, .014)), (.55, (.30, .125, .04)), (.8, (.46, .24, .09))])
    c.to(c.mix(under, base, (.72, .60, .42) if red else (.55, .42, .24)), "Base Color")
    c.to(c.bump(c.noise(22, 8, .7, o), .25, .03), "Normal")
    out = [lathe("cap", prof, 720, c.m, warp)]
    s = Mat("stem", Roughness=.6, Subsurface_Weight=.2, Subsurface_Scale=.06)
    so = s.coord("Object", (9, 9, 1.4)); sn = s.noise(2.2, 8, .7, so)
    s.to(s.ramp(sn, [(.3, (.42, .32, .2)), (.6, (.78, .68, .52)), (.8, (.88, .82, .7))]), "Base Color"); s.to(s.bump(sn, .7, .05), "Normal")
    rs = r * (.2 if red else .24); st = []
    for k in range(30):
        f = k / 29; z = -root + f * (h - t + .1 * r + root)
        st.append((rs * (1 + .65 * math.exp(-f * 7) - .15 * f + (.12 if red and .74 < f < .8 else 0)), z))
    bend = rng.uniform(-.08, .08)
    out.append(lathe("stem", st, 64, s.m, lambda a, i, rr, z: (rr * (1 + .05 * math.sin(3 * a + z * 2)), z)))
    if red:
        w = Mat("wart", Roughness=.8, Subsurface_Weight=.2, Subsurface_Scale=.04); w.set("Base_Color", (.86, .78, .62, 1))
        w.to(w.bump(w.noise(30, 6), .8, .03), "Normal")
        vs, fs = [], []
        for k in range(70):
            u = math.sqrt((k + .5) / 70) * .97; a = k * 2.39996 + rng.uniform(-.3, .3); th = u * math.pi / 2
            p = Vector((r * math.sin(th) * math.cos(a), r * math.sin(th) * math.sin(a), h - t + t * math.cos(th) ** .85))
            nrm = Vector((p.x / r ** 2, p.y / r ** 2, max(.02, p.z - h + t) / t ** 2)).normalized()
            q = nrm.to_track_quat("Z", "Y"); sz = r * rng.uniform(.035, .085); b = len(vs); N = 10
            sq = [rng.uniform(.65, 1.25) for _ in range(N)]
            vs.append(p + nrm * sz * .5)
            for ring, zz in ((.6, .42), (1, -.12)):
                for e in range(N):
                    g = 2 * math.pi * e / N; vs.append(p + q @ Vector((math.cos(g) * sz * ring * sq[e], math.sin(g) * sz * ring * sq[e], sz * zz)))
            for e in range(N):
                e2 = (e + 1) % N; fs.append((b, b + 1 + e, b + 1 + e2)); fs.append((b + 1 + e, b + 1 + N + e, b + 1 + N + e2, b + 1 + e2))
        me = bpy.data.meshes.new("warts"); me.from_pydata(vs, [], fs); me.materials.append(w.m)
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons)); out.append(me)
    return out
