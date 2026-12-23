# T-shirt: pattern, table, picture. usage: g_tee.py <variant> <px> <colour> <side>
from cloth import *
os.environ.setdefault('EXPO', '-.25')
import sys, pickle
v = sys.argv[1]; px = int(sys.argv[2]); col = sys.argv[3] if len(sys.argv) > 3 else '#FFFFFF'; back = len(sys.argv) > 4 and sys.argv[4] == 'back'; sim = os.path.join(OUT, f'tee{v}{"b" if back else ""}.pkl')
SH, ST, SB, UA = (22.5, 67.2), (41.0, 53.2), (33.4, 43.2), (26.6, 50.2)
nk = lambda n: curve((0, n), (5.0, n), (8.6, n + 4 if n < 68 else n + .5), (9.2, 71.2), 40)
def half(n): return [('open', nk(n)), ('seam', [(9.2, 71.2), SH]), ('seam', curve(SH, (27.5, 65.0), (34.5, 59.6), ST)), ('open', [ST, SB]), ('seam', curve(SB, (31, 45.6), (28.6, 48), UA)), ('seam', curve(UA, (26.2, 33), (26.4, 16), (26.8, 0))), ('open', curve((26.8, 0), (18, -.3), (9, -.4), (0, -.4)))]
FR = int(os.environ.get('FR', 15))
SEED = dict(a=3, b=11, c=23)[v]
def fold_lines(sd):
    r = np.random.default_rng(sd); j = lambda a: float(r.uniform(-a, a)); L = []
    for s in (1, -1):
        q = lambda *p: [(s * (x + j(.8)), y + j(1.0)) for x, y in p]
        L += [(q((26, 50), (20, 54.5), (13.5, 58)), .55 + j(.1), 1.0), (q((26, 48.8), (19.5, 47), (13.5, 42.5)), .6 + j(.12), 1.15), (q((25.4, 47), (22.2, 37), (21, 24)), .62 + j(.12), 1.25), (q((24.6, 33), (24.0, 18), (22.4, 4)), .45 + j(.15), 1.2), (q((30.5, 47), (32, 53), (31.5, 59.5)), .4 + j(.1), .9), (q((35, 46), (37, 51), (37.5, 55)), .3 + j(.1), .8), (q((17.5, 0), (16, 8), (18, 17)), .4 + j(.12), 1.2)]
    return L + [([(6 + j(3), -.4), (4 + j(2), 6), (7 + j(2), 13)], .3, 1.3), ([(-8 + j(3), -.4), (-9 + j(2), 5), (-6, 10)], .28, 1.2)]
if not os.path.exists(sim):
    f, b = mirror(half(62.4)), mirror(half(69.6)); f, b = (b, f) if back else (f, b); V, F, side = pattern(f, b, h=.95, seed=SEED)
    co = settle(V, F, side, frames=FR, start=folds(V, F, side, fold_lines(SEED + (50 if back else 0)), seed=SEED), bend=.3); pickle.dump((V, F, side, co), open(sim, 'wb'))
V, F, side, co = pickle.load(open(sim, 'rb'))
reset(spp=int(os.environ.get('SPP', 40)), w=px, h=px); bpy.context.scene.cycles.adaptive_threshold = .03
P = Paint((-46, -3), (46, 73), 30); both = lambda p: [p, [(-x, y) for x, y in p]]
for p in both(nk(69.6 if back else 62.4)):
    s = 1 if p[-1][0] > 0 else -1; L = resample(p, .3); O = offset(L, -2.0 * s)
    for a, b in zip(L, O): P.line([a, b], .13, -1)
    P.line(O, .2, -1.8); P.dash(offset(L, -2.4 * s), .08, -1)
hem = curve((26.8, 0), (18, -.3), (9, -.4), (0, -.4), 60)
for y in (2.0, 2.5):
    for p in both(hem): P.dash([(x, yy + y) for x, yy in p], .08, -1)
for p in both([ST, SB]):
    s = 1 if p[0][0] > 0 else -1; d = np.array([-.8 * s, .6]); d = np.array([-(ST[1] - SB[1]), (ST[0] - SB[0])]) / math.dist(ST, SB) * np.array([s, 1])
    for k in (2.0, 2.5): P.dash([tuple(np.array(a) + d * k) for a in p], .08, -1)
for p in both(curve(SH, (20.6, 61), (21.0, 54), UA, 50)): P.line(p, .22, -1.6); P.dash(offset(p, .32 * (1 if p[0][0] > 0 else -1)), .08, -.8)
P.blur(.04); hm = P.image('h', 2); m = fabric('cotton', col, hm, weave=420, weave_k=.02)
for n in m.node_tree.nodes:
    if n.type == 'BUMP' and n.inputs['Height'].links and n.inputs['Height'].links[0].from_node.type == 'TEX_IMAGE': n.inputs['Distance'].default_value = .5; n.inputs['Strength'].default_value = 1
split(V, F, side, co, m, P.uv(V), 'b'); catcher(-.25, 600)
softbox(70, 1.35, .66, .74, elev=.6)
camera((0, 34.5, 300), (0, 34.5, 0), lens=36 * 300 / 92); suf = '_k' if col == '#000000' else ''; nm = 'tee-' + ('back' if back else 'front') + suf; render(nm)
for q in bpy.data.objects:
    if q.name.startswith('floor'): q.hide_render = True
bpy.context.scene.cycles.samples = 12; bpy.context.scene.cycles.use_denoising = False; render(nm + '_m')
