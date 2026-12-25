"""Pack rendered PNGs into the game's WebP files, and bake the light the live worm is lit by.

  GW_ASSETS=dir Blender -b -P pack.py -- TILES_DIR SPRITES_DIR [tiles] [sprites] [light]
"""
import sys, os, json, math, subprocess, tempfile, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
TD, SD, *what = sys.argv[sys.argv.index("--") + 1:]; what = what or ["tiles", "sprites", "light"]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../dist/grumpy-worm/art"); os.makedirs(OUT, exist_ok=True)
levels = json.load(open(f"{OUT}/../levels.json")); tmp = tempfile.mkdtemp(dir=os.environ.get("CLAUDE_JOB_DIR"))
run = lambda *a: subprocess.run(a, check=True, capture_output=True)

def alpha_rows(path):
    i = bpy.data.images.load(path); W, H = i.size; p = np.empty(W * H * 4, "f"); i.pixels.foreach_get(p); bpy.data.images.remove(i)
    p = p.reshape(H, W, 4); assert p[:, :, :3].max() > .1, f"{path} rendered black"
    r = np.nonzero((p[:, :, 3] > .01).any(1))[0]; return W, H, int(r[0]), int(r[-1]) + 1      # from the bottom

if "tiles" in what:
    meta = []
    for n, L in enumerate(levels):
        row = {"main": [], "front": []}
        for kind, q in (("main", 80), ("front", 78)):
            for i in range(math.ceil(L["length"] / 1024)):
                f = f"{TD}/{kind}-{n}-{i}.png"; W, H, a, b = alpha_rows(f); a -= a % 2; b = min(H, b + b % 2)
                run("cwebp", "-quiet", "-m", "6", "-q", str(q), "-alpha_q", "85", "-crop", "0", str(H - b), str(W), str(b - a), f, "-o", f"{OUT}/{kind}-{n}-{i}.webp")
                row[kind].append([a / (H / 1000), (b - a) / (H / 1000)])
        meta.append(row)
    json.dump(meta, open(f"{OUT}/tiles.json", "w"), separators=(",", ":"))

if "sprites" in what:
    import re
    src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "creatures.py")).read(); meta = {}
    for m in re.finditer(r'"(\w+)": \((?:[^\n]*?), (\d+), (\d+), (\d+), (\d+), (\d+), \d+\)[,}]?', src):
        k, (n, w, h, ax, ay) = m[1], map(int, m.groups()[1:]); meta[k] = [n, w, h, ax, ay]
        run("ffmpeg", "-v", "error", "-y", "-i", f"{SD}/{k}-%d.png", "-vf", f"tile={n}x1", "-frames:v", "1", f"{tmp}/{k}.png")
        run("cwebp", "-quiet", "-m", "6", "-q", "86", "-alpha_q", "95", f"{tmp}/{k}.png", "-o", f"{OUT}/{k}.webp")
    print(meta); json.dump(meta, open(f"{OUT}/sprites.json", "w"), separators=(",", ":"))

if "light" in what:
    ROT = {"pine": ("forest_slope", 2.2), "autumn": ("autumn_forest_04", .6), "rain": ("misty_pines", 0)}
    for n, L in enumerate(levels):
        hdr, rot = ROT[L["theme"]]
        # a wide strip of the photographed forest, thrown out of focus; it wraps around
        run("ffmpeg", "-v", "error", "-y", "-i", f"{A}/h/{hdr}_tm.jpg", "-vf", "crop=8192:1250:0:1252,scale=4096:626,split=3[a][b][c];[a]crop=64:626:4032:0[l];[c]crop=64:626:0:0[r];[l][b][r]hstack=3,gblur=sigma=3.6,crop=4096:626:64:0", "-q:v", "3", f"{OUT}/far-{n}.jpg")
        i = bpy.data.images.load(f"{A}/h/{hdr}.hdr"); W, H = i.size; p = np.empty(W * H * 4, "f"); i.pixels.foreach_get(p)
        p = np.minimum(p.reshape(H, W, 4)[:, :, :3], 60); k = 8; s = p.reshape(H // k, k, W // k, k, 3).mean((1, 3)); h, w = s.shape[:2]
        def dirs(w, h):
            u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); a, e = (u - .5) * 2 * np.pi, (v - .5) * np.pi
            return np.stack([np.cos(e) * np.sin(a), np.sin(e), np.cos(e) * np.cos(a)], 2)     # game axes: right, up, toward the eye
        def look(d):
            x, y, z = d[..., 0], -d[..., 2], d[..., 1]; c, s_ = math.cos(rot), math.sin(rot); x, y = c * x - s_ * y, s_ * x + c * y
            u = np.arctan2(y, -x) / (2 * np.pi) + .5; v = np.arcsin(np.clip(z, -1, 1)) / np.pi + .5
            return s[np.clip((v * h).astype(int), 0, h - 1), (u * w).astype(int) % w]
        d = dirs(256, 128); g = look(d); f = d.reshape(-1, 3); wt = np.sqrt(1 - f[:, 1] ** 2)
        def blur(dd, power):
            out = []
            for q in dd.reshape(-1, 3): c = np.clip(f @ q, 0, 1) ** power * wt; out.append((c[:, None] * g.reshape(-1, 3)).sum(0) / c.sum())
            return np.array(out).reshape(dd.shape)
        def enc(a): return np.sqrt(np.clip(a / 8, 0, 1))
        sharp = blur(dirs(128, 64), 220); soft = blur(dirs(32, 16), 1)
        canvas = np.zeros((96, 128, 4), "f"); canvas[..., 3] = 1; canvas[32:, :, :3] = enc(sharp); canvas[:32, :, :3] = np.kron(enc(soft), np.ones((2, 4, 1)))
        im = bpy.data.images.new("l", 128, 96, float_buffer=False); im.colorspace_settings.name = "Non-Color"; im.pixels.foreach_set(canvas.ravel()); im.file_format = "PNG"; im.filepath_raw = f"{OUT}/light-{n}.png"; im.save()
        print("LIGHT", n, soft.mean((0, 1)))
