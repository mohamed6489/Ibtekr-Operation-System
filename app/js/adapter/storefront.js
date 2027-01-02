// The store panel's data (brief-SF-022-v1 §1 and §3): one adapter, window.IBShop, and every read and write of a
// document goes through it. The functions are the door and they check the permission themselves — this file never
// decides who may do what, it reports what the server said (42501 → 'forbidden', 22/23xxx → 'invalid').
//   can()          { view, edit, money } from the member's own keys
//   board()        the overview: live or trial, the last publish, the drafts waiting, today's orders from the site
//   doc(kind,key)  the published document, the draft, the version and the shape
//   save(...)      the draft after the shape's check; 'stale' when someone else saved first
//   publish(...)   the draft becomes the published one, with a history row and an activity row, in one transaction
//   historyOf/restore  the last 50 publishes, and an old one back as a draft (publishing it is a second step)
//   previewOpen()  a 30-minute key for ?preview=
//   mediaRows/mediaSave/mediaSocial  SF-026: the picture library's rows, a row's own alt, and the last eight Instagram ones
//   pagesList()    SF-023: every page and article with its number, its two addresses and its state
(function () {
  'use strict';
  const c = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const dir = () => window.IBDirectory;
  const perm = (k) => (dir() && dir().perm ? dir().perm(k) : 'N');
  const can = () => ({
    view: perm('store.view') !== 'N',
    edit: perm('store.edit') === 'F',
    money: perm('store.money') === 'F',
  });
  const reasonOf = (error) => {
    const text = String((error && (error.code || error.message || error.details)) || '');
    if (/42501|permission denied|no permission/i.test(text)) return 'forbidden';
    if (/^(22|23)/.test(text)) return 'invalid';
    if (/PGRST116/.test(text)) return 'notfound';
    return 'network';
  };
  const log = (action, detail) => {
    try {
      if (window.IBActivity) window.IBActivity.log(action, detail);
    } catch (e) { /* the log is not the work */ }
  };
  async function rpc(name, args) {
    const cl = c();
    if (!cl) return { ok: false, reason: 'network' };
    try {
      const { data, error } = await cl.rpc(name, args);
      if (error) return { ok: false, reason: reasonOf(error) };
      return { ok: true, data };
    } catch (e) {
      return { ok: false, reason: 'network' };
    }
  }

  const board = () => rpc('shop_board', {});
  const doc = (kind, key = '') => rpc('shop_doc', { p_kind: kind, p_key: key });

  // the draft: the shape's answer is { bad: { path, why } }, and the version moves only when the save took
  async function save(kind, key, draft, version) {
    const r = await rpc('shop_doc_save', {
      p_kind: kind,
      p_key: key || '',
      p_draft: draft,
      p_version: Number(version) || 0,
    });
    if (r.ok && r.data && r.data.bad) return { ok: false, reason: 'invalid', bad: r.data.bad };
    if (r.ok && r.data && r.data.stale) return { ok: false, reason: 'stale' };
    if (r.ok) log('store.doc.save', `${kind} ${key || ''} v${(r.data && r.data.version) || '?'}`);
    return r;
  }

  async function publish(kind, key, version, why) {
    const r = await rpc('shop_publish', {
      p_kind: kind,
      p_key: key || '',
      p_version: Number(version) || 0,
      p_why: why || '',
    });
    if (r.ok && r.data && r.data.bad) return { ok: false, reason: 'invalid', bad: r.data.bad };
    if (r.ok && r.data && r.data.stale) return { ok: false, reason: 'stale' };
    if (r.ok && r.data && r.data.nothing) return { ok: false, reason: 'nothing' };
    if (r.ok) log('store.doc.publish', `${kind} ${key || ''} v${(r.data && r.data.version) || '?'}`);
    return r;
  }

  const historyOf = (kind, key = '') => rpc('shop_history_of', { p_kind: kind, p_key: key || '' });
  async function restore(id) {
    const r = await rpc('shop_restore', { p_history: Number(id) });
    if (r.ok) log('store.doc.restore', `history ${id} v${(r.data && r.data.version) || '?'}`);
    return r;
  }
  const previewOpen = () => rpc('shop_preview_open', {});

  // SF-026: the library's rows, a row's alt saved in place, and the block of the last eight Instagram pictures
  // SF-023: the pages and articles, by number, with their two addresses and their state
  const pagesList = () => rpc('shop_pages_list', {});
  // SF-039: the collections and their live counts, and switching one off the site
  const collectionsRows = () => rpc('shop_collections_rows', {});
  const collectionOn = (id, on) => rpc('shop_collection_on', { p_id: Number(id), p_on: !!on });
  // SF-024: the selling screens — coupons, fields, and the trial. Every one of them is `store.money` in the database.
  const couponList = (ask = {}) => rpc('shop_coupon_list', { p_ask: ask });
  const couponSave = (row) => rpc('shop_coupon_save', { p: row || {} });
  const couponClose = (code) => rpc('shop_coupon_close', { p_code: code });
  const couponOn = (code, on) => rpc('shop_coupon_on', { p_code: code, p_on: !!on });
  const couponOrders = (code) => rpc('shop_coupon_orders', { p_code: code });
  const fieldList = () => rpc('shop_field_list', {});
  const fieldSave = (row) => rpc('shop_field_save', { p: row || {} });
  const fieldClose = (id) => rpc('shop_field_close', { p_id: id });
  const tryFacts = (lines, codes, lang, draft = true) =>
    rpc('shop_try_facts', {
      p_lines: lines || [],
      p_codes: codes || [],
      p_lang: lang || 'ar',
      p_draft: draft !== false,
    });
  const templatesRows = () => rpc('shop_templates_rows', {});
  const templateSave = (row) => rpc('shop_put_template', { p: row || {}, p_by: 'panel' });
  const layoutOf = (what, category, product) =>
    rpc('shop_layout_of', { p_what: what, p_category: category || '', p_product: product || '' });
  const mediaRows = (ask = {}) => rpc('shop_media_rows', { p: ask });
  const mediaSocial = (most = 8) => rpc('shop_media_social', { p_most: most });
  async function mediaSave(row) {
    const r = await rpc('shop_media_taken', { p: row || {} });
    if (r.ok) log('store.media.save', String((row && row.path) || ''));
    return r;
  }

  // SF-028: كام منتج دخل الفيد وكام لأ — اللي شاشة الفيدز بتنادي عليه
  const say = (path) => rpc('sf_feed_say', { p_name: path });
  // SF-029: التحويلات وعناوين جوجل
  const moveList = (ask = '') => rpc('shop_move_list', { p_ask: ask });
  const moveCheck = (rows) => rpc('shop_move_check', { p_rows: rows || [] });
  const moveSave = (rows) => rpc('shop_move_save', { p_rows: rows || [] });
  const seoLoad = (path) => rpc('shop_seo_read', { p_path: path });
  const seoSave = (path, title, description) =>
    rpc('shop_seo_save', { p_path: path, p_title: title, p_description: description });
  // SF-030: الفورمز والبحث والتقييمات
  const formSave = (doc) => save('forms', '', doc);
  const searchSave = (doc) => save('search', '', doc);
  const searchTry = async (word) => {
    const out = await rpc('shop_search_try', { p_word: word });
    return { count: Number((out && out.count) || 0), ids: (out && out.ids) || [] };
  };
  const roles = async () => {
    const out = await rpc('ticket_roles');
    return Array.isArray(out)
      ? out.map((r) => ({ id: String((r && r.role_id) || ''), name: String((r && r.label) || '') }))
      : [];
  };
  const reviews = (ask) => rpc('shop_reviews', { p_ask: ask || {} });
  const reviewHide = (ask) => rpc('shop_review_hide', { p_id: ask.id, p_hide: !!ask.hide, p_why: ask.why });

  // SF-031: شيت الستايلات — الدفعة بتتفتح قبل أول كتابة، والتشغيل بيتقفل بعد آخر واحدة (والرجوع بيفتحها تاني)
  const styleRunOpen = (rows) => rpc('shop_style_run_open', { p_rows: rows || [] });
  const styleRunDone = (id, undone) => rpc('shop_style_run_done', { p_id: Number(id), p_undone: !!undone });
  const styleRunOf = (id) => rpc('shop_style_run_of', { p_id: Number(id) });

  window.IBShop = {
    styleRunOpen,
    styleRunDone,
    styleRunOf,
    can,
    board,
    doc,
    save,
    publish,
    historyOf,
    restore,
    previewOpen,
    reasonOf,
    pagesList,
    collectionsRows,
    collectionOn,
    couponList,
    couponSave,
    couponClose,
    couponOn,
    couponOrders,
    fieldList,
    fieldSave,
    fieldClose,
    tryFacts,
    templatesRows,
    templateSave,
    layoutOf,
    mediaRows,
    mediaSocial,
    mediaSave,
    say,
    moveList,
    moveCheck,
    moveSave,
    seoLoad,
    seoSave,
    formSave,
    searchSave,
    searchTry,
    roles,
    reviews,
    reviewHide,
  };
})();
