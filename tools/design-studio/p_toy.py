# the teddy. usage: p_toy.py doll <k>
from cloth import *
name, k, col, suf = sys.argv[1], float(sys.argv[2]), sys.argv[3] if len(sys.argv) > 3 else '#FFFFFF', sys.argv[4] if len(sys.argv) > 4 else ''; os.environ.setdefault('EXPO', '-.15'); SPP = int(os.environ.get('SPP', 48))
here = os.path.dirname(os.path.abspath(__file__)); src = open(os.path.join(here, 'p_small.py')).read(); exec(src[src.index('def stand('):src.index('def strips(')])
bs = open(os.path.join(here, 'g_bag.py')).read(); exec(bs[bs.index('def canvas_cloth('):bs.index('def strap(')])
M = dict(w=1100, h=1340); reset(SPP); P = frame(M, 3, 1, k, z=0, tele=4.5); T = stand(P, 550, 1238, 8); rg = np.random.default_rng(7); skin = mat('skin', '#A87850', rough=1, spec=.1)
def ell(c, r, rot=(0, 0, 0)): return Matrix.Translation(c) @ Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X') @ Matrix.Diagonal((*r, 1))
def ball(nm, E, m, cut=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=72, ring_count=44); o = bpy.context.object; o.name = nm; o.data.materials.append(m); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); o.matrix_world = T @ E; return o
parts = dict(body=ell((0, .6, 13.2), (9.4, 8, 11.6)), head=ell((0, -1.4, 30.6), (9.4, 8.2, 8.3)), earl=ell((-7.4, .4, 37.4), (3.5, 1.9, 3.5), (0, -.25, 0)), earr=ell((7.4, .4, 37.4), (3.5, 1.9, 3.5), (0, .25, 0)), arml=ell((-10.9, -2.6, 16.2), (3.5, 3.6, 7.6), (.18, .55, 0)), armr=ell((10.9, -2.6, 16.2), (3.5, 3.6, 7.6), (.18, -.55, 0)), legl=ell((-7.8, -8.4, 4.7), (4.6, 8.8, 4.7), (0, 0, -.32)), legr=ell((7.8, -8.4, 4.7), (4.6, 8.8, 4.7), (0, 0, .32)))
muzzle = ell((0, -8.9, 28.2), (4.3, 3.0, 3.3)); pads = [ell((s * 10.45, -16.6, 4.9), (3.0, .75, 3.0), (0, 0, s * .32)) for s in (-1, 1)]; ears = [ell((s * 7.45, -1.0, 37.2), (2.1, .8, 2.1), (0, s * .25, 0)) for s in (-1, 1)]
for n_, E in parts.items(): ball(n_, E, skin)
lt = mat('light', '#E9D2B2', rough=1, spec=.1); [ball('m', E, lt) for E in [muzzle, *pads, *ears]]
inside = lambda E, Pn: (np.linalg.norm((np.c_[Pn, np.ones(len(Pn))] @ np.array(E.inverted()).T)[:, :3], axis=1) < .985)
def hairs(nm, E, n, ln, c1, c2, rad=.03, skip=(), keep=None, curl=.5):  # short plush: every strand five points, in little tufts
    u = rg.normal(size=(n, 3)); u /= np.linalg.norm(u, axis=1)[:, None]; A = np.array(E); p = u @ A[:3, :3].T + A[:3, 3]; Ni = np.linalg.inv(A[:3, :3]).T; nn = u @ Ni.T; nn /= np.linalg.norm(nn, axis=1)[:, None]; ok = np.ones(n, bool)
    for S in skip: ok &= ~inside(S, p)
    if keep is not None: ok &= keep(p)
    ok &= (nn[:, 1] < .55); p, nn = p[ok], nn[ok]; n = len(p); tuft = np.array([noise.noise_vector(Vector(q) * .85) for q in p]) + .7 * np.array([noise.noise_vector(Vector(q) * 2.1) for q in p]); d = nn + tuft * curl + np.array([0, 0, -.32]) + rg.normal(size=(n, 3)) * .16; d /= np.linalg.norm(d, axis=1)[:, None]; L = ln * rg.uniform(.75, 1.15, n)[:, None]; bend = rg.normal(size=(n, 3)) * .22 + tuft * .35
    S_ = np.linspace(0, 1, 5); co = np.stack([p + (d * s + bend * s * s) * L for s in S_], 1).reshape(-1, 3); W4 = np.array(T); co = co @ W4[:3, :3].T + W4[:3, 3]
    h = bpy.data.hair_curves.new(nm); h.add_curves([5] * n); h.attributes['position'].data.foreach_set('vector', co.astype(np.float32).ravel()); r = h.attributes.get('radius') or h.attributes.new('radius', 'FLOAT', 'POINT'); r.data.foreach_set('value', np.tile(rad * np.array([1, 1, .9, .65, .2]), n).astype(np.float32)); o = link(bpy.data.objects.new(nm, h))
    m = bpy.data.materials.new(nm); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); b = nt.nodes.new('ShaderNodeBsdfPrincipled'); b.inputs['Roughness'].default_value = .62; b.inputs['Specular IOR Level'].default_value = .25; b.inputs['Sheen Weight'].default_value = .25; hi = nt.nodes.new('ShaderNodeHairInfo'); rp = nt.nodes.new('ShaderNodeValToRGB'); rp.color_ramp.elements[0].color = lin(c1); rp.color_ramp.elements[1].color = lin(c2); nt.links.new(hi.outputs['Random'], rp.inputs['Fac']); ou = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(rp.outputs['Color'], b.inputs['Base Color']); nt.links.new(b.outputs[0], ou.inputs[0]); h.materials.append(m); return n
q = float(os.environ.get('HAIR', 1)); shirt = lambda p: ~((p[:, 2] > 4.6) & (p[:, 2] < 21.4)); c1, c2 = '#96653C', '#CFA071'; tot = hairs('h_body', parts['body'], int(60000 * q), 1.25, c1, c2, keep=shirt) + hairs('h_head', parts['head'], int(120000 * q), 1.15, c1, c2, skip=[muzzle] + [ell((s_ * 3.75, -8.9, 32.5), (1.45, 2.6, 1.65)) for s_ in (-1, 1)])
for n_ in ('earl', 'earr'): tot += hairs('h_' + n_, parts[n_], int(26000 * q), .95, c1, c2, skip=ears)
for n_ in ('arml', 'armr'): tot += hairs('h_' + n_, parts[n_], int(56000 * q), 1.15, c1, c2, keep=lambda p, E=parts[n_]: (np.c_[p, np.ones(len(p))] @ np.array(E.inverted()).T)[:, 2] < .1)
for n_, pd in (('legl', pads[0]), ('legr', pads[1])): tot += hairs('h_' + n_, parts[n_], int(64000 * q), 1.15, c1, c2, skip=[pd])
for E in [muzzle, *pads, *ears]: tot += hairs('h_l', E, int(24000 * q), .42, '#E2C6A0', '#F6E6CC', rad=.024, curl=.3)
print('hairs', tot); blk = mat('eye', '#0E0B09', rough=.06, coat=1); [ball('eye', ell((s * 3.75, -9.15, 32.3), (1.02, .8, 1.08)), blk) for s in (-1, 1)]; ball('nose', ell((0, -11.75, 29.6), (1.75, .95, 1.15)), mat('nose', '#1C1411', rough=.35, sheen=.3)); th = mat('mouth', '#2A1C16', rough=.7)
put(tube('mo', [(0, -12.05, 28.6), (0, -11.95, 27.3)], .11, th), T)
for s in (-1, 1): put(tube('mo', [(s * 1.75 * math.sin(t) , -11.95 + .55 * (1 - math.cos(t)), 27.3 - .75 * math.sin(t * 1.25) * .9) for t in np.linspace(0, 1.45, 20)], .11, th), T)
# the white shirt: a little bigger than the body, with folds that run in from the arms
js = fabric('jersey', '#FFFFFF', None, weave=90, weave_k=.03, rough=.9, sheen=.3, fuzz=.03); nu, nv = 200, 90; vs, U = [], []; z0, z1 = 4.0, 21.8
for j in range(nv + 1):
    z = z0 + (z1 - z0) * j / nv; c = math.sqrt(max(.02, 1 - ((z - 13.2) / 11.6) ** 2)); fl = .55 * (1 - j / nv) ** 3
    for i in range(nu): t = 2 * math.pi * i / nu; fo = .26 * math.sin(t * 9 + math.sin(z * .5) * 1.6) * (1 - j / nv) ** 1.3 + .34 * math.exp(-((z - 17.5) / 2.6) ** 2) * math.sin(t * 13 + z * .9) * (abs(math.cos(t)) ** 2) + .16 * math.sin(z * 1.25 + 2.2 * math.sin(2 * t)) * math.exp(-((z - 7) / 3) ** 2) + .9 * noise.noise(Vector((math.cos(t) * 2.2, math.sin(t) * 2.2, z * .16))) * .55 + .22 * math.exp(-((abs(math.cos(t)) - .84) / .12) ** 2) * math.sin(z * 1.7 + 6 * t); r = 1.075 + (fl + fo) / 9; vs.append((9.4 * r * c * math.cos(t), .6 + 8 * r * c * math.sin(t), z + .25 * math.sin(3 * t) * (1 - j / nv))); U.append((i / nu, j / nv))
fs = [(j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i) for j in range(nv) for i in range(nu)]; o = mesh('shirt', vs, fs, js, uv=U); so = o.modifiers.new('t', 'SOLIDIFY'); so.thickness = .16; finish(o, 1); put(o, T)
ring = lambda j, off: [tuple(Vector(vs[j * nu + i]) + Vector((vs[j * nu + i][0], vs[j * nu + i][1] - .6, 0)).normalized() * off) for i in range(nu)]; put(tube('hem', ring(nv, .05), .3, js, True, 5), T); st = mat('stt', '#E9E9E6', rough=.8); put(tube('hm', ring(4, .13), .04, st, True, 2), T)
for s, E in ((-1, parts['arml']), (1, parts['armr'])):  # sleeves
    R_ = E.to_3x3(); vs2, ax = [], (E @ Vector((0, 0, 1)) - E @ Vector((0, 0, 0))); 
    for j in range(31):
        zz = 1.0 - j / 30 * .9; c = math.sqrt(max(.0004, 1 - zz * zz))
        for i in range(80): t = 2 * math.pi * i / 80; r = 1.17 + .16 * (j / 30) ** 2 + .05 * math.sin(5 * t + j * .3) + .06 * math.sin(3 * t - j * .22); vs2.append(tuple(E @ Vector((r * c * math.cos(t), r * c * math.sin(t), zz * 1.1))))
    o = mesh('shirt_s', vs2, [(j * 80 + i, j * 80 + (i + 1) % 80, (j + 1) * 80 + (i + 1) % 80, (j + 1) * 80 + i) for j in range(30) for i in range(80)], js, uv=[(i / 80, j / 30) for j in range(31) for i in range(80)]); so = o.modifiers.new('t', 'SOLIDIFY'); so.thickness = .16; finish(o, 1); put(o, T)
floor(T, 400); softbox(44, 1.1, .9, 1.0, elev=.85)
render(name + suf)
