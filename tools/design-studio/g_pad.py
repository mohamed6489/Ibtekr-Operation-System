# a stuffed cushion: two squares sewn and blown up. usage: g_pad.py <name: cush|pillow> <k> <colour> <suffix>
from cloth import *
os.environ.setdefault('EXPO', '-.25')
import pickle
name, k, col, suf = sys.argv[1], float(sys.argv[2]), sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else ''; SPP = int(os.environ.get('SPP', 48)); SEED = dict(cush=5, pillow=17)[name]; sim = os.path.join(OUT, f'pad_{name}.pkl')
M = dict(cush=dict(w=1400, h=1300), pillow=dict(w=1300, h=1220))[name]; u, s = dict(cush=(3, .97), pillow=(2.2, 1.1))[name]; cm = 1 / (u * 10 * s)
W, H = dict(cush=(1160 * cm, 1110 * cm), pillow=(1150 * cm, 1090 * cm))[name]  # flat; it pulls in as it fills
if not os.path.exists(sim):
    w, h = W / 2, H / 2; e = lambda a, b: ('seam', [a, b]); half = [e((0, h), (w - .8, h)), ('seam', curve((w - .8, h), (w - .3, h), (w, h - .3), (w, h - .8), 6)), e((w, h - .8), (w, -h + .8)), ('seam', curve((w, -h + .8), (w, -h + .3), (w - .3, -h), (w - .8, -h), 6)), e((w - .8, -h), (0, -h))]
    f = mirror(half); V, F, side = pattern(f, f, h=1.05, seed=SEED)
    co = settle(V, F, side, frames=int(os.environ.get('FR', 60)), pressure=float(os.environ.get('PR', 5)), bend=.35, stiff=20, puff=.8, noise_=.1, seed=SEED, thick=.1, mass=.25); pickle.dump((V, F, side, co), open(sim, 'wb'))
V, F, side, co = pickle.load(open(sim, 'rb')); print('size', co.min(0), co.max(0), W, H)
reset(SPP); P = frame(M, u, s, k, z=float(co[:, 2].max()) * .7); c0 = P(M['w'] / 2, M['h'] / 2 - (8 if name == 'cush' else 6)); mid = (co.min(0) + co.max(0)) / 2; co = co + np.array([c0[0] - mid[0], c0[1] - mid[1], 0])
pt = Paint((-W / 2 - .5, -H / 2 - .5), (W / 2 + .5, H / 2 + .5), 26)
if name == 'cush':  # linen: threads both ways, a few thick ones
    m = fabric('linen', col, None, weave=300, weave_k=.03, rough=.95, sheen=.25, fuzz=.09); n = N(m); tc = n.add('TexCoord'); nor = n.b.inputs['Normal'].links[0].from_socket; hs = []
    for ax in (0, 1):
        mp = n.add('Mapping'); mp.inputs['Scale'].default_value = (2.2, 105, 1) if ax else (105, 2.2, 1); n.ln(tc.outputs['UV'], mp.inputs['Vector']); t = n.add('TexNoise'); t.inputs['Scale'].default_value = 2; t.inputs['Detail'].default_value = 3; n.ln(mp.outputs['Vector'], t.inputs['Vector']); hs.append(t.outputs['Fac'])
    a = n.add('Math'); a.operation = 'ADD'; n.ln(hs[0], a.inputs[0]); n.ln(hs[1], a.inputs[1]); b = n.bump(a.outputs[0], .8, .07, nor); n.ln(b.outputs['Normal'], n.b.inputs['Normal'])
    old = n.b.inputs['Base Color'].links[0].from_socket; mx = n.add('Mix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = .55; mr = n.add('MapRange'); mr.inputs['From Min'].default_value = .75; mr.inputs['From Max'].default_value = 1.25; mr.inputs['To Min'].default_value = .72; mr.inputs['To Max'].default_value = 1.12; n.ln(a.outputs[0], mr.inputs['Value']); n.ln(old, mx.inputs[6]); n.ln(mr.outputs['Result'], mx.inputs[7]); n.ln(mx.outputs[2], n.b.inputs['Base Color'])
else: m = fabric('satin', col, None, weave=420, weave_k=.015, rough=.72, sheen=.2, fuzz=.03)
o = split(V, F, side, co, m, pt.uv(V), 'pad', 1)
from collections import defaultdict
E = defaultdict(int)  # the sewn edge, in order, for the piping
S = [i for i in range(len(V)) if side[i] == 0]; ang = sorted(S, key=lambda i: math.atan2(V[i][1], V[i][0])); L = [tuple(co[i]) for i in ang]
if name == 'cush':
    pm = fabric('pipe', col, None, weave=60, weave_k=.02); tube('pipe', L, .32, pm, True, 5)
    gold = mat('tas', '#C39E57' if suf != '_k' else '#C39E57', rough=.55, sheen=.6, spec=.4); r = np.random.default_rng(3)
    for sx, sy in ((1, 1), (-1, 1), (1, -1), (-1, -1)):  # tassels
        i = max(S, key=lambda q: sx * V[q][0] + sy * V[q][1]); a = Vector(co[i]); d = Vector((sx, sy, 0)).normalized(); n_ = Vector((-d.y, d.x, 0)); z = max(.5, a.z)
        tube('cord', [tuple(a + d * t + Vector((0, 0, -a.z * t * .12))) for t in np.linspace(-.2, 1.3, 8)], .15, gold); hd = a + d * 1.7; bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=.62, location=(hd.x, hd.y, max(.62, a.z * .8))); b = bpy.context.object; b.data.materials.append(gold); b.data.polygons.foreach_set('use_smooth', [True] * len(b.data.polygons)); hz = b.location.z
        for q in range(4): tube('wrap', [(hd.x + d.x * (.5 + q * .07) + n_.x * .42 * math.cos(t), hd.y + d.y * (.5 + q * .07) + n_.y * .42 * math.cos(t), hz + .42 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 20, False)], .05, gold, True, 3)
        for q in range(150):
            t0 = r.uniform(0, 2 * math.pi); rr_ = .42 * math.sqrt(r.uniform(0, 1)); fan = r.normal(0, .13); ln = r.uniform(3.4, 4.0); w_ = r.normal(0, .1); p0 = hd + d * .75 + n_ * rr_ * math.cos(t0) + Vector((0, 0, rr_ * math.sin(t0)))
            tube('th', [tuple(Vector((p0.x, p0.y, 0)) + d * ln * v + n_ * (rr_ * math.cos(t0) * v * .9 + fan * ln * v + w_ * math.sin(v * 5)) + Vector((0, 0, max(.05, hz * (1 - v) ** 1.6 + rr_ * math.sin(t0) * (1 - v * .4) + .08 + .5 * v * r.uniform(0, .5))))) for v in np.linspace(0, 1, 7)], .038, gold, res=2)
catcher(0, 400); softbox(52)
nm = name + suf; render(nm)
# the outline of the cloth alone: where the colour goes
for q in bpy.data.objects:
    if q.name.startswith('floor'): q.hide_render = True
if name == 'cush':
    for q in bpy.data.objects:
        if q.name.startswith(('tas', 'cord', 'Sphere', 'wrap', 'th')): q.hide_render = True
bpy.context.scene.cycles.samples = 12; bpy.context.scene.cycles.use_denoising = False; render(nm + '_m')
