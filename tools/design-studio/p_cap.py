# a five-panel cap seen from the front. usage: p_cap.py <k> <colour> <suffix>
from cloth import *
k, col, suf = float(sys.argv[1]), sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else ''; os.environ.setdefault('EXPO', '-.15'); SPP = int(os.environ.get('SPP', 48))
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'p_small.py')).read(); exec(src[src.index('def stand('):src.index('def strips(')])
M = dict(w=1100, h=860); reset(SPP); P = frame(M, 8, .55, k, z=0, tele=4); T = stand(P, 550, 566, 11); cm = P.cm
A, B, H = 8.7, 9.8, 11.4  # half width, half depth, height
def arch(t, x): return -.03 * x * x * max(0, math.cos(t)) ** .35  # the front edge follows the curve of the brim
def crown(t, v):  # t: 0 is the front, v: 0 at the band, 1 at the button
    a = v * math.pi / 2; r = math.cos(a) ** .56; z = H * math.sin(a) ** .88; f = max(0, math.cos(t)) ** 2; x, y = A * r * math.sin(t), -B * r * math.cos(t)
    y -= f * .9 * math.sin(min(1, v * 1.3) * math.pi) ** .8; z += arch(t, x) * (1 - v) ** 3  # the stiff front panel stands up
    n_ = noise.noise(Vector((x * .22, y * .22, z * .22))) * .16 * (1 - f * .8); d = Vector((math.sin(t), -math.cos(t), .35)).normalized(); return Vector((x, y, z)) + d * n_
def grid_mesh(nm, f, nu, nv, m, closed=True, uv=None):
    vs = [f(2 * math.pi * i / nu - math.pi if closed else i / nu, j / nv) for j in range(nv + 1) for i in range(nu + (0 if closed else 1))]; w = nu if closed else nu + 1; fs = [(j * w + i, j * w + (i + 1) % w, (j + 1) * w + (i + 1) % w, (j + 1) * w + i) for j in range(nv) for i in range(nu)]; U = [uv(2 * math.pi * i / nu - math.pi if closed else i / nu, j / nv) for j in range(nv + 1) for i in range(nu + (0 if closed else 1))] if uv else None
    return mesh(nm, vs, fs, m, uv=U)
def twill(nm, scale):  # diagonal cotton
    m = fabric(nm, col, None, weave=160, weave_k=.02, rough=.9, sheen=.25, fuzz=.05); n = N(m); v = obj_coords(n, (1, 1, 1)); w = n.add('TexWave'); w.wave_type = 'BANDS'; w.bands_direction = 'DIAGONAL'; w.inputs['Scale'].default_value = scale; w.inputs['Distortion'].default_value = .6; n.ln(v, w.inputs['Vector']); b = n.bump(w.outputs['Fac'], .35, .03, n.b.inputs['Normal'].links[0].from_socket); n.ln(b.outputs['Normal'], n.b.inputs['Normal']); return m
tw = twill('twill', 3.4); body = put(grid_mesh('cap', crown, 220, 70, tw, True, lambda t, v: (t / 6.28 + .5, v)), T); th = mat('thread', col if suf else '#EDEDED', rough=.8)
def seam(path, w=.075, off=.02, gap=.42, on=.27, m=th):  # stitches along a path of points
    q = np.array([tuple(p) for p in path]); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; x = 0
    while x < L[-1] - on: a, b = [Vector([float(np.interp(s, L, q[:, i])) for i in range(3)]) for s in (x, x + on)]; put(tube('st', [a, b], w / 2, m, res=2), T); x += gap
def out(p, d): c = Vector((0, 0, 4)); n_ = Vector((p.x / A ** 2, p.y / B ** 2, max(0, p.z) / H ** 2)).normalized(); return p + n_ * d
groove = mat('groove', '#' + ''.join('%02x' % round(int(col[i:i + 2], 16) * .45) for i in (1, 3, 5)), rough=1)
for t in (-1.02, 1.02, 2.2, -2.2, math.pi):
    p = [out(crown(t, v), .0) for v in np.linspace(.02, .985, 90)]; put(tube('gr', p, .045, groove, res=3), T)
    for d in (-.03, .03): seam([out(crown(t + d / max(.12, math.cos(v * math.pi / 2)), v), .02) for v in np.linspace(.03, .95, 90)])
for t, v in ((-1.5, .62), (1.5, .62), (-.62, .8), (.62, .8)):  # eyelets
    p = out(crown(t, v), .02); n_ = (out(crown(t, v), 1) - crown(t, v)).normalized(); e = lathe('eye', smooth_prof([(.16, .0), (.17, .07), (.36, .07), (.4, 0)], .03, 4), twill('e' + str(t), 6), 32); e.matrix_world = T @ Matrix.Translation(p) @ n_.to_track_quat('Z', 'Y').to_matrix().to_4x4()
bt = lathe('btn', smooth_prof([(0, .42), (.5, .36), (.78, .12), (.78, 0)], .15, 6), twill('b', 5), 48); bt.matrix_world = T @ Matrix.Translation(crown(0, 1) + Vector((0, 0, -.12)))
def brim(s, v):  # s: 0..1 from left to right, v: 0 at the crown, 1 at the edge
    t = (s - .5) * 2 * 1.45; p = crown(t, 0); L = 7.4 * max(0, math.cos(t)) ** .5; d = Vector((math.sin(t) * .42, -1, 0)).normalized(); q = Vector((p.x, p.y, 0)) + d * L * v; q.z = p.z + .22 - .031 * q.x ** 2 * v * .85 - .35 * v * v; return q
br = grid_mesh('brim', brim, 120, 26, tw, False, lambda s, v: (s, v)); so = br.modifiers.new('t', 'SOLIDIFY'); so.thickness = .34; so.offset = 0; bv = br.modifiers.new('b', 'BEVEL'); bv.width = .1; bv.segments = 3; put(br, T)
for v in np.linspace(.16, .93, 7): seam([brim(s, v) + Vector((0, 0, .19)) for s in np.linspace(.1 + .02 * v, .9 - .02 * v, 160)])
put(tube('band', [out(crown(t, .012), .03) for t in np.linspace(-1.42, 1.42, 100)], .07, groove, res=3), T)
floor(T, 300, -4.6); softbox(26, 1.1, 1.0, 1.0, elev=.75); render('cap' + suf)
for q in bpy.data.objects:
    if q.name.startswith('floor'): q.hide_render = True
bpy.context.scene.cycles.samples = 12; bpy.context.scene.cycles.use_denoising = False; render('cap' + suf + '_m')
