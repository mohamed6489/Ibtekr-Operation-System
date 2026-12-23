# small goods. usage: p_small.py <name> <k> [variant]
from studio import *
name, k = sys.argv[1], float(sys.argv[2]); var = sys.argv[3] if len(sys.argv) > 3 else ''; tag = name + (f'-{var}' if var else ''); SPP = int(os.environ.get('SPP', 56))
METAL = dict(gold=('#F0C46A', '#E8B65A'), silver=('#DADCE0', '#D0D2D6'), rose=('#EBB19C', '#E0A08A'))
def stand(P, x, y, pitch):  # the real world (x right, y away, z up; cm) seen by the camera from `pitch` degrees above, its origin at the page point (x, y)
    a = P(x, y); return Matrix.Translation((a[0], a[1], 0)) @ Matrix.Rotation(-(math.pi / 2 - math.radians(pitch)), 4, 'X')
def put(o, M): o.matrix_world = M @ o.matrix_world; return o
def floor(M, size=400, z=0): o = catcher(z, size); o.matrix_world = M @ o.matrix_world; return o
def strips(a, key=1.0):  # long softboxes: what polished metal likes to reflect
    area((-a * 1.2, a * .9, a * 1.5), (0, 0, 0), a * .5, a * a * 26 * key, (1, .97, .93), a * 2.6); area((a * 1.5, a * .2, a * 1.3), (0, 0, 0), a * .35, a * a * 15 * key, (.95, .98, 1), a * 2.6); area((0, -a * 1.6, a * 1.6), (0, 0, 0), a * 2.4, a * a * 12 * key, (1, 1, 1), a * .5); area((0, a * .3, a * 3.4), (0, 0, 0), a * 1.4, a * a * 13 * key)
def turned(prof, m, seg=128): return lathe('t', prof, m, seg)

def pen():
    reset(SPP); P = frame(dict(w=1600, h=460), 25, .5, k, z=.4); cm = P.cm; R = 50 * cm; c = P(0, 228); X = lambda px: px * cm; o0 = P(0, 228)[0]; black = mat('lac', '#14161B', rough=.16, coat=1, coat_rough=.03, spec=.5); au = metal('au', '#EBBE68', .17); nib = metal('nib', '#CFCFCB', .22)
    lay = lambda o: setattr(o, 'matrix_world', Matrix.Translation((o0, c[1], R)) @ Matrix.Rotation(math.pi / 2, 4, 'Y')) or o  # its axis along the page
    def part(pts, m): lay(turned(smooth_prof([(r * cm, X(x)) for x, r in pts], .03, 5), m))
    part([(88, 0), (88, 5), (112, 9), (150, 17)], nib); part([(146, 15), (150, 19), (232, 43), (250, 46), (250, 0)], au); part([(250, 0), (250, 51.5), (275, 51.5), (275, 0)], au); part([(276, 0), (276, 49), (760, 51), (1238, 49.5), (1238, 0)], black); part([(1238, 0), (1238, 52), (1262, 52), (1262, 0)], au); part([(1263, 0), (1263, 49.5), (1345, 47), (1345, 0)], black); part([(1345, 0), (1345, 49), (1362, 49), (1370, 42), (1372, 26), (1404, 24), (1412, 14), (1412, 0)], au)
    a = math.radians(38); clip = rbox('clip', 330 * cm, 26 * cm, .05, 12 * cm, au, .018, 5); m = Matrix.Translation((o0 + X(1192), c[1], R)) @ Matrix.Rotation(-a, 4, 'X') @ Matrix.Translation((0, 0, R + .055)); clip.matrix_world = m; b = rbox('clipb', 34 * cm, 26 * cm, .1, 6 * cm, au, .018, 4); b.matrix_world = Matrix.Translation((o0 + X(1340), c[1], R)) @ Matrix.Rotation(-a, 4, 'X') @ Matrix.Translation((0, 0, R - .03)); s = turned([(0, .06), (.05, .05), (.07, 0), (.05, -.05), (0, -.06)], au, 24); s.matrix_world = Matrix.Translation((o0 + X(1040), c[1], R)) @ Matrix.Rotation(-a, 4, 'X') @ Matrix.Translation((0, 0, R + .02))
    catcher(0, 80); strips(7.5, 1.05)
def heart(P, dx=0, n=60):
    from mathutils.geometry import interpolate_bezier as ib
    H = [((500, 800), (290, 640), (292, 440), (400, 420)), ((400, 420), (462, 410), (496, 452), (500, 494)), ((500, 494), (504, 452), (538, 410), (600, 420)), ((600, 420), (708, 440), (710, 640), (500, 800))]; o = []
    for s in H: o += [tuple(p)[:2] for p in ib(*[Vector((*q, 0)) for q in s], n)][:-1]
    return [P(*q) for q in o]
def neck():
    reset(SPP); P = frame(dict(w=1000, h=940), 40, .48, k, z=.2); cm = P.cm; m = metal('m', METAL[var][0], .13); pts = heart(P); c = np.mean(pts, axis=0); prism('heart', [(x - c[0], y - c[1]) for x, y in pts], .17, m, .055, 8, (c[0], c[1], .02))
    jr = P(500, 418); tube('bail', [(jr[0] + .055 * math.cos(t), jr[1] + 22 * cm * math.sin(t), .13 + .1 * math.cos(t)) for t in np.linspace(0, 2 * math.pi, 40, False)], .022, m, True)
    ring = [(jr[0] + 17 * cm * math.cos(t), jr[1] + (44 + 17 * math.sin(t)) * cm, .15) for t in np.linspace(0, 2 * math.pi, 40, False)]; tube('jump', ring, .016, m, True)
    for f in (1, -1):  # a cable chain that hangs from both upper corners
        pth = [P(500 - f * q[0], q[1]) for q in curve_pts((16, 352), (90, 190), (260, 60), (520, -110))]; q = np.array(pth); L = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; pitch = 21.5 * cm; i = 0; t = 0
        while t < L[-1] - pitch:
            a, b = [np.array([np.interp(s, L, q[:, 0]), np.interp(s, L, q[:, 1])]) for s in (t, t + pitch)]; mid, d = (a + b) / 2, (b - a) / pitch; u = np.array([-d[1], d[0]]); ln, wd = pitch * .78, pitch * .36; flat = i % 2 == 0
            tube('l', [(*(mid + d * ln * math.cos(s) + (u * wd * math.sin(s) if flat else 0)), .075 + (0 if flat else wd * math.sin(s) * .8)) for s in np.linspace(0, 2 * math.pi, 28, False)], .0145, m, True, 4); t += pitch; i += 1
    catcher(0, 40); strips(4.4, 1.15)
def curve_pts(a, b, c, d, n=80):
    from mathutils.geometry import interpolate_bezier as ib
    return [tuple(p)[:2] for p in ib(*[Vector((*q, 0)) for q in (a, b, c, d)], n)]
def brace():
    M = dict(w=1200, h=700); reset(SPP); P = frame(M, 25, .42, k, z=0, tele=4); cm = P.cm; T = stand(P, 600, 560, 21); le = leather('le', dict(brown='#7A4526', black='#24211E', camel='#B98550')[var], 1.5, .46, .3); H = 1.5; rx, ry = 4.15, 3.1; n = 200; st = metal('st', '#D9DBDE', .2, .05)
    def band(z0, z1, off, m, th, a0=0, a1=2 * math.pi, bev=.05):  # a strap standing on its edge, an oval seen from the front
        prof = [(-th / 2, z0 + bev), (-th / 2 + bev, z0), (th / 2 - bev, z0), (th / 2, z0 + bev), (th / 2, z1 - bev), (th / 2 - bev, z1), (-th / 2 + bev, z1), (-th / 2, z1 - bev)]; vs, fs, q = [], [], len(prof); full = a1 - a0 > 6.28; N_ = n if full else n + 1
        for i in range(N_):
            t = a0 + (a1 - a0) * i / n; x, y = rx * math.sin(t), -ry * math.cos(t); nx, ny = math.sin(t) / rx, -math.cos(t) / ry; l = math.hypot(nx, ny); nx, ny = nx / l, ny / l; vs += [(x + nx * (r + off), y + ny * (r + off), z) for r, z in prof]
        for i in range(n):
            for j in range(q): a, b = i * q + j, i * q + (j + 1) % q; c_, d = ((i + 1) % N_) * q + (j + 1) % q, ((i + 1) % N_) * q + j; fs.append((a, d, c_, b))
        if not full: fs += [tuple(range(q))[::-1], tuple(range((N_ - 1) * q, N_ * q))]
        return put(mesh('band', vs, fs, m), T)
    band(0, H, 0, le, .26); th = mat('thread', '#E2C79F' if var != 'camel' else '#F3E3C4', rough=.7)
    for z in (.17, H - .17):
        t = -math.pi / 2
        while t < math.pi * 1.5:  # stitches all round
            pt = lambda a, o: (rx * math.sin(a) * (1 + (.13 + o) / rx), -ry * math.cos(a) * (1 + (.13 + o) / ry), z); put(tube('s', [pt(t, .0), pt(t + .024, .03), pt(t + .048, .0)], .028, th, res=2), T); t += .078
    a = .52; band(.2, H - .2, .19, st, .09, -a, a, .03)  # the plate follows the front of the strap
    for s in (-1, 1): t = s * (a - .05); p = Vector((rx * math.sin(t) * 1.06, -ry * math.cos(t) * 1.075, H / 2)); r = turned([(0, .05), (.05, .045), (.085, .015), (.09, 0)], metal('riv', '#B9BBBE', .25), 32); r.matrix_world = T @ Matrix.Translation(p) @ Matrix.Rotation(t, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X')
    floor(T, 80); strips(9, 1.0)
    from bpy_extras.object_utils import world_to_camera_view as wv
    bpy.context.view_layer.update(); s = bpy.context.scene; W, Hh = s.render.resolution_x, s.render.resolution_y; q = []
    for z in (H - .2, .2):
        for i in range(25): t = -a * .97 + 2 * a * .97 * i / 24; v = wv(s, s.camera, T @ Vector((rx * math.sin(t) * (1 + .235 / rx), -ry * math.cos(t) * (1 + .235 / ry), z))); q.append((round(v.x * W, 1), round((1 - v.y) * Hh, 1)))
    json.dump(q, open(os.path.join(OUT, 'brace.json'), 'w'))
def desk():
    reset(SPP); P = frame(dict(w=1300, h=960), 4, 1, k, z=.2, tele=4); cm = P.cm; T = stand(P, 650, 872, 13); w = wood('oak', ('#8A5A33', '#B98352', '#D2A273', '#E0B88C'), .45, .5, .1, seed=3.1)
    b = rbox('base', 27.5, 6.6, 2.1, .35, w, .16, 5); b.matrix_world = T @ Matrix.Translation((0, 1.9, 0)); pg = paper('card', '#FFFFFF', .7, .02); bk = paper('back', '#E9DFCB', .8, .02); a = P(650, 450); W, H = 1140 * cm, 700 * cm
    for i in range(6): o = rbox('pg', W, H, .02, .12, bk if i == 0 else pg, .004, 1, (a[0], a[1] - i * .015, -.14 + i * .034), 4)
    wire = metal('wire', '#EDEBE6', .22); dark = mat('hole', '#2a261d', rough=1)
    for i in range(26):
        x = 124 + i * 42
        rbox('h', 13 * cm, 13 * cm, .01, 3 * cm, dark, .002, 1, (*P(x, 126), .05))
        for d in (-4, 4): c = P(x + d, 104); R = 23 * cm; tube('w', [(c[0], c[1] - R * .75 + R * 1.05 * (1 + math.cos(t)) * .9, -.05 + R * .8 * math.sin(t)) for t in np.linspace(-.2, math.pi * 1.1, 24)], .05, wire, res=4)
    floor(T, 400); softbox(34)
dict(pen=pen, neck=neck, brace=brace, desk=desk)[name](); render(tag)
