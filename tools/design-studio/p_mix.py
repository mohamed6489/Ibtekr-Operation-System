# glass, chocolate box, storybook. usage: p_mix.py <name> <k> [variant]
from studio import *
import random
name, k = sys.argv[1], float(sys.argv[2]); var = sys.argv[3] if len(sys.argv) > 3 else ''; tag = name + (f'-{var}' if var else ''); SPP = int(os.environ.get('SPP', 56))
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'p_small.py')).read(); exec(src[src.index('def stand('):src.index('def pen()')])  # stand, put, floor, strips, turned
def slab(P, x, y, w, h, t, r, m, z=0, bev=.06, seg=4): cm = P.cm; a = P(x + w / 2, y + h / 2); return rbox('s', w * cm, h * cm, t, max(.001, r * cm), m, bev, seg, (*a, z), 12)
def ring_of(P, x, y, w, h, r, q, t, m, bev, z=0):  # a frame: the slab with a hole
    cm = P.cm; a = P(x + w / 2, y + h / 2)
    def rr(W, H, R, n=10): return [(cx + R * math.cos(math.radians(a0 + 90 * i / n)), cy + R * math.sin(math.radians(a0 + 90 * i / n))) for cx, cy, a0 in ((W / 2 - R, H / 2 - R, 0), (-W / 2 + R, H / 2 - R, 90), (-W / 2 + R, -H / 2 + R, 180), (W / 2 - R, -H / 2 + R, 270)) for i in range(n + 1)]
    return prism('fr', rr(w * cm, h * cm, r * cm), t, m, bev, 4, (*a, z), [rr((w - 2 * q) * cm, (h - 2 * q) * cm, max(.02, r * cm * .5))])

def glass():
    reset(SPP * 2); c = bpy.context.scene.cycles; c.transmission_bounces = 14; c.transparent_max_bounces = 16; c.max_bounces = 16; c.film_transparent_glass = True; c.film_transparent_roughness = .1
    P = frame(dict(w=900, h=1040), 8, .5, k, z=0, tele=5); cm = P.cm; T = stand(P, 450, 948, 7); H = 20.4; r1, r0 = 6.9, 5.35; at = lambda z: r0 + (r1 - r0) * (z / H) ** .9
    g = mat('glass', '#FFFFFF', rough=.0, trans=1, ior=1.47, spec=.5)
    prof = smooth_prof([(0, 0), (r0 - .35, 0), (r0, .35)] + [(at(z), z) for z in np.linspace(1.2, H - .1, 9)] + [(r1 + .0, H), (r1 - .2, H)] + [(at(z) - .24, z) for z in np.linspace(H - .4, 2.0, 9)] + [(r0 - .9, 1.45), (0, 1.35)], .22, 6); put(turned(prof, g, 160), T)
    li = mat('tea', '#A3122E', rough=0, trans=1, ior=1.335); n = N(li); n.b.inputs['Base Color'].default_value = lin('#FFFFFF'); v = n.t.nodes.new('ShaderNodeVolumeAbsorption'); v.inputs['Color'].default_value = lin('#D21B36'); v.inputs['Density'].default_value = .21; n.ln(v.outputs['Volume'], n.t.nodes['Material Output'].inputs['Volume'])
    top = 17.3; put(turned(smooth_prof([(0, 1.38), (r0 - .92, 1.48)] + [(at(z) - .225, z) for z in np.linspace(2.0, top - .1, 9)] + [(at(top) - .32, top), (0, top - .02)], .15, 5), li, 160), T)
    ic = mat('ice', '#FFFFFF', rough=.04, trans=1, ior=1.31); rn = random.Random(5)
    for x, y, z, a in ((-2.4, -1.2, top - .5, 14), (1.5, .6, top - .7, 48), (-.6, 2.4, top - .6, 71), (3.1, -2.2, top - .9, 25), (-3.4, 1.9, top - 1.4, 60)):
        o = rbox('ice', 2.6, 2.5, 2.4, .5, ic, .4, 5); o.matrix_world = T @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(a), 4, 'Z') @ Matrix.Rotation(math.radians(rn.uniform(-16, 16)), 4, 'X') @ Matrix.Translation((0, 0, -1.2))
    lf = mat('mint', '#4E8F4A', rough=.5, sss=.15); m2 = N(lf); ns = m2.add('TexNoise'); ns.inputs['Scale'].default_value = 3; cr = ramp(m2, ns.outputs['Fac'], [(.35, '#2F6B35'), (.7, '#6FAE5E')]); m2.ln(cr.outputs['Color'], m2.b.inputs['Base Color'])
    def leaf(L, W, M):
        vs, fs, n_ = [], [], 18
        for i in range(n_ + 1):
            t = i / n_; w = W * math.sin(math.pi * min(1, t * .97 + .03) ** .85) * (1 + .07 * math.sin(t * 60)); 
            for j in range(-6, 7): q = j / 6; vs.append((t * L, q * w / 2, .22 * L * math.sin(t * 2.4) * .5 - .5 * abs(q) * w * .25 + .06 * math.sin(t * 34) * (1 - abs(q) * .4) * abs(q)))
        for i in range(n_):
            for j in range(12): a = i * 13 + j; fs.append((a, a + 13, a + 14, a + 1))
        return put(mesh('leaf', vs, fs, lf), M)
    st = Vector((2.6, -1.6, top + 1.2))
    for a, b, L in ((18, 40, 4.4), (75, 30, 4.8), (140, 38, 4.2), (205, 24, 3.8), (285, 34, 4.4), (330, 58, 3.4)): leaf(L, L * .56, T @ Matrix.Translation(st) @ Matrix.Rotation(math.radians(a), 4, 'Z') @ Matrix.Rotation(-math.radians(b), 4, 'Y'))
    put(tube('stem', [(2.2, -1.2, top - 2.5), (2.5, -1.5, top), tuple(st)], .13, mat('stem', '#5C8A48', rough=.6)), T)
    bpy.ops.mesh.primitive_plane_add(size=1); w = bpy.context.object; w.matrix_world = T @ Matrix.Translation((0, 26, 14)) @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Diagonal((70, 46, 1, 1)); e = bpy.data.materials.new('wall'); e.use_nodes = True; e.node_tree.nodes.clear(); em = e.node_tree.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = lin('#F6E7CC'); em.inputs['Strength'].default_value = 1.15; out = e.node_tree.nodes.new('ShaderNodeOutputMaterial'); e.node_tree.links.new(em.outputs[0], out.inputs[0]); w.data.materials.append(e); w.visible_camera = False; w.visible_shadow = False; w.visible_diffuse = False  # the bright wall the drink is seen against
    floor(T, 400); softbox(30, .9, 1, .9)

CH = dict(m=('#4A2412', '#5E3019'), d=('#22100A', '#2E170E'), w=('#EBD5AE', '#F4E4C6'))
def choc_mat(q):
    m = mat('ch' + q, CH[q][0], rough=.3, spec=.5, coat=.25, coat_rough=.25, sss=.08 if q == 'w' else 0); n = N(m); v = obj_coords(n, (1, 1, 1)); t = n.add('TexNoise'); t.inputs['Scale'].default_value = .8; t.inputs['Detail'].default_value = 4; n.ln(v, t.inputs['Vector']); c = ramp(n, t.outputs['Fac'], [(.3, CH[q][0]), (.75, CH[q][1])]); n.ln(c.outputs['Color'], n.b.inputs['Base Color']); return m
def choc():
    U = 4.0; reset(SPP); P = frame(dict(w=640, h=640), U, 1, k, z=.8 if var in ('a', 'm') else (2.6 if var in ('lid', 'over') else .1)); cm = P.cm; rn = random.Random(11)
    if var in ('a', 'm'):  # open: the tray and twenty pieces
        ring_of(P, 48, 48, 544, 544, 10, 9, 1.7, paper('wall', '#FFFFFF', .6, .02), .05); slab(P, 52, 52, 536, 536, .12, 4, paper('base', '#2B160C', .8, .02), 0, .02)
        gold = metal('foil', '#D9AE5E', .3); cup = mat('cup', '#2A140B', rough=.7); M_ = {q: choc_mat(q) for q in 'mdw'}
        for i in range(20):
            x, y = 320 - 204 + (i % 5) * 102, 131 + (i // 5) * 118 + 12; a = P(x, y); w = 92 * cm
            slab(P, x - 48, y - 50, 96, 100, .5, 8, cup, .1, .04)  # the paper cup it sits in
            if var == 'm' or i % 4 == 1:
                q = 'm' if var == 'm' else 'd'; o = rbox('p', w * .93, w * .93, 1.15, .22, M_[q], .16, 6, (*a, .2)); r = ring_of(P, x - 39, y - 39, 78, 78, 7, 3.2, .06, M_[q], .025, 1.33) if var == 'm' else None
                if var == 'a':
                    for j in range(-3, 4):  # thin diagonal lines, cut at the piece's edge
                        s = j * .34; e = .9 - abs(s) / 2; p0, p1 = (a[0] + s / 2 - e, a[1] - s / 2 - e), (a[0] + s / 2 + e, a[1] - s / 2 + e); tube('dz', [(p0[0], p0[1], 1.33), (p0[0] * .9 + p1[0] * .1, p0[1] * .9 + p1[1] * .1, 1.385), ((p0[0] + p1[0]) / 2 + rn.uniform(-.04, .04), (p0[1] + p1[1]) / 2, 1.385), (p0[0] * .1 + p1[0] * .9, p0[1] * .1 + p1[1] * .9, 1.385), (p1[0], p1[1], 1.33)], .034, M_['w'], res=3)
            elif i % 4 == 0:  # a round praline with a swirl
                put(turned(smooth_prof([(0, 0), (.98, 0), (1.08, .35), (.86, .95), (.45, 1.2), (0, 1.26)], .25, 7), M_['m'], 64), Matrix.Translation((*a, .25))); tube('sw', [(a[0] + .62 * (1 - t) * math.cos(t * 13), a[1] + .62 * (1 - t) * math.sin(t * 13), 1.34 + .16 * t) for t in np.linspace(0, 1, 70)], .06, M_['d'], res=4)
            elif i % 4 == 2:  # a truffle rolled in cocoa
                m = bpy.data.materials.get('truf') or mat('truf', '#5A3420', rough=1, spec=.1); bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=40, radius=1.02, location=(*a, 1.12)); o = bpy.context.object; o.data.materials.append(m); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); tx = bpy.data.textures.new('t', 'CLOUDS'); tx.noise_scale = .16; dm = o.modifiers.new('d', 'DISPLACE'); dm.texture = tx; dm.strength = .09; o.scale = (1, 1, .9)
            else:  # white, with a dark heart
                rbox('p', w * .9, w * .9, 1.1, .5, M_['w'], .2, 6, (*a, .2)); h = [(x_ * .034, -y_ * .034) for x_, y_ in [(16 * math.sin(t) ** 3, -(13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))) for t in np.linspace(0, 2 * math.pi, 60, False)]]; prism('h', h, .09, M_['d'], .03, 4, (a[0], a[1], 1.29))
        for j in range(3): y = 131 + 71 + j * 118; slab(P, 62, y - 3, 516, 5, .85, 1, gold, .1, .01)
    elif var == 'lid': slab(P, 54, 54, 532, 540, 1.6, 8, paper('b', '#EFE8DA', .7, .02), 0, .05); slab(P, 48, 48, 544, 544, 1.9, 8, paper('w', '#FFFFFF', .55, .02), .75, .07)
    elif var == 'over':  # the ribbon and the tag, alone
        sat = mat('satin', '#D8AE5C', rough=.34, sheen=.3, spec=.6); n = N(sat); n.b.inputs['Anisotropic'].default_value = .6; v = obj_coords(n, (60, 1.2, 1)); t = n.add('TexNoise'); t.inputs['Scale'].default_value = 1; n.ln(v, t.inputs['Vector']); b = n.bump(t.outputs['Fac'], .12, .03); n.ln(b.outputs['Normal'], n.b.inputs['Normal'])
        a = P(320, 320); rbox('rib', 552 * cm, 58 * cm, .05, .02, sat, .015, 3, (*a, 2.66)); pt = paper('tag', '#FFF9EE', .7, .03); g = metal('g', '#D9AE5E', .3); rbox('tag', 372 * cm, 168 * cm, .05, 83.9 * cm, pt, .012, 3, (*a, 2.72), 24); rbox('tagl', 352 * cm, 148 * cm, .012, 73.9 * cm, g, .002, 2, (*a, 2.765), 24); rbox('tagi', 346 * cm, 142 * cm, .012, 70.9 * cm, pt, .002, 2, (*a, 2.772), 24); catcher(2.65, 200)
    elif var == 'card': c = P(320, 320); o = rbox('card', 488 * cm, 420 * cm, .05, 8 * cm, paper('w', '#FFFFFF', .7, .03), .012, 3, (*c, .04), 6)
    elif var == 'in': ring_of(P, 48, 48, 544, 544, 10, 9, 1.9, paper('wall', '#FFFFFF', .6, .02), .05); slab(P, 52, 52, 536, 536, .1, 4, paper('w', '#FFFFFF', .6, .02), 0, .02)
    if var != 'over': catcher(0, 200)
    softbox(16)
def book():  # a square hardback, 640 units a page: closed, and open on one page (the gutter on the left)
    reset(SPP); P = frame(dict(w=800, h=800), 3.2, 1, k, z=1.4); cm = P.cm; pg = paper('pg', '#FBF6EA', .8, .03); w = printed = paper('print', '#FFFFFF', .45, .02)
    if var == 'cover':
        slab(P, 92, 88, 640, 630, .95, 2, pg, .2, .02); slab(P, 80, 80, 640, 640, .22, 7, w, 0, .07); slab(P, 80, 80, 36, 640, .24, 7, w, 1.16, .09); slab(P, 112, 80, 12, 640, .13, 2, w, 1.16, .02); slab(P, 120, 80, 600, 640, .24, 7, w, 1.16, .08)
    else:
        cv = mat('cov', '#0E3B4A', rough=.6); slab(P, -40, 66, 776, 668, .22, 8, cv, 0, .07); 
        def leaf(x, sgn, z, m, bow=1.0, w_=640):  # a page that rises out of the gutter and falls to its free edge
            vs, fs, n = [], [], 60; x0 = P(x, 80)[0]; y0, y1 = P(0, 80)[1], P(0, 720)[1]
            for j in range(21):
                for i in range(n + 1): t = i / n; vs.append((x0 + sgn * t * w_ * cm, y0 + (y1 - y0) * j / 20, z + bow * (1 - math.exp(-t * 9)) * (1 - .9 * t ** 1.3) - .9 * math.exp(-t * 20)))
            for j in range(20):
                for i in range(n): q = j * (n + 1) + i; fs.append((q, q + n + 1, q + n + 2, q + 1) if sgn > 0 else (q, q + 1, q + n + 2, q + n + 1))
            return mesh('leaf', vs, fs, m)
        for i in range(9): leaf(60, 1, .28 + i * .09, pg, .95, 650 - i * .9); leaf(60, -1, .28 + i * .09, pg, .95, 650)
        leaf(60, 1, 1.12, w, 1.0, 640); leaf(60, -1, 1.12, w, 1.0, 640)
    catcher(0, 300); softbox(26)
dict(glass=glass, choc=choc, book=book)[name](); render(tag)
