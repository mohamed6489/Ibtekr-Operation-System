# Garments and bags from flat patterns: two layers cut from an outline, sewn along the seams, dropped on the table (Blender's cloth solver).
from studio import *
from mathutils.geometry import delaunay_2d_cdt, interpolate_bezier
from mathutils.bvhtree import BVHTree
from mathutils.interpolate import poly_3d_calc
from PIL import Image, ImageDraw, ImageFilter

def curve(a, b, c, d, n=24): return [tuple(p)[:2] for p in interpolate_bezier(Vector((*a, 0)), Vector((*b, 0)), Vector((*c, 0)), Vector((*d, 0)), n)]
def resample(pts, h):
    p = np.asarray(pts, float); s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; n = max(1, round(s[-1] / h)); t = np.linspace(0, s[-1], n + 1)
    return np.c_[np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])]
def mirror(segs):  # right half (from the top middle, clockwise, to the bottom middle) -> whole outline
    return segs + [(k, [(-x, y) for x, y in reversed(p)]) for k, p in reversed(segs)]

def pattern(front, back, h=.8, seed=1):
    """front/back: [(kind, points)] closed outlines; 'seam' pieces are the same in both and get sewn. Returns verts (flat x, y, side), faces."""
    r = np.random.default_rng(seed); V, F, side, share = [], [], [], {}
    for s, segs in ((1, front), (-1, back)):
        b, seam = [], []
        for kind, p in segs:
            q = resample(p, h)[:-1]
            for i, x in enumerate(q): b.append(x); seam.append(kind == 'seam')
        b = np.array(b); n = len(b); seam = [seam[i] or seam[i - 1] for i in range(n)]
        lo, hi = b.min(0), b.max(0); g = []
        for j, y in enumerate(np.arange(lo[1], hi[1], h * .866)):
            for x in np.arange(lo[0] + (j % 2) * h / 2, hi[0], h): g.append((x, y))
        g = np.array(g) + r.uniform(-.12, .12, (len(g), 2)) * h
        # inside the outline, not on top of its points
        x, y = g.T; ins = np.zeros(len(g), bool); d = np.full(len(g), 1e9)
        for i in range(n):
            (x1, y1), (x2, y2) = b[i], b[(i + 1) % n]; c = ((y1 > y) != (y2 > y)); ins ^= c & (x < (x2 - x1) * (y - y1) / ((y2 - y1) if y2 != y1 else 1e-9) + x1)
            L = (x2 - x1) ** 2 + (y2 - y1) ** 2; t = np.clip(((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / max(L, 1e-9), 0, 1); d = np.minimum(d, np.hypot(x - x1 - t * (x2 - x1), y - y1 - t * (y2 - y1)))
        g = g[ins & (d > h * .55)]; P = np.r_[b, g]
        vs, _, fs, ov, _, _ = delaunay_2d_cdt([Vector(p) for p in P], [], [list(range(n))], 1, 1e-6)
        idx = {}
        for i, v in enumerate(vs):
            o = ov[i][0] if ov[i] else -1; onseam = 0 <= o < n and seam[o]; key = (round(v.x, 3), round(v.y, 3))
            if onseam and key in share: idx[i] = share[key]; side[share[key]] = 0; continue
            idx[i] = len(V); V.append((v.x, v.y)); side.append(s)
            if onseam: share[key] = idx[i]
        for f in fs: F.append([idx[i] for i in (f if s > 0 else reversed(f))])
    return np.array(V), F, np.array(side)

def edge_dist(V, F, side):  # how far each point is from the sewn edge (for a start without crossings)
    s = V[side == 0]
    if not len(s): return np.full(len(V), 9.)
    d = np.empty(len(V)); 
    for i in range(0, len(V), 2000): d[i:i + 2000] = np.sqrt(((V[i:i + 2000, None] - s[None]) ** 2).sum(-1)).min(1)
    return d

def settle(V, F, side, frames=60, move=None, start=None, puff=.35, noise_=.25, seed=3, stiff=15, bend=.4, pressure=0, mass=.3, thick=.12, friction=40, shrink=0, gravity=1.0, pins=None, selfc=True, q=6, calm=None):
    """drops the sewn pattern on a table. Lengths in cm (the solver works in dm). move(x, y) -> (x, y) start position, so the cloth is a little too big for its place and folds."""
    k = .1; d = edge_dist(V, F, side); r = np.random.default_rng(seed); z = side * np.minimum(puff, d * .25)
    nz = np.array([noise.noise(Vector((x * .09, y * .09, seed))) for x, y in V]) + .5 * np.array([noise.noise(Vector((x * .22, y * .22, seed + 9))) for x, y in V])
    st = np.c_[V, z + 1.0 + nz * noise_ * 2 * (np.array([calm(x, y) for x, y in V]) if calm else 1)]; 
    if move: st[:, :2] = np.array([move(x, y) for x, y in V])
    if start is not None: st = start
    o = mesh('cloth', st * k, F, None); o.shape_key_add(name='Basis'); rest = o.shape_key_add(name='rest'); rest.data.foreach_set('co', (np.c_[V, z] * k).astype(np.float32).ravel())
    m = o.modifiers.new('c', 'CLOTH'); s = m.settings; s.quality = q; s.mass = mass; s.tension_stiffness = s.compression_stiffness = stiff; s.shear_stiffness = stiff * .5; s.bending_stiffness = bend; s.bending_model = 'ANGULAR'
    s.tension_damping = s.compression_damping = 10; s.shear_damping = 8; s.bending_damping = .8; s.air_damping = 2.5; s.rest_shape_key = rest; s.shrink_min = s.shrink_max = shrink; s.effector_weights.gravity = gravity
    if pressure: s.use_pressure = True; s.uniform_pressure_force = pressure
    if pins is not None: g = o.vertex_groups.new(name='pin'); g.add([int(i) for i in pins], 1, 'REPLACE'); s.vertex_group_mass = 'pin'
    c = m.collision_settings; c.collision_quality = 3; c.distance_min = thick * k; c.use_self_collision = selfc; c.self_distance_min = thick * k; c.self_friction = 8
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0)); fl = bpy.context.object; fl.modifiers.new('col', 'COLLISION'); fl.collision.thickness_outer = .012; fl.collision.cloth_friction = friction
    sc = bpy.context.scene; sc.frame_start, sc.frame_end = 1, frames; m.point_cache.frame_end = frames; t = time.time()
    for f in range(1, frames + 1): sc.frame_set(f)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh(); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); e.to_mesh_clear()
    bpy.data.objects.remove(o); bpy.data.objects.remove(fl); print('cloth', len(V), 'points', round(time.time() - t, 1), 's', flush=True); return co.reshape(-1, 3) / k

class Paint:  # height and colour painted on the flat pattern
    def __init__(s, lo, hi, ppc=36):
        s.lo, s.hi, s.k = np.array(lo, float), np.array(hi, float), ppc; w, h = ((s.hi - s.lo) * ppc).astype(int); s.im = Image.new('F', (int(w), int(h)), 0.); s.size = (int(w), int(h))
    def px(s, p): p = np.asarray(p, float); return [((x - s.lo[0]) * s.k, (s.hi[1] - y) * s.k) for x, y in p]
    def line(s, p, w, v): ImageDraw.Draw(s.im).line(s.px(p), fill=float(v), width=max(1, round(w * s.k)), joint='curve')
    def dash(s, p, w, v, on=.24, off=.12):
        q = np.asarray(p, float); L = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; t = 0
        while t < L[-1] - on: a = [(np.interp(x, L, q[:, 0]), np.interp(x, L, q[:, 1])) for x in (t, t + on)]; s.line(a, w, v); t += on + off
    def fill(s, p, v): ImageDraw.Draw(s.im).polygon(s.px(p), fill=float(v))
    def add(s, other, k=1): s.im = Image.fromarray(np.asarray(s.im) + np.asarray(other.im) * k)
    def blur(s, r): a = np.asarray(s.im); s.im = s.im.filter(ImageFilter.GaussianBlur(r * s.k)) if False else Image.fromarray(gblur(a, r * s.k)); return s
    def uv(s, V): return (np.asarray(V) - s.lo) / (s.hi - s.lo)
    def image(s, name, scale=None):
        a = np.asarray(s.im)[::-1]; m = scale or max(1e-6, np.abs(a).max()); i = bpy.data.images.new(name, s.size[0], s.size[1], alpha=False, float_buffer=True, is_data=True)
        b = np.empty((a.size, 4), np.float32); b[:, :3] = (a.ravel()[:, None] / m) * .5 + .5; b[:, 3] = 1; i.pixels.foreach_set(b.ravel()); i.update(); i.pack(); return i, m
def gblur(a, r):
    n = int(r * 3) | 1; x = np.arange(-(n // 2), n // 2 + 1); k = np.exp(-x ** 2 / (2 * r * r)); k /= k.sum(); f = lambda v: np.convolve(np.pad(v, n // 2, 'edge'), k, 'valid')
    return np.apply_along_axis(f, 0, np.apply_along_axis(f, 1, a)).astype(np.float32)
def offset(p, d):  # parallel line, d to the left
    q = np.asarray(p, float); t = np.gradient(q, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; return q + np.c_[-t[:, 1], t[:, 0]] * d

def fabric(name, color, height=None, depth=.12, weave=60, weave_k=.05, rough=.92, sheen=.35, fuzz=.06, sheen_rough=.45):
    m = mat(name, color, rough=rough, sheen=sheen, spec=.25); n = N(m); n.b.inputs['Sheen Roughness'].default_value = sheen_rough; tc = n.add('TexCoord'); nor = None
    ns = n.add('TexNoise'); ns.inputs['Scale'].default_value = weave; ns.inputs['Detail'].default_value = 5; n.ln(tc.outputs['UV'], ns.inputs['Vector']); w = n.bump(ns.outputs['Fac'], .35, weave_k); nor = w.outputs['Normal']
    if height is not None:
        im, k = height; t = n.add('TexImage'); t.image = im; t.interpolation = 'Cubic'; n.ln(tc.outputs['UV'], t.inputs['Vector']); b = n.bump(t.outputs['Color'], 1, k * 2, nor); nor = b.outputs['Normal']
    n.ln(nor, n.b.inputs['Normal'])
    if fuzz:  # threads are never one flat colour
        mx = n.add('MixRGB') if hasattr(bpy.types, 'ShaderNodeMixRGB') else None
        n2 = n.add('TexNoise'); n2.inputs['Scale'].default_value = weave * 5; n2.inputs['Detail'].default_value = 2; n.ln(tc.outputs['UV'], n2.inputs['Vector']); hs = n.add('HueSaturation'); hs.inputs['Color'].default_value = lin(color); mr = n.add('MapRange'); mr.inputs['From Min'].default_value = .3; mr.inputs['From Max'].default_value = .7; mr.inputs['To Min'].default_value = 1 - fuzz; mr.inputs['To Max'].default_value = 1 + fuzz; n.ln(n2.outputs['Fac'], mr.inputs['Value']); n.ln(mr.outputs['Result'], hs.inputs['Value']); n.ln(hs.outputs['Color'], n.b.inputs['Base Color'])
    return m

def finish(o, sub=1):
    s = o.modifiers.new('sub', 'SUBSURF'); s.levels = s.render_levels = sub; s.boundary_smooth = 'PRESERVE_CORNERS'

def grid(V, F, side, co, rect, cam, n=24, m=24, want=1):
    """where a flat rectangle of the pattern lands in the picture: (n+1) x (m+1) points in pixels, row by row from the top"""
    from bpy_extras.object_utils import world_to_camera_view
    fs = [f for f in F if all(side[i] in (0, want) for i in f)]; t = BVHTree.FromPolygons([(x, y, 0) for x, y in V], fs); s = bpy.context.scene; W, H = s.render.resolution_x, s.render.resolution_y; out = []; x0, y0, w, h = rect; bpy.context.view_layer.update()
    for j in range(m + 1):
        for i in range(n + 1):
            p = Vector((x0 + w * i / n, y0 - h * j / m, 5)); hit = t.ray_cast(p, Vector((0, 0, -1)))
            f = fs[hit[2]]; k = poly_3d_calc([Vector((*V[a], 0)) for a in f], Vector((p.x, p.y, 0))); q = sum((Vector(co[a]) * float(b) for a, b in zip(f, k)), Vector()); c = world_to_camera_view(s, cam, q); out += [round(c.x * W, 1), round((1 - c.y) * H, 1)]
    return dict(n=n, m=m, p=out)

def folds(V, F, side, list_, wide=(.12, 13), box=((-46, 46), (-4, 76)), y0=45, seed=1):
    """starts the cloth with folds along given lines and takes the same length out of its width, so it stays there. list_: (points, height, width)"""
    st = .25; xs, ys = np.arange(box[0][0], box[0][1], st), np.arange(box[1][0], box[1][1], st); X, Y = np.meshgrid(xs, ys); Z = np.zeros_like(X)
    Z += wide[0] * np.array([[noise.noise(Vector((x / wide[1], y / wide[1], seed))) for x in xs[::4]] for y in ys[::4]]).repeat(4, 0).repeat(4, 1)[:len(ys), :len(xs)] * 2; Z = gblur(Z, 3)
    for p, a, w in list_:
        q = resample(p, .5); d = np.full(X.shape, 1e9); T = np.zeros_like(X); L = len(q) - 1
        for i in range(L):
            (x1, y1), (x2, y2) = q[i], q[i + 1]; l = (x2 - x1) ** 2 + (y2 - y1) ** 2; t = np.clip(((X - x1) * (x2 - x1) + (Y - y1) * (y2 - y1)) / l, 0, 1); e = np.hypot(X - x1 - t * (x2 - x1), Y - y1 - t * (y2 - y1)); T = np.where(e < d, (i + t) / L, T); d = np.minimum(d, e)
        Z += a * np.exp(-(d / w) ** 2) * np.sin(np.pi * np.clip(T, .02, .98)) ** .6
    zy, zx = np.gradient(Z, st); ix, iy = np.sqrt(np.maximum(.2, 1 - zx ** 2)), np.sqrt(np.maximum(.2, 1 - zy ** 2)); cx, cy = np.argmin(abs(xs)), np.argmin(abs(ys - y0))
    A = np.cumsum(ix, 1) * st; A -= A[:, cx:cx + 1]; B = np.cumsum(iy, 0) * st; B -= B[cy:cy + 1]; B += ys[cy]
    def at(G, x, y): i, j = np.clip((x - xs[0]) / st, 0, len(xs) - 1.01), np.clip((y - ys[0]) / st, 0, len(ys) - 1.01); a, b = i.astype(int), j.astype(int); u, v = i - a, j - b; return G[b, a] * (1 - u) * (1 - v) + G[b, a + 1] * u * (1 - v) + G[b + 1, a] * (1 - u) * v + G[b + 1, a + 1] * u * v
    x, y = V.T; z = side * np.minimum(.18, edge_dist(V, F, side) * .25); return np.c_[at(A, x, y), at(B, x, y), z + .22 + np.maximum(-.05, at(Z, x, y))]

def split(V, F, side, co, m, uv, name='c', sub=1):
    """the two layers as two objects, so a seam never averages the light of both"""
    out = []
    for s in (1, -1):
        f = [q for q in F if all(side[i] in (0, s) for i in q) and any(side[i] == s for i in q)]
        if not f: continue
        use = sorted({i for q in f for i in q}); at = {i: k for k, i in enumerate(use)}; o = mesh(name + str(s), co[use], [[at[i] for i in q] for q in f], m, uv=uv[use]); finish(o, sub); out.append(o)
    return out

def save_sim(path, V, F, side, co):
    """the settled cloth as plain arrays — np.load(allow_pickle=False) reads it back, no pickle anywhere"""
    f = [list(map(int, q)) for q in F]; k = max(len(q) for q in f)
    pad = np.full((len(f), k), -1, np.int32)
    for i, q in enumerate(f): pad[i, :len(q)] = q
    np.savez(path, V=np.asarray(V, float), F=pad, side=np.asarray(side, np.int32), co=np.asarray(co, float))

def load_sim(path):
    with np.load(path, allow_pickle=False) as d:
        return d['V'], [q[q >= 0].tolist() for q in d['F']], d['side'], d['co']
