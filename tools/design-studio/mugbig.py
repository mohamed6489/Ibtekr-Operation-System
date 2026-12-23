"""mugbig.py: the mug with its handle straight behind it, large: C cold, W white (the mug alone), O / P the light on the print. For the 3D preview"""
from cut import *
D = DST + '/mug'; os.makedirs(D, exist_ok=True)
def sv(n, a, q=84, aq=92): b = a.copy(); b[..., :3][b[..., 3] < .004] = 0; Image.fromarray((b.clip(0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{D}/{n}.webp', quality=q, alpha_quality=aq, method=6); print(n, os.path.getsize(f'{D}/{n}.webp') // 1024, 'KB')
h, c, w, k = (rd(f'mugbig/{x}00') for x in ('hot', 'cold', 'white', 'mask')); wall = k[..., 0] * k[..., 3]; sil = k[..., 3]; core = (nd.grey_erosion(wall, 5) > .985).astype(np.float32); near = (nd.grey_dilation(wall, 15) > .02).astype(np.float32); inn = lambda a: np.stack([fill_in(a[..., j], 1 - core) for j in range(3)], -1); H, C, Wt = inn(h), inn(c), inn(w); K = (C - .7 * np.percentile(C[core > .5], 12, axis=0)).clip(0, 1)
for nm, A in (('O', H), ('P', Wt)): o = shade(A, K); o[..., 3] *= near; Z = Image.fromarray((o.clip(0, 1) * 255 + .5).astype(np.uint8), 'RGBA').resize((920, 975), Image.LANCZOS); Z.save(f'{D}/{nm}.webp', quality=84, alpha_quality=95, method=6); print(nm, os.path.getsize(f'{D}/{nm}.webp') // 1024, 'KB')
solid = (nd.grey_erosion(sil, 3) > .97).astype(np.float32); out = (nd.grey_dilation(sil, 15) > .02).astype(np.float32)
for nm, a in (('C', c), ('W', w)): b = a.copy(); b[..., :3] = np.stack([fill_in(a[..., j], 1 - solid) for j in range(3)], -1); b[..., 3] = out; sv(nm, b)  # colour runs a little past the edge: the 3D shape does the cutting
