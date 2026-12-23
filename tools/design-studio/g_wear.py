# baby bodysuit and hoodie, laid flat like the T-shirt. usage: g_wear.py <baby|hood> <k> <colour> <suffix> [back]
from cloth import *
os.environ.setdefault('EXPO', '-.25')
import pickle
name, k, col, suf = sys.argv[1], float(sys.argv[2]), sys.argv[3], sys.argv[4]; suf = '' if suf == '-' else suf; back = len(sys.argv) > 5 and sys.argv[5] == 'back'; tag = name + ('-back' if back else ('-front' if name == 'hood' else '')); SPP = int(os.environ.get('SPP', 40)); sim = os.path.join(OUT, f'wear_{tag}.pkl'); FR = int(os.environ.get('FR', 14 if name == 'baby' else 9))
both = lambda p: [list(p), [(-x, y) for x, y in p]]
def bump_from(m, P, dist, strength=1):
    im = P.image('h', 2); t = N(m); tx = t.add('TexCoord'); ti = t.add('TexImage'); ti.image = im[0]; ti.interpolation = 'Cubic'; t.ln(tx.outputs['UV'], ti.inputs['Vector']); b = t.bump(ti.outputs['Color'], strength, dist, t.b.inputs['Normal'].links[0].from_socket); t.ln(b.outputs['Normal'], t.b.inputs['Normal'])
def ribs(P, a, b, w, n, v=-1):  # vertical ribs between two parallel lines a and b (points matched one to one)
    A, B = resample(a, 1e9 if False else .01), None
def patch(name, outline, z, m, uv=None, h=.7, thick=.12, seed=1):  # one layer cut to an outline, its height from a function of the flat point
    seg = [('open', outline)]; V, F, side = pattern(seg, seg, h=h, seed=seed); keep = side > 0; ix = np.cumsum(keep) - 1; F = [[int(ix[i]) for i in q] for q in F if all(keep[i] for i in q)]; V = V[keep]; co = np.c_[V, [z(x, y) for x, y in V]]; o = mesh(name, co, F, m, uv=uv(V) if uv else V * .02)
    if thick: so = o.modifiers.new('t', 'SOLIDIFY'); so.thickness = thick; so.offset = -1
    finish(o, 1); return o
if name == 'baby':
    M = dict(w=1200, h=1320); u, s = 4, .57; cm = 1 / (u * 10 * s); X = lambda x, y: ((x - 600) * cm, (660 - y) * cm)
    NK, SH, ST, SB, UA, HP, CR = X(724, 176), X(905, 232), X(1052, 462), X(902, 556), X(852, 492), X(866, 930), X(672, 1204)
    nk = curve((0, X(0, 262)[1]), (X(660, 0)[0], X(0, 262)[1]), (X(712, 0)[0], X(0, 220)[1]), NK, 30); nb = curve((0, X(0, 196)[1]), (X(660, 0)[0], X(0, 196)[1]), (X(700, 0)[0], X(0, 190)[1]), NK, 30); leg = curve(HP, X(780, 962), X(700, 1040), CR, 40)
    half = lambda n: [('open', n), ('seam', [NK, SH]), ('seam', curve(SH, X(960, 270), X(1010, 370), ST)), ('open', [ST, SB]), ('seam', curve(SB, X(880, 520), X(864, 500), UA, 10)), ('seam', curve(UA, X(846, 640), X(850, 800), HP)), ('open', leg), ('open', [CR, (0, CR[1] - .15)])]
    if not os.path.exists(sim):
        f, b = mirror(half(nk)), mirror(half(nb)); V, F, side = pattern(f, b, h=.62, seed=5); L = []
        for sg in (1, -1): q = lambda *p: [(sg * (x - 600) * cm, (660 - y) * cm) for x, y in p]; L += [(q((846, 500), (770, 440), (700, 420)), .8, 1.0), (q((848, 520), (780, 560), (720, 640)), .85, 1.1), (q((846, 640), (800, 740), (810, 860)), .7, 1.2), (q((840, 900), (760, 900), (690, 980)), .75, 1.1), (q((960, 330), (930, 400), (905, 470)), .55, .9)]
        co = settle(V, F, side, frames=FR, start=folds(V, F, side, L, wide=(.16, 8), box=((-24, 24), (-29, 26)), y0=6, seed=4), bend=.25, thick=.1); pickle.dump((V, F, side, co), open(sim, 'wb'))
    V, F, side, co = pickle.load(open(sim, 'rb')); reset(SPP); P = frame(M, u, s, k, z=.5); H = Paint((-24, -29), (24, 26), 36)
    def binding(p, d, w, v):  # a folded band sewn round an edge
        q = resample(p, .2); sg = 1 if d > 0 else -1; H.line(offset(q, d), .1, v); H.dash(offset(q, d + sg * .22), .07, -.8)
    for sg, p in zip((1, -1), both(nk)): binding(p, -.75 * sg * (1 if p[-1][0] * sg > 0 else -1) if False else (.75 if sg < 0 else -.75) * -1 * -1, .1, -1.5)
    for sg, p in zip((1, -1), both(leg)): binding(p, -.8 * sg, .1, -1.5)
    for sg, p in zip((1, -1), both([ST, SB])): binding(p, -.8 * sg, .1, -1.4)
    lap = curve(X(724, 176), X(742, 262), X(800, 318), X(868, 330), 40)  # the shoulder flap that lets the neck stretch
    for sg, p in zip((1, -1), both(lap)): H.line(p, .16, -1.7); H.dash(offset(resample(p, .2), .55 * sg), .07, -.9); H.line(offset(resample(p, .2), .42 * sg), .06, -.8)
    for sg, p in zip((1, -1), both(curve(SH, X(878, 300), X(858, 400), UA, 40))): H.line(p, .12, -1.2)
    H.dash([(-CR[0] - .6, CR[1] + 1.75), (CR[0] + .6, CR[1] + 1.75)], .07, -1); H.blur(.035); m = fabric('jersey', col, None, weave=420, weave_k=.02); bump_from(m, H, .3); split(V, F, side, co, m, H.uv(V), 'b', 1)
    sn = mat('snap', '#F2EEE6', rough=.25, coat=.6)
    for x in (-52, 0, 52): a = X(600 + x, 1180); z = float(np.interp(a[0], *(lambda q: (q[:, 0][np.argsort(q[:, 0])], q[:, 2][np.argsort(q[:, 0])]))(co[(side >= 0) & (abs(co[:, 1] - a[1]) < .7)]))) if len(co[(side >= 0) & (abs(co[:, 1] - a[1]) < .7)]) > 3 else .4; o = lathe('sn', smooth_prof([(0, .1), (.2, .1), (.26, .16), (.36, .16), (.42, .08), (.42, 0)], .05, 5), sn, 40); o.location = (*a, z + .03)
    grp = ('b1', 'b-1')
else:
    M = dict(w=1500, h=1560); W_ = 104.; cm = W_ / 1500; u, s = 4, 1 / (cm * 40); Y = lambda y: y - 41.0  # real size, the frame 104 cm wide
    p_ = lambda x, y: (x, Y(y)); NK, SH, CO, CI, UA, HM = p_(9.6, 68.4), p_(22.5, 64.6), p_(45.6, 13.2), p_(36.2, 9.6), p_(27.2, 46.5), p_(25.6, 6.0)
    front = curve((0, Y(60.4)), (4.6, Y(60.4)), (8.4, Y(64.2)), NK, 30); backn = curve((0, Y(66.8)), (5, Y(66.8)), (8.6, Y(67.2)), NK, 30); out = curve(SH, p_(30.5, 61.5), p_(36.2, 48), CO, 60); inn = curve(CI, p_(33.6, 24), p_(30.6, 36), UA, 50); sd = curve(UA, p_(27.0, 32), p_(27.4, 18), HM, 40)
    half = lambda n: [('open', n), ('seam', [NK, SH]), ('seam', out), ('open', [CO, CI]), ('seam', inn), ('seam', sd), ('seam', [HM, p_(24.2, .6)]), ('open', [p_(24.2, .6), (0, Y(.2))])]
    if not os.path.exists(sim):
        f, b = mirror(half(backn if back else front)), mirror(half(front if back else backn)); V, F, side = pattern(f, b, h=1.05, seed=6 + back); L = []; r = np.random.default_rng(21 + back); j = lambda a: float(r.uniform(-a, a))
        for sg in (1, -1):
            q = lambda *p: [(sg * (x + j(.7)), Y(y) + j(.9)) for x, y in p]
            L += [(q((27, 46.5), (20.5, 52), (14, 56)), 1.15, 1.3), (q((27, 45), (19.5, 43), (13.5, 39)), 1.15, 1.4), (q((26.5, 43), (23.2, 33), (22, 20)), 1.2, 1.5), (q((29, 46), (31.5, 52), (31, 59)), .9, 1.1), (q((32, 38), (35.5, 42), (38.5, 41)), 1.1, 1.1), (q((33, 31), (36.5, 35.5), (40, 34)), 1.0, 1.1), (q((35, 22), (39.5, 26), (43, 23)), 1.05, 1.1), (q((36, 16), (40, 18.5), (44.4, 17)), .6, 1.0), (q((20, 7), (18.5, 15), (20.5, 24)), .95, 1.4)]
        L += [([(5 + j(2), Y(6.4)), (3, Y(12)), (6, Y(19))], .9, 1.4), ([(-9 + j(2), Y(6.4)), (-10, Y(12)), (-7, Y(18))], .9, 1.4)]
        co = settle(V, F, side, frames=FR, start=folds(V, F, side, L, wide=(.26, 13), box=((-50, 50), (-44, 32)), y0=Y(45), seed=8), bend=.5, thick=.24, mass=.45); pickle.dump((V, F, side, co), open(sim, 'wb'))
    V, F, side, co = pickle.load(open(sim, 'rb')); reset(SPP); P = frame(M, u, s, k, z=1); H = Paint((-50, -44), (50, 32), 26); c2 = lambda a, b, t: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
    for sg in (1, -1):
        for i in range(74): x = -24.6 + 49.2 * i / 73; H.line([(x, Y(.2)), (x * 1.03, Y(5.8))], .3, -.55) if sg > 0 else None  # the ribbed hem and cuffs
        at_ = lambda p, d: (lambda q, L: (float(np.interp(d, L, q[:, 0])), float(np.interp(d, L, q[:, 1]))))(np.array(p), np.r_[0, np.cumsum(np.hypot(*np.diff(np.array(p), axis=0).T))]); a0, a1 = at_(out[::-1], 6.4), at_(inn, 6.4)
        for i in range(17): t = i / 16; H.line([(sg * c2(CO, CI, t)[0], c2(CO, CI, t)[1]), (sg * c2(a0, a1, t)[0], c2(a0, a1, t)[1])], .24, -.55)
        H.line([(sg * a0[0], a0[1]), (sg * a1[0], a1[1])], .28, -2.2); H.dash([(sg * (a0[0] - .3), a0[1] + .5), (sg * (a1[0] - .3), a1[1] + .5)], .1, -1)
        arm = curve(SH, p_(20.8, 58), p_(21.6, 51), UA, 50); q = [(sg * x, y) for x, y in arm]; H.line(q, .26, -1.9); H.dash(offset(resample(q, .3), .45 * sg), .1, -1)
    H.line([(-25.8, Y(5.9)), (25.8, Y(5.9))], .3, -2.2); H.dash([(-25.6, Y(6.5)), (25.6, Y(6.5))], .1, -1)
    zt = BVHTree.FromPolygons([tuple(v) for v in co], [f for f in F if all(side[i] in (0, 1) for i in f)]); hit = lambda x, y, d=.9: (lambda r_: r_[0].z if r_[0] else d)(zt.ray_cast(Vector((x, y, 30)), Vector((0, 0, -1))))
    m = fabric('fleece', col, None, weave=300, weave_k=.035, rough=.95, sheen=.45, fuzz=.05); H.blur(.05); bump_from(m, H, .5); split(V, F, side, co, m, H.uv(V), 'b', 1); dim = lambda c, q: '#' + ''.join('%02x' % round(int(c[i:i + 2], 16) * q) for i in (1, 3, 5)); m2 = fabric('fleece2', dim(col, .74), None, weave=9, weave_k=.03, rough=.95, sheen=.45, fuzz=.05)
    outer = curve((-9.4, Y(65.5)), (-17.5, Y(72)), (-15.5, Y(91)), (0, Y(91.6)), 46) + curve((0, Y(91.6)), (15.5, Y(91)), (17.5, Y(72)), (9.4, Y(65.5)), 46)[1:]
    if back:  # the hood lies down over the back
        hd = curve((-10.6, Y(69)), (-14.6, Y(60)), (-9.5, Y(45.5)), (0, Y(45)), 46) + curve((0, Y(45)), (9.5, Y(45.5)), (14.6, Y(60)), (10.6, Y(69)), 46)[1:]; top = curve((10.6, Y(69)), (6, Y(73.5)), (-6, Y(73.5)), (-10.6, Y(69)), 30)[1:-1]; ol = hd + top; ed = resample(ol + ol[:1], .5)
        dist = lambda x, y: float(np.min(np.hypot(ed[:, 0] - x, ed[:, 1] - y))); Hh = Paint((-20, Y(40)), (20, Y(80)), 26); Hh.line([(0, Y(45)), (0, Y(73))], .24, -2); [Hh.dash([(d, Y(45.4)), (d, Y(72.6))], .1, -1) for d in (-.45, .45)]; Hh.blur(.05); mh = fabric('fl3', col, None, weave=120, weave_k=.035, rough=.95, sheen=.45, fuzz=.05); bump_from(mh, Hh, .5)
        patch('b_hood', ol, lambda x, y: 1.3 + 2.6 * min(1, dist(x, y) / 5.2) ** .55 + .5 * noise.noise(Vector((x * .16, y * .16, 3))) * min(1, dist(x, y) / 3) + .9 * math.exp(-((y - Y(60)) / 2.2) ** 2) * math.exp(-(x / 8) ** 2) * -.5, mh, Hh.uv, .8, .3, 5)
    else:
        op = curve((-3.2, Y(60.2)), (-9.4, Y(67)), (-9.6, Y(85.4)), (0, Y(86)), 46) + curve((0, Y(86)), (9.6, Y(85.4)), (9.4, Y(67)), (3.2, Y(60.2)), 46)[1:]; ox = resample(outer, .4); iq = resample(op, .4); de = lambda q, x, y: float(np.min(np.hypot(q[:, 0] - x, q[:, 1] - y)))
        patch('b_in', outer + [(0, Y(62))], lambda x, y: .45 + .35 * math.sin(x * .5) * .3, m2, None, .9, .2, 3); Hh = Paint((-20, Y(55)), (20, Y(96)), 26); Hh.line(offset(iq, -1.9), .16, -1.7); Hh.dash(offset(iq, -2.2), .1, -1); Hh.dash(offset(iq, -.5), .08, -.7); Hh.blur(.05); mh = fabric('fl3', col, None, weave=120, weave_k=.035, rough=.95, sheen=.45, fuzz=.05); bump_from(mh, Hh, .5)
        cs = [(-9.4, Y(65.5)), *outer[1:-1], (9.4, Y(65.5)), (4.6, Y(59.2)), *reversed(op), (-4.6, Y(59.2))]
        patch('b_rim', cs, lambda x, y: .75 + 2.5 * math.sin(math.pi * min(1, max(0, de(iq, x, y) / max(.01, de(iq, x, y) + de(ox, x, y))))) ** .7 + .75 * math.exp(-de(iq, x, y) / 1.2) + .3 * noise.noise(Vector((x * .2, y * .2, 7))) + (hit(x, y) - .4 if y < Y(66) else 0) * .8, mh, Hh.uv, .7, .35, 7)
        pk = [(-9.4, Y(27)), (9.4, Y(27)), (16.4, Y(12.4)), (16.4, Y(7.2)), (-16.4, Y(7.2)), (-16.4, Y(12.4))]; Hp = Paint((-20, Y(4)), (20, Y(30)), 26); e = resample(pk + pk[:1], .3)
        for d in (.5, .85): Hp.dash(offset(e, -d), .1, -1)
        for sg in (1, -1): Hp.line([(sg * 9.4, Y(27)), (sg * 16.4, Y(12.4))], .7, .5)
        Hp.blur(.05); mp = fabric('fl4', col, None, weave=120, weave_k=.035, rough=.95, sheen=.45, fuzz=.05); bump_from(mp, Hp, .45); patch('b_pocket', pk, lambda x, y: hit(x, y) + .3 + .7 * math.sin(math.pi * min(1, max(0, (Y(27) - y) / 19.8))) * math.exp(-(x / 13) ** 4), mp, Hp.uv, .8, .25, 9)
        cd = mat('cord', '#F4EFE4' , rough=.8); tip = metal('tip', '#CFCDC6', .25)
        for sg, ln in ((1, 15.5), (-1, 14.2)):
            a = (sg * 4.2, Y(60.6)); pts = curve(a, (sg * 5.4, a[1] - 4), (sg * 3.4, a[1] - 9), (sg * 4.6, a[1] - ln), 60); z = [hit(x, y) + .28 for x, y in pts]; z[:12] = list(np.linspace(z[0] + 1.5, z[12], 12)); tube('b_cord', [(x, y, q) for (x, y), q in zip(pts, z)], .27, cd, res=6)
            t = pts[-1]; tube('b_tip', [(t[0], t[1] + .2, z[-1]), (t[0] + sg * .06, t[1] - 1.9, z[-1])], .3, tip); e_ = lathe('b_eye', smooth_prof([(.3, 0), (.3, .12), (.62, .12), (.66, 0)], .05, 4), tip, 40); e_.location = (a[0], a[1], z[0] + .12)
    grp = ('b',)
catcher(-.25, 600); softbox(46 if name == 'baby' else 82, 1.5, .5, .62, elev=.52); render(tag + suf)
for q in bpy.data.objects:
    if q.name.startswith('floor'): q.hide_render = True
bpy.context.scene.cycles.samples = 12; bpy.context.scene.cycles.use_denoising = False; render(tag + suf + '_m')
