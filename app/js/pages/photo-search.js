/* Which product of the site a photo is of — found on the member's own device (docs/superpowers/plans/2026-12-23-product-photo-search.md; Safwat
   22 Dec: «لما ارفع لمساعد خدمة العملاء اي صورة لمنتج عندنا في الموقع يلاقيها حتى لو الكلام مش باين فيها»). Not a block. The photo searched with is
   read by the vendored image engine in this page (js/vendor/vision-*, 14 MB once, then kept by the browser) and compared with the prints of the
   site's photos (IBProductPhotos, the arithmetic is IBPhotoMatch): it goes to no company, to no server of ours, and nothing of it is kept.
     IBPhotoSearch.able()                 → this browser can (WebAssembly and pictures)
     IBPhotoSearch.find(photo, { onStep }) → { ok: true, kind, same: [ids], list: [{ id, score }], left } — photo = a Blob, or { data (base64), type }.
         kind: 'sure' (same = the product, or the ones that carry this very photo) · 'unsure' (list = the nearest) · 'none' (nothing like it) ·
         'empty' (the photos were not prepared yet); left = the site's photos still to prepare. onStep('open' | 'new' | 'look') says what it does.
         { ok: false, reason }: 'old' the browser cannot · 'engine' it did not start · 'photo' not a picture it reads · 'products' the products
         did not load · and the adapter's own ('forbidden' · 'not_ready' · 'model' · 'network')
     IBPhotoSearch.prepare({ again }) · stop() · job() → «جهّز صور المنتجات» (the settings, the admin): the addresses of the photos no pull read
         yet, then every photo without a print, the newest first — what is done is kept batch by batch, so it goes on from where it stopped.
         job() = { on, phase: 'site' | 'photos' | 'done' | 'stopped' | 'failed', reason, total, ready, bad, unread, left, made, eta }; every step is
         told by «ib:product-photos». It goes on while the page is open, whatever the member does in it.
     IBPhotoSearch.count()                → the counts read now (into job())
   A product added after that is prepared by whoever searches next: up to 48 photos before the answer, and up to 240 more after it — for the
   whole team when the member may edit the products, for this device alone when they may only see them (the database takes no print of theirs). */
(function () {
  'use strict';
  const AT = 'js/vendor/vision-0.10.21/'; const IDLE_MS = 5 * 60 * 1000;
  const TOP_UP = 48; const LATER = 240; const BATCH = 24; const LIST = 96; const KEEP = 60; const EMPTY_MAX = 3;
  const PM = () => window.IBPhotoMatch; const AD = () => window.IBProductPhotos;
  const wait = (ms) => new Promise((res) => { setTimeout(res, ms); });
  // the page takes its breath between two photos: a message to itself — a timer of a tab at the back runs once a second
  const breathe = () => new Promise((res) => { const ch = new MessageChannel(); ch.port1.onmessage = () => { ch.port1.close(); res(); }; ch.port2.postMessage(0); });
  const fault = (why) => Object.assign(new Error(why), { why });
  // the demo copy (tools/demo/build.mjs) carries no engine and says so in its configuration
  const off = () => !!(window.IB_CONFIG && window.IB_CONFIG.vision === false);
  const able = () => !!(!off() && PM() && AD() && window.WebAssembly && window.createImageBitmap && window.MessageChannel);

  // ---- the engine: opened the first time it is needed, closed five minutes after the last use (it holds some memory)
  let opening = null; let engine = null; let users = 0; let idle = null; let turn = 0;
  async function start() {
    const at = new URL(AT, document.baseURI).href; const M = PM();
    // a module that failed to load may stay failed at its address: another try asks at another
    let V = null; try { V = await import(at + 'vision_bundle.js' + (turn ? '?try=' + turn : '')); } catch (e) { turn += 1; throw fault('engine'); }
    if (!(await V.FilesetResolver.isSimdSupported())) throw fault('old');
    const E = await V.ImageEmbedder.createFromOptions({ wasmLoaderPath: at + 'vision_wasm_internal.js', wasmBinaryPath: at + 'vision_wasm_internal.wasm' },
      { baseOptions: { modelAssetPath: at + 'mobilenet_v3_small.tflite', delegate: 'CPU' }, runningMode: 'IMAGE', l2Normalize: true, quantize: false });
    const cv = document.createElement('canvas'); cv.width = M.SIDE; cv.height = M.SIDE; const g = cv.getContext('2d', { willReadFrequently: true });
    // a frame of a picture → its print: stretched to the engine's own square, as the site's photos were (white behind a picture with holes)
    const print = (im, f) => {
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, M.SIDE, M.SIDE); g.drawImage(im, f[0], f[1], f[2], f[3], 0, 0, M.SIDE, M.SIDE);
      const r = E.embed(cv); const e = r && r.embeddings && r.embeddings[0]; return e && e.floatEmbedding ? M.print(e.floatEmbedding) : null;
    };
    return { print, close: () => E.close() };
  }
  async function hold() {
    users += 1; clearTimeout(idle);
    try { if (!opening) opening = start(); engine = await opening; return engine; } catch (e) { opening = null; users = Math.max(0, users - 1); throw e && e.why ? e : fault('engine'); }
  }
  function release() {
    users = Math.max(0, users - 1); clearTimeout(idle);
    if (!users) idle = setTimeout(() => { if (users || !engine) return; const E = engine; engine = null; opening = null; try { E.close(); } catch (e) { /* gone already */ } }, IDLE_MS);
  }

  const blobOf = (x) => { const s = atob(x.data); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i += 1) u[i] = s.charCodeAt(i); return new Blob([u], { type: x.type || 'image/jpeg' }); };
  const bitmap = async (x) => { try { return await createImageBitmap(x instanceof Blob ? x : blobOf(x)); } catch (e) { return null; } };

  // the shop's products (the ids of the register): a print of a product that left it is not an answer
  function register() {
    const P = window.IBProducts; if (!P || !P.state || !P.list) return Promise.resolve(null);
    const ids = () => new Set(P.list().filter((p) => p.type !== 'variation').map((p) => Number(p.id)));
    if (P.state() === 'ready') return Promise.resolve(ids());
    return new Promise((res) => {
      let t = null; const end = (v) => { clearTimeout(t); document.removeEventListener('ib:products', on); res(v); };
      const on = () => { const s = P.state(); if (s === 'ready') end(ids()); else if (s === 'error') end(null); };
      t = setTimeout(() => end(null), 45000); document.addEventListener('ib:products', on); P.ensure();
    });
  }

  let packed = null; // the prints ready to compare, while they are the same ones
  const packOf = (pr) => { if (!packed || packed.of !== pr.prints) packed = { of: pr.prints, pk: PM().pack(pr.ids, pr.prints) }; return packed.pk; };

  // ---- the photos still to prepare: 24 at a time, the next 24 on their way meanwhile. A call that failed is asked again, a little later each time
  const HARD = /^(forbidden|not_ready|model)$/;
  async function tries(fn) { let r = null; for (const ms of [0, 1500, 5000, 15000]) { if (ms) await wait(ms); r = await fn(); if (r.ok || HARD.test(r.reason)) return r; } return r; }
  async function work(o) {
    const M = PM(); const A = AD(); const E = await hold(); const out = { done: 0, bad: 0, reason: '' };
    let queue = []; let before = null; let dry = false; let taken = 0; let empty = 0; let line = Promise.resolve(null);
    const over = () => dry || (o.stop && o.stop()) || taken >= o.max;
    const take = () => { line = line.then(async () => { // one asker at a time: the list goes down by its ids
      if (over()) return null;
      if (!queue.length) { const r = await tries(() => A.next(LIST, before, o.again, o.own ? M.VERSION : null)); if (!r.ok) { dry = true; return { reason: r.reason }; } queue = r.rows; if (!queue.length) { dry = true; return null; } before = queue[queue.length - 1].id; }
      const b = queue.splice(0, Math.min(BATCH, o.max - taken)); taken += b.length; return { b };
    }); return line; };
    const load = async () => {
      const t = await take(); if (!t || t.reason) return t; const ask = () => A.bytes(t.b.map((x) => x.url)); let r = await tries(ask);
      if (r.ok && t.b.length >= BATCH / 2 && !r.images.some(Boolean)) { await wait(4000); r = await tries(ask); } // none of a whole batch came: the site may be catching its breath
      return r.ok ? { b: t.b, images: r.images } : { reason: r.reason };
    };
    try {
      const lanes = [load(), load()];
      while (lanes.length) {
        const got = await lanes.shift(); if (!got) continue; if (got.reason) { out.reason = got.reason; dry = true; continue; }
        if (!out.reason) lanes.push(load()); else continue;
        const rows = []; const bad = [];
        for (let i = 0; i < got.b.length; i += 1) {
          const im = got.images[i] ? await bitmap(got.images[i]) : null; const p = im ? E.print(im, [0, 0, im.width, im.height]) : null; if (im) im.close();
          if (!p) bad.push(got.b[i].id); else rows.push(o.own ? { id: got.b[i].id, product: got.b[i].product, print: M.encode(p) } : { id: got.b[i].id, print: M.encode(p) });
          await breathe();
        }
        empty = rows.length ? 0 : empty + 1; const r = await tries(() => (o.own ? A.own : A.put)(M.VERSION, rows, bad));
        if (!r.ok) { out.reason = r.reason; dry = true; continue; }
        out.done += rows.length; out.bad += bad.length; if (o.on) o.on(out);
        if (empty >= EMPTY_MAX) { out.reason = 'woo_down'; dry = true; } // three batches in a row of nothing: it is the site, not the photos
      }
    } catch (e) { out.reason = out.reason || (e && e.why) || 'engine'; dry = true; } finally { release(); }
    return out;
  }
  let busy = null; // one worker at a time: the settings' job, or a search's own few
  const alone = (o) => { if (busy) return busy; busy = work(o).catch((e) => ({ done: 0, bad: 0, reason: (e && e.why) || 'engine' })).finally(() => { busy = null; }); return busy; };

  // ---- the search
  async function find(photo, o) {
    const step = (k, n) => { try { if (o && o.onStep) o.onStep(k, n); } catch (e) { /* the page's own line */ } };
    if (!able()) return { ok: false, reason: 'old' };
    const A = AD(); const M = PM(); const s = await A.state(); if (!s.ok) return s;
    let left = Math.max(0, s.total - s.ready - s.bad); const own = !s.writer;
    if (!s.total || (!s.ready && left > TOP_UP)) return { ok: true, kind: 'empty', same: [], list: [], left: Math.max(left, s.unread) };
    if (own && !left) await A.settle(M.VERSION);
    else if (own) { const n = await A.next(TOP_UP + 1, null, false, M.VERSION); if (!n.ok) return n; left = n.rows.length <= TOP_UP ? n.rows.length : Math.max(n.rows.length, left - n.had); } // what this device has not read yet
    let held = false;
    try {
      step('open'); const got = await Promise.all([hold().then((e) => { held = true; return e; }), register()]); const E = got[0]; const shop = got[1];
      if (!shop || !shop.size) return { ok: false, reason: 'products' };
      if (left && left <= TOP_UP && !job.on) { step('new', left); const w = await alone({ max: TOP_UP, own }); left = Math.max(0, left - w.done - w.bad); }
      const pr = await A.prints(M.VERSION, s.total > s.ready + s.bad); if (!pr.ok) return pr;
      if (!pr.ids.length) return { ok: true, kind: 'empty', same: [], list: [], left };
      step('look'); const im = await bitmap(photo); if (!im) return { ok: false, reason: 'photo' };
      const pk = packOf(pr); let best = null;
      for (const f of M.frames(im.width, im.height)) { const p = E.print(im, f); if (p) best = M.look(pk, p, best); await breathe(); }
      im.close(); if (!best) return { ok: false, reason: 'photo' };
      const list = M.rank(pk, best, (id) => shop.has(id)).slice(0, KEEP); const v = M.verdict(list);
      if (left > 0 && !job.on) alone({ max: LATER, own }); // the rest of the new ones, after the answer — not waited for
      return { ok: true, kind: v.kind, same: v.same, list, left };
    } catch (e) { return { ok: false, reason: (e && e.why) || 'engine' }; } finally { if (held) release(); }
  }

  // ---- «جهّز صور المنتجات»
  const job = { on: false, halt: false, phase: '', reason: '', total: 0, ready: 0, bad: 0, unread: 0, left: 0, made: 0, eta: null, known: false };
  const tell = () => { try { document.dispatchEvent(new CustomEvent('ib:product-photos', { detail: Object.assign({}, job) })); } catch (e) { /* no page to tell */ } };
  async function count() {
    const s = await AD().state(); if (!s.ok) { job.reason = s.reason; job.known = false; tell(); return s; }
    if (!job.on) job.reason = ''; Object.assign(job, { total: s.total, ready: s.ready, bad: s.bad, unread: s.unread, left: Math.max(0, s.total - s.ready - s.bad), known: true }); tell(); return s;
  }
  async function awake() { try { return await navigator.wakeLock.request('screen'); } catch (e) { return null; } } // the screen stays on where the browser lets it
  async function prepare(o) {
    if (job.on) return; const again = !!(o && o.again);
    Object.assign(job, { on: true, halt: false, phase: 'site', reason: '', made: 0, eta: null }); tell(); const lamp = await awake();
    try {
      if (busy) await busy; // a search's own few photos first
      for (let round = 0; round < 4 && !job.halt && !job.reason; round += 1) {
        let s = await count(); let still = 0; job.phase = 'site';
        while (!job.halt && s.ok && s.unread > 0 && still < 2) { // the products whose photos no pull read from the site yet, 300 a call
          tell(); const r = await tries(() => AD().readSite()); if (!r.ok || r.down) { job.reason = r.ok ? 'woo_down' : r.reason; break; }
          const was = s.unread; s = await count(); still = s.ok && s.unread < was ? 0 : still + 1;
        }
        if (!s.ok) { job.reason = s.reason; break; } if (job.halt || job.reason) break;
        job.phase = 'photos'; tell(); const t0 = Date.now(); const from = { ready: job.ready, left: job.left, made: job.made, bad: job.bad };
        const w = await alone({ max: Infinity, again, stop: () => job.halt, on: (x) => {
          job.made = from.made + x.done; job.ready = from.ready + x.done; if (!again) { job.bad = from.bad; job.left = Math.max(0, from.left - x.done - x.bad); }
          const took = (Date.now() - t0) / (x.done + x.bad); const rest = again ? null : job.left; job.eta = rest == null || x.done + x.bad < BATCH * 2 ? null : Math.round((took * rest) / 1000); tell(); } });
        if (w.reason) job.reason = w.reason; const end = await count();
        if (!end.ok || again || !(end.unread > 0 || job.left > 0) || !(w.done > 0)) break; // what came in meanwhile takes another round
      }
    } catch (e) { job.reason = job.reason || (e && e.why) || 'engine'; } finally {
      job.on = false; job.eta = null; job.phase = job.reason ? 'failed' : job.halt ? 'stopped' : 'done'; try { if (lamp) await lamp.release(); } catch (e) { /* the screen's own */ } tell();
    }
  }
  const stop = () => { if (job.on) { job.halt = true; tell(); } };

  window.IBPhotoSearch = { able, off, find, prepare, stop, count, job: () => Object.assign({}, job) };
})();
