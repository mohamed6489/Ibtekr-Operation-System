// What the blog bridge leaves on a real WordPress — run by run.sh (never against the real site). Each line is one rule; a rule that fails says what it found.
import { readFileSync } from 'node:fs';

const KEYS = JSON.parse(readFileSync(process.env.KEYS, 'utf8'));
const BASE = process.env.BASE;
let failed = 0; let ran = 0;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const rule = (name, ok, got) => { ran += 1; if (!ok) failed += 1; console.log((ok ? 'ok    ' : 'FAIL  ') + name + (ok ? '' : ' — ' + JSON.stringify(got).slice(0, 420))); };
async function call(method, path, body, who = 'boss', headers = {}) {
  const h = { ...headers }; if (who) h.authorization = 'Basic ' + Buffer.from(who + ':' + KEYS[who]).toString('base64');
  const raw = body instanceof Uint8Array; if (body !== undefined && !raw) h['content-type'] = 'application/json';
  const r = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : raw ? body : JSON.stringify(body) });
  const t = await r.text(); let b; try { b = JSON.parse(t); } catch { b = t.slice(0, 300); }
  return { s: r.status, b };
}
const term = (b, who) => call('POST', '/ibtekr/v1/term', b, who);
const drop = (key, who) => call('DELETE', '/ibtekr/v1/term', { key }, who);
const post = (b, who) => call('POST', '/ibtekr/v1/post', { status: 'draft', content: '<p>x</p>', excerpt: 'x', ...b }, who);
const see = async (id) => (await call('GET', '/stand-in/v1/post/' + id)).b;
const counts = async () => (await call('GET', '/stand-in/v1/counts')).b;
const day = 86400e3; const at = (ms) => new Date(Math.floor((Date.now() + ms) / 1000) * 1000);
const gmt = (d) => d.toISOString().slice(0, 19).replace('T', ' ');

async function run(def) {
  const T = (x) => `[${def}] ${x}`; const other = def === 'en' ? 'ar' : 'en';
  await call('POST', '/stand-in/v1/default', { lang: def });
  const tag = def + Date.now().toString(36);
  const chk = await call('GET', '/ibtekr/v1/check');
  rule(T('check says its version and the default language'), chk.b.ok === true && chk.b.default === def && /^\d+\.\d+\.\d+$/.test(chk.b.ver || ''), chk.b);
  rule(T('no sign-in → 401'), (await call('GET', '/ibtekr/v1/check', undefined, null)).s === 401, null);

  // ---- categories
  const c0 = await counts();
  const en = `Home & Decor ${tag}`; const ar = `ديكور البيت ${tag}`;
  let r = await term({ key: '', name_ar: ar, name_en: en });
  let row = Array.isArray(r.b) ? r.b.find((x) => x.name_en === en) : null;
  const c1 = await counts();
  rule(T('a new category is one row with both names, linked, and nothing else is made'), !!row && row.name_ar === ar && row.ids.en > 0 && row.ids.ar > 0 && row.ids.en !== row.ids.ar && c1.cats === c0.cats + 2 && r.b.filter((x) => [x.name_ar, x.name_en].some((n) => n.includes(tag))).length === 1, { r, c0, c1 });
  if (!row) row = { key: '', ids: { en: 0, ar: 0 } };
  const ar2 = `ديكور المنزل ${tag}`;
  r = await term({ key: row.key, name_ar: ar2, name_en: en });
  let row2 = Array.isArray(r.b) ? r.b.find((x) => x.key === row.key) : null;
  rule(T('renaming one language renames that copy and makes nothing new'), !!row2 && row2.name_ar === ar2 && row2.name_en === en && same(row2.ids, row.ids) && (await counts()).cats === c1.cats, { r, row });
  r = await term({ key: row.key, name_ar: '', name_en: `House ${tag}` });
  row2 = Array.isArray(r.b) ? r.b.find((x) => x.key === row.key) : null;
  rule(T('a name left empty on an edit stays as it was'), !!row2 && row2.name_ar === ar2 && row2.name_en === `House ${tag}`, r);
  r = await term({ key: 'not-there-' + tag, name_ar: 'أي حاجة', name_en: 'Anything' });
  rule(T('an edit of a category the site no longer has → 404, nothing is made'), r.s === 404 && (await counts()).cats === c1.cats, r);
  r = await term({ key: '', name_ar: `هدايا ${tag}`, name_en: '' });
  const only = Array.isArray(r.b) ? r.b.find((x) => x.name_ar === `هدايا ${tag}`) : null;
  rule(T('one name given → both copies carry it'), !!only && only.name_en === `هدايا ${tag}` && only.ids.en > 0 && only.ids.ar > 0, r);
  r = await term({ key: '', name_ar: `تاني ${tag}`, name_en: `هدايا ${tag}` });
  rule(T('the same name twice in one language → refused, and nothing is left half-made'), r.s === 400 && (await counts()).cats === c1.cats + 2, r);
  rule(T('a member who may not manage categories → 403'), (await term({ key: '', name_ar: 'لأ', name_en: 'No' }, 'writer')).s === 403 && (await drop(row.key, 'writer')).s === 403, null);

  // ---- an article and its translation
  const p0 = await counts(); const ref = (l) => `camp:P1${tag}:${l}`;
  const body = '<h2>Why "handmade"?</h2><p>C:\\shop\\new — 50% · ابتكر</p>';
  const a = await post({ lang: def, title: `First ${tag}`, slug: `first-${tag}`, content: body, status: 'publish', categories: [row.key], ref: ref(def), rank_math: { title: 'T1', description: 'D1', focus_keyword: 'K1' } });
  const A = await see(a.b.id);
  rule(T('an article is published in its language, in its category'), a.s === 200 && a.b.status === 'publish' && a.b.lang === def && same(A.rel, [row.ids[def]]), { a, A, row });
  rule(T('its text arrives as it was written, with its SEO fields'), A.content === body && same(A.seo, ['T1', 'D1', 'K1']), A);
  const b = await post({ lang: other, title: `Second ${tag}`, slug: `second-${tag}`, status: 'publish', categories: [row.key], translation_of: a.b.id, ref: ref(other) });
  const B = await see(b.b.id);
  rule(T('its translation is linked to it, in its own language’s category'), b.s === 200 && b.b.lang === other && b.b.linked === true && B.wpml?.trid === A.wpml?.trid && B.wpml?.src === def && same(B.rel, [row.ids[other]]), { b, B, A });
  const p1 = await counts();
  rule(T('two articles were made, no more'), p1.posts === p0.posts + 2, { p0, p1 });
  await post({ id: b.b.id, lang: other, title: `Second again ${tag}`, status: 'publish', categories: [row.key], ref: ref(other) });
  const B2 = await see(b.b.id);
  rule(T('an update keeps the same article and stays a translation'), B2.title === `Second again ${tag}` && same(B2.wpml, B.wpml) && (await counts()).posts === p1.posts, { B2, B });
  const again = await post({ lang: def, title: `First ${tag}`, status: 'publish', categories: [row.key], ref: ref(def) });
  rule(T('the same request twice (the answer was lost) is the same article'), again.b.id === a.b.id && (await counts()).posts === p1.posts, again);
  const twin = await post({ lang: other, title: `Second ${tag}`, status: 'publish', translation_of: a.b.id });
  rule(T('a translation the site already has is updated, not doubled'), twin.b.id === b.b.id && (await counts()).posts === p1.posts, twin);
  const wrong = await post({ id: a.b.id, lang: other, title: 'x' });
  rule(T('an article in one language is never overwritten by the other'), wrong.s === 409 && (await see(a.b.id)).wpml.lang === def, wrong);

  // ---- when it goes out
  const d = await post({ lang: def, title: `Later ${tag}`, status: 'draft', ref: ref('later') });
  rule(T('a draft is a draft'), d.b.status === 'draft', d);
  const w1 = at(7 * day);
  let f = await post({ id: d.b.id, lang: def, title: `Later ${tag}`, status: 'future', date: w1.toISOString() });
  let F = await see(d.b.id);
  rule(T('a draft given a date waits for it (it does not go out now)'), f.b.status === 'future' && F.date_gmt === gmt(w1), { f, F, w1 });
  const w2 = at(9 * day);
  f = await post({ id: d.b.id, lang: def, title: `Later ${tag}`, status: 'future', date: w2.toISOString() });
  F = await see(d.b.id);
  rule(T('a new date moves it'), f.b.status === 'future' && F.date_gmt === gmt(w2), { f, F, w2 });
  f = await post({ id: d.b.id, lang: def, title: `Later ${tag}`, status: 'publish' });
  F = await see(d.b.id);
  rule(T('«publish» on a waiting article publishes it now'), f.b.status === 'publish' && Math.abs(Date.parse(F.date_gmt.replace(' ', 'T') + 'Z') - Date.now()) < 120e3, { f, F });
  f = await post({ lang: def, title: `No date ${tag}`, status: 'future', date: 'soon' });
  rule(T('a date that is not one → 400, nothing is made'), f.s === 400 && (await counts()).posts === p1.posts + 1, f);

  // ---- refusals come before anything is written
  const n = await counts();
  const txt = await call('POST', '/wp/v2/media', new TextEncoder().encode('hello'), 'boss', { 'content-type': 'text/plain', 'content-disposition': `attachment; filename="note-${tag}.txt"` });
  const png = await call('POST', '/wp/v2/media', new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')), 'boss', { 'content-type': 'image/png', 'content-disposition': `attachment; filename="cover-${tag}.png"` });
  let x = await post({ lang: def, title: 'cover', featured_media: txt.b.id });
  rule(T('a cover that is not an image → 400, and no half-made article'), txt.s === 201 && x.s === 400 && (await counts()).posts === n.posts, { txt: txt.s, x });
  x = await post({ lang: def, title: 'cat', categories: ['no-such-' + tag] });
  rule(T('a category the site does not have → 400, not «uncategorized»'), x.s === 400 && (await counts()).posts === n.posts, x);
  await post({ id: a.b.id, lang: def, title: `First ${tag}`, content: body, status: 'publish', categories: [row.key], featured_media: png.b.id });
  rule(T('an image becomes the cover'), png.s === 201 && (await see(a.b.id)).cover === png.b.id, png);
  x = await post({ lang: def, title: 'w', status: 'publish' }, 'writer');
  const y = await post({ lang: def, title: 'w', status: 'draft' }, 'writer'); const z = await post({ id: a.b.id, lang: def, title: 'mine now' }, 'writer');
  rule(T('a member who may not publish saves a draft only, and never touches another’s article'), x.s === 403 && y.s === 200 && y.b.status === 'draft' && z.s === 403 && (await see(a.b.id)).title === `First ${tag}`, { x, y, z });

  // ---- deleting a category
  let q = await drop(row.key);
  rule(T('a category that holds articles is not deleted, and says how many'), q.s === 409 && /\(2\)/.test(q.b.message || ''), q);
  const lone = await post({ lang: other, title: `Only ${other} ${tag}`, status: 'draft', categories: [only?.key] });
  q = await drop(only?.key);
  rule(T('a draft in the other language alone also keeps it'), lone.s === 200 && q.s === 409 && /\(1\)/.test(q.b.message || ''), { lone, q });
  r = await term({ key: '', name_ar: `فاضي ${tag}`, name_en: `Empty ${tag}` });
  const e = Array.isArray(r.b) ? r.b.find((v) => v.name_en === `Empty ${tag}`) : null; const c2 = await counts();
  q = await drop(e?.key);
  rule(T('an empty category goes in both languages'), q.s === 200 && Array.isArray(q.b) && !q.b.some((v) => v.key === e?.key) && (await counts()).cats === c2.cats - 2, { q: q.s, e, c2, now: await counts() });
  if (def === 'en') { q = await drop('uncategorized'); rule(T('the site’s default category is never deleted'), q.s === 409, q); }
}
await run('en');
await run('ar');
console.log(`\n${ran - failed} of ${ran} rules hold`);
process.exit(failed ? 1 : 0);
