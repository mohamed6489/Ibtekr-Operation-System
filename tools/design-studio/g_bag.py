# tote bag and apron, laid flat. usage: g_bag.py <tote|apron> <k> <colour> <suffix>
from cloth import *
os.environ.setdefault('EXPO', '-.25')
import pickle
name, k, col, suf = sys.argv[1], float(sys.argv[2]), sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else ''; SPP = int(os.environ.get('SPP', 48)); sim = os.path.join(OUT, f'bag_{name}.pkl')
M = dict(tote=dict(w=1200, h=1420), apron=dict(w=1200, h=1400))[name]; u, s = dict(tote=(3, .7), apron=(3, .68))[name]; cm = 1 / (u * 10 * s); X = lambda x, y: ((x - M['w'] / 2) * cm, (M['h'] / 2 - y) * cm)
def canvas_cloth(nm, c, rough=.95):  # heavy cotton: a visible weave with uneven threads
    m = fabric(nm, c, None, weave=260, weave_k=.03, rough=rough, sheen=.2, fuzz=.08); n = N(m); v = obj_coords(n, (1, 1, 1)); nor = n.b.inputs['Normal'].links[0].from_socket; hs = []
    for ax in (0, 1):
        mp = n.add('Mapping'); mp.inputs['Scale'].default_value = (.35, 14, 1) if ax else (14, .35, 1); n.ln(v, mp.inputs['Vector']); t = n.add('TexNoise'); t.inputs['Scale'].default_value = 1; t.inputs['Detail'].default_value = 3; n.ln(mp.outputs['Vector'], t.inputs['Vector']); hs.append(t.outputs['Fac'])
    a = n.add('Math'); a.operation = 'ADD'; n.ln(hs[0], a.inputs[0]); n.ln(hs[1], a.inputs[1]); b = n.bump(a.outputs[0], .7, .06, nor); n.ln(b.outputs['Normal'], n.b.inputs['Normal'])
    old = n.b.inputs['Base Color'].links[0].from_socket; mx = n.add('Mix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = .4; mr = n.add('MapRange'); mr.inputs['From Min'].default_value = .75; mr.inputs['From Max'].default_value = 1.25; mr.inputs['To Min'].default_value = .74; mr.inputs['To Max'].default_value = 1.1; n.ln(a.outputs[0], mr.inputs['Value']); n.ln(old, mx.inputs[6]); n.ln(mr.outputs['Result'], mx.inputs[7]); n.ln(mx.outputs[2], n.b.inputs['Base Color']); return m
def strap(path, w, z, m, th=.22, lift=.0, tilt=0, stitch=None, n=140):  # a flat woven strap that follows a path on the table
    q = resample(path, .3); L = len(q); t = np.gradient(q, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; nx = np.c_[-t[:, 1], t[:, 0]]; vs, fs = [], []; prof = [(-1, 0), (-1, .75), (-.93, 1), (.93, 1), (1, .75), (1, 0)]
    for i in range(L):
        zz = z(i / (L - 1)) if callable(z) else z
        for a, b in prof: vs.append((q[i][0] + nx[i][0] * a * w / 2, q[i][1] + nx[i][1] * a * w / 2, zz + b * th))
    for i in range(L - 1):
        for j in range(5): a = i * 6 + j; fs.append((a, a + 6, a + 7, a + 1))
    o = mesh('strap', vs, fs, m, smooth=False)
    if stitch:
        for sd in (-1, 1):
            e = q + nx * sd * (w / 2 - .28); d = np.r_[0, np.cumsum(np.hypot(*np.diff(e, axis=0).T))]; x = 0
            while x < d[-1] - .3: a, b = [(float(np.interp(v, d, e[:, 0])), float(np.interp(v, d, e[:, 1])), (z(float(np.interp(v, d, np.linspace(0, 1, L)))) if callable(z) else z) + th + .005) for v in (x, x + .26)]; tube('st', [a, b], .025, stitch, res=2); x += .42
    return o
if name == 'tote':
    A, B, C, D = X(168, 430), X(1032, 430), X(1046, 1330), X(154, 1330)
    segs = [('open', [(0, A[1]), B]), ('seam', [B, (C[0], C[1] + .8)]), ('seam', curve((C[0], C[1] + .8), (C[0], C[1] + .2), (C[0] - .2, C[1]), (C[0] - .8, C[1]), 6)), ('seam', [(C[0] - .8, C[1]), (0, C[1])])]; f = mirror(segs); h = 1.15
    F1 = [((-20, 6), (-12, 0), (-6, -9)), ((20, -4), (12, -9), (4, -13)), ((-19, -22), (-10, -26), (-2, -22)), ((18, -26), (11, -20), (8, -12)), ((-3, 6), (-5, -2), (-4, -10)), ((9, 5), (10, -3), (13, -10))]; lines = [(p, 1.0, 1.6) for p in F1]
    if not os.path.exists(sim):
        V, F, side = pattern(f, f, h=h, seed=4); co = settle(V, F, side, frames=int(os.environ.get('FR', 9)), start=folds(V, F, side, lines, wide=(.3, 10), box=((-24, 24), (-34, 16)), y0=-8, seed=6), bend=.6, stiff=20, mass=.4); pickle.dump((V, F, side, co), open(sim, 'wb'))
    V, F, side, co = pickle.load(open(sim, 'rb')); reset(SPP); P = frame(M, u, s, k, z=.6); m = canvas_cloth('canvas', col); th = mat('thr', col if suf else '#FFFFFF', rough=.8); hm = Paint((-24, -34), (24, 16), 26); top = A[1]
    for y in (3.0, 3.35): hm.dash([(-21, top - y), (21, top - y)], .09, -1)
    hm.line([(-22, top - 3.2), (22, top - 3.2)], .12, -.8)
    for x in (B[0], -B[0]): sg = 1 if x > 0 else -1; hm.dash([(x - .5 * sg, top), (C[0] * sg - .5 * sg, C[1])], .09, -.8)
    for sx in (-1, 1):  # the crossed stitching that holds the handles
        cx = sx * 10.6
        for p in ([(cx - .8, top - .4), (cx + .8, top - .4), (cx + .8, top - 2.6), (cx - .8, top - 2.6), (cx - .8, top - .4)], [(cx - .8, top - .4), (cx + .8, top - 2.6)], [(cx + .8, top - .4), (cx - .8, top - 2.6)]): hm.dash(p, .1, -1.2)
    hm.blur(.035); im = hm.image('h', 2); t = N(m); tx = t.add('TexCoord'); ti = t.add('TexImage'); ti.image = im[0]; ti.interpolation = 'Cubic'; t.ln(tx.outputs['UV'], ti.inputs['Vector']); b = t.bump(ti.outputs['Color'], 1, .28, t.b.inputs['Normal'].links[0].from_socket); t.ln(b.outputs['Normal'], t.b.inputs['Normal'])
    split(V, F, side, co, m, hm.uv(V), 'bag', 1); hp = lambda y0, dx, r_: curve((-10.6 + dx, top + y0), (-11.4 + dx, top + 13), (-6 + dx, top + r_), (dx, top + r_), 40) + curve((dx, top + r_), (6 + dx, top + r_), (11.4 + dx, top + 13), (10.6 + dx, top + y0), 40)[1:]
    strap(hp(-1, .35, 17.0), 2.3, .05, m, .22); strap(hp(-2.8, 0, 17.9), 2.3, lambda t: .62 - .3 * math.sin(math.pi * t) ** .35 if .02 < t < .98 else .62, m, .22)
    main = ('bag', 'strap')
else:
    A = [X(440, 150), X(760, 150)]; cur = curve(X(760, 150), X(790, 330), X(850, 470), X(1000, 560), 40); lo = curve(X(1000, 560), X(1024, 800), X(1026, 1040), X(1010, 1270), 40); half = [('open', [(0, A[1][1] - .3), A[1]]), ('open', cur), ('open', lo), ('open', curve(X(1010, 1270), X(1008, 1300), X(1000, 1302), X(978, 1302), 8)), ('open', [X(978, 1302), (0, X(0, 1316)[1])])]; f = mirror(half)
    lines = [(p, .85, 1.9) for p in (((-17, -28), (-12, -14), (-15, 2)), ((16, -28), (13, -12), (17, 4)), ((-6, 24), (-9, 14), (-5, 4)), ((7, 22), (5, 12), (10, 5)), ((9, -30), (7, -20), (10, -14)))]
    if not os.path.exists(sim):
        V, F, side = pattern(f, f, h=1.1, seed=8); keep = side > 0; ix = np.cumsum(keep) - 1; F = [[int(ix[i]) for i in q] for q in F if all(keep[i] for i in q)]; V = V[keep]; side = np.ones(len(V), int); co = folds(V, F, side, lines, wide=(.42, 9), box=((-24, 24), (-34, 30)), y0=0, seed=9); pickle.dump((V, F, side, co), open(sim, 'wb'))
    V, F, side, co = pickle.load(open(sim, 'rb')); reset(SPP); P = frame(M, u, s, k, z=.4); m = canvas_cloth('canvas', col); hm = Paint((-24, -34), (24, 30), 24)
    edge = lambda sx: [(sx * x, y) for x, y in curve(X(760, 150), X(790, 330), X(850, 470), X(1000, 560), 60) + lo[1:]]
    for sx in (1, -1): hm.dash(offset(resample(edge(sx), .3), -1.1 * sx), .1, -1); hm.line(offset(resample(edge(sx), .3), -1.2 * sx), .1, -.6)
    for y, w in ((A[1][1] - 1.4, 7.0), (X(0, 1302)[1] + 1.4, 18.8)): hm.dash([(-w, y), (w, y)], .1, -1)
    hm.blur(.035); im = hm.image('h', 2); t = N(m); tx = t.add('TexCoord'); ti = t.add('TexImage'); ti.image = im[0]; ti.interpolation = 'Cubic'; t.ln(tx.outputs['UV'], ti.inputs['Vector']); b = t.bump(ti.outputs['Color'], 1, .3, t.b.inputs['Normal'].links[0].from_socket); t.ln(b.outputs['Normal'], t.b.inputs['Normal'])
    o = mesh('bag', co, F, m, uv=hm.uv(V)); so = o.modifiers.new('t', 'SOLIDIFY'); so.thickness = .16; finish(o, 1); g = canvas_cloth('green', '#0B5A46', .85); st = mat('thr2', '#D9C79C', rough=.8)
    a, b_ = X(462, 178), X(738, 178); strap(curve(a, X(420, 40), X(500, -24), X(600, -24), 40) + curve(X(600, -24), X(700, -24), X(780, 40), b_, 40)[1:], 1.6, lambda t: .3 if .04 < t < .96 else .55, g, .2, stitch=st)
    for sx in (1, -1): f_ = lambda x, y: (sx * X(x, y)[0], X(x, y)[1]); strap(curve(f_(985, 588), f_(1090, 610), f_(1120, 690), f_(1100, 800), 40) + curve(f_(1100, 800), f_(1084, 890), f_(1130, 960), f_(1118, 1060), 40)[1:], 1.5, .22, g, .2, stitch=st)
    c = X(600, 1078); pw, ph = 420 * cm, 236 * cm; z0 = float(np.percentile(co[(abs(co[:, 0]) < 9) & (abs(co[:, 1] - c[1]) < 6)][:, 2], 96)) + .06; rbox('pocket', pw, ph, .16, 1.2, m, .06, 4, (*c, z0)); rbox('hem', pw + .02, 34 * cm, .2, .5, g, .06, 4, (c[0], c[1] + ph / 2 - 17 * cm, z0 + .02))
    for q in ([(-pw / 2 + .35, ph / 2 - 1.9), (-pw / 2 + .35, -ph / 2 + 1), (-pw / 2 + 1, -ph / 2 + .35), (pw / 2 - 1, -ph / 2 + .35), (pw / 2 - .35, -ph / 2 + 1), (pw / 2 - .35, ph / 2 - 1.9)], [(0, ph / 2 - 1.9), (0, -ph / 2 + .3)], [(-pw / 2 + .4, ph / 2 - 1.35), (pw / 2 - .4, ph / 2 - 1.35)]):
        e = resample(q, .05); d = np.r_[0, np.cumsum(np.hypot(*np.diff(e, axis=0).T))]; x = 0
        while x < d[-1] - .3: p, r_ = [(float(np.interp(v, d, e[:, 0])) + c[0], float(np.interp(v, d, e[:, 1])) + c[1], z0 + .17 + (.055 if q[0][1] > ph / 2 - 1.5 else 0)) for v in (x, x + .26)]; tube('st', [p, r_], .028, st, res=2); x += .42
    main = ('bag', 'pocket')
catcher(-.45, 600); softbox(56, 1.5, .5, .62, elev=.52); render(name + suf)
for q in bpy.data.objects:
    if q.name.startswith('floor'): q.hide_render = True
bpy.context.scene.cycles.samples = 12; bpy.context.scene.cycles.use_denoising = False; render(name + suf + '_m')
