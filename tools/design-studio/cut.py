"""cut.py [name ...]: every studio picture becomes two layers for the page.
under = the product with a flat white print area; over = the light and shade that falls on the print. White x shade + shine gives the photo back."""
import numpy as np, json, os, re, sys, math
from PIL import Image, ImageDraw
from scipy import ndimage as nd
HERE = os.environ.get('STUDIO_DIR') or (os.environ.get('XDG_CACHE_HOME') or os.path.expanduser('~/.cache')) + '/ibtekr-studio'; SRC, DST = HERE + '/out', HERE + '/img'; MG = 90
rd = lambda n: np.asarray(Image.open(f'{SRC}/{n}.png').convert('RGBA')).astype(np.float32) / 255
def fit(a, shape):
    if a.shape[:2] == shape[:2]: return a
    p = a.copy(); p[..., :3] *= p[..., 3:]  # premultiplied, or the edges pick up the hidden colour
    z = np.stack([np.asarray(Image.fromarray(p[..., i]).resize((shape[1], shape[0]), Image.LANCZOS)) for i in range(4)], -1).clip(0, 1); z[..., :3] /= np.maximum(z[..., 3:], 1e-3); return z.clip(0, 1)
def path_pts(d):  # M H V L Q Z, absolute, to a list of points
    out, x, y, i = [], 0, 0, 0; t = re.findall(r'[MHVLQZ]|-?[\d.]+', d); c = None
    while i < len(t):
        if t[i].isalpha(): c = t[i]; i += 1
        if c == 'Z': continue
        if c in 'ML': x, y = float(t[i]), float(t[i + 1]); i += 2; out.append((x, y)); c = 'L'
        elif c == 'H': x = float(t[i]); i += 1; out.append((x, y))
        elif c == 'V': y = float(t[i]); i += 1; out.append((x, y))
        elif c == 'Q':
            a, b, u, v = map(float, t[i:i + 4]); i += 4
            for k in range(1, 25): q = k / 24; out.append(((1 - q) ** 2 * x + 2 * q * (1 - q) * a + q * q * u, (1 - q) ** 2 * y + 2 * q * (1 - q) * b + q * q * v))
            x, y = u, v
    return out
rr = lambda w, h, r: f'M{r} 0H{w - r}Q{w} 0 {w} {r}V{h - r}Q{w} {h} {w - r} {h}H{r}Q0 {h} 0 {h - r}V{r}Q0 0 {r} 0Z'
def outline(a):
    w, h, c = a['a'][0], a['a'][1], a.get('clip')
    if c == 'circle': return [(w / 2 + w / 2 * math.cos(q * math.pi / 180), h / 2 + h / 2 * math.sin(q * math.pi / 180)) for q in range(0, 360, 2)]
    return path_pts(c) if c else [(0, 0), (w, 0), (w, h), (0, h)]
def area(shape, k, m, polys):  # the print area as a soft mask in picture pixels
    S = 3; im = Image.new('L', (shape[1] * S, shape[0] * S)); d = ImageDraw.Draw(im)
    for pts in polys: d.polygon([((m['x'] + MG + x * m['s']) * k * S, (m['y'] + MG + y * m['s']) * k * S) for x, y in pts], fill=255)
    return np.asarray(im.resize((shape[1], shape[0]), Image.BOX)).astype(np.float32) / 255
def fill_in(v, hole):  # carry what surrounds the hole into it, so nothing shows at its edge
    w = 1 - hole; out, W = np.zeros_like(v), np.zeros_like(w)
    for s in (1.5, 4, 12, 40):
        a = nd.gaussian_filter(v * w, s); b = nd.gaussian_filter(w, s); g = np.minimum(b, 1 - W); g = np.where(b > 1e-3, g, 0); out += np.where(b > 1e-3, a / np.maximum(b, 1e-3), 0) * g; W += g
    return v * w + (out / np.maximum(W, 1e-3)) * hole
def shade(W, K=None, quiet=0):  # D x (W - K) + K, as one layer: colour c, alpha a
    S = W - K if K is not None else W; S = S.clip(0, 1); L = S.mean(-1); a = (1 - L).clip(0, 1); c = (K / np.maximum(a, .02)[..., None]).clip(0, 1) if K is not None else np.zeros_like(W)
    if quiet: a = nd.gaussian_filter(a, quiet)
    return np.dstack([c, a])
def put(name, a, q=84, aq=92, lossless=False):
    os.makedirs(DST, exist_ok=True); b = a.copy(); b[..., :3][b[..., 3] < .004] = 0; im = Image.fromarray((b.clip(0, 1) * 255 + .5).astype(np.uint8), 'RGBA'); f = f'{DST}/{name}.webp'; im.save(f, quality=q, alpha_quality=aq, method=6, lossless=lossless, exact=False); return os.path.getsize(f)
def tidy(a, k, edge=(46, 46, 46, 46), veil=.014):  # edge: how far in, top right bottom left
    a = a.copy(); al = a[..., 3]; al = np.where(al < .9, ((al - veil) / (.9 - veil) * .9).clip(0, 1), al); H, W = al.shape; s = lambda t: (lambda q: q * q * (3 - 2 * q))(t.clip(0, 1)); y, x = np.arange(H)[:, None], np.arange(W)[None, :]; t, r, b, l = [e * k for e in edge]
    a[..., 3] = al * s((y + .5) / t) * s((W - x - .5) / r) * s((H - y - .5) / b) * s((x + .5) / l); return a
VEIL = {'glass': .075}
EDGE = {'glass': (46, 260, 46, 46), 'doll': (46, 108, 46, 60), 'pack': (46, 248, 46, 46), 'desk': (46, 164, 46, 46), 'cap': (46, 172, 90, 46), 'brace-brown': (46, 120, 46, 90), 'brace-black': (46, 120, 46, 90), 'brace-camel': (46, 120, 46, 90), 'neck-gold': (150, 46, 46, 46), 'neck-silver': (150, 46, 46, 46), 'neck-rose': (150, 46, 46, 46), 'album-l': (46, 46, 46, 150), 'album-r': (46, 150, 46, 46), 'card-left': (46, 110, 46, 46), 'card-right': (46, 46, 46, 110), 'book-page': (46, 46, 46, 110)}
GEO = {}; os.makedirs(HERE + '/geo', exist_ok=True); os.makedirs(DST, exist_ok=True)
def crop_of(al, k, pad=2, th=.012):
    ys, xs = np.where(al > th); return max(0, xs.min() - pad), max(0, ys.min() - pad), min(al.shape[1], xs.max() + pad + 1), min(al.shape[0], ys.max() + pad + 1)
def geo(name, m, k, c, solid, **x):  # the frame the page works in: the old units, the crop taken off
    x0, y0, x1, y1 = c; r = lambda v: round(float(v), 2); ys, xs = np.where(solid > .6)
    b = (xs.min() / k, ys.min() / k, (xs.max() + 1) / k, (ys.max() + 1) / k); GEO[name] = dict(w=r((x1 - x0) / k), h=r((y1 - y0) / k), ox=r(m.get('mg', MG) - x0 / k), oy=r(m.get('mg', MG) - y0 / k), box=[r(b[0] - x0 / k), r(b[1] - y0 / k), r(b[2] - b[0]), r(b[3] - b[1])], **x)
def warp_card(a, k, m, w, h, side):  # the open side of a curled card is nearer the camera: put its edges back on the straight, the shadow goes along
    H, Wd = a.shape[:2]; al = a[..., 3] > .97; X, Y = (m['x'] + MG) * k, (m['y'] + MG) * k; x0, x1, y0, y1 = X, X + w * k, Y, Y + h * k; cy = int((y0 + y1) / 2); row = al[cy]; cx = int((x0 + x1) / 2)
    l = cx; r = cx
    while l > 0 and row[l - 1]: l -= 1
    while r < Wd - 1 and row[r + 1]: r += 1
    top, bot = np.zeros(Wd), np.zeros(Wd)
    for x in range(Wd):
        q = min(max(x, l + 2), r - 2); t = b = cy
        while t > 0 and al[t - 1, q]: t -= 1
        while b < H - 1 and al[b + 1, q]: b += 1
        top[x], bot[x] = t, b + 1
    top, bot = nd.gaussian_filter1d(top, 6), nd.gaussian_filter1d(bot, 6)
    sx = np.interp(np.arange(Wd), [0, x0, x1, Wd - 1], [0, l if side == 'left' else x0, r + 1 if side == 'right' else x1, Wd - 1]); yy = np.arange(H); p = a.copy(); p[..., :3] *= p[..., 3:]; cols = np.empty((2, H, Wd), np.float32)
    for x in range(Wd): q = int(round(sx[x])); cols[0, :, x] = np.interp(yy, [0, y0, y1, H - 1], [0, top[q], bot[q], H - 1]); cols[1, :, x] = sx[x]
    z = np.stack([nd.map_coordinates(p[..., i], cols, order=1) for i in range(4)], -1); z[..., :3] /= np.maximum(z[..., 3:], 1e-3); return z.clip(0, 1)
A = lambda w, h, x, y, s, a, **o: dict(w=w, h=h, x=x, y=y, s=s, a=a, **o)
HEX = 'M160 0H480L640 277L480 554H160L0 277Z'; CARDS = [(125 + (i % 4) * 290, 125 + i // 4 * 295) for i in range(12)]
# ---- a flat printed face. k: the same thing printed black, which shows the shine
FLAT = {
  'clock': A(860, 870, 78, 70, 1.173, (600, 600), clip='circle', top='clock_over'),
  'coast': A(760, 760, 80, 70, 1, (600, 600), clip='circle', k='coast_k'), 'hex': A(800, 720, 80, 72, 1, (640, 554), clip=HEX, k='hex_k'), 'tray': A(1500, 960, 170, 120, 1, (1160, 700), clip=rr(1160, 700, 40)),
  'card-front': A(780, 990, 90, 66, 1, (600, 840), warp='left'), 'card-back': A(780, 990, 90, 66, 1, (600, 840), warp='right'), 'card-right': A(780, 990, 90, 66, 1, (600, 840), warp='right'), 'card-left': A(780, 990, 90, 66, 1, (600, 840), warp='left'),
  'key': A(1040, 560, 380, 100, 1, (600, 360), clip=rr(600, 360, 46), k='key_k'), 'box-lid': A(1200, 940, 100, 70, 1, (1000, 700)), 'box-in': A(1200, 940, 100, 70, 1, (1000, 700)),
  'canvas-p': A(900, 1140, 90, 80, 1, (700, 940)), 'canvas-l': A(1200, 920, 90, 80, 1, (1000, 720)), 'canvas-q': A(1060, 1060, 90, 80, 1, (860, 860)), 'puz': A(1280, 920, 60, 60, 1, (1160, 800), cuts=6.5),
  'memo': A(1240, 960, 60, 60, 1, (1120, 840), polys=[[(x - 125 + p, y - 125 + q) for p, q in path_pts(rr(250, 250, 25))] for x, y in CARDS]),
  'cal': A(770, 1040, 70, 100, 1, (630, 891)), 'desk': A(1300, 960, 80, 100, 1, (1140, 700), wire=46), 'doll': A(1100, 1340, 401, 700, .66, (450, 450), clip='circle'),
  'album-cover': A(960, 950, 80, 60, 1, (800, 800)), 'album-r': A(960, 950, 80, 60, 1, (800, 800)), 'album-l': A(960, 950, 80, 60, 1, (800, 800)),
  'book-cover': A(800, 800, 80, 80, 1, (640, 640)), 'book-page': A(800, 800, 61, 80, 1, (640, 640)), 'choc-lid': A(640, 640, 48, 48, 1, (544, 544)), 'choc-card': A(640, 640, 76, 110, 1, (488, 420)), 'choc-in': A(640, 640, 66, 66, 1, (508, 508)),
}
def flat(name):
    m = FLAT[name]; W = rd(name); k = W.shape[1] / (m['w'] + 2 * MG); W = tidy(W, k, EDGE.get(name, (46,) * 4))
    if m.get('warp'): W = warp_card(W, k, m, *m['a'], m['warp'])
    am = area(W.shape, k, m, m.get('polys') or [outline(m)]); K = fit(rd(m['k']), W.shape)[..., :3] if m.get('k') else None; K = None if K is None else (K - .82 * np.median(K[am > .99], 0)).clip(0, 1); rgb = W[..., :3].copy()
    if m.get('cuts'): base = nd.median_filter(rgb.mean(-1), 41); d = (base - rgb.mean(-1)).clip(0, 1); d = (d - .004).clip(0, 1); d = nd.gaussian_filter(d ** .8, .55); rgb = (rgb - (d * m['cuts'])[..., None]).clip(.12, 1)
    inner = nd.grey_erosion(am, 3); rgb = np.where(((inner < .99) & (am > .001))[..., None], np.stack([fill_in(rgb[..., i], (inner < .99).astype(np.float32)) for i in range(3)], -1), rgb)  # the last pixel at the edge is half table
    o = shade(rgb, K, 0 if m.get('cuts') else .8)
    if m.get('wire'):  # holes and rings along the top: opaque, in their own colour
        L = rgb.mean(-1); p = np.median(L[am > .99]); b = nd.gaussian_filter(((p - L - .05) / .22).clip(0, 1), .6) * (np.arange(W.shape[0])[:, None] < (m['y'] + MG + m['wire']) * k); c = ((rgb - (1 - b[..., None]) * p) / np.maximum(b, .05)[..., None]).clip(0, 1); g = b[..., None] > .02; a2 = 1 - (1 - o[..., 3]) * (1 - b); o[..., :3] = np.where(g, c * b[..., None] / np.maximum(a2, .02)[..., None], o[..., :3]).clip(0, 1); o[..., 3] = np.where(g[..., 0], a2, o[..., 3])
    o[..., 3] *= am
    if m.get('top'): T = tidy(fit(rd(m['top']), W.shape), k); t = T[..., 3:]; a2 = t + o[..., 3:] * (1 - t); o = np.dstack([((T[..., :3] * t + o[..., :3] * o[..., 3:] * (1 - t)) / np.maximum(a2, .01)).clip(0, 1), a2[..., 0]])  # hands and marks, already photographed on nothing
    u = W.copy(); u[..., :3] = u[..., :3] * (1 - am[..., None]) + am[..., None]; u[..., 3] = np.maximum(u[..., 3], am)
    c = crop_of(u[..., 3], k); x0, y0, x1, y1 = c; geo(name, m, k, c, W[..., 3]); return put(name + '-u', u[y0:y1, x0:x1]) , put(name + '-o', o[y0:y1, x0:x1], 80, 90)
# ---- cloth: the page fills the colour through the mask, the photo brings the folds
CLOTH = {
  'tee-front': A(1200, 1200, 0, 0, 1, (0, 0), k='tee-front_k', mg=0), 'tee-back': A(1200, 1200, 0, 0, 1, (0, 0), k='tee-back_k', mg=0), 'hood-front': A(1500, 1560, 0, 0, 1, (0, 0), k='hood-front_k', cords=[([(623, 468), (620, 500), (626, 550), (625, 620), (619, 632), (619, 657)], 11), ([(722, 468), (721, 500), (727, 560), (724, 620), (727, 645), (728, 673)], 11), ([(620, 468), (626, 468)], 15), ([(719, 468), (725, 468)], 15)]), 'hood-back': A(1500, 1560, 0, 0, 1, (0, 0), k='hood-back_k'),
  'cap': A(1100, 860, 0, 0, 1, (0, 0), k='cap_k'), 'tote': A(1200, 1420, 0, 0, 1, (0, 0), k='tote_k'), 'baby': A(1200, 1320, 0, 0, 1, (0, 0)), 'cush': A(1400, 1300, 0, 0, 1, (0, 0), k='cush_k'), 'pack': A(1200, 1340, 0, 0, 1, (0, 0)), 'pillow': A(1300, 1220, 0, 0, 1, (0, 0)),
}
def cloth(name):
    m = CLOTH[name]; mg = m.get('mg', MG); W = rd(name); k = W.shape[1] / (m['w'] + 2 * mg); W = tidy(W, k, EDGE.get(name, (46 if mg else 10,) * 4)); mk = rd(name + '_m')[..., 3]; mk = np.where(mk > .985, 1, mk)
    K = fit(rd(m['k']), W.shape)[..., :3] if m.get('k') and os.path.exists(f"{SRC}/{m['k']}.png") else None; core = (nd.grey_erosion(mk, 3) > .99).astype(np.float32)
    rgb = np.stack([fill_in(W[..., i], 1 - core) for i in range(3)], -1); K = None if K is None else np.stack([fill_in(K[..., i], 1 - core) for i in range(3)], -1)
    K = None if K is None else (K - .55 * np.median(K[core > .5], 0)).clip(0, 1); o = shade(rgb, K)
    if m.get('cords'):
        S = 3; im = Image.new('L', (W.shape[1] * S, W.shape[0] * S)); d = ImageDraw.Draw(im); [d.line([(x * k * S / .8, y * k * S / .8) for x, y in l], fill=255, width=round(wd * k * S / .8), joint='curve') for l, wd in m['cords']]; b = nd.gaussian_filter(np.asarray(im.resize((W.shape[1], W.shape[0]), Image.BOX)).astype(np.float32) / 255, .7); a2 = 1 - (1 - o[..., 3]) * (1 - b); o[..., :3] = ((o[..., :3] * (o[..., 3] * (1 - b))[..., None] + W[..., :3] * b[..., None]) / np.maximum(a2, .02)[..., None]).clip(0, 1); o[..., 3] = a2
    o[..., 3] *= mk; hole = (nd.grey_dilation(mk, 3) > .004).astype(np.float32); r = W.copy(); r[..., 3] = fill_in(W[..., 3] * (1 - hole), hole) * 1; r[..., :3] = np.stack([fill_in(W[..., i], hole) for i in range(3)], -1)
    keep = ((mk < .02) & (W[..., 3] > .9)).astype(np.float32); r[..., 3] = np.maximum(r[..., 3], keep * W[..., 3]); c = crop_of(np.maximum(W[..., 3], mk), k); x0, y0, x1, y1 = c; geo(name, m, k, c, W[..., 3])
    z = np.ones(W.shape, np.float32); z[..., 3] = mk; return put(name + '-r', r[y0:y1, x0:x1], 78, 80), put(name + '-m', z[y0:y1, x0:x1], 50, 96), put(name + '-o', o[y0:y1, x0:x1], 82, 92)
# ---- as it is: the words go straight on the material
PLAIN = {
  'wood': A(1500, 960, 222, 150, .88, (1200, 750)), 'nb': A(900, 1170, 214, 220, 1, (480, 720)), 'pen': A(1600, 460, 400, 194, .5, (1520, 128)), 'glass': A(900, 1040, 230, 428, .5, (880, 640)), 'apron': A(1200, 1400, 294, 396, .68, (900, 660)),
  'neck-gold': A(1000, 940, 380, 470, .48, (500, 380)), 'neck-silver': A(1000, 940, 380, 470, .48, (500, 380)), 'neck-rose': A(1000, 940, 380, 470, .48, (500, 380)), 'brace-brown': A(1200, 700, 0, 0, .42, (1100, 240)), 'brace-black': A(1200, 700, 0, 0, .42, (1100, 240)), 'brace-camel': A(1200, 700, 0, 0, .42, (1100, 240)),
  'choc-over': A(640, 640, 0, 0, 1, (640, 640)), 'choc-a': A(640, 640, 0, 0, 1, (640, 640)), 'choc-m': A(640, 640, 0, 0, 1, (640, 640)), 'ring': A(770, 1040, 70, 100, 1, (630, 600)),
}
def plain(name):
    m = PLAIN[name]; W = rd(name); k = W.shape[1] / (m['w'] + 2 * MG); W = tidy(W, k, EDGE.get(name, (46,) * 4), VEIL.get(name, .014))
    if name == 'glass': W = karkade(W)
    c = (0, 0, W.shape[1], W.shape[0]) if name == 'choc-m' else crop_of(W[..., 3], k); x0, y0, x1, y1 = c; geo(name, m, k, c, W[..., 3]); return (put(name + '-u', W[y0:y1, x0:x1], 86),)
def karkade(W):  # a deeper red, the way cold hibiscus looks
    r = W[..., :3]; q = ((r[..., 0] - r[..., 1] - .08) / .16).clip(0, 1); q = nd.gaussian_filter(q, 1)[..., None]; L = r.mean(-1, keepdims=True); deep = np.concatenate([r[..., :1] ** 1.7 * .92, r[..., 1:2] ** 2.3 * .62, r[..., 2:3] ** 2.0 * .74], -1); out = W.copy(); out[..., :3] = r * (1 - q) + deep * q; return out
if __name__ == '__main__':
    want = sys.argv[1:]; tot = 0
    for D, f in ((FLAT, flat), (CLOTH, cloth), (PLAIN, plain)):
        for n in D:
            if want and n not in want: continue
            if not os.path.exists(f'{SRC}/{n}.png'): print('missing', n); continue
            z = f(n); tot += sum(z); print(n, [f'{b // 1024}K' for b in z], GEO[n])
            json.dump(GEO[n], open(f'{HERE}/geo/{n}.json', 'w'))
    print('total', tot // 1024, 'KB')
