// «ملف الطباعة» — the reviewer's browser draws the file and puts it up, and the server approves it (P7, PLAN section 13 and section 5).
//
// The drawing is design/js/printfiles.js: the same render.js and the same raster.js the customer's page draws with, at the product row's
// own dpi, so the Arabic in the file is the browser's own shaping. What this file adds is the trip: a signed upload into the print
// bucket, the file's own pixel size read back, and the approval — which the database takes only for a file of this design, drawn from the
// version the customer confirmed, at the product's exact pixel size (migration 0914).
//
// Everything here is a plain function so it can be read and tested; the drawing and the upload need a browser and a signed-in session.
(function () {
  'use strict';

  const dirOf = (name) => String(name || '').replace(/[^A-Za-z0-9._-]/g, '') || 'file';

  /**
   * What the approval will say, before anything is drawn: the four things the server refuses on, checked here so a reviewer does not
   * upload a file that cannot be accepted.
   * @returns {{ok: boolean, reason?: 'file'|'version'|'size'|'design'}}
   */
  function preflight(design, product, opts) {
    const d = design && typeof design === 'object' ? design : null;
    if (!d || !d.id) return { ok: false, reason: 'design' };
    if (String(d.status) === 'printed') return { ok: false, reason: 'version' };
    const confirmed = Number(d.confirmed_version);
    const current = Number(d.doc_version);
    if (!Number.isFinite(confirmed) || confirmed !== current) return { ok: false, reason: 'version' };
    if (!opts || !opts.fonts || !opts.fonts.length) return { ok: false, reason: 'file' };
    // a font that did not load is a file in the wrong typeface: the same rule printfiles.js holds
    const missing = opts.fonts.filter((f) => opts.loaded && !opts.loaded(f));
    if (missing.length) return { ok: false, reason: 'file', fonts: missing.map((f) => f.family) };
    return { ok: true, dpi: Number(product && product.dpi) > 0 ? Number(product.dpi) : 300 };
  }

  /** Where the file goes: the design's own folder in the print bucket, named the way the plan names it. */
  function pathOf(design, name) {
    const id = String((design && design.id) || '');
    if (!/^[0-9a-f-]{36}$/.test(id)) return null;
    return id + '/' + dirOf(name);
  }

  /** The server's answer, said in the reviewer's own words — every refusal has its own sentence. */
  function refusal(r) {
    const code = r && (r.error || r.reason);
    if (code === 'file') return 'الملف مش موجود أو مش بتاع التصميم ده';
    // a failed upload is not a missing file: the reviewer has to try again, and saying «الملف مش موجود» would send him looking for
    // something that was never there
    if (code === 'upload' || code === 'storage') return 'الملف ماطلعش للرفع — جرّب تاني';
    if (code === 'version') return 'التصميم اتغيّر بعد ما الملف اترسم — ارسمه تاني';
    if (code === 'size') return 'مقاس الملف بالبكسل مش مقاس المنتج';
    if (code === 'design') return 'التصميم مش موجود';
    if (code === 'orders.edit' || code === 'forbidden') return 'مالكش صلاحية توافق';
    return 'الموافقة ماتمتّش — جرّب تاني';
  }

  /**
   * Draw, upload, approve.
   * @param deps { draw, upload, approve } — the page brings them: draw is printfiles.buildFiles, upload puts bytes in the print bucket
   *             and answers {ok, error}, approve calls the database's design_approve and answers {ok, reason, w, h}
   */
  async function approveDesign(design, product, opts, deps) {
    const ready = preflight(design, product, opts);
    if (!ready.ok) return { ok: false, reason: ready.reason, text: refusal({ error: ready.reason }) };
    const files = await deps.draw({ doc: opts.doc, areas: opts.areas, product, fonts: opts.fonts, order: opts.order, design: design.no, spec: opts.spec, pathData: opts.pathData, art: opts.art, artBox: opts.artBox, photos: opts.photos });
    if (!Array.isArray(files) || !files.length) return { ok: false, reason: 'file', text: refusal({ error: 'file' }) };
    const first = files[0];
    const path = pathOf(design, first.name);
    if (!path) return { ok: false, reason: 'design', text: refusal({ error: 'design' }) };
    const up = await deps.upload(path, first.blob);
    if (!up || up.ok === false) return { ok: false, reason: 'upload', text: refusal({ error: 'upload' }) };
    // the size the server checks against is the picture's own, not the page's word for it
    const said = await deps.approve({ id: design.id, path, version: Number(design.doc_version), w: first.width, h: first.height });
    if (said && said.ok) return { ok: true, path, name: first.name, width: first.width, height: first.height, dpi: first.dpi, kind: first.kind, vector: first.vector === true };
    return { ok: false, reason: (said && said.reason) || 'file', text: refusal(said || {}) };
  }

  window.IBDesignPrintFile = { preflight, pathOf, refusal, approveDesign };
})();
