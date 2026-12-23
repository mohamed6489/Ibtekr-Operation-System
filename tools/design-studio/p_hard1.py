# flat, hard goods seen from straight above. usage: p_hard1.py <name> [k]
from studio import *
name = sys.argv[1]; k = float(sys.argv[2]) if len(sys.argv) > 2 else .8; pr = sys.argv[3] if len(sys.argv) > 3 else 'w'; WH = '#000000' if pr == 'k' else None
def coaster(x, y, r=5.0, z=0):
    cork = mat('cork', '#B98A57', rough=.95); n = N(cork); v = obj_coords(n, (1, 1, 1)); t = n.add('TexNoise'); t.inputs['Scale'].default_value = 7; t.inputs['Detail'].default_value = 5; n.ln(v, t.inputs['Vector']); r_ = ramp(n, t.outputs['Fac'], [(.3, '#7A5230'), (.48, '#B98A57'), (.7, '#D2A878')]); n.ln(r_.outputs['Color'], n.b.inputs['Base Color'])
    prism('cork', circle(r - .05, cx=0, cy=0), .32, cork, .04, 2, (x, y, z)); g = mat('glaze', WH or '#FBF9F4', rough=.16, coat=.5, coat_rough=.03); n = N(g); v = obj_coords(n); t = n.add('TexNoise'); t.inputs['Scale'].default_value = .45; n.ln(v, t.inputs['Vector']); b = n.bump(t.outputs['Fac'], .06, .5); n.ln(b.outputs['Normal'], n.b.inputs['Normal']); return prism('tile', circle(r), .62, g, .16, 6, (x, y, z + .3))
if name == 'coast':
    reset(48); M = dict(w=760, h=760, x=80, y=70); P = frame(M, 6, 1, k, z=.9); coaster(*P(380, 370)); catcher(0, 200); softbox(13)
if name == 'hex':
    reset(48); M = dict(w=800, h=720, x=80, y=72); P = frame(M, 3.2, 1, k, z=1.0); g = mat('glaze', WH or '#FBFAF6', rough=.12, coat=.6, coat_rough=.03); n = N(g); v = obj_coords(n); t = n.add('TexNoise'); t.inputs['Scale'].default_value = .16; t.inputs['Detail'].default_value = 1; n.ln(v, t.inputs['Vector']); b = n.bump(t.outputs['Fac'], .12, 1); n.ln(b.outputs['Normal'], n.b.inputs['Normal'])
    pts = [P(80 + x, 72 + y) for x, y in ((160, 0), (480, 0), (640, 277), (480, 554), (160, 554), (0, 277))]; prism('hex', pts, 1.0, g, .16, 6); clay = mat('clay', '#C9A98A', rough=.95); prism('back', [(x * .985, y * .985) for x, y in pts], .5, clay, .03, 2, (0, 0, -.06)); catcher(-.06, 300); softbox(24)
if name == 'clock':
    reset(48); M = dict(w=860, h=870, x=78, y=70); s = 1.173; P = frame(M, 2, s, k, z=3); c = P(430, 422); R = 356 * P.cm; Ro = 398 * P.cm
    w = wood('walnut', ('#3A2415', '#5B3A22', '#75502F', '#8D6640'), rough=.38, scale=.5, coat=.25); d = mat('dial', '#FFFFFF', rough=.6)
    over = pr == 'over'; d.name = 'dial'
    ring_ = lathe('rim', smooth_prof([(R - .02, 2.2), (R + .06, 3.0), (R + .5, 3.35), (Ro - .3, 3.35), (Ro, 2.9), (Ro, .2), (Ro - .4, 0), (R - .02, 0)], .22, 5), w, 200, True); ring_.location = (*c, 0); prism('dial', circle(R + .1), 2.3, d, .02, 1, (*c, 0))
    ink = mat('hand', '#1b1914', rough=.35); red = mat('sec', '#A3273B', rough=.35); br = metal('brass', '#D2A85A', .25)
    def hand(a, l, wd, tail, z, m): o = rbox('h', wd, l + tail, .09, wd / 2 * .98, m, .02, 2); o.location = (c[0], c[1], z); o.rotation_euler = (0, 0, -math.radians(a)); [setattr(p, 'co', (p.co.x, p.co.y + (l - tail) / 2, 0, 1)) for sp in o.data.splines for p in sp.points]
    for q in range(12): a = math.radians(q * 30); L = (2.6 if q % 3 == 0 else 1.5); m0 = rbox('mk', .42 if q % 3 == 0 else .24, L, .1, .06, ink, .02, 2); rr_ = R - 1.35 - L / 2; m0.location = (c[0] + rr_ * math.sin(a), c[1] + rr_ * math.cos(a), 2.36); m0.rotation_euler = (0, 0, -a)
    hand(305, 158 * P.cm, .75, 1.7, 2.62, ink); hand(60, 236 * P.cm, .5, 1.9, 2.85, ink); hand(11, 262 * P.cm, .16, 3.2, 3.02, red); lathe('hub', smooth_prof([(0, 3.35), (.45, 3.35), (.5, 3.2), (.5, 2.4)], .1), br, 60).location = (*c, 0); catcher(0, 500); softbox(42)
    for o in list(bpy.data.objects):
        if o.name.startswith(('h', 'mk')) and not over: o.hide_render = True
        if over and o.name in ('dial',): o.is_shadow_catcher = True
        if over and o.name in ('rim', 'floor'): o.visible_camera = False
        if over and o.name == 'floor': o.hide_render = True
if name == 'wood':
    reset(56); M = dict(w=1500, h=960, x=222, y=150); P = frame(M, 4, .88, k, z=2); w = wood(tone=('#B07F4E', '#C99A68', '#D9AF7F', '#E4C197'), rough=.5, scale=.8, coat=.05, seed=3.1, grain=1.35, con=1.5); cm = P.cm; c = P(750, 480); h = [(x + (P(102, 480)[0]), y) for x, y in circle(34 * cm, 60)]; rbox('b', 1400 * cm, 820 * cm, 2.0, 80 * cm, w, .22, 5, (*c, 0), 14, h); catcher(0, 400); softbox(46)
if name == 'puz':
    reset(48); M = dict(w=1280, h=920, x=60, y=60); P = frame(M, 4, 1, k, z=.2); p = paper('card', '#FFFFFF', .55, .02); import random; rn = random.Random(77); C, R_ = 8, 6; cm = P.cm; W, H = 1160 * cm, 800 * cm; w, h = W / C, H / R_
    def tab(x0, y0, x1, y1, f):  # one interlocking edge
        L = math.hypot(x1 - x0, y1 - y0); u = ((x1 - x0) / L, (y1 - y0) / L); nn = (-u[1] * f, u[0] * f); q = lambda a, b: Vector((x0 + u[0] * a * L + nn[0] * b * L, y0 + u[1] * a * L + nn[1] * b * L, 0)); from mathutils.geometry import interpolate_bezier as ib; o = []
        for a, b, c_, d in (((0, 0), (.2, .03), (.44, .06), (.41, 0)), ((.41, 0), (.36, -.12), (.34, -.24), (.5, -.24)), ((.5, -.24), (.66, -.24), (.64, -.12), (.59, 0)), ((.59, 0), (.56, .06), (.8, .03), (1, 0))): o += [tuple(v)[:2] for v in ib(q(*a), q(*b), q(*c_), q(*d), 9)][:-1]
        return o + [(x1, y1)]
    ox, oy = P(60, 860); X = lambda i: ox + i * w; Y = lambda j: oy + j * h
    V_ = {(i, j): tab(X(i), Y(j), X(i), Y(j + 1), rn.choice((1, -1))) if 0 < i < C else [(X(i), Y(j)), (X(i), Y(j + 1))] for i in range(C + 1) for j in range(R_)}; H_ = {(i, j): tab(X(i), Y(j), X(i + 1), Y(j), rn.choice((1, -1))) if 0 < j < R_ else [(X(i), Y(j)), (X(i + 1), Y(j))] for i in range(C) for j in range(R_ + 1)}
    for i in range(C):
        for j in range(R_):
            pts = H_[i, j][:-1] + V_[i + 1, j][:-1] + H_[i, j + 1][::-1][:-1] + V_[i, j][::-1][:-1]; o = prism('pc', pts, .2, p, .035, 3, (rn.uniform(-.008, .008), rn.uniform(-.008, .008), rn.uniform(0, .012)))
    catcher(0, 300); softbox(32)
render(name + ('' if pr == 'w' else '_' + pr))
