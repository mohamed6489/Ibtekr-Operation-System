// Safwat 13 Dec (docs/superpowers/plans/2026-12-06-campaign-media-pass.md decisions 51–52): what the campaign's AI sees beside the
// words — «فايلز أو لينكات للاستخدام» (items that go INTO the design as they are: a product, the logo, any file) and «أمثلة للمطابقة»
// (examples of the look we want: a reference for the description — the layout, where the words sit, the kind of shot — never their
// colours: always Ibtekr's palette and design rules from the settings, «الهوية البصرية» and «ستايل البيت»). Pure: the writing
// (ai-content — marketing fill / rewrite, the video scenes) and the image prompt (ai-images — campaignPrompt) share it.

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const clip = (v, n) => String(v == null ? '' : v).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
const HEX = /^#[0-9a-f]{6}$/i;

/** The brand's palette: the settings' token (brand.colors — what the admin changed in «الهوية البصرية»), else its default. */
export const BRAND_SWATCH = [
  ['--color-brand-default', 'deep green (the lead colour)', '#005642'],
  ['--color-bg-base', 'warm cream', '#fff7ef'],
  ['--color-action-default', 'gold', '#c39e57'],
  ['--color-text-gold', 'light gold', '#e6ba65'],
  ['--color-text-primary', 'dark brown', '#2e2a1b'],
];
/** settings «brand» row data → one line for the models: the palette and the Arabic type. */
export function brandLine(brand) {
  const b = isObj(brand) ? brand : {}; const colors = isObj(b.colors) ? b.colors : {};
  const sw = BRAND_SWATCH.map(([k, name, def]) => name + ' ' + (HEX.test(colors[k] || '') ? String(colors[k]).toLowerCase() : def));
  const head = isObj(b.fonts) && typeof b.fonts.head === 'string' && /^[A-Za-z0-9 ]{2,40}$/.test(b.fonts.head) ? b.fonts.head : 'Cairo';
  return "Ibtekr Club's brand: use only its palette — " + sw.join(', ') + "; Arabic words in a clean modern Arabic font like " + head + '; warm, simple, handmade feel («BE SIMPLE»), the product the hero, generous space.';
}

/**
 * The images and the words about them for a writing request. images: [{ media_type, data, role: 'style' | 'use' } | { url, role }]
 * (style first, then use — the order they came in), tplDescr: the design templates' descriptions, products: the site products'
 * names among the items to use, brand: brandLine's text, house: the house style («ستايل البيت»). → { blocks, rows, text }.
 */
export function seeParts(ctx) {
  const c = isObj(ctx) ? ctx : {};
  const imgs = (Array.isArray(c.images) ? c.images : []).filter((x) => isObj(x) && (x.role === 'style' || x.role === 'use')
    && ((typeof x.data === 'string' && /^image\/(png|jpeg|webp)$/.test(x.media_type)) || (typeof x.url === 'string' && /^https:\/\/\S{1,1900}$/.test(x.url)))).slice(0, 6);
  const style = imgs.filter((x) => x.role === 'style'); const use = imgs.filter((x) => x.role === 'use'); const ordered = [...style, ...use];
  const blocks = ordered.map((x) => (x.url ? { type: 'image', source: { type: 'url', url: x.url } } : { type: 'image', source: { type: 'base64', media_type: x.media_type, data: x.data } }));
  const descr = (Array.isArray(c.tplDescr) ? c.tplDescr : []).map((d) => clip(d, 300)).filter(Boolean).slice(0, 3);
  const products = (Array.isArray(c.products) ? c.products : []).map((d) => clip(d, 120)).filter(Boolean).slice(0, 6);
  const rows = [
    ['Ibtekr brand', clip(c.brand, 600)], ['House style', clip(c.house, 600)],
    ['Examples to match (design templates, described)', descr.join(' | ')],
    ['Items to use inside the design (site products)', products.join(' | ')],
  ];
  const n = (k) => (k === 1 ? 'the first image is' : 'the first ' + k + ' images are');
  const lines = [];
  if (style.length || descr.length) lines.push((style.length ? n(style.length) + ' examples to match' : 'The design templates above are examples to match') + ' («أمثلة للمطابقة»): a reference for your description only — describe something in the same style: their layout and composition, where and how big the words sit, the kind of shot and the angle, the light and the mood; never their product or content, never their colours and never their words, prices, brands or offers. The colours are always Ibtekr\'s palette and its design rules (above).');
  if (use.length || products.length) lines.push((use.length ? (style.length ? 'the next ' + use.length : n(use.length).replace(/ (is|are)$/, '')) + ' ' + (use.length > 1 ? 'are' : 'is') + ' ' : 'The site products above are ') + 'items to use inside the design as they are («فايلز للاستخدام» — a product, the logo, a pattern …): describe the image around them, showing each one as it really is.');
  const text = lines.length ? '\n' + lines.map((l) => l.charAt(0).toUpperCase() + l.slice(1)).join('\n') : '';
  return { blocks, rows, text, style: style.length, use: use.length };
}
