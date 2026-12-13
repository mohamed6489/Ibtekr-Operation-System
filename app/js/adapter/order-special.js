// «طلبات خاصة» on an order line + the pictures on «ملاحظة للمبتكر» (Safwat 12 Dec — docs/superpowers/plans/2026-12-12-special-requests.md;
// 0245). The writes are the two RPCs (order_item_special_set / order_item_note_files_set — orders.view + orders.status = F, the order not
// archived; the server checks every picture is a file of that line); the pictures go to the private bucket «order-files» at
// <order>/<line>/<file> first. The product's own sizes and colours are read from the products mirror (products.attrs — 0221).
(function () {
  'use strict';
  const BUCKET = 'order-files';
  const MIME = ['image/png', 'image/jpeg', 'image/webp'];
  const MAX = 5 * 1024 * 1024; const FILES_MAX = 6;
  const c = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const perm = (k) => (window.IBDirectory && window.IBDirectory.perm ? window.IBDirectory.perm(k) : 'N');
  const can = () => perm('orders.view') !== 'N' && perm('orders.status') === 'F';
  const no = (reason, message) => ({ ok: false, reason, message: message || null });
  const rand = () => (window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID().slice(0, 12) : Math.random().toString(16).slice(2, 14));
  const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
  const why = (error) => {
    const m = String((error && error.message) || ''); const code = error && error.code;
    if (code === '42501') return /archived/.test(m) ? no('archived', 'الأوردر ده في الأرشيف — طلّعه من الأرشيف الأول') : no('forbidden', 'محتاج صلاحية تعديل حالة الأوردرات');
    if (code === 'P0002') return no('missing', 'المنتج ده مابقاش في الأوردر');
    if (code === '22023') { const f = (/invalid: (\w+)/.exec(m) || [])[1] || ''; return no('invalid', { size: 'المقاس طويل أو فيه رموز مش مسموحة', color: 'اللون طويل أو فيه رموز مش مسموحة', price: 'السعر لازم رقم من صفر لفوق', files: 'الصور لازم تترفع على المنتج ده (لحد 6)' }[f] || 'البيانات مش سليمة'); }
    return no('network', 'مقدرناش نحفظ — جرّب تاني');
  };
  // a picture of this line → the bucket; returns its path
  async function upload(orderId, itemId, file) {
    const cl = c(); if (!cl) return no('network');
    if (!can()) return no('forbidden', 'محتاج صلاحية تعديل حالة الأوردرات');
    if (!file || !MIME.includes(file.type)) return no('invalid', 'الصورة لازم PNG أو JPG أو WebP');
    if (file.size > MAX) return no('invalid', 'الصورة أكبر من 5 ميجا');
    const path = String(orderId) + '/' + String(itemId) + '/' + rand() + '.' + EXT[file.type];
    try { const { error } = await cl.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false }); if (error) return no('network', 'تعذّر رفع الصورة — جرّب تاني'); }
    catch (e) { return no('network', 'تعذّر رفع الصورة — جرّب تاني'); }
    return { ok: true, path };
  }
  const urls = new Map();
  async function url(path) {
    const cl = c(); if (!cl || typeof path !== 'string' || !path) return null;
    const hit = urls.get(path); if (hit && hit.until > Date.now()) return hit.url;
    try { const { data: d, error } = await cl.storage.from(BUCKET).createSignedUrl(path, 600); if (error || !d || !d.signedUrl) return null; urls.set(path, { url: d.signedUrl, until: Date.now() + 540000 }); return d.signedUrl; } catch (e) { return null; }
  }
  // { size, color, price, files } → the saved special request (null = none)
  async function setSpecial(itemId, sp) {
    const cl = c(); if (!cl) return no('network'); if (!can()) return no('forbidden', 'محتاج صلاحية تعديل حالة الأوردرات');
    const body = { size: String((sp && sp.size) || '').trim(), color: String((sp && sp.color) || '').trim(), price: sp && sp.price != null && String(sp.price).trim() !== '' ? String(sp.price).trim() : '', files: ((sp && sp.files) || []).slice(0, FILES_MAX) };
    try { const { data, error } = await cl.rpc('order_item_special_set', { p_item: Number(itemId), p_special: body }); if (error) return why(error); afterWrite(itemId, { special: data || null }); return { ok: true, special: data || null }; }
    catch (e) { return no('network'); }
  }
  async function setNoteFiles(itemId, files) {
    const cl = c(); if (!cl) return no('network'); if (!can()) return no('forbidden', 'محتاج صلاحية تعديل حالة الأوردرات');
    try { const { data, error } = await cl.rpc('order_item_note_files_set', { p_item: Number(itemId), p_files: (files || []).slice(0, FILES_MAX) }); if (error) return why(error); afterWrite(itemId, { noteFiles: data || [] }); return { ok: true, files: data || [] }; }
    catch (e) { return no('network'); }
  }
  // the orders page reads the line again (its value, the special request) — IBOrders.refetch by the line's order
  function afterWrite(itemId) {
    const O = window.IBOrders; const d = O && O.data ? O.data() : null; if (!d || !O.refetch) return;
    const o = d.orders.find((x) => x.subs.some((s) => String(s.itemId) === String(itemId))); if (o) O.refetch(o.id);
  }
  // the product's own sizes and colours (products.attrs — read only)
  const optsCache = new Map();
  async function options(productId) {
    const cl = c(); const pid = Number(productId); if (!cl || !pid) return { size: [], colors: [] };
    if (optsCache.has(pid)) return optsCache.get(pid);
    let out = { size: [], colors: [] };
    try { const { data } = await cl.from('products').select('id, attrs').eq('id', pid).limit(1); const a = (data && data[0] && data[0].attrs) || {};
      out = { size: Array.isArray(a.size) ? a.size.slice(0, 30) : [], colors: Array.isArray(a.colors) ? a.colors.slice(0, 30) : [] }; } catch (e) { /* none */ }
    optsCache.set(pid, out); return out;
  }
  window.IBOrderSpecial = { can, upload, url, setSpecial, setNoteFiles, options, MIME, MAX, FILES_MAX };
})();
