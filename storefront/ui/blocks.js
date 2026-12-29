// The blocks a page is made of, in the order the data gives them. A kind nobody knows, and a block with nothing in it, are not drawn: a
// page written for a newer version, or a brand that sold out, never breaks the one in front of the visitor.
import { esc, href } from './escape.js';
import { I } from './icons.js';
import { picture, widths, sizesOf } from './picture.js';
import { card } from './card.js';

const T = (l, en, ar) => (l === 'ar' ? ar : en), list = (v) => (Array.isArray(v) ? v.filter(Boolean) : []), lines = (t) => esc(t).replace(/\n/g, '<br>');
const button = (label, to, cls = '') => (label && to ? `<a class="sf-gold${cls ? ` ${cls}` : ''}" href="${href(to)}">${esc(label)}</a>` : '');
const top = (b, id, more = '') => (b.title ? `<div class="sf-sec-h">${b.kicker ? `<p class="sf-kick">${esc(b.kicker)}</p>` : ''}<h2 class="sf-h2" id="${id}">${lines(b.title)}</h2>${more}</div>` : more);
const arrows = (lang) => `<button class="sf-go-b" type="button" data-sf-back aria-label="${T(lang, 'Back', 'اللي قبلهم')}" hidden>${I.chev}</button><button class="sf-go-n" type="button" data-sf-next aria-label="${T(lang, 'More', 'اللي بعدهم')}" hidden>${I.chev}</button>`;
/** A row that runs sideways under the finger; the arrows come with the script. */
const row = (items, lang, cls) => `<div class="sf-run" data-sf-run>${arrows(lang)}<ul class="sf-row ${cls}">${items.map((x) => `<li>${x}</li>`).join('')}</ul></div>`;
const MONTHS = { en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'] };

const KIND = {
  banner(b, { lang, first }) {
    const s = list(b.slides).filter((x) => x.wide || x.phone); if (!s.length) return '';
    return `<div class="sf-hero">${s.slice(0, 1).map((x) => { const wide = x.wide ?? x.phone, phone = x.phone ?? wide, set = (p) => widths(p).map(([w, u]) => `${esc(u)} ${w}w`).join(', '), own = sizesOf(phone)[0]; const img = picture(wide, { sizes: '100vw', alt: x.label, first, most: 2000 }); return `<a href="${href(x.to)}"><picture><source media="(max-width:1023px)" srcset="${set(phone)}" sizes="100vw"${own ? ` width="${own[0]}" height="${own[1]}"` : ''}>${img}</picture></a>`; }).join('')}</div>`;
  },
  tiles(b, { lang }) { const t = list(b.tiles).filter((x) => x.to); return t.length ? `${top(b, b.id)}<ul class="sf-tiles">${t.map((x) => `<li><a href="${href(x.to)}">${picture(x.pic, { alt: x.label, sizes: '(min-width:1024px) 290px, 40vw' }) || `<span>${esc(x.label)}</span>`}</a></li>`).join('')}</ul>` : ''; },
  make(b) { const c = list(b.cards); return c.length ? `<div class="sf-make">${c.map((x) => `<div class="sf-make-c">${picture(x.pic, { sizes: '(min-width:700px) 46vw, 94vw' })}<h2 class="sf-make-h">${lines(x.title)}</h2><p>${esc(x.words)}</p>${button(x.button, x.to)}</div>`).join('')}</div>` : ''; },
  products(b, { lang }) {
    const l = list(b.lists).filter((x) => list(x.items).length); if (!l.length) return '';
    const cards = (x) => row(x.items.map((c) => card(c, lang)), lang, 'sf-cards');
    if (l.length === 1) return `<div class="sf-side">${top({ title: b.title }, b.id)}${cards(l[0])}${button(b.button, b.to)}</div>`;
    return `${top(b, b.id, `<div class="sf-tabs" role="tablist" aria-label="${esc(b.title)}">${l.map((x, i) => `<a role="tab" id="${b.id}-t${i}" href="${href(x.to)}" aria-controls="${b.id}-p${i}" aria-selected="${i === 0}"${i ? ' tabindex="-1"' : ''}>${esc(x.label)}</a>`).join('')}</div>`)}${l.map((x, i) => `<div role="tabpanel" id="${b.id}-p${i}" aria-labelledby="${b.id}-t${i}"${i ? ' hidden' : ''}>${cards(x)}</div>`).join('')}`;
  },
  brands(b, { lang }) { const l = list(b.logos).filter((x) => x.to); return l.length ? `<div class="sf-band"><div class="sf-wrap">${top(b, b.id)}<ul class="sf-logos">${l.map((x) => `<li><a href="${href(x.to)}">${picture(x.pic, { alt: x.label, sizes: '190px' }) || esc(x.label)}</a></li>`).join('')}</ul></div></div>` : ''; },
  story(b) { return `${top(b, b.id)}<div class="sf-story">${picture(b.pic, { sizes: '(min-width:1024px) 500px, 94vw' })}<div class="sf-story-t">${I.quote}<h3>${esc(b.heading)}</h3>${list(b.words).map((w) => `<p>${esc(w)}</p>`).join('')}${button(b.button, b.to)}</div></div>`; },
  club(b) {
    const say = list(b.lines).map((l) => `<span class="sf-club-l">${list(l).map((x) => (x.pic ? picture(x.pic, { sizes: '131px', cls: 'sf-pill' }) : `<span${x.gold ? ' class="sf-g"' : ''}>${esc(x.text)}</span>`)).join(' ')}</span>`).join(' ');
    return `<div class="sf-club"><div class="sf-wrap"><h2 class="sf-club-h">${say}</h2><div class="sf-club-b"><figure class="sf-quote">${I.quote}<blockquote>${esc(b.quote)}</blockquote><figcaption>${picture(b.face, { sizes: '56px' })}<span><b>${esc(b.name)}</b>${esc(b.role)}</span>${button(b.button, b.to)}</figcaption></figure>${picture(b.pic, { sizes: '(min-width:1024px) 684px, 94vw', cls: 'sf-club-p' })}</div></div></div>`;
  },
  posts(b, { lang }) {
    const l = list(b.items).filter((x) => x.path); if (!l.length) return '';
    return `<div class="sf-line">${top({ title: b.title }, b.id)}</div><ul class="sf-posts">${l.map((x) => { const d = /^(\d{4})-(\d\d)-(\d\d)/.exec(x.date ?? ''); return `<li><a class="sf-post-p" href="${href(x.path)}" tabindex="-1" aria-hidden="true">${picture(x.pic ?? { src: x.image, set: x.set }, { sizes: '(min-width:700px) 320px, 94vw' })}</a>${d ? `<time datetime="${d[0]}"><b>${Number(d[3])}</b>${MONTHS[lang][Number(d[2]) - 1]}</time>` : ''}${x.topic?.to ? `<a class="sf-topic" href="${href(x.topic.to)}"><span>${esc(x.topic.label)}</span></a>` : ''}<h3><a href="${href(x.path)}">${esc(x.name)}</a></h3>${b.button ? `<a class="sf-gold" href="${href(x.path)}" aria-label="${esc(b.button)}: ${esc(x.name)}">${esc(b.button)}</a>` : ''}</li>`; }).join('')}</ul>`;
  },
  photos(b, { lang }) { const p = list(b.pics); return p.length ? `${top({ title: b.title }, b.id)}<ul class="sf-photos">${p.map((x, i) => `<li><a href="${href(b.to)}" rel="noopener" aria-label="${T(lang, 'Instagram, picture', 'إنستجرام، صورة')} ${i + 1}">${picture(x, { sizes: '180px', most: 420 })}</a></li>`).join('')}</ul>` : ''; },
};
const FULL = new Set(['banner', 'brands', 'club']);
export function blocks(all, lang) {
  return list(all).map((b, i) => { const draw = Object.hasOwn(KIND, b.kind) ? KIND[b.kind] : null; if (!draw) return ''; const id = `sf-b${i}`, html = draw({ ...b, id }, { lang, first: i === 0 }); if (!html) return '';
    const on = b.on === 'wide' ? ' sf-only-w' : b.on === 'phone' ? ' sf-only-p' : ''; return `<section class="sf-sec sf-k-${b.kind}${on}" data-sf-block="${b.kind}"${b.title && !FULL.has(b.kind) ? ` aria-labelledby="${id}"` : ''}>${FULL.has(b.kind) ? html : `<div class="sf-wrap">${html}</div>`}</section>`; }).join('\n');
}
