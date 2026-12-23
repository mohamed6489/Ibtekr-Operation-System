# the mug at many angles, for every still and for phones without WebGL. usage: p_mug.py <set: hot|cold|white|mask> <first> <step> <px> [folder]
from studio import *
which, first, step, px = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]); N_ = 24; SPP = int(os.environ.get('SPP', 28)); F = sys.argv[5] if len(sys.argv) > 5 else 'mug'; D = os.path.join(OUT, F); os.makedirs(D, exist_ok=True)
reset(SPP, px, round(px * 1.06)); R, H, PITCH = 4.1, 9.6, 8.6
def glaze(nm, c, rough=.09): return mat(nm, c, rough=rough, coat=.6, coat_rough=.03, spec=.55)
flat = which == 'mask'
def em(nm, v):
    m = bpy.data.materials.new(nm); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); e = t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (v, v, v, 1); o = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(e.outputs[0], o.inputs[0]); return m
blackout, body_c = dict(hot=(True, '#F4F2EE'), cold=(True, '#0B0A09'), white=(False, '#F4F2EE'), mask=(True, ''))[which]
body = em('b', 1) if flat else glaze('body', body_c); rest = em('r', 0) if flat else glaze('rest', '#0B0A09' if blackout else '#F4F2EE'); inn = em('i', 0) if flat else glaze('inn', '#F7F3EA', .16)
root = link(bpy.data.objects.new('root', None)); own = lambda o: setattr(o, 'parent', root) or o
own(lathe('body', [(R, z) for z in np.linspace(.42, H - .34, 30)], body, 192))
own(lathe('foot', smooth_prof([(0, .16), (2.9, .16), (3.05, 0), (3.5, 0), (3.72, .05), (R, .42)], .16, 6), rest, 192)); own(lathe('rim', smooth_prof([(R, H - .34), (R, H - .02), (R - .12, H + .1), (R - .3, H + .02), (R - .34, H - .3)], .1, 6), rest if not blackout or flat else glaze('rm', '#0B0A09'), 192))
own(lathe('in', smooth_prof([(R - .34, H - .3), (R - .36, .9), (R - .9, .5), (0, .46)], .4, 8), inn, 160))
if which in ('hot', 'white') and not flat: tea = mat('tea', '#5A2410', rough=.03, spec=.5, coat=.5); own(lathe('tea', [(0, H - 1.25), (R - .55, H - 1.25), (R - .36, H - 1.18)], tea, 160))
# the handle: an ellipse swept along an ear
pts = [(R - .24, H * .812), (R + .5, H * .826), (R + 1.7, H * .806), (R + 2.5, H * .69), (R + 2.62, H * .52), (R + 2.15, H * .35), (R + 1.1, H * .238), (R - .24, H * .214)]; q = []
P3 = [Vector((a, 0, b)) for a, b in pts]; P3 = [P3[0] * 2 - P3[1]] + P3 + [P3[-1] * 2 - P3[-2]]
for i in range(1, len(P3) - 2):
    for t in np.linspace(0, 1, 16, False): a, b, c, d = P3[i - 1], P3[i], P3[i + 1], P3[i + 2]; q.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
q.append(P3[-2]); n = len(q); vs, fs = [], []
for i, p in enumerate(q):
    t = (q[min(n - 1, i + 1)] - q[max(0, i - 1)]).normalized(); nn = Vector((-t.z, 0, t.x)); e = min(i, n - 1 - i) / (n - 1); fl = 1 + .5 * math.exp(-(e / .06) ** 2)
    for j in range(28): a = 2 * math.pi * j / 28; vs.append(tuple(p + nn * .40 * fl * math.cos(a) + Vector((0, 1, 0)) * .66 * fl * math.sin(a)))
for i in range(n - 1):
    for j in range(28): fs.append((i * 28 + j, i * 28 + (j + 1) % 28, (i + 1) * 28 + (j + 1) % 28, (i + 1) * 28 + j))
own(mesh('ear', vs, fs, rest))
p = math.radians(PITCH); dist = 90; aim = Vector((0, 0, H * .47)); cam = camera(aim + Vector((0, -dist * math.cos(p), dist * math.sin(p))), aim, up='Y'); cam.rotation_euler = (aim - cam.location).to_track_quat('-Z', 'Y').to_euler(); W = 16.2; cam.data.sensor_width = 36; cam.data.lens = 36 * dist / W
if not flat:
    catcher(0, 300); a = 13; area((-a * 1.3, -a * .8, a * 1.55), (0, 0, 4), a * .7, a * a * 30, (1, .975, .94), a * 1.5); area((a * 1.7, -a * .5, a * 1.1), (0, 0, 4), a * .5, a * a * 13, (.96, .98, 1), a * 1.8); area((0, a * .4, a * 2.6), (0, 0, 4), a * 1.8, a * a * 17); area((0, -a * 2.6, a * .9), (0, 0, 4), a * 2.4, a * a * 11)
else: bpy.context.scene.view_settings.view_transform = 'Raw'; bpy.context.scene.cycles.samples = 16; bpy.context.scene.cycles.use_denoising = False
from bpy_extras.object_utils import world_to_camera_view as wv
bpy.context.view_layer.update(); s = bpy.context.scene; g = lambda x, y, z: (lambda c: [round(c.x, 5), round(1 - c.y, 5)])(wv(s, cam, Vector((x, y, z)))); json.dump(dict(top=[g(-R, 0, H - .34), g(R, 0, H - .34), g(0, -R, H - .34)], bot=[g(-R, 0, .42), g(R, 0, .42), g(0, -R, .42)], n=N_), open(os.path.join(D, 'geo.json'), 'w'))
for i in range(first, N_, step):  # 0: the handle straight away from us; then clockwise seen from above
    root.rotation_euler = (0, 0, math.pi / 2 - 2 * math.pi * i / N_); render(f'{F}/{which}{i:02d}')
