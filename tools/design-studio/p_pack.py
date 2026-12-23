# a canvas backpack with leather trims. usage: p_pack.py <k> [suffix]
from cloth import *
k = float(sys.argv[1]); suf = sys.argv[2] if len(sys.argv) > 2 else ''; os.environ.setdefault('EXPO', '-.15'); SPP = int(os.environ.get('SPP', 64)); col = '#FFFFFF'
here = os.path.dirname(os.path.abspath(__file__)); src = open(os.path.join(here, 'p_small.py')).read(); exec(src[src.index('def stand('):src.index('def strips(')])
sp = lambda c, e: np.sign(c) * np.abs(c) ** e; nv_ = lambda p: noise.noise(Vector(p))
def rr(w, h, r, cx, cz, n=16): return [(cx + sx * (w / 2 - r) + r * math.cos(math.radians(a0 + 90 * i / n)), cz + sz * (h / 2 - r) + r * math.sin(math.radians(a0 + 90 * i / n))) for sx, sz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)) for i in range(n + 1)]
def canvas(nm, c, th=5.2, kb=.9, dark=.3):  # threads you can see: th of them in a centimetre
    m = mat(nm, c, rough=.96, spec=.22, sheen=.12); n = N(m); v = obj_coords(n, (1, 1, 1)); hs = []
    for sc in ((.5, .5, th), (th, .5, .5)):
        mp = n.add('Mapping'); mp.inputs['Scale'].default_value = sc; n.ln(v, mp.inputs['Vector']); t = n.add('TexNoise'); t.inputs['Scale'].default_value = 1; t.inputs['Detail'].default_value = 2; t.inputs['Roughness'].default_value = .6; n.ln(mp.outputs['Vector'], t.inputs['Vector']); hs.append(t.outputs['Fac'])
    a = n.add('Math'); a.operation = 'ADD'; n.ln(hs[0], a.inputs[0]); n.ln(hs[1], a.inputs[1]); big = n.add('TexNoise'); big.inputs['Scale'].default_value = .16; big.inputs['Detail'].default_value = 4; n.ln(v, big.inputs['Vector'])
    b = n.bump(a.outputs[0], kb, .09); n.ln(b.outputs['Normal'], n.b.inputs['Normal']); mr = n.add('MapRange'); mr.inputs['From Min'].default_value = .72; mr.inputs['From Max'].default_value = 1.28; mr.inputs['To Min'].default_value = 1 - dark; mr.inputs['To Max'].default_value = 1.06; n.ln(a.outputs[0], mr.inputs['Value'])
    m2 = n.add('MapRange'); m2.inputs['From Min'].default_value = .3; m2.inputs['From Max'].default_value = .7; m2.inputs['To Min'].default_value = .9; m2.inputs['To Max'].default_value = 1.05; n.ln(big.outputs['Fac'], m2.inputs['Value']); mu = n.add('Math'); mu.operation = 'MULTIPLY'; n.ln(mr.outputs['Result'], mu.inputs[0]); n.ln(m2.outputs['Result'], mu.inputs[1])
    hsv = n.add('HueSaturation'); hsv.inputs['Color'].default_value = lin(c); n.ln(mu.outputs[0], hsv.inputs['Value']); n.ln(hsv.outputs['Color'], n.b.inputs['Base Color']); return m
def stuffed(nm, w, d, h, mats, loc, e1, e2, nz, seed, seam, crease=.5, taper=0, nu=420, nv=260, base=None):  # a sewn bag with things in it: bulges, long folds, puckers beside the seams
    t = np.linspace(0, 2 * math.pi, nu, endpoint=False); v = np.linspace(-math.pi / 2, math.pi / 2, nv + 1); C = sp(np.cos(v), e1)[:, None]; X = w / 2 * C * sp(np.cos(t), e2)[None]; Y = d / 2 * C * sp(np.sin(t), e2)[None]; Z = np.repeat((h / 2 * sp(np.sin(v), e1))[:, None], nu, 1); X = X * (1 - taper * (Z / h + .5) ** 2)
    P = np.c_[X.ravel() + loc[0], Y.ravel() + loc[1], Z.ravel() + loc[2]]; fs = [(j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i) for j in range(nv) for i in range(nu)]
    o = mesh(nm, P, fs, mats[0]); [o.data.materials.append(m) for m in mats[1:]]; nn = np.empty(len(P) * 3); o.data.vertices.foreach_get('normal', nn); nn = nn.reshape(-1, 3)
    s = np.array(resample(list(seam) + [seam[0]], .25)); arc = np.r_[0, np.cumsum(np.hypot(*np.diff(s, axis=0).T))]; D = np.zeros(len(P))
    for i, (p, q) in enumerate(zip(P, nn)):
        x, y, z = p; a = nz * (nv_((x * .1 + seed, y * .1, z * .1)) + .55 * nv_((x * .23 + seed, y * .23, z * .23)))
        for f, g, am, sd in ((.15, .06, 1, 1.7), (.07, .17, .7, 8.3), (.33, .15, .4, 4.1)): r = 1 - abs(nv_((x * f + sd + seed, y * f, z * g + sd))) * 1.9; a -= crease * am * max(0, r - .62) ** 2 * 3.2
        D[i] = a
        if q[1] < .2:
            e = np.hypot(s[:, 0] - x, s[:, 1] - z); jx = int(e.argmin()); dd = e[jx]
            if dd < 3: D[i] += math.exp(-(dd / 1.0) ** 2) * (-.32 + .1 * math.sin(arc[jx] * 5.2 + 2 * nv_((arc[jx] * .4, seed, 0))))
    P += nn * D[:, None]; o.data.vertices.foreach_set('co', P.astype(np.float32).ravel()); o.data.update()
    if base is not None: o.data.polygons.foreach_set('material_index', [1 if P[f[0], 2] < base + .5 * nv_((P[f[0], 0] * .1, 3, 0)) else 0 for f in fs])
    return o
def caster(o):
    b = BVHTree.FromPolygons([tuple(v.co) for v in o.data.vertices], [tuple(q.vertices) for q in o.data.polygons]); return lambda x, z: (lambda h: h[0].y if h[0] else 0)(b.ray_cast(Vector((x, -60, z)), Vector((0, 1, 0))))
def sweep(nm, pts, w, th, m, wide, ease=.32, seg=14):  # a padded or flat strap: w wide along `wide`(i), th thick
    p = np.asarray(pts, float); tg = np.gradient(p, axis=0); tg /= np.linalg.norm(tg, axis=1)[:, None]; pr = [(sp(math.cos(a), ease) * .5, sp(math.sin(a), .8) * .5) for a in np.linspace(0, 2 * math.pi, seg * 4, endpoint=False)]; vs, fs, q = [], [], len(pr)
    for i in range(len(p)):
        a = np.array(wide(i)); a = a - tg[i] * a.dot(tg[i]); a /= np.linalg.norm(a); b = np.cross(tg[i], a)
        for u, v in pr: vs.append(p[i] + a * u * w + b * v * th)
    for i in range(len(p) - 1):
        for j in range(q): fs.append((i * q + j, i * q + (j + 1) % q, (i + 1) * q + (j + 1) % q, (i + 1) * q + j))
    fs += [tuple(range(q))[::-1], tuple((len(p) - 1) * q + j for j in range(q))]; return mesh(nm, vs, fs, m)
def bez(p, n=26):
    p = [Vector(x) for x in p]; o = []
    for i in range(len(p) - 1): a, b = p[i], p[i + 1]; ta = (b - p[max(0, i - 1)]) / 6; tb = (p[min(len(p) - 1, i + 2)] - a) / 6; o += [tuple(v) for v in interpolate_bezier(a, a + ta, b - tb, b, n)][:-1]
    return o + [tuple(p[-1])]

M = dict(w=1200, h=1340); reset(SPP); P = frame(M, 3, .618, k, z=0, tele=4.5); T = stand(P, 600, 1216, 7)
cv = canvas('cv', col); hide = leather('hide', '#7B4A2A', .55, rough=.5, k=.3); hide2 = leather('hide2', '#69401F', .8, rough=.5, k=.3); tapeM = canvas('tapeM', '#33261D', 9, .5, .25); br = metal('brass', '#D9B265', .24); thr = mat('thread', '#EBDCBF', rough=.8); trims = []
def add(o, trim=True): put(o, T); trims.append(o) if trim else None; return o
W, D, H = 36.5, 15.5, 47; e1 = rr(31.8, 42.6, 9.2, 0, 24.4); bd = stuffed('body', W, D, H, [cv, hide], (0, 0, H / 2 + .2), .42, .34, .75, 3, e1, .5, .1, base=8.4); fy = caster(bd); add(bd, False)
front = lambda f, pts, off=0: [(x, f(x, z) - off, z) for x, z in pts]
def dashes(f, path, off=.05, l=.34, gap=.24, r=.055, side=0):  # hand-size stitches along a line
    q = resample(path, .06); s = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; x = .2; at = lambda v: (np.interp(v, s, q[:, 0]), np.interp(v, s, q[:, 1]))
    while x + l < s[-1]:
        a, m_, b = at(x), at(x + l / 2), at(x + l); add(tube('st', [(a[0], f(*a) + .02, a[1]), (m_[0], f(*m_) - off, m_[1]), (b[0], f(*b) + .02, b[1])], r, thr, res=2)); x += l + gap
def zipper(f, q, wd, off):  # tape, two rows of brass teeth
    tg = np.gradient(q, axis=0); tg /= np.linalg.norm(tg, axis=1)[:, None]; nr = np.c_[-tg[:, 1], tg[:, 0]]; vs, fs = [], []
    for i in range(len(q)):
        for a, o in ((-wd, -.06), (-wd * .97, .1), (-.3, .14), (.3, .14), (wd * .97, .1), (wd, -.06)): x, z = q[i] + nr[i] * a; vs.append((x, f(x, z) - o - off, z))
    for i in range(len(q) - 1):
        for j in range(5): a = i * 6 + j; fs.append((a, a + 1, a + 7, a + 6))
    add(mesh('tape', vs, fs, tapeM, smooth=False)); L = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; x_, n_ = 0, 0
    while x_ < L[-1]:
        c = np.array([np.interp(x_, L, q[:, 0]), np.interp(x_, L, q[:, 1])]); i = min(len(q) - 1, int(np.searchsorted(L, x_))); s = 1 if n_ % 2 else -1; a, b = c + nr[i] * .3 * s, c - nr[i] * .08 * s; add(tube('tooth', [(a[0], f(*a) - .24 - off, a[1]), (b[0], f(*b) - .26 - off, b[1])], .095, br, res=2)); x_ += .3; n_ += 1
    for sd in (-1, 1): dashes(lambda x, z: f(x, z) - off - .1, [tuple(q[i] + nr[i] * wd * .74 * sd) for i in range(0, len(q), 4)], .04, .26, .2, .042)
def pull(f, e, off, l=3.6, tilt=0):
    y = f(*e) - off - .3; R = Matrix.Rotation(math.pi / 2, 4, 'X'); add(rbox('slider', .95, 1.3, .42, .22, br, .12, 4)); trims[-1].matrix_world = T @ Matrix.Translation((e[0], y, e[1])) @ R
    add(tube('ring', [(e[0] + .3 * math.cos(a), y - .42, e[1] - .72 + .42 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 28, endpoint=False)], .09, br, True, 4)); o = rbox('tab', 1.05, l, .22, .4, hide2, .07, 4, hole=[(.2 * math.cos(a), l / 2 - .5 + .2 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 20, endpoint=False)]); trims.append(o); o.matrix_world = T @ Matrix.Translation((e[0], y - .3, e[1] - 1.1 - l / 2 + .45)) @ Matrix.Rotation(tilt, 4, 'Y') @ R
pth = resample(e1 + e1[:1], .5)[:-1].tolist(); add(tube('pipe', front(fy, pth, .06), .3, hide, True, 6)); dashes(fy, rr(29.8, 40.6, 8.3, 0, 24.4) + rr(29.8, 40.6, 8.3, 0, 24.4)[:1])
arc = sorted([p for p in rr(26.2, 36.0, 7.0, 0, 24.7) if p[1] > 30.5], key=lambda p: -math.atan2(p[1] - 26, p[0])); q = resample(arc, .3); zipper(fy, q[::-1] if q[0][0] < q[-1][0] and False else q, 1.15, .02); e = q[-1] if q[-1][0] > 0 else q[0]; pull(fy, e, .02)
dashes(fy, [(x, 8.9) for x in np.linspace(-17.4, 17.4, 90)]); pz = 12.2; e2 = rr(24.8, 17.2, 5.2, 0, pz)
pk = stuffed('pocket', 27.8, 7.8, 20, [cv], (0, -D / 2 - 1.0, pz), .36, .36, .4, 9, e2, .42, .04, 300, 200); py = caster(pk); add(pk, False); add(tube('ppipe', front(py, resample(e2 + e2[:1], .5)[:-1].tolist(), .05), .26, hide, True, 6)); dashes(py, rr(23.2, 15.6, 4.6, 0, pz) + rr(23.2, 15.6, 4.6, 0, pz)[:1])
zq = np.c_[np.linspace(-9.6, 9.6, 80), np.full(80, 16.9)]; zipper(py, zq, .95, .02); pull(py, (9.4, 16.9), .02, 3.0, .06)
hd = [(4.4 * math.sin(t), .4 - .3 * math.cos(t), H - .9 + 4.5 * max(0, math.cos(t)) ** .8) for t in np.linspace(-math.pi / 2, math.pi / 2, 60)]; add(tube('handle', hd, .62, hide, res=8))
for s in (-1, 1): add(rbox('hb', 2.2, 2.4, .3, .5, hide, .1, 4)); trims[-1].matrix_world = T @ Matrix.Translation((s * 4.4, .2, H - .55)) @ Matrix.Rotation(s * .1, 4, 'Y')
for s in (-1, 1):  # the padded straps come round from the back, then the webbing and its buckle
    pts = bez([(s * 11, 7.8, 41), (s * 17.6, 8.2, 36), (s * 21.0, 7.8, 27), (s * 21.0, 7.4, 17), (s * 19.4, 7.2, 10.5)]); inn = lambda i: (1, 0, .15); add(sweep('arm', pts, 5.0, 1.5, cv, inn), False)
    n = np.asarray(pts); tg = np.gradient(n, axis=0); tg /= np.linalg.norm(tg, axis=1)[:, None]; nm = np.c_[tg[:, 2], np.zeros(len(n)), -tg[:, 0]]
    for o_ in (-1, 1): add(tube('bind', [tuple(p) for p in n + nm * 2.42 * o_ + np.array([0, -.1, 0])], .3, hide, res=5))
    for o_ in (-1, 1):
        l_ = n + nm * 1.75 * o_ + np.array([0, -.74, 0]); sl = np.r_[0, np.cumsum(np.linalg.norm(np.diff(l_, axis=0), axis=1))]; x = .3
        while x + .36 < sl[-1]: g = lambda v: tuple(np.interp(v, sl, l_[:, c]) for c in range(3)); a, b = g(x), g(x + .36); add(tube('st', [a, (sum(z) / 2 - (.04 if c == 1 else 0) for c, z in enumerate(zip(a, b))), b] if False else [a, b], .055, thr, res=2)); x += .6
    web = bez([(s * 19.6, 7.0, 11.2), (s * 18.4, 6.8, 7), (s * 16.4, 6.2, 3.2)], 20); add(sweep('web', web, 2.5, .3, tapeM, inn)); b_ = web[9]; c_ = rbox('buckle', 3.3, 1.7, .35, .35, br, .12, 4, hole=[(x, z) for x, z in ((-1.25, -.45), (1.25, -.45), (1.25, .45), (-1.25, .45))]); trims.append(c_); c_.matrix_world = T @ Matrix.Translation((b_[0], b_[1] - .1, b_[2])) @ Matrix.Rotation(s * .28, 4, 'Y') @ Matrix.Rotation(math.pi / 2, 4, 'X')
fl = floor(T, 400); softbox(46, 1.2, .8, .95, elev=.8); render('pack' + suf)
for o in trims: o.is_holdout = True
fl.hide_render = True
if len(bd.data.materials) > 1:  # the leather base is not cloth either
    h = bpy.data.materials.new('hold'); h.use_nodes = True; h.node_tree.nodes.clear(); a, b = h.node_tree.nodes.new('ShaderNodeHoldout'), h.node_tree.nodes.new('ShaderNodeOutputMaterial'); h.node_tree.links.new(a.outputs[0], b.inputs[0]); bd.data.materials[1] = h
bpy.context.scene.cycles.samples = 16; bpy.context.scene.cycles.use_denoising = False; render('pack' + suf + '_m')
