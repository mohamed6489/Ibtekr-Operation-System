# Product studio: Cycles on the CPU, one soft set for every product. No paid generation, no third-party pictures.
import bpy, math, os, json, sys, time
import numpy as np
from mathutils import Vector, Matrix, noise
STUDIO = os.environ.get('STUDIO_DIR') or os.path.join(os.environ.get('XDG_CACHE_HOME') or os.path.expanduser('~/.cache'), 'ibtekr-studio')
OUT = os.path.join(STUDIO, 'out'); os.makedirs(OUT, exist_ok=True)

def lin(h, a=1.0):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4) for x in c) + (a,)

def reset(spp=64, w=1200, h=1200, view='Khronos PBR Neutral', look='None', exposure=0.0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles
    c.device = 'CPU'; c.samples = spp; c.use_adaptive_sampling = True; c.adaptive_threshold = .035; c.use_denoising = True
    c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 8; c.diffuse_bounces = 4; c.glossy_bounces = 4; c.transmission_bounces = 8; c.transparent_max_bounces = 8
    c.caustics_reflective = False; c.caustics_refractive = False; c.blur_glossy = .5; c.sample_clamp_indirect = 6
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100
    s.render.film_transparent = True; s.render.threads_mode = 'AUTO'
    s.view_settings.view_transform = view
    try: s.view_settings.look = look
    except Exception as e: print('look', e)
    s.view_settings.exposure = exposure + float(os.environ.get('EXPO', 0)); s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.render.image_settings.color_depth = '8'
    w_ = bpy.data.worlds.new('w'); s.world = w_; w_.use_nodes = True; bg = w_.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, .97, .93, 1); bg.inputs[1].default_value = .35
    return s

def link(o): bpy.context.scene.collection.objects.link(o); return o

def area(loc, aim, size, power, color=(1, 1, 1), size_y=None, name='L'):
    d = bpy.data.lights.new(name, 'AREA'); d.energy = power; d.color = color; d.size = size
    if size_y: d.shape = 'RECTANGLE'; d.size_y = size_y
    o = link(bpy.data.objects.new(name, d)); o.location = loc; o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o

def camera(loc, aim, lens=85, ortho=None, up='Y'):
    d = bpy.data.cameras.new('C'); o = link(bpy.data.objects.new('C', d)); d.sensor_fit = 'HORIZONTAL'
    if ortho: d.type = 'ORTHO'; d.ortho_scale = ortho
    else: d.lens = lens
    o.location = loc; o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', up).to_euler(); bpy.context.scene.camera = o; d.clip_end = 1000; return o

def catcher(z=0, size=20, rot=None, loc=None):
    bpy.ops.mesh.primitive_plane_add(size=size, location=loc or (0, 0, z)); o = bpy.context.object
    if rot: o.rotation_euler = rot
    o.is_shadow_catcher = True; o.name = 'floor'; m = bpy.data.materials.new('floor'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = lin('#EFE4CE'); m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1; o.data.materials.append(m); return o

def mat(name, color='#ffffff', rough=.5, metal=0, coat=0, coat_rough=.05, sheen=0, spec=.5, trans=0, ior=1.5, sss=0, sss_col=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; i = b.inputs
    i['Base Color'].default_value = lin(color) if isinstance(color, str) else color; i['Roughness'].default_value = rough; i['Metallic'].default_value = metal
    i['Coat Weight'].default_value = coat; i['Coat Roughness'].default_value = coat_rough; i['Sheen Weight'].default_value = sheen; i['Specular IOR Level'].default_value = spec
    i['Transmission Weight'].default_value = trans; i['IOR'].default_value = ior
    if sss: i['Subsurface Weight'].default_value = sss; i['Subsurface Radius'].default_value = (.4, .25, .15); i['Subsurface Scale'].default_value = .4
    return m

class N:  # small helper to write node trees briefly
    def __init__(s, m): s.m = m; s.t = m.node_tree; s.b = s.t.nodes['Principled BSDF']
    def add(s, kind, **kw):
        n = s.t.nodes.new('ShaderNode' + kind)
        for k, v in kw.items():
            if hasattr(n, k): setattr(n, k, v)
            else: n.inputs[k.replace('_', ' ')].default_value = v
        return n
    def ln(s, a, b): s.t.links.new(a, b)
    def bump(s, h, strength=.2, dist=.1, normal=None):
        n = s.add('Bump'); n.inputs['Strength'].default_value = strength; n.inputs['Distance'].default_value = dist; s.ln(h, n.inputs['Height'])
        if normal is not None: s.ln(normal, n.inputs['Normal'])
        return n

def mesh(name, verts, faces, m=None, smooth=True, uv=None):
    d = bpy.data.meshes.new(name); d.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces]); d.update()
    if smooth: d.polygons.foreach_set('use_smooth', [True] * len(d.polygons))
    if uv is not None:
        l = d.uv_layers.new(name='uv'); idx = np.empty(len(d.loops), dtype=np.int32); d.loops.foreach_get('vertex_index', idx); l.data.foreach_set('uv', np.asarray(uv, dtype=np.float32)[idx].ravel())
    o = link(bpy.data.objects.new(name, d))
    if m: d.materials.append(m)
    return o

def lathe(name, prof, m, seg=160, close=False):  # prof: [(r, z)] turned round Z
    vs, fs = [], []; n = len(prof)
    for k in range(seg):
        a = 2 * math.pi * k / seg; vs += [(r * math.cos(a), r * math.sin(a), z) for r, z in prof]
    for k in range(seg):
        for j in range(n - (0 if close else 1)):
            a, b = k * n + j, k * n + (j + 1) % n; c, d = ((k + 1) % seg) * n + (j + 1) % n, ((k + 1) % seg) * n + j; fs.append((a, d, c, b))
    return mesh(name, vs, fs, m)

def smooth_prof(pts, r=.12, n=6):  # rounds the corners of a profile
    out = [pts[0]]
    for i in range(1, len(pts) - 1):
        p, a, b = map(Vector, (pts[i], pts[i - 1], pts[i + 1])); da, db = (a - p), (b - p); q = min(r, da.length * .45, db.length * .45); s, e = p + da.normalized() * q, p + db.normalized() * q
        out += [tuple(((1 - t) ** 2) * s + 2 * t * (1 - t) * p + t * t * e) for t in np.linspace(0, 1, n)]
    out.append(pts[-1]); return out

def render(name):
    s = bpy.context.scene; s.render.filepath = os.path.join(OUT, name + '.png'); t = time.time(); bpy.ops.render.render(write_still=True); print('RENDERED', name, round(time.time() - t, 1), 's', flush=True)

def frame(M, u, s=1, k=1.0, z=0, D=None, tele=3.2, dx=0, dy=0):
    """the camera straight above: M['w'] x M['h'] page pixels, u units a millimetre, s the design's scale. Returns P(px, py) -> cm on the table"""
    mg = float(os.environ.get('MG', 90)); cm = 1 / (u * 10 * s); W, H = (M['w'] + 2 * mg) * cm, (M['h'] + 2 * mg) * cm; r = bpy.context.scene.render; r.resolution_x, r.resolution_y = round((M['w'] + 2 * mg) * k), round((M['h'] + 2 * mg) * k); D = D or tele * max(W, H)
    d = bpy.data.cameras.new('C'); o = link(bpy.data.objects.new('C', d)); d.sensor_fit = 'HORIZONTAL'; d.sensor_width = 36; d.lens = 36 * D / W; d.clip_end = 5000; o.location = (0, 0, z + D); bpy.context.scene.camera = o
    f = lambda x, y: ((x - M['w'] / 2) * cm, (M['h'] / 2 - y) * cm); f.cm = cm; f.W, f.H = W, H; return f

def softbox(size, key=1.0, fill=1.0, top=1.0, warm=(1, .975, .94), cool=(.96, .98, 1), side=-1, elev=.9):
    """window light from the upper left, a wide fill, a high top light. size: about how big the product is, in cm"""
    a = size; e = a * a
    area((side * a * 1.15, a * 1.0, a * 1.9 * elev), (0, 0, 0), a * .85, e * 33 * key, warm); area((-side * a * 1.4, -a * .9, a * 2.0), (0, 0, 0), a * 2.0, e * 16 * fill, cool); area((0, 0, a * 3.2), (0, 0, 0), a * 2.2, e * 14 * top)

def rbox(name, w, h, t, r, m, bev=.08, seg=4, loc=(0, 0, 0), corner=10, hole=None):
    """a slab w x h with round corners r, t thick, its top at loc.z + t"""
    pts = []; 
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(corner + 1): a = math.radians(a0 + 90 * i / corner); pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return prism(name, pts, t, m, bev, seg, loc, [hole] if hole else None)

def prism(name, pts, t, m, bev=.08, seg=4, loc=(0, 0, 0), holes=None):
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'
    for p in [pts] + (holes or []):
        s = c.splines.new('POLY'); s.points.add(len(p) - 1)
        for i, q in enumerate(p): s.points[i].co = (q[0], q[1], 0, 1)
        s.use_cyclic_u = True
    c.extrude = max(.0001, t / 2 - bev); c.bevel_depth = bev; c.bevel_resolution = seg; c.offset = -bev; o = link(bpy.data.objects.new(name, c)); o.location = (loc[0], loc[1], loc[2] + t / 2)
    if m: c.materials.append(m)
    return o

def circle(r, n=160, cx=0, cy=0): return [(cx + r * math.cos(2 * math.pi * i / n), cy + r * math.sin(2 * math.pi * i / n)) for i in range(n)]

def to_mesh(o):  # a curve object as a mesh object
    bpy.context.view_layer.update(); d = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); n = link(bpy.data.objects.new(o.name, d)); n.matrix_world = o.matrix_world.copy(); bpy.data.objects.remove(o); return n

def tube(name, pts, r, m, closed=False, res=6, kind='POLY'):
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = res; c.use_fill_caps = True
    s = c.splines.new(kind); s.points.add(len(pts) - 1)
    for i, p in enumerate(pts): s.points[i].co = (*p, 1)
    s.use_cyclic_u = closed; o = link(bpy.data.objects.new(name, c)); c.materials.append(m); return o

def obj_coords(n, scale=(1, 1, 1), rot=(0, 0, 0), loc=(0, 0, 0)):
    tc = n.add('TexCoord'); mp = n.add('Mapping'); mp.inputs['Scale'].default_value = scale; mp.inputs['Rotation'].default_value = rot; mp.inputs['Location'].default_value = loc; n.ln(tc.outputs['Object'], mp.inputs['Vector']); return mp.outputs['Vector']

def ramp(n, fac, stops):
    r = n.add('ValToRGB'); e = r.color_ramp.elements
    while len(e) < len(stops): e.new(.5)
    for x, (p, c) in zip(e, stops): x.position = p; x.color = lin(c) if isinstance(c, str) else c
    n.ln(fac, r.inputs['Fac']); return r

def wood(name='wood', tone=('#8A5A33', '#B98352', '#D2A273', '#E0B88C'), rough=.42, scale=1.0, coat=.12, along='x', seed=0.0, grain=1.0, con=1.0):
    m = mat(name, '#B98352', rough=rough, coat=coat, coat_rough=.3); n = N(m); r = (0, 0, 0) if along == 'x' else (0, 0, math.pi / 2)
    v = obj_coords(n, (.035 * scale, .42 * scale, .42 * scale), r, (seed, seed * 1.7, seed * .6)); w = n.add('TexNoise'); w.inputs['Scale'].default_value = 1.1; w.inputs['Detail'].default_value = 3; n.ln(v, w.inputs['Vector'])
    ad = n.add('VectorMath'); ad.operation = 'ADD'; sc = n.add('VectorMath'); sc.operation = 'SCALE'; sc.inputs['Scale'].default_value = 1.6; n.ln(w.outputs['Color'], sc.inputs[0]); n.ln(v, ad.inputs[0]); n.ln(sc.outputs['Vector'], ad.inputs[1])
    a = n.add('TexWave'); a.wave_type = 'BANDS'; a.bands_direction = 'Y'; a.inputs['Scale'].default_value = .62; a.inputs['Distortion'].default_value = 5.5; a.inputs['Detail'].default_value = 3; a.inputs['Detail Scale'].default_value = 1.3; n.ln(ad.outputs['Vector'], a.inputs['Vector'])
    v2 = obj_coords(n, (.22 * scale, 9 * scale, 9 * scale), r, (seed, 0, 0)); f = n.add('TexNoise'); f.inputs['Scale'].default_value = 2.2; f.inputs['Detail'].default_value = 6; f.inputs['Roughness'].default_value = .65; n.ln(v2, f.inputs['Vector'])
    mx = n.add('Mix'); mx.data_type = 'FLOAT'; mx.inputs[0].default_value = .42 * grain; n.ln(a.outputs['Fac'], mx.inputs[2]); n.ln(f.outputs['Fac'], mx.inputs[3])
    c = ramp(n, mx.outputs[0], [(.5 - .38 * con, tone[0]), (.5 - .12 * con, tone[1]), (.5 + .12 * con, tone[2]), (.5 + .4 * con, tone[3])]); n.ln(c.outputs['Color'], n.b.inputs['Base Color']); b = n.bump(f.outputs['Fac'], .16, .05); n.ln(b.outputs['Normal'], n.b.inputs['Normal']); return m

def metal(name, color='#C9CBCF', rough=.22, brushed=0, along='x'):
    m = mat(name, color, rough=rough, metal=1)
    if brushed: n = N(m); v = obj_coords(n, (1, 90, 90) if along == 'x' else (90, 1, 90)); t = n.add('TexNoise'); t.inputs['Scale'].default_value = 3; t.inputs['Detail'].default_value = 4; n.ln(v, t.inputs['Vector']); b = n.bump(t.outputs['Fac'], brushed, .02); n.ln(b.outputs['Normal'], n.b.inputs['Normal'])
    return m

def paper(name='paper', color='#FFFFFF', rough=.75, grain=.05, scale=9):
    m = mat(name, color, rough=rough, spec=.3)
    if grain: n = N(m); v = obj_coords(n, (scale,) * 3); t = n.add('TexNoise'); t.inputs['Scale'].default_value = 2; t.inputs['Detail'].default_value = 5; n.ln(v, t.inputs['Vector']); b = n.bump(t.outputs['Fac'], grain, .05); n.ln(b.outputs['Normal'], n.b.inputs['Normal'])
    return m

def leather(name, color, scale=1.0, rough=.48, k=.35):
    m = mat(name, color, rough=rough, spec=.45); n = N(m); v = obj_coords(n, (scale,) * 3); a = n.add('TexVoronoi'); a.feature = 'DISTANCE_TO_EDGE'; a.inputs['Scale'].default_value = 9; b = n.add('TexNoise'); b.inputs['Scale'].default_value = 3; b.inputs['Detail'].default_value = 6
    ds = n.add('TexNoise'); ds.inputs['Scale'].default_value = 6; n.ln(v, ds.inputs['Vector']); mv = n.add('Mix'); mv.data_type = 'VECTOR'; mv.inputs[0].default_value = .08; n.ln(v, mv.inputs[4]); n.ln(ds.outputs['Color'], mv.inputs[5]); n.ln(mv.outputs[1], a.inputs['Vector']); n.ln(v, b.inputs['Vector'])
    r = ramp(n, a.outputs['Distance'], [(0, (0, 0, 0, 1)), (.09, (1, 1, 1, 1))]); q = n.bump(r.outputs['Color'], k, .03); q2 = n.bump(b.outputs['Fac'], .25, .12, q.outputs['Normal']); n.ln(q2.outputs['Normal'], n.b.inputs['Normal'])
    hs = n.add('HueSaturation'); hs.inputs['Color'].default_value = lin(color); mr = n.add('MapRange'); mr.inputs['From Min'].default_value = .3; mr.inputs['From Max'].default_value = .7; mr.inputs['To Min'].default_value = .82; mr.inputs['To Max'].default_value = 1.14; n.ln(b.outputs['Fac'], mr.inputs['Value']); n.ln(mr.outputs['Result'], hs.inputs['Value']); n.ln(hs.outputs['Color'], n.b.inputs['Base Color']); return m
