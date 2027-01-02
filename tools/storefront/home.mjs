// The home page of the old site, block by block (package SF-009 is held to it): the words, the links and the pictures
// of every block of both languages, in their order, as the new site prints them.
//
//   node tools/storefront/home.mjs       reads the live site again and rewrites tests/fixtures/home-2026-12.json
//
// A dozen plain GETs of public pages, one at a time; no script of the site runs, so no visitor is counted. Reads
// only. A link carries the address it has on the new site (shell.mjs), a picture its own size and the smaller ones
// WordPress keeps beside it, and what was put right stands in `was`.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { HOST, readFile, readRedirects } from './links-core.mjs';
import { opener, textOf } from './shell.mjs';
import { readTitles } from './titles.mjs';

const at = (f) => fileURLToPath(new URL(`../../tests/fixtures/${f}`, import.meta.url));
const FILE = at('home-2026-12.json');
const UA = 'Mozilla/5.0 (compatible; storefront-inventory/1.0; read-only)';

// Words of the page printed wrong today: a name spelled two ways, a missing hamza, a line stretched with tatweel,
// capitals typed by hand.
export const SAID = {
  'popular CATEGORIES': 'Popular categories',
  'BEST SELLERS': 'Best sellers',
  LIGHTING: 'Lighting',
  ACCESSORIES: 'Accessories',
  'TRUE SUCCESS STORY': 'True success story',
  'SHOP Antikiano': 'Shop Antikiano',
  'Show All': 'Show all',
  'Start Now': 'Start now',
  'Join our Club': 'Join our club',
  'ANTIKANO TOP PRODUCTS': 'Antikiano top products',
  'LEARN MORE AND EARN MORE': 'Learn more and earn more',
  'View our instagram': 'View our Instagram',
  'Because Of Your Choice': 'Because of your choice',
  'Special Collections For You': 'Special collections for you',
  'Passion Translated Into Creativity That Inspires': 'Passion translated into creativity that inspires',
  'Handcrafts are not just products, they are stories we tell In every piece we make.':
    'Handcrafts are not just products, they are stories we tell in every piece we make.',
  strongest: 'Strongest',
  Handmade: 'handmade',
  CLUB: 'club',
  Community: 'community',
  IBTEKR: 'Ibtekr',
  'الأقسام الأشهر': 'الأقسام الأشهر',
  'ابدأ الأن': 'ابدأ الآن',
  'وإحساس ملوش اخر': 'وإحساس مالوش آخر',
  'براندتنا المميزة': 'برانداتنا المميزة',
  'الشغف يتـرجم إلى إبداع ملهم': 'الشغف يترجم إلى إبداع ملهم',
  'أشهر منتجات انتيكيانو': 'أشهر منتجات أنتيكيانو',
  'تعلم اكثـر، واربح اكثـر': 'تعلّم أكثر، واربح أكثر',
  'شاهد الانستجرام الخاص بنا': 'شاهد الإنستجرام الخاص بنا',
  'النادى': 'النادي',
  'فى': 'في',
  'الشـرق الاوسط': 'الشرق الأوسط',
  'منسوجات': 'مفروشات',
  'موضة': 'فاشون',
  'إضاءة': 'الإضاءة',
  'أثاث': 'الأثاث',
  'الحرف اليدوية ليست مجرد منتجات، بل هى قصص نرويها فى كل قطعة نصنعها.':
    'الحرف اليدوية ليست مجرد منتجات، بل هي قصص نرويها في كل قطعة نصنعها.',
  'مستلزمات منزل': 'مستلزمات المنزل',
};
/** What the banner's picture says, for whoever cannot see it: by the page it opens. */
export const BANNER = {
  '/product-category/decor/': 'Decor, up to 70% off. Shop now',
  '/ar/product-category/decor-ar/': 'ديكور يدوي، خصم لغاية 70%. تسوّق الآن',
};
/** The line over «الأكثر مبيعاً» is the one over the categories, pasted twice; the English has its own. */
const OVER_BEST = { ar: 'من اختياراتكم' };
/** Longer words put right in place: a slip inside a paragraph. */
export const SLIPS = [['Ibtker', 'Ibtekr'], ['يدويا،', 'يدويًا،'], ['أنها توفر', 'إنها توفر']];
/**
 * The lists of «Best sellers». Today the first tab is every product of one brand and none of the four is in the order
 * of its sales; the
 * shop keeps a real one, the category «Best Seller», by kind. A tab opens the kind of its name there, the most sold
 * first.
 */
export const BEST = {
  en: ['decor-summer', 'lighting-summer', 'textiles-summer', 'fashion-summer'],
  ar: ['decor-summer', 'lighting-summer', 'textiles-summer-ar', 'fashion-summer'],
};

const said = (t) => SLIPS.reduce((s, [a, b]) => s.replaceAll(a, b), SAID[t] ?? t);
/**
 * A picture → { src, set }: the address of the original, and the sizes kept beside it, its own first: «1800x770 400x171
 * 768x329» (each is
 * the original's name with «-400x171» before its ending). A size with a name of its own («-medium») or cut to other
 * proportions is left out.
 */
export function pictureOf({ src, set, w, h }) {
  const all = [...String(set ?? '').matchAll(/(\S+)\s+(\d+)w/g)].map((m) => ({ url: m[1], w: Number(m[2]) })),
    sized = /-(\d+)x(\d+)(?=\.\w+$)/,
    own = all.filter((x) => !sized.test(x.url)).sort((a, b) => b.w - a.w)[0] ??
      (sized.test(src) ? null : { url: src, w });
  if (!own) return { src, set: `${w}x${h}` }; // the page does not say what the original is: the one it shows
  const base = own.url.replace(/\.\w+$/, ''),
    rest = all.filter((x) => x.url.startsWith(`${base}-`) && sized.test(x.url)).map((x) =>
      x.url.match(sized).slice(1, 3).map(Number)
    ).filter(([a, b]) => Math.abs(a / b - w / h) < 0.03).sort((a, b) => a[0] - b[0]).map((x) => x.join('x'));
  return { src: own.url, set: [`${own.w}x${Math.round((own.w * h) / w)}`, ...new Set(rest)].join(' ') };
}

// ---- what is read inside the page (the browser parses the text; nothing of it runs) ----
/* c8 ignore start */
function homeIn(html) {
  const d = new DOMParser().parseFromString(html, 'text/html');
  for (const s of d.querySelectorAll('style,script,template,noscript')) s.remove();
  const text = (e) => (e?.textContent ?? '').replace(/[\u200b\u200e\u200f]/g, '').replace(/\s+/g, ' ').trim(),
    href = (e) => (e?.getAttribute('href') ? new URL(e.getAttribute('href'), 'https://ibtekr.club').href : null);
  const pic = (
    i,
  ) => (i
    ? {
      src: i.getAttribute('data-lazy-src') ?? i.getAttribute('src'),
      set: i.getAttribute('data-lazy-srcset') ?? i.getAttribute('srcset'),
      w: Number(i.getAttribute('width')),
      h: Number(i.getAttribute('height')),
    }
    : null);
  const kinds = (e) => [...e.querySelectorAll('[data-widget_type]')].map((w) => w.dataset.widget_type.split('.')[0]),
    all = (e, k) =>
      [...e.querySelectorAll(`[data-widget_type="${k}.default"]`)].filter((w) =>
        !w.matches('.elementor-hidden-desktop.elementor-hidden-tablet.elementor-hidden-mobile')
      );
  const button = (w) => ({ label: text(w), href: href(w?.querySelector('a')) }),
    heads = (e) =>
      all(e, 'heading').map((w) =>
        [...(w.querySelector('.elementor-heading-title')?.childNodes ?? [])].map(text).filter(Boolean).join('\n')
      );
  const root = d.querySelector('[data-elementor-type="wp-page"]'), out = [];
  for (const top of [...root.querySelectorAll('.e-parent')].filter((e) => !e.parentElement.closest('.e-parent'))) {
    const k = kinds(top),
      h = heads(top),
      hidden = (s) => top.classList.contains(`elementor-hidden-${s}`),
      on = hidden('desktop') ? 'phone' : hidden('mobile') && hidden('tablet') ? 'wide' : 'all';
    if (k[0] === 'nested-carousel' && !h.length) {
      out.push({
        kind: 'banner',
        on,
        slides: all(top, 'image').map((w) => ({ href: href(w.querySelector('a')), pic: pic(w.querySelector('img')) })),
      });
    } else if (k.includes('html')) {
      out.push({
        kind: 'tiles',
        on,
        kicker: h[0],
        title: h[1],
        tiles: [...top.querySelectorAll('.elementor-widget-html a')].map((a) => ({
          label: a.querySelector('img').alt,
          href: href(a),
          pic: pic(a.querySelector('img')),
        })),
      });
    } else if (k.includes('wd_products_tabs')) {
      out.push({
        kind: 'products',
        on,
        kicker: h[0],
        title: h[1],
        tabs: [...top.querySelectorAll('.wd-products-tabs-title .wd-nav-link, .products-tabs-title .wd-nav-link')].map(
          text,
        ).filter(Boolean),
      });
    } else if (k.includes('nested-carousel')) {
      out.push({
        kind: 'brands',
        on,
        kicker: h[0],
        title: h[1],
        sets: all(top, 'nested-carousel').map((c) => ({
          on: c.classList.contains('elementor-hidden-desktop') ? 'phone' : 'wide',
          logos: all(c, 'image').map((w) => ({ href: href(w.querySelector('a')), pic: pic(w.querySelector('img')) })),
        })),
      });
    } else if (k.includes('text-editor') && k.filter((x) => x === 'image').length === 2) {
      const p = all(top, 'image'), w = all(top, 'text-editor'), b = all(top, 'button');
      out.push({
        kind: 'make',
        on,
        cards: p.map((x, i) => ({ title: h[i], words: text(w[i]), pic: pic(x.querySelector('img')), ...button(b[i]) })),
      });
    } else if (k.includes('text-editor')) {
      out.push({
        kind: 'story',
        on,
        kicker: h[0],
        title: h[1],
        heading: h[2],
        words: [...all(top, 'text-editor')[0].querySelectorAll('p')].map(text).filter(Boolean),
        pic: pic(top.querySelector('img')),
        ...button(all(top, 'button')[0]),
      });
    } else if (k.includes('wd_products')) {
      out.push({ kind: 'products', on, title: h[0], ...button(all(top, 'button')[0]) });
    } else if (k.every((x) => x === 'wd_text_block')) {
      out.push({
        kind: 'club-words',
        on,
        lines: [...top.querySelectorAll('p')].map((p) => {
          const parts = [];
          const walk = (n, gold) => {
            for (const c of n.childNodes) {
              if (c.nodeType === 3) {
                const t = c.textContent.replace(/\s+/g, ' ').trim();
                if (t) parts.push({ text: t, gold });
              } else if (c.tagName === 'IMG') parts.push({ pic: pic(c) });
              else {walk(
                  c,
                  /color:\s*#e6ba65/i.test(c.getAttribute('style') ?? '')
                    ? true
                    : /color:/i.test(c.getAttribute('style') ?? '')
                    ? false
                    : gold,
                );}
            }
          };
          walk(p, false);
          return parts;
        }),
      });
    } else if (k.includes('wd_title') && k.includes('button')) {
      const p = all(top, 'image').map((w) => pic(w.querySelector('img')));
      out.push({
        kind: 'club',
        on,
        quote: text(all(top, 'wd_title')[0]),
        name: h[0],
        role: h[1],
        face: p[0],
        pic: p[1],
        ...button(all(top, 'button')[0]),
      });
    } else if (k.includes('wd_blog')) {
      out.push({
        kind: 'posts',
        on,
        title: text(all(top, 'wd_title')[0]),
        items: [...top.querySelectorAll('article')].map((a) => ({
          label: text(a.querySelector('h3')),
          href: href(a.querySelector('h3 a')),
          pic: pic(a.querySelector('.wd-post-img img')),
          date: a.querySelector('time')?.getAttribute('datetime')?.slice(0, 10) ?? null,
          day: text(a.querySelector('.post-date-day')),
          month: text(a.querySelector('.post-date-month')),
          topic: { label: text(a.querySelector('.wd-post-cat a')), href: href(a.querySelector('.wd-post-cat a')) },
          more: text(a.querySelector('.wd-post-read-more, .wd-post-btn')),
        })),
      });
    } else if (k.includes('wd_instagram')) {
      out.push({
        kind: 'photos',
        on,
        title: text(all(top, 'wd_title')[0]),
        pics: [...top.querySelectorAll('.wd-insta-item')].map((x) => ({
          href: href(x.querySelector('a')),
          pic: pic(x.querySelector('img')),
        })),
      });
    } else out.push({ kind: 'unknown', on, widgets: k });
  }
  return out;
}
/** The first products of a list, as its page shows them: enough to draw a card of every shape. */
function cardsIn(html) {
  const d = new DOMParser().parseFromString(html, 'text/html');
  for (const s of d.querySelectorAll('style,script,template,noscript')) s.remove();
  const num = (e) => {
    const m = e?.textContent.replace(/[^\d.,]/g, '').replace(/,/g, '');
    return m ? Number(m) : null;
  };
  return [...d.querySelectorAll('.products .wd-product, .wd-products .wd-product')].slice(0, 8).map((p) => {
    const i = p.querySelector('.wd-product-img-link img, .product-image-link img'),
      a = p.querySelector('.wd-entities-title a'),
      price = p.querySelector('.price'),
      was = num(price?.querySelector('del .amount')),
      all = [...(price?.querySelectorAll('.amount') ?? [])].filter((x) => !x.closest('del')).map(num),
      off = p.querySelector('.onsale')?.textContent.match(/\d+/);
    return {
      id: Number(p.dataset.id),
      href: a.href,
      name: a.textContent.replace(/\s+/g, ' ').trim(),
      pic: {
        src: i.getAttribute('data-lazy-src') ?? i.getAttribute('src'),
        set: i.getAttribute('data-lazy-srcset') ?? i.getAttribute('srcset'),
        w: Number(i.getAttribute('width')),
        h: Number(i.getAttribute('height')),
      },
      price: all[0] ?? null,
      to: all[1] ?? null,
      was,
      off: off ? Number(off[0]) : null,
      choose: p.classList.contains('product-type-variable'),
      stock: !p.classList.contains('outofstock'),
    };
  });
}
/* c8 ignore stop */
/** A card in the shape sf_list gives it, and the sizes of its picture. */
export const cardOf = (c) => {
  const { src, set } = pictureOf(c.pic);
  return {
    id: c.id,
    path: new URL(c.href).pathname,
    name: c.name,
    image: src,
    set,
    price: c.price,
    ...(c.to ? { to: c.to } : {}),
    ...(c.was ? { was: c.was, off: c.off } : {}),
    choose: c.choose,
    custom: false,
    stock: c.stock,
  };
};

/**
 * The blocks as they were read → as the new site prints them. `opens` = shell.mjs opener() · `rows` the link file ·
 * `gone` collects what leads nowhere. A brand has one word in both languages on the new site: «antikiano-ar» opens
 * «antikiano».
 */
export function blocksOf(read, { lang, opens, rows, gone = [] }) {
  const to = (href, what) => {
      const t = href ? opens(href) ?? opens(href.replace(/(filter_brand=[\w-]+?)-ar\b/, '$1')) : null;
      if (!t && what) gone.push(`${what}: ${href}`);
      return t;
    },
    was = (old, now) => (old && old !== now ? { was: old } : {}),
    words = (t) => ({ text: said(t), ...was(t, said(t)) });
  const line = (key, t) => {
      const w = words(t ?? '');
      return { [key]: w.text, ...(w.was ? { was: { [key]: w.was } } : {}) };
    },
    join = (...parts) => {
      const old = Object.assign({}, ...parts.map((p) => p.was));
      const all = Object.assign({}, ...parts);
      delete all.was;
      return Object.keys(old).length ? { ...all, was: old } : all;
    };
  const row = (path) => rows.find((r) => r.path === path),
    best = BEST[lang].map((s) =>
      rows.find((r) => r.lang === lang && r.kind === 'category' && r.path.endsWith(`/best-seller/${s}/`))
    ),
    out = [];
  const banner = read.filter((b) => b.kind === 'banner'),
    side = (on) => banner.find((b) => b.on === on),
    club = read.find((b) => b.kind === 'club-words' && b.on !== 'phone') ?? read.find((b) => b.kind === 'club-words');
  if (banner.length) {
    out.push({
      kind: 'banner',
      slides: side('wide').slides.map((s, i) => ({
        to: to(s.href, 'banner'),
        label: BANNER[to(s.href)] ?? row(to(s.href))?.name ?? '',
        wide: pictureOf(s.pic),
        phone: pictureOf((side('phone')?.slides[i] ?? s).pic),
      })),
    });
  }
  for (const b of read) {
    if (b.kind === 'tiles') {
      out.push(join({ kind: 'tiles' }, line('kicker', b.kicker), line('title', b.title), {
        tiles: b.tiles.map((t) => join(line('label', t.label), { to: to(t.href, t.label), pic: pictureOf(t.pic) })),
      }));
    }
    if (b.kind === 'make') {
      out.push({
        kind: 'make',
        cards: b.cards.map((c) =>
          join({ title: c.title.split('\n').map(said).join('\n') }, line('words', c.words), line('button', c.label), {
            to: to(c.href, c.title),
            pic: pictureOf(c.pic),
          }, c.title.split('\n').map(said).join('\n') === c.title ? {} : { was: { title: c.title } })
        ),
      });
    }
    if (b.kind === 'products' && b.tabs) {
      out.push(
        join(
          { kind: 'products' },
          OVER_BEST[lang] ? { kicker: OVER_BEST[lang], was: { kicker: b.kicker } } : line('kicker', b.kicker),
          line('title', b.title),
          {
            lists: b.tabs.map((t, i) =>
              join(line('label', t), {
                ask: { kind: 'category', id: best[i].id, sort: 'popular', per: 8 },
                to: best[i].path,
              })
            ),
          },
        ),
      );
    }
    if (b.kind === 'products' && !b.tabs) {
      const all = to(b.href, b.title);
      out.push(
        join({ kind: 'products' }, line('title', b.title), line('button', b.label), {
          to: all,
          lists: [{ ask: { kind: 'brand', id: row(all).id, sort: 'popular', per: 8 }, to: all }],
        }),
      );
    }
    if (b.kind === 'brands') {
      const seen = new Map();
      for (const s of [...b.sets].sort((x) => (x.on === 'wide' ? -1 : 1))) {
        for (const l of s.logos) {
          const t = to(l.href, 'brand');
          if (t && !seen.has(t)) seen.set(t, { label: brandName(row(t)?.name), to: t, pic: pictureOf(l.pic) });
        }
      }
      out.push(
        join({ kind: 'brands' }, line('kicker', b.kicker), line('title', b.title), { logos: [...seen.values()] }),
      );
    }
    if (b.kind === 'story') {
      out.push(
        join(
          { kind: 'story' },
          line('kicker', b.kicker),
          line('title', b.title),
          line('heading', b.heading),
          { words: b.words.map(said) },
          line('button', b.label),
          { to: to(b.href, b.heading), pic: pictureOf(b.pic) },
        ),
      );
    }
    if (b.kind === 'club') {
      out.push(join(
        {
          kind: 'club',
          lines: club.lines.map((l) =>
            l.map((
              p,
            ) => (p.pic ? { pic: pictureOf(p.pic) } : { text: said(p.text), ...(p.gold ? { gold: true } : {}) }))
          ),
        },
        line('quote', b.quote),
        { name: b.name, role: b.role, face: pictureOf(b.face) },
        line('button', b.label),
        { to: to(b.href, b.name), pic: pictureOf(b.pic) },
      ));
    }
    if (b.kind === 'posts') {
      out.push(
        join({ kind: 'posts' }, line('title', b.title), {
          count: 3,
          button: b.items[0].more,
          items: b.items.map((p) => ({
            name: p.label,
            path: to(p.href, p.label),
            pic: pictureOf(p.pic),
            date: p.date,
            topic: { label: p.topic.label, to: to(p.topic.href, p.topic.label) },
          })),
        }),
      );
    }
    if (b.kind === 'photos') {
      out.push(
        join({ kind: 'photos', on: 'wide' }, line('title', b.title), {
          to: b.pics[0].href,
          pics: b.pics.map((p) => pictureOf(p.pic)),
        }),
      );
    }
    if (b.kind === 'unknown') throw new Error(`a block nobody knows: ${b.widgets}`);
  }
  return out;
}
/** The link file has the brands as they were typed: «antikiano», «vanilla handecrafts». */
const brandName = (n) =>
  ({
    antikiano: 'Antikiano',
    'vanilla handecrafts': 'Vanilla Handcrafts',
    'Sugar crafts': 'Sugar Crafts',
    Fofz: 'FOFZ',
  })[n] ?? n ?? '';

async function main() {
  const { chromium } = await import('@playwright/test'), local = '/opt/pw-browsers/chromium';
  const { rows } = readFile(readFileSync(at('urls-2026-12.txt'), 'utf8')),
    redirects = readRedirects(readFileSync(at('redirects-2026-12.txt'), 'utf8')),
    empty = new Set(
      readTitles(readFileSync(at('titles-2026-12.txt'), 'utf8')).filter((r) => r.found === 0).map((r) => r.path),
    ),
    opens = opener(rows, redirects, empty);
  const browser = await chromium.launch(existsSync(local) ? { executablePath: local } : {}),
    page = await browser.newPage(),
    out = { taken: new Date().toISOString().slice(0, 10), site: HOST, blocks: {} },
    gone = [];
  try {
    for (const [lang, path] of [['en', '/'], ['ar', '/ar/']]) {
      const get = async (path) => {
        const r = await fetch(HOST + path, {
          headers: { 'User-Agent': UA },
          redirect: 'manual',
          signal: AbortSignal.timeout(40000),
        });
        if (r.status !== 200) throw new Error(`${path}: the site said ${r.status}, stopping`);
        return r.text();
      };
      const blocks = blocksOf(await page.evaluate(homeIn, await get(path)), { lang, opens, rows, gone });
      for (const l of blocks.flatMap((b) => b.lists ?? [])) {
        // what the page draws there; on the new site the data answers it
        l.items = (await page.evaluate(cardsIn, await get(l.to))).map(cardOf);
      }
      out.blocks[lang] = blocks;
    }
    writeFileSync(FILE, textOf({ ...out, gone: [...new Set(gone)] }) + '\n');
    console.log(out.blocks.en.map((b) => b.kind).join(' · '));
    console.log(out.blocks.ar.map((b) => b.kind).join(' · '));
    console.log('left out:', [...new Set(gone)].join(' | ') || 'nothing');
  } finally {
    await browser.close();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
