"""mugcut.py [frame ...]: the mug's 24 angles, each one picture holding its layers (4 x 2 cells: h c w m / o p s). h hot, c cold, w white: the mug alone. o / p: light on the print of the magic / white mug. m: the part of the wall you can see. s: only the shadow on the table (one for every state)"""
import sys; from cut import *
D = DST + '/mug'; os.makedirs(D, exist_ok=True)
CELL = {'h': (0, 0), 'c': (1, 0), 'w': (2, 0), 'm': (3, 0), 'o': (0, 1), 'p': (1, 1), 's': (2, 1)}; SHEET = {}
def sv(n, a, *_): b = a.copy(); b[..., :3][b[..., 3] < .004] = 0; SHEET[n[0]] = Image.fromarray((b.clip(0, 1) * 255 + .5).astype(np.uint8), 'RGBA'); return 0
def one(i):
    n = f'{i:02d}'; r = lambda k: rd(f'mug/{k}{n}'); h, c, w, k = r('hot'), r('cold'), r('white'), r('mask'); t = 0; assert h.shape == c.shape == w.shape == k.shape, n
    wall = k[..., 0] * k[..., 3]; sil = nd.gaussian_filter(k[..., 3], .6); hole = (nd.grey_dilation(sil, 3) > .004).astype(np.float32); core = (nd.grey_erosion(wall, 3) > .985).astype(np.float32)
    inn = lambda a: np.stack([fill_in(a[..., j], 1 - core) for j in range(3)], -1); H, C, Wt = inn(h), inn(c), inn(w); K = (C - .7 * np.percentile(C[core > .5], 12, axis=0)).clip(0, 1)
    for nm, A in (('o', H), ('p', Wt)): o = shade(A, K); o[..., 3] *= wall; t += sv(nm + n, o, 82, 92)
    t += sv('m' + n, np.dstack([np.ones(h.shape[:2] + (3,), np.float32), wall]), 40, 95)
    for nm, a in (('h', h), ('c', c), ('w', w)): b = a.copy(); b[..., :3] = (a[..., :3] * (a[..., 3] / np.maximum(sil, .08))[..., None]).clip(0, 1); b[..., 3] = sil; t += sv(nm + n, b)
    y, x = np.mgrid[0:h.shape[0], 0:h.shape[1]] / np.array([h.shape[1]] * 2)[:, None, None]; dy = y - .815; e = np.hypot((x - .5) / .5, np.where(dy < 0, dy / .3, dy / .12)); f = ((1 - e) / .62).clip(0, 1); f = f * f * (3 - 2 * f)  # the shadow dies away in a soft oval
    s = np.zeros_like(h); o_ = h[..., 3] * (1 - hole); q = np.where(hole > 0, nd.grey_dilation(o_, 13), o_); q = nd.gaussian_filter(q, 1.3); s[..., 3] = q * f; s[..., :3] = .07; SHEET['s'] = Image.fromarray((s.clip(0, 1) * 255).astype(np.uint8), 'RGBA').resize((s.shape[1] // 2, s.shape[0] // 2), Image.LANCZOS); ch, cw = h.shape[:2]; Z = Image.new('RGBA', (cw * 4, ch * 2)); [Z.paste(im, (cw * CELL[k][0], ch * CELL[k][1])) for k, im in SHEET.items()]; Z.save(f'{D}/{n}.webp', quality=82, alpha_quality=92, method=6); t = os.path.getsize(f'{D}/{n}.webp'); print(n, t // 1024, 'KB')
if __name__ == '__main__': [one(int(x)) for x in sys.argv[1:]]
