# more flat goods from straight above. usage: p_hard2.py <name> <k> <print colour: w|k> [variant]
from studio import *
name, k, pr = sys.argv[1], float(sys.argv[2]), sys.argv[3]; var = sys.argv[4] if len(sys.argv) > 4 else ''; tag = name + (f'-{var}' if var else '') + ('_k' if pr == 'k' else '')
PC = '#FFFFFF' if pr == 'w' else '#000000'
def printed(rough=.5, coat=0, spec=.4, grain=0, scale=9): return paper('print', PC, rough, grain, scale) if grain else mat('print', PC, rough=rough, coat=coat, coat_rough=.03, spec=spec)
def slab(P, x, y, w, h, t, r, m, z=0, bev=.06, hole=None, seg=4): cm = P.cm; a = P(x + w / 2, y + h / 2); return rbox('s', w * cm, h * cm, t, max(.001, r * cm), m, bev, seg, (*a, z), 12, hole)
def sheet(P, x, y, w, h, z, m, bow=0, hinge='r', n=40, t=.03, lift=0):  # a leaf of paper that rises towards its free edge
    vs, fs, cm = [], [], P.cm; x0, y0 = P(x, y); x1, y1 = P(x + w, y + h)
    for j in range(n + 1):
        for i in range(n + 1):
            a = i / n; d = (1 - a) if hinge == 'r' else a; vs.append((x0 + (x1 - x0) * a, y0 + (y1 - y0) * j / n, z + bow * d ** 1.7 + lift * math.sin(math.pi * d) ** 2))
    for j in range(n):
        for i in range(n): q = j * (n + 1) + i; fs.append((q, q + n + 1, q + n + 2, q + 1))
    return mesh('leaf', vs, fs, m)  # paper has no thickness worth drawing: a crisp edge and its shadow
def tray():
    reset(48); P = frame(dict(w=1500, h=960), 3, 1, k, z=.7); cm = P.cm; w = wood('walnut', ('#4A2D18', '#7A4E2B', '#9C6A3E', '#B98352'), rough=.42, scale=.5, coat=.18, seed=7.7)
    c = P(750, 470); R = lambda x, y, ww, h, r: [(q[0], q[1]) for q in rect_pts(P, x, y, ww, h, r, c)]
    prism('frame', R(60, 44, 1380, 852, 76), 3.0, w, .28, 6, (*c, 0), [R(168, 118, 1164, 704, 22), R(92, 380, 46, 180, 22), R(1362, 380, 46, 180, 22)]); slab(P, 150, 100, 1200, 740, .7, 6, printed(.32, .25), 0, .01); catcher(0, 400); softbox(46)
def rect_pts(P, x, y, w, h, r, c, n=12):
    cm = P.cm; a = P(x + w / 2, y + h / 2); W, H, r = w * cm, h * cm, r * cm; o = []
    for cx, cy, a0 in ((W / 2 - r, H / 2 - r, 0), (-W / 2 + r, H / 2 - r, 90), (-W / 2 + r, -H / 2 + r, 180), (W / 2 - r, -H / 2 + r, 270)):
        for i in range(n + 1): t = math.radians(a0 + 90 * i / n); o.append((a[0] - c[0] + cx + r * math.cos(t), a[1] - c[1] + cy + r * math.sin(t)))
    return o
def card():
    reset(48); P = frame(dict(w=780, h=990), 5, 1, k, z=.1); p = printed(.72, grain=.04); q = paper('in', '#FBF7EF', .75, .04)
    if var in ('front', 'back'): h = 'r' if var == 'front' else 'l'; sheet(P, 90, 66, 600, 840, .03, q, .12, h); sheet(P, 90, 66, 600, 840, .1, p, 1.15, h)
    else:
        l = var == 'left'; sheet(P, 90, 66, 600, 840, .06, p, .55, 'r' if l else 'l'); sheet(P, 690 if l else -510, 66, 600, 840, .06, q, .55, 'l' if l else 'r')
    catcher(0, 200); softbox(20)
def key():
    reset(64); P = frame(dict(w=1040, h=560), 12, 1, k, z=.34); st = metal('steel', '#D5D7DB', .16); slab(P, 360, 80, 640, 400, .3, 62, st, 0, .05, seg=6); slab(P, 380, 100, 600, 360, .06, 46, printed(.12, .9), .285, .025, seg=6); cm = P.cm; c = P(146, 280)
    for z, a in ((.12, 0), (.2, 16)): r = 100 * cm; o = tube('ring', [(c[0] + r * math.cos(t), c[1] + r * math.sin(t), z + .03 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 120, False)], .062, st, True)
    for i, x in enumerate((255, 300, 345)):
        q = P(x, 280); a, b = 30 * cm, 15 * cm; flat = i % 2 == 0; tube('lk', [(q[0] + a * math.cos(t), q[1] + (b * math.sin(t) if flat else 0), .16 + (0 if flat else b * math.sin(t))) for t in np.linspace(0, 2 * math.pi, 48, False)], .035, st, True)
    catcher(0, 60); softbox(8.5)
def box():
    reset(48)
    if var == 'lid': P = frame(dict(w=1200, h=940), 4, 1, k, z=4.6); slab(P, 106, 78, 988, 684, 3.4, 8, paper('kraft', '#F3ECDF', .7, .03), 0, .05); slab(P, 100, 70, 1000, 700, 2.0, 8, printed(.5, grain=.03), 2.6, .07)
    else:
        P = frame(dict(w=1200, h=940), 4, 1, k, z=.12); kr = paper('kraft', '#C6A074', .85, .12, 6); c = P(600, 420); R = lambda *a: rect_pts(P, *a, c, 6); prism('wall', R(76, 46, 1048, 748, 14), 3.2, kr, .05, 3, (*c, 0), [R(98, 68, 1004, 704, 3)]); slab(P, 90, 60, 1020, 720, .12, 2, printed(.55, grain=.03), 0, .01)
    catcher(0, 300); softbox(34)
def nb():
    reset(56); P = frame(dict(w=900, h=1170), 3.4, 1, k, z=1.9); cm = P.cm; le = leather('le', '#6E3B1C', .95, .5, .4); pg = paper('pages', '#EFE6D3', .9, .2, 20); slab(P, 128, 74, 640, 1012, 1.25, 10, pg, .3, .05); slab(P, 120, 60, 670, 1040, .3, 34, le, 0, .1); slab(P, 120, 60, 670, 1040, .34, 34, le, 1.56, .14, seg=6)
    th = mat('thread', '#D9B98C', rough=.7); c = P(418, 580); pts = rect_pts(P, 140, 80, 556, 1000, 24, c); pts = np.array(pts + pts[:1]); L = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]; t = 0
    while t < L[-1]: a, b = [(np.interp(x, L, pts[:, 0]) + c[0], np.interp(x, L, pts[:, 1]) + c[1]) for x in (t, min(L[-1], t + .46))]; m_ = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); tube('st', [(*a, 1.87), (*m_, 1.94), (*b, 1.87)], .042, th, res=2); t += .8
    slab(P, 714, 58, 7, 1044, .06, 1, mat('groove', '#2A1408', rough=.8), 1.87, .01); el = mat('band', '#1d1510', rough=.8); slab(P, 168, 52, 20, 1056, .12, 2, el, 1.86, .04); rb = mat('rib', '#8E1F33', rough=.45, sheen=.4); slab(P, 622, 1060, 24, 96, .05, 1, rb, .5, .01); catcher(0, 300); softbox(36)
def canvas_():
    w, h = dict(p=(700, 940), l=(1000, 720), q=(860, 860))[var]; reset(48); P = frame(dict(w=w + 200, h=h + 200), 2.3, 1, k, z=3.6); m = printed(.85); n = N(m); v = obj_coords(n); a = n.add('TexWave'); a.bands_direction = 'X'; a.inputs['Scale'].default_value = 2.6; b = n.add('TexWave'); b.bands_direction = 'Y'; b.inputs['Scale'].default_value = 2.6
    [n.ln(v, q.inputs['Vector']) for q in (a, b)]; mx = n.add('Math'); mx.operation = 'ADD'; n.ln(a.outputs['Fac'], mx.inputs[0]); n.ln(b.outputs['Fac'], mx.inputs[1]); bp = n.bump(mx.outputs[0], .35, .03); n.ln(bp.outputs['Normal'], n.b.inputs['Normal']); slab(P, 90, 80, w, h, 3.6, 5, m, 0, .16, seg=5); catcher(0, 600); softbox(52)
def cal():
    reset(56); P = frame(dict(w=770, h=1040), 3, 1, k, z=.35); q = paper('p', '#FFFFFF' if pr == 'w' else '#FFFFFF', .7, .03)
    for i in range(7): sheet(P, 70 + (i % 3 - 1) * .7, 100 + i * .55, 630, 891, .02 + i * .045, q, 0, t=.02, n=14)
    sheet(P, 70, 100, 630, 891, .34, printed(.62, grain=.03), 0, t=.02, n=30); catcher(0, 300); softbox(34)
def wires(P, xs, y, r, m, wire=.05, holes=True):  # a wire-o binding across the top
    cm = P.cm; dark = mat('hole', '#2a261d', rough=1)
    for x in xs:
        for d in (-3.2, 3.2):
            c = P(x + d, y); R = r * cm; pts = [(c[0], c[1] + R * .9 * math.cos(t) + R * .62, .2 + R * .95 * math.sin(t) + .1) for t in np.linspace(-.35, math.pi + .35, 26)]; tube('w', pts, wire, m, res=4)
        if holes: o = rbox('h', 13 * cm, 11 * cm, .012, 3 * cm, dark, .002, 1, (*P(x, y + 6), .36))
def ring_over():
    reset(56); P = frame(dict(w=770, h=1040), 3, 1, k, z=.35); m = metal('wire', '#E9E7E2', .25); wires(P, [92 + i * 29.3 for i in range(21)], 112, 21, m); c = P(385, 96); cm = P.cm; tube('hook', [(c[0] + x * cm, c[1] + y * cm, .55) for x, y in ((-120, 0), (-34, 0), (-26, 6), (-20, 26), (0, 44), (20, 26), (26, 6), (34, 0), (120, 0))], .06, m, res=5); catcher(.35, 300); softbox(34)
def memo():
    reset(48); P = frame(dict(w=1240, h=960), 5, 1, k, z=.22); m = printed(.38, .15); b = paper('board', '#FBF8F1', .6, .02); import random; rn = random.Random(4)
    for i in range(12): x, y = 60 + 125 + (i % 4) * 290, 60 + 125 + (i // 4) * 295; slab(P, x - 135, y - 135, 270, 270, .22, 26, b, rn.uniform(0, .01), .05, seg=5); slab(P, x - 125, y - 125, 250, 250, .015, 18, m, .222, .004)
    catcher(0, 200); softbox(26)
def album():
    reset(56); P = frame(dict(w=960, h=950), 4, 1, k, z=2.4); li = None
    if var == 'cover':
        m = printed(.9); n = N(m); v = obj_coords(n); a = n.add('TexNoise'); a.inputs['Scale'].default_value = 1; mp = obj_coords(n, (3, 60, 1)); mq = obj_coords(n, (60, 3, 1)); t1, t2 = n.add('TexNoise'), n.add('TexNoise'); [setattr(t.inputs['Scale'], 'default_value', 1.2) for t in (t1, t2)]; n.ln(mp, t1.inputs['Vector']); n.ln(mq, t2.inputs['Vector']); s = n.add('Math'); s.operation = 'ADD'; n.ln(t1.outputs['Fac'], s.inputs[0]); n.ln(t2.outputs['Fac'], s.inputs[1]); bp = n.bump(s.outputs[0], .55, .05); n.ln(bp.outputs['Normal'], n.b.inputs['Normal'])
        slab(P, 88, 72, 778, 776, 1.9, 2, paper('pg', '#F2EBDC', .85, .2, 22), .25, .02); slab(P, 80, 60, 800, 800, .28, 8, m, 0, .07); slab(P, 80, 60, 752, 800, .3, 8, m, 2.12, .08); slab(P, 838, 60, 42, 800, .3, 8, m, 2.12, .1); slab(P, 826, 60, 20, 800, .2, 2, m, 2.1, .02)
    else:
        r = var == 'r'; pg = paper('pg', '#FBF7EE', .8, .03); cv = mat('cov', '#0B4A3B', rough=.9); slab(P, 62 if r else 60, 46, 900 if not r else 840, 830, .28, 8, cv, 0, .06)
        for i in range(7): sheet(P, 80 + (-1 if r else 1) * (18 - i * 3), 60 + (7 - i) * 1.4, 800, 800, .5 + i * .27, pg, 0, 'r' if r else 'l', 20, .2, .1)
        sheet(P, 80, 60, 800, 800, 2.4, printed(.6, grain=.02), -.0, 'r' if r else 'l', 40, .2, .12); sheet(P, 882 if r else -722, 60, 800, 800, 2.4, pg, 0, 'l' if r else 'r', 30, .2, .12)
    catcher(0, 300); softbox(32)
dict(tray=tray, card=card, key=key, box=box, nb=nb, canvas=canvas_, cal=cal, ring=ring_over, memo=memo, album=album)[name](); render(tag)
