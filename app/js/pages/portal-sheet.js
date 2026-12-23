// IBPortalSheet — «نزّل الشيت» on a maker's «إضافة منتجات جديدة» portal request (Safwat 23 Dec): the maker's copy of the studio sheet
// (FD.makerSheetOf — the same columns the team gets from a maker) with each variant's picture in its cell, so the file starts a «شيت جاهز»
// batch in the studio as it is. Built in the browser (no server call beyond reading the pictures). The sheet stays exactly the maker's
// copy — the categories the maker chose are shown on the request itself, not in the file.
(function () {
  async function thumb(bytes) { // the reference cell: a 210×240 JPEG on white (the studio's own size)
    if (!bytes) return null;
    try {
      const bmp = await createImageBitmap(new Blob([bytes])); const cv = document.createElement('canvas'); cv.width = 210; cv.height = 240;
      const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 210, 240);
      const k = Math.min(210 / bmp.width, 240 / bmp.height); const w = bmp.width * k; const hh = bmp.height * k; ctx.drawImage(bmp, (210 - w) / 2, (240 - hh) / 2, w, hh);
      const blob = await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.8)); return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
    } catch (e) { return null; }
  }
  /** request (a portal_requests row of kind newprod) → { ok, blob, name } */
  async function file(req) {
    const FD = window.IbtekrFlow; if (!FD || !req || req.kind !== 'newprod') return { ok: false, reason: 'invalid' };
    const rows = FD.portalRows(req.details);
    if (!rows.length) return { ok: false, reason: 'empty' };
    const bytes = await window.IBPortalRequests.pictures((req.details && req.details.pics) || []);
    const sh = FD.makerSheetOf({ rows }); const images = [];
    for (let i = 0; i < rows.length; i++) {
      const b = rows[i].pic != null ? await thumb(bytes[rows[i].pic]) : null;
      if (b) images.push({ row: i, col: sh.refCol, bytes: b, ext: 'jpeg', w: 105, h: 120 });
    }
    const blob = new Blob([FD.xlsx(Object.assign(sh, { images, freeze: 'C2' }))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    return { ok: true, blob, name: 'طلب منتجات جديدة ' + req.id + '.xlsx', missing: rows.filter((r, i) => r.pic != null && !images.some((im) => im.row === i)).length };
  }
  async function download(req) {
    const r = await file(req); if (!r.ok) return r;
    window.IBKit.saveFile(r.name, r.blob); return r;
  }
  window.IBPortalSheet = { file, download };
})();
