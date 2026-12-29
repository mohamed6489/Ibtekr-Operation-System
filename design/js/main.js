// «اعمل تصميمك», phase 2 — the customer's page: ?product=<store id>&lang=ar|en[&variation=<store id>] → a design → the editor → the
// store's cart. The function `design` is the page's only door (api.js); the editor is js/editor.js and the drawing is js/render.js.
import { call, upload } from './api.js';
import { drop, keep, kept } from './keep.js';
import { leave, tell } from './frame.js';
import { loadFonts } from './fonts.js';
import { TEXT } from './text.js';
import { mount } from './editor.js';
import { renderSvg, seenOn, sheetsOf, wordsLook } from './render.js';
import { pictureSizes } from './raster.js';
import { getToken } from './turnstile.js';

const STORE = 'https://ibtekr.club/';
const here = new URLSearchParams(location.search);
const digits = (k) => (/^[1-9]\d{0,14}$/.test(here.get(k) ?? '') ? here.get(k) : null);
const product = digits('product'), variation = digits('variation');
// «عدّل التصميم» من السلة (P5): اللينك بيحمل رقم سطر واحد، والصفحة بتفتح نسخته هو
const editToken = /^[A-Za-z0-9_-]{43}$/.test(here.get('edit') ?? '') ? here.get('edit') : null;
// «وافق على التعديل» (P7): the team edited this design and the customer opens the link to look and decide
const approveToken = /^[A-Za-z0-9_-]{43}$/.test(here.get('approve') ?? '') ? here.get('approve') : null;
const lang = here.get('lang') === 'en' ? 'en' : 'ar';
const t = TEXT[lang];
const page = document.getElementById('page');
document.documentElement.lang = lang;
document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
document.title = lang === 'en' ? 'Design it yourself | Ibtekr' : 'اعمل تصميمك | ابتكر';

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
const show = (...kids) => { page.replaceChildren(...kids.filter(Boolean)); };
const link = (text, href, kind = 'line') => el('a', { className: 'btn ' + kind, href, textContent: text });
// the page's own screens — «التصميم ده في السلة», an error, «اتطلب» — are on cream, so the logo there is the dark one: the white
// wordmark on cream was invisible (REVIEW item 8)
const brand = () => el('a', { className: 'brand', href: STORE, 'aria-label': 'ابتكر' }, el('img', { src: 'img/logo-dark.svg', width: 148, height: 24, alt: '' }));
const stop = (title, text, ...acts) => show(el('div', { className: 'center' }, brand(), el('h1', { textContent: title }), el('p', { className: 'lead', textContent: text }), el('div', { className: 'acts' }, ...acts)));

let mine = null; // { id, token }
let mounted = null;

function busy(text, label) {
  const b = el('button', { type: 'button', className: 'btn line', textContent: text });
  b.onclick = label;
  return b;
}

async function begin() {
  if (approveToken) return openApprove();
  if (editToken) return openEdit();
  if (!product) return stop(t.none, t.noneText, link(t.shop, STORE, 'main'));
  mine = kept(product, variation);
  if (!mine) return start();
  await open();
}

async function start(siteKey = null) {
  show(el('div', { className: 'center' }, brand(), el('p', { className: 'lead', textContent: t.wait })));
  const turnstile = siteKey ? await getToken(siteKey) : null;
  const r = await call('start', { product, variation, lang, turnstile });
  if (r.ok) {
    mine = { id: r.data.id, token: r.data.token };
    keep(product, variation, mine);
    // the start already carries what the page would have asked for in `load` and `config` (REVIEW: the load speed): a new design
    // costs one request, and nothing follows it. A server that answers the old way still works — the page then opens as before.
    if (r.data.design && r.data.config) return opened(r.data.design, r.data.config);
    return open();
  }
  if (r.status === 403 && r.data.error === 'turnstile' && r.data.siteKey && !siteKey) return start(r.data.siteKey);
  if (r.status === 409 && r.data.error === 'variation') return stop(t.choose, t.chooseText, link(t.back, r.data.url ?? STORE, 'main'));
  if (r.status === 404) return stop(t.none, t.noneText, link(t.shop, STORE, 'main'));
  if (r.status === 403) return stop(t.off, t.offText, link(t.shop, STORE, 'main'));
  // too many designs from this network in the hour: the truth, not «the connection stopped» (REVIEW item 20)
  if (r.status === 429) return stop(t.busyNow, t.busyText, busy(t.reload, begin));
  return stop(t.lost, t.lostText, busy(t.reload, begin));
}

/** The cart's own line (P5, point 6): its edit link is answered with the design itself and a token for this visit, so the page opens
 *  the variant the customer pressed on — not the first one, and not a new design. */
// The customer's approval of the team's edit: the design as it now stands, and two ways to answer. The link is spent by the answer,
// not by opening it — a customer who looks twice is not locked out. The page never says the print exists; the server refuses an
// approval whose file is missing or whose version is not the one on the screen, and the page says which of the two happened.
async function openApprove() {
  show(el('div', { className: 'center' }, brand(), el('p', { className: 'lead', textContent: t.wait })));
  const r = await call('approve_take', { token: approveToken });
  // an expired or already-used link is not a connection problem: retrying opens nothing, and the customer needs a new link from the team
  if (r.status === 404) return stop(t.linkUsed, t.linkUsedText, link(t.shop, STORE, 'main'));
  if (!r.ok) return stop(t.lost, t.lostText, busy(t.reload, openApprove));
  const design = r.data, config = r.data.config || {};
  const areas = design.areas || [], sheets = sheetsOf(design.doc, areas, design.area).filter((x) => x.doc.bg || (x.doc.objs || []).length);
  // a design the page cannot draw is not a design to approve: no picture, no buttons
  if (!sheets.length) return stop(t.noView, t.noViewText, link(t.shop, STORE, 'main'));
  const photos = design.photos && typeof design.photos === 'object' ? design.photos : {};
  const tpl = (id) => (config.templates || []).find((x) => x.id === id);
  const [sizes] = await Promise.all([pictureSizes(photos), loadFonts(config.fonts)]);
  const v0 = (design.doc.variants || []).find((v) => v.id === design.doc.active) || {}, hue = (v0.opts || {}).color;
  const draw = { fonts: config.fonts || [], photos, sizes, dir: lang === 'en' ? 'ltr' : 'rtl', look: wordsLook(config.shape, hue), art: (id, over) => (over ? tpl(id)?.over : tpl(id)?.art) || '', artBox: (id) => tpl(id)?.size || null };
  // every face of it, one under another: he agrees to the whole design, not to the first page of it
  const face = el('div', { className: 'apwrap' }, ...sheets.map((x, i) => {
    const one = el('figure', {}); one.innerHTML = renderSvg(x.doc, x, { ...draw, prefix: 'ap' + i }); one.style.setProperty('--paper', seenOn(config.shape, hue));
    if (sheets.length > 1) one.append(el('figcaption', { textContent: (lang === 'en' ? x.en : x.ar) || t.ofFaces(i + 1, sheets.length) }));
    return one;
  }));
  const answer = async (decision, btn) => {
    btn.setAttribute('aria-disabled', 'true');
    const d = await call('approve_decide', { token: approveToken, decision });
    if (d.ok) return stop(decision === 'ok' ? t.approved : t.askChange, decision === 'ok' ? t.approvedText : t.askChangeText, link(t.shop, STORE, 'main'));
    btn.removeAttribute('aria-disabled');
    // the two refusals the customer can act on: a design whose file is not drawn yet, and a design that changed under him
    const why = d.status === 409 && d.data.error === 'file' ? t.noFileYet : d.status === 409 && d.data.error === 'version' ? t.changed : d.status === 404 ? t.lost : t.failed;
    face.append(el('p', { className: 'err', role: 'alert', textContent: why }));
  };
  // a photo the design names but the server no longer has is a grey block on the print: the customer is told, and «موافق» is not
  // offered until the team has looked at it — «عايز أغيّر حاجة» still is, because that is the way out of it
  const missing = sheets.flatMap((x) => x.doc.objs || []).filter((o) => o && o.off !== true && o.p && !photos[o.p]).length;
  const ok = el('button', { type: 'button', className: 'btn main', textContent: t.approvePrint });
  const no = el('button', { type: 'button', className: 'btn line', textContent: t.wantChange });
  if (missing) {
    ok.setAttribute('aria-disabled', 'true');
    ok.setAttribute('disabled', 'disabled');
  } else {
    ok.onclick = () => answer('ok', ok);
  }
  no.onclick = () => answer('change', no);
  const warn = missing ? el('p', { className: 'err', role: 'alert', textContent: t.photoMissing }) : null;
  show(el('div', { className: 'center' }, brand(), el('h1', { textContent: t.approveTitle }), el('p', { className: 'lead', textContent: t.approveText }), design.asked ? el('p', { className: 'asked', textContent: design.asked }) : null, face, warn, el('div', { className: 'acts' }, ok, no)));
}

async function openEdit() {
  show(el('div', { className: 'center' }, brand(), el('p', { className: 'lead', textContent: t.wait })));
  const r = await call('open_link', { token: editToken });
  if (r.status === 409) return stop(t.ordered, t.orderedText, link(t.shop, STORE, 'main'));
  if (r.status === 404) return stop(t.lost, t.lostText, link(t.shop, STORE, 'main'));
  if (!r.ok) return stop(t.lost, t.lostText, busy(t.reload, openEdit));
  mine = { id: r.data.id, token: r.data.token };
  // an order's design is not this browser's next design: it is not kept for the product's page
  if (product && !r.data.review) keep(product, variation, mine);
  const c = await call('config', { product, lang, ...mine });
  if (!c.ok) return stop(t.lost, t.lostText, busy(t.reload, openEdit));
  return opened(r.data, c.data);
}

/** Open the editor with what the server already sent: the design and its configuration, in one answer. */
function opened(design, config) {
  if (arabicOnly(config)) return;
  if (design.locked) return locked(design);
  if (!(config.areas || []).length) return stop(t.noAreas, t.noAreasText, link(t.shop, STORE, 'main'), design.product && design.product.url ? link(t.back, design.product.url) : null);
  if (design.status === 'in_cart') return inCart(design, config);
  return edit(design, config);
}

async function open() {
  // an existing design: the design and the page's configuration are two questions with no answer between them, so they go together
  // (REVIEW: the load speed). The load no longer carries the configuration (REVIEW of p3-fix1, point 17): the configuration is asked
  // once, here, in the same breath — not built twice.
  const [r, c0] = await Promise.all([call('load', mine), call('config', { product, lang, ...mine })]);
  if (r.status === 404) { drop(product, variation); return start(); }
  if (!r.ok) return stop(t.lost, t.lostText, busy(t.reload, open));
  const design = r.data;
  if (design.locked) return locked(design);
  const config = c0.ok ? c0.data : null;
  if (!config) return stop(t.lost, t.lostText, busy(t.reload, open));
  if (arabicOnly(config)) return;
  // a product with no print area yet — the t-shirt and the wood until P3: the page says so instead of opening an editor with nothing
  // to design on, which is what a customer met before (REVIEW item 15)
  if (!(config.areas || []).length) return stop(t.noAreas, t.noAreasText, link(t.shop, STORE, 'main'), design.product && design.product.url ? link(t.back, design.product.url) : null);
  // a design that is already in the cart: carrying on with it changes the line that is in the cart, so the customer chooses — the
  // design they made, or a new one — before anything can be edited (REVIEW item 1)
  if (design.status === 'in_cart') return inCart(design, config);
  edit(design, config);
}

function inCart(design, config) {
  const p = design.product || {};
  const picture = p.image && /^https:\/\//.test(p.image) ? el('img', { src: p.image, alt: '', width: 88, height: 88 }) : null;
  const card = el('div', { className: 'piece' }, picture, el('div', {}, el('b', { textContent: p.name || '' }), el('div', { className: 'no num', textContent: 'D-' + (design.no || '') })));
  show(el('div', { className: 'center' }, brand(), el('h1', { textContent: t.inCart }), card, el('p', { className: 'lead', textContent: t.inCartText }),
    el('div', { className: 'acts' },
      busy(t.keepCart, () => edit(design, config)),
      busy(t.again, async () => { drop(product, variation); mine = null; await start(); }))));
}

function locked(design) {
  const p = design.product || {};
  const picture = p.image && /^https:\/\//.test(p.image) ? el('img', { src: p.image, alt: '', width: 88, height: 88 }) : null;
  const card = el('div', { className: 'piece' }, picture, el('div', {}, el('b', { textContent: p.name || '' }), el('div', { className: 'no num', textContent: 'D-' + (design.no || '') })));
  show(el('div', { className: 'center' }, brand(), el('h1', { textContent: t.ordered }), card, el('p', { className: 'lead', textContent: t.orderedText }),
    el('div', { className: 'acts' }, busy(t.again, async () => { drop(product, variation); await start(); }), p.url ? link(t.back, p.url) : null)));
}

/** The page is in Arabic alone («الإنجليزي» is off in the settings): an English visit reads the same design in Arabic. */
function arabicOnly(config) {
  if (lang !== 'en' || !config.rules || config.rules.en !== false) return false;
  location.replace(location.pathname + location.search.replace(/([?&]lang=)en\b/, '$1ar'));
  return true;
}

async function edit(design, config) {
  await loadFonts(config.fonts, config.areas);
  mounted = mount(page, {
    t, lang, config, design,
    save: (args) => call('save', { id: mine.id, token: mine.token, ...args }),
    confirmDesign: (args) => call('confirm', { id: mine.id, token: mine.token, ...args }),
    photoStart: (args) => call('photo_start', { id: mine.id, token: mine.token, ...args }),
    photoDone: (args) => call('photo_done', { id: mine.id, token: mine.token, ...args }),
    photoRemove: (args) => call('photo_remove', { id: mine.id, token: mine.token, ...args }),
    photoRestore: (args) => call('photo_restore', { id: mine.id, token: mine.token, ...args }),
    previewStart: (args) => call('preview_start', { id: mine.id, token: mine.token, ...args }),
    previewDone: (args) => call('preview_done', { id: mine.id, token: mine.token, ...args }),
    aiPreview: config.ai && !design.review ? async (pic) => call('ai_preview', { id: mine.id, token: mine.token, pic, turnstile: config.turnstile ? await getToken(config.turnstile) : null }, 60_000) : null, // a picture takes a while
    uploadFile: (url, file, headers) => upload(url, file, headers),
    review: design.review || null, asked: design.asked || null,
    // an order's design went back to the team: the customer reads it did, and the team's own popup takes it from here
    sent: (team) => { mounted?.destroy?.(); if (!(team && tell('ibtekr-design-saved'))) stop(t.sentBack, t.sentBackText, link(t.shop, STORE, 'main')); },
    cart: async () => { const r = await call('to_cart', mine); return r.ok && typeof r.data.url === 'string' ? { ok: true, url: r.data.url, keys: r.data.keys || [] } : { ok: false }; },
    leave,
    look: () => call('look', { id: mine.id, token: mine.token }),
    openLatest: () => { mounted?.destroy(); open(); },
    // several variants at once live in the one document (P3-fix1, points 5 and 9): the editor makes them, so a new variant never
    // leaves the first one without a way back — there is only ever one design, one id and one token.
  });
  mounted.drawAll();
}

// the system's own editor of the templates and its live view (js/studio.js): the page is told what to draw, and asks the function nothing
const studio = here.has('studio');
addEventListener('pageshow', (e) => { if (e.persisted && !studio) begin(); }); // «رجوع» from the store: the page comes back as it was left, so ask again
if (studio) import('./studio.js').then((m) => m.studio(page)); else begin();
