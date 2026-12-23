// IBImagineData — «تخيّل مع ابتكر» for the team (0291; docs/superpowers/plans/2026-12-23-imagine.md phase 3). Every write goes
// through the RPCs (imagine_look_save / _delete / _order, imagine_settings_set, imagine_editors_set — the admin) and the private
// bucket «imagine» (the editors upload under looks/, sign for a minute's preview). The looks and the counters are read under their
// RLS (imagine_can_edit). The products are the site's mirror (`products`) — the public fields only: id, sku, name, price, image,
// link, status. Who sees the page = imagine_can_edit() (asked once after sign-in → `ib:imagine`, the menu hides the page for a no).
(function () {
  'use strict';
  const cl = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const BUCKET = 'imagine';
  const MAX_BYTES = 5 * 1024 * 1024;
  const MIME = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  const COLS = 'id, title, title_en, descr, descr_en, room, light, hero, styles, colors, image_path, items, status, sort, created_at, updated_at';
  const PCOLS = 'id, sku, name, price, image_url, permalink, status, lang';
  const HTTPS = /^https:\/\//;
  const no = (reason, message, extra) => Object.assign({ ok: false, reason, message }, extra || {});
  // the server's refusals in words (22023 'invalid: <field>' — the field in the editor)
  const FIELD_WORD = { room: 'نوع الغرفة مش من القايمة', styles: 'ستايل مش من القايمة', colors: 'لون مش من القايمة', image: 'الصورة مش صالحة',
    items: 'القطع: من 1 لـ 10 منتجات من الموقع، من غير تكرار', dot: 'مكان القطعة على الصورة لازم يبقى جوه الصورة', incomplete: 'اللوك المنشور محتاج صورة ونوع غرفة وقطعة واحدة على الأقل',
    status: 'الحالة مش صالحة', input: 'البيانات مش صالحة', title: 'العنوان من 1 لـ 80 حرف من غير < >',
    light: 'نوع الإضاءة مش من القايمة', qty: 'الكمية من 1 لـ 9', hero: 'القطعة الأساسية لازم تبقى من قطع اللوك', lights: 'قايمة الإضاءة مش صالحة', budgets: 'قايمة الميزانيات مش صالحة',
    rooms: 'قايمة الغرف مش صالحة', sell: 'بيانات البيع مش صالحة (الخصم 0–50، الكوبون حروف وأرقام، رقم الواتساب)', questions: 'الأسئلة مش صالحة — سؤال الغرفة لازم يفضل', range: 'مدى الميزانية مش صالح',
    fashion: 'حالة الفاشون مش صالحة', room_week: 'عدد صور الأسبوع من 0 لـ 10000', rules: 'قواعد التصميم مش صالحة', roles: 'الأدوار مش صالحة', pals: 'لوحات الألوان مش صالحة', ai: 'أداة الصور مش صالحة' };
  function refusal(error) {
    const code = error && error.code; const m = /invalid: (\w+)/.exec((error && error.message) || '');
    if (code === '42501') return no('forbidden', 'التعديل في «تخيّل» مش من صلاحياتك.');
    if (code === '40001') return no('stale', 'حد تاني حفظ اللوك ده من شوية — اتحدّث قدامك، راجعه واحفظ تاني.');
    if (code === 'P0002') return no('missing', 'اللوك ده مابقاش موجود.');
    if (code === '42883' || code === 'PGRST202') return no('not_ready', '«تخيّل» لسه مش على قاعدة البيانات (0291).');
    if (code === '22023' || code === '23514') { const f = m ? m[1] : 'input'; return no('invalid', FIELD_WORD[f] || FIELD_WORD.input, { field: f }); }
    return no('network', 'مقدرناش نوصل للسيرفر — جرّب تاني.');
  }

  // ---------- who edits (the menu's gate) ----------
  let canEdit = null; let asking = null;
  async function access(force) {
    const c = cl(); if (!c) return null;
    if (asking && !force) return asking;
    asking = (async () => {
      try { const { data, error } = await c.rpc('imagine_can_edit'); canEdit = error ? (error.code === '42883' || error.code === 'PGRST202' ? false : canEdit) : data === true; }
      catch (e) { /* keeps what it knew */ }
      asking = null; document.dispatchEvent(new CustomEvent('ib:imagine', { detail: { access: canEdit } })); return canEdit;
    })();
    return asking;
  }
  document.addEventListener('ib:directory', () => { const me = window.IBDirectory && window.IBDirectory.me && window.IBDirectory.me(); if (me) access(true); else canEdit = null; });

  // ---------- the settings ----------
  async function settings() {
    const c = cl(); if (!c) return no('offline', 'مفيش اتصال');
    const { data, error } = await c.rpc('imagine_settings');
    if (error) return refusal(error);
    if (!data) return no('forbidden', 'التعديل في «تخيّل» مش من صلاحياتك.');
    return { ok: true, settings: data };
  }
  async function settingsSet(p) {
    const c = cl(); if (!c) return no('offline', 'مفيش اتصال');
    const { data, error } = await c.rpc('imagine_settings_set', { p });
    return error ? refusal(error) : { ok: true, settings: data };
  }
  async function editorsSet(access) {
    const c = cl(); if (!c) return no('offline', 'مفيش اتصال');
    const { data, error } = await c.rpc('imagine_editors_set', { p_access: access });
    if (error) return error.code === '42501' ? no('forbidden', 'دي للأدمن بس.') : refusal(error);
    return { ok: true, editors: data };
  }

  // ---------- the looks ----------
  async function looks() {
    const c = cl(); if (!c) return no('offline', 'مفيش اتصال', { rows: [] });
    const { data, error } = await c.from('imagine_looks').select(COLS).order('sort', { ascending: true }).limit(500);
    if (error) return Object.assign(refusal(error), { rows: [] });
    return { ok: true, rows: Array.isArray(data) ? data : [] };
  }
  /** look = { id?, title, title_en, descr, room, styles, colors, image_path, items: [{ id, x, y }], status }; seen = the updated_at read */
  async function save(look, seen) {
    const c = cl(); if (!c) return no('offline', 'مفيش اتصال');
    const p = {}; ['id', 'title', 'title_en', 'descr', 'descr_en', 'room', 'light', 'hero', 'styles', 'colors', 'image_path', 'items', 'status'].forEach((k) => { if (look[k] !== undefined) p[k] = look[k]; });
    if (!String(p.title || '').trim() || String(p.title).length > 80 || /[<>]/.test(p.title + (p.title_en || '') + (p.descr || ''))) return no('invalid', FIELD_WORD.title, { field: 'title' });
    const { data, error } = await c.rpc('imagine_look_save', { p, p_seen: look.id ? seen || null : null });
    return error ? refusal(error) : { ok: true, row: data };
  }
  async function remove(id, opt) {
    const c = cl(); if (!c) return no('offline', 'مفيش اتصال');
    const { data, error } = await c.rpc('imagine_look_delete', { p_id: id });
    if (error) return refusal(error);
    const path = data && data.image_path;
    if (path && !(opt && opt.keepFile)) { try { await c.storage.from(BUCKET).remove([path]); } catch (e) { /* the row is gone; a file left is the cleanup's */ } }
    return { ok: true };
  }
  async function order(ids) {
    const c = cl(); if (!c) return no('offline', 'مفيش اتصال');
    const { data, error } = await c.rpc('imagine_look_order', { p_ids: ids });
    return error ? refusal(error) : { ok: true, moved: Number(data) || 0 };
  }

  // ---------- the picture ----------
  const uid = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  async function upload(file) {
    const c = cl(); if (!c) return no('offline', 'مفيش اتصال');
    const ext = file && MIME[file.type];
    if (!ext) return no('type', 'الصورة لازم تبقى JPG أو PNG أو WebP.');
    if (file.size > MAX_BYTES) return no('size', 'الصورة أكبر من 5 ميجا — صغّرها وجرّب تاني.');
    const path = 'looks/' + uid() + '.' + ext;
    try { const { error } = await c.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false }); if (error) return no('network', 'تعذّر رفع الصورة — جرّب تاني.'); }
    catch (e) { return no('network', 'تعذّر رفع الصورة — جرّب تاني.'); }
    return { ok: true, path };
  }
  async function drop(path) { const c = cl(); if (!c || !path) return; try { await c.storage.from(BUCKET).remove([path]); } catch (e) { /* best effort */ } }
  const urls = new Map();
  async function sign(path) {
    const c = cl(); if (!c || !/^looks\/[A-Za-z0-9_.-]{1,120}$/.test(path || '')) return null;
    const hit = urls.get(path); if (hit && hit.until > Date.now()) return hit.url;
    try { const { data, error } = await c.storage.from(BUCKET).createSignedUrl(path, 600); if (error || !data || !data.signedUrl) return null; urls.set(path, { url: data.signedUrl, until: Date.now() + 540000 }); return data.signedUrl; }
    catch (e) { return null; }
  }

  // ---------- the products (the mirror — public fields only) ----------
  const prod = new Map();
  const toProd = (r) => ({ id: Number(r.id), sku: String(r.sku || ''), name: String(r.name || ''), price: r.price == null ? null : Number(r.price), image: HTTPS.test(r.image_url || '') ? r.image_url : null,
    url: HTTPS.test(r.permalink || '') ? r.permalink : null, live: r.status === 'publish' });
  async function products(ids) {
    const c = cl(); const want = [...new Set((ids || []).map(Number).filter((x) => Number.isInteger(x) && x > 0 && !prod.has(x)))];
    if (c && want.length) {
      try { const { data } = await c.from('products').select(PCOLS).in('id', want); (data || []).forEach((r) => prod.set(Number(r.id), toProd(r))); } catch (e) { /* the editor says «مش في المرآة» */ }
    }
    return (ids || []).map((id) => prod.get(Number(id)) || null);
  }
  const productOf = (id) => prod.get(Number(id)) || null;
  async function findProducts(q) {
    const c = cl(); const k = String(q || '').replace(/[%*,()\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!c || k.length < 2) return [];
    const base = () => c.from('products').select(PCOLS).is('trashed_at', null).or('lang.is.null,lang.neq.ar').limit(12);
    const id = /^\d{1,12}$/.test(k) ? Number(k) : null;
    try {
      const parts = await Promise.all([base().ilike('name', '%' + k + '%'), base().ilike('sku', '%' + k + '%'), id ? c.from('products').select(PCOLS).in('id', [id]) : Promise.resolve({ data: [] })]);
      const seen = new Map();
      parts.forEach((p) => (p.data || []).forEach((r) => { if (r.lang === 'ar') return; const x = toProd(r); prod.set(x.id, x); if (!seen.has(x.id)) seen.set(x.id, x); }));
      const t = k.toLowerCase(); const rank = (x) => (String(x.id) === k ? 0 : x.sku.toLowerCase() === t ? 1 : x.name.toLowerCase().startsWith(t) ? 2 : 3);
      return [...seen.values()].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)).slice(0, 10);
    } catch (e) { return []; }
  }

  // ---------- the counters (anonymous — day × kind × key) ----------
  async function stats(fromDay) {
    const c = cl(); if (!c) return no('offline', 'مفيش اتصال', { rows: [] });
    let q = c.from('imagine_stats').select('day, kind, key, n').order('day', { ascending: false }).limit(5000);
    if (fromDay) q = q.gte('day', fromDay);
    const { data, error } = await q;
    return error ? Object.assign(refusal(error), { rows: [] }) : { ok: true, rows: Array.isArray(data) ? data : [] };
  }

  // ---------- the room picture by the AI tool of «الإعدادات» (decision 12): ai-images imagine_quote / imagine_room / imagine_fetch ----------
  const GEN_WORD = { no_tool: 'اختار أداة الصور والموديل من تاب «الإعدادات» الأول.', space: 'الـ Space مالوش توليد من هنا — اختار أداة تانية من «الإعدادات».',
    model_gone: 'الموديل ده مابقاش موجود في الأداة — اختار موديل تاني من «الإعدادات».', not_ready: '«تخيّل» لسه مش على قاعدة البيانات (0291).',
    not_linked: 'حساب Magnific مش مربوط — بيتربط من «الإعدادات › الربط بالمنصات».', not_configured: 'الأداة دي مش مربوطة — بتتربط من «الإعدادات › الربط بالمنصات».',
    credit_cap: 'سقف الصرف الشهري للأداة دي خلص — الأدمن بيغيّره من «الإعدادات › الذكاء الاصطناعي».', ai_cap: 'سقف صرف الذكاء الاصطناعي الشهري خلص.',
    busy: 'طلبات كتير ورا بعض — استنى دقيقة وجرّب تاني.', quote: 'الأداة ماقالتش السعر — جرّب تاني.', closed: 'الصورة دي خلصت قبل كده.', not_found: 'الطلب ده مش موجود.' };
  const GEN_FIELD = { room: 'اختار نوع الغرفة الأول', styles: 'ستايل مش من القايمة', colors: 'لون مش من القايمة', notes: 'الوصف لحد 500 حرف من غير < >', items: 'القطع لحد 5 منتجات', ref: 'الصورة الحالية مش صالحة كمرجع' };
  async function gen(body) {
    const c = cl(); if (!c) return no('network', 'مقدرناش نوصل للسيرفر — جرّب تاني.');
    try {
      const { data, error } = await c.functions.invoke('ai-images', { body });
      if (error || !data) {
        const s = error && error.context && error.context.status; let b = null;
        try { b = error && error.context && typeof error.context.json === 'function' ? await error.context.json() : null; } catch (e) { b = null; }
        const k = b && typeof b.error === 'string' ? b.error : '';
        if (s === 401 || s === 403) return no('forbidden', 'توليد صور «تخيّل» مش من صلاحياتك.');
        if (s === 400) return no('invalid', GEN_FIELD[b && b.field] || 'البيانات مش صالحة.', { field: b && b.field });
        if (GEN_WORD[k]) return no(k, GEN_WORD[k]);
        if (s === 402) return no('cap', GEN_WORD.ai_cap);
        if (s === 503) return no('not_configured', GEN_WORD.not_configured);
        if (s === 502) return no('ai_error', 'الأداة ماعرفتش تعمل الصورة — جرّب تاني أو غيّر الوصف.');
        return no('network', 'مقدرناش نوصل للسيرفر — جرّب تاني.');
      }
      return { ok: true, body: data };
    } catch (e) { return no('network', 'مقدرناش نوصل للسيرفر — جرّب تاني.'); }
  }
  const roomBody = (q) => ({ room: q.room || '', styles: q.styles || [], colors: q.colors || [], notes: q.notes || '', items: (q.items || []).filter((x) => Number.isInteger(x)), ref: q.ref || null });
  /** The tool's own price of one room before «ولّد»: { ok, tool, unit: credits | usd | free, amount, upto, text }. */
  async function roomQuote(q) {
    const r = await gen(Object.assign({ action: 'imagine_quote' }, roomBody(q))); if (!r.ok) return r;
    const b = r.body; const n = Number(b.amount);
    const text = b.unit === 'credits' ? '≈ ' + Math.ceil(n).toLocaleString('en') + ' كريدت' : b.unit === 'usd' ? (b.upto ? 'لحد $' : '≈ $') + (Math.round(n * 100) / 100) : b.unit === 'free' ? 'من غير صرف' : '';
    return { ok: true, tool: b.tool || null, model: b.model || null, unit: b.unit || null, amount: Number.isFinite(n) ? n : null, upto: !!b.upto, text, used: b.used, cap: b.cap };
  }
  const roomAnswer = (b) => (b.result === 'pending' ? { ok: true, pending: true, runId: Number(b.run_id) || null }
    : b.result === 'refused' ? no('refused', 'الأداة رفضت الطلب ده — غيّر الوصف وجرّب تاني.')
      : typeof b.path === 'string' && /^looks\//.test(b.path) ? { ok: true, path: b.path } : no('ai_error', 'الأداة ماعرفتش تعمل الصورة — جرّب تاني.'));
  /** Makes the room picture (paid — the tool's credits / dollars): { ok, path } in the bucket, or { ok, pending, runId } still running. */
  async function roomMake(q) {
    const r = await gen(Object.assign({ action: 'imagine_room' }, roomBody(q))); if (!r.ok) return r;
    return roomAnswer(r.body);
  }
  /** A room still running asked again (the member's own run). */
  async function roomFetch(runId) { const r = await gen({ action: 'imagine_fetch', run_id: Number(runId) }); return r.ok ? roomAnswer(r.body) : r; }
  // decision 16: the discount's coupons on the site (one a fixed value on the cart — woo-sync imagine_coupons) after the selling settings change
  async function coupons() {
    const c = cl(); if (!c) return no('offline', 'مفيش اتصال');
    try {
      const { data, error } = await c.functions.invoke('woo-sync', { body: { action: 'imagine_coupons' } });
      if (error || !data) return no('network', 'كوبونات الموقع مااتحدّثتش — دوس «حدّث الكوبونات على الموقع» في «إعدادات الخصم».');
      if (data.result === 'skipped') return no('push_disabled', 'الكتابة على الموقع مقفولة — الكوبونات مااتعملتش.');
      if (data.result !== 'ok') return no('partial', 'كوبون أو أكتر مااتحدّثش على الموقع — دوس «حدّث الكوبونات على الموقع» في «إعدادات الخصم».');
      return { ok: true, counts: data.counts, coupon: data.coupon };
    } catch (e) { return no('network', 'كوبونات الموقع مااتحدّثتش — دوس «حدّث الكوبونات على الموقع» في «إعدادات الخصم».'); }
  }
  window.IBImagineData = { coupons, access, can: () => canEdit, settings, settingsSet, editorsSet, looks, save, remove, order, upload, drop, sign, products, productOf, findProducts, stats, roomQuote, roomMake, roomFetch, BUCKET, MAX_BYTES, MIME };
})();
