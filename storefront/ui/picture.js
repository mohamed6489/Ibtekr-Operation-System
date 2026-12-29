// A picture of the site at the size it is shown. `set` is what the data says of it: its own size first, then the smaller ones kept beside it
// («1800x770 400x171 768x329»); a picture that says nothing of its sizes is asked as it is, in the room the page keeps for it.
import { esc } from './escape.js';

const okay = (u) => /^(https:\/\/|\/(?!\/))/.test(String(u ?? ''));
export const sizesOf = (p) => String(p?.set ?? '').trim().split(/\s+/).map((s) => s.match(/^(\d+)x(\d+)$/)).filter(Boolean).map((m) => [Number(m[1]), Number(m[2])]);
const small = (src, w, h) => src.replace(/(\.\w+)$/, `-${w}x${h}$1`);
/** → [width, address] of every size with the picture's own proportions, the smallest first. */
export function widths(p) {
  const all = sizesOf(p); if (!all.length || !okay(p.src)) return [];
  const [W, H] = all[0]; return [...all.slice(1).filter(([w, h]) => w >= 180 && Math.abs(w / h - W / H) < 0.03).map(([w, h]) => [w, small(p.src, w, h)]), [W, p.src]].sort((a, b) => a[0] - b[0]);
}
export function picture(p, { sizes = '100vw', alt = '', cls = '', first = false, most = 1600 } = {}) {
  if (!p || !okay(p.src)) return '';
  const all = widths(p).filter(([w], i, l) => w <= most || i === 0 || l[i - 1][0] < most), own = sizesOf(p)[0], mid = all.find(([w]) => w >= 380) ?? all.at(-1);
  return `<img${cls ? ` class="${cls}"` : ''} src="${esc(mid ? mid[1] : p.src)}"${all.length > 1 ? ` srcset="${esc(all.map(([w, u]) => `${encodeURI(decodeURI(u))} ${w}w`).join(', '))}" sizes="${esc(sizes)}"` : ''}${own ? ` width="${own[0]}" height="${own[1]}"` : ''} alt="${esc(alt)}"${first ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
}
