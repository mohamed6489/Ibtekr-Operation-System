// IBPortalSheet — «نزّل الشيت» on a maker's «إضافة منتجات جديدة» portal request (Safwat 23 Dec): the maker's copy of the studio sheet
// (FD.makerSheetOf — the same columns the team gets from a maker) with each variant's picture in its cell, so the file starts a «شيت جاهز»
// batch in the studio as it is. Built in the browser (no server call beyond reading the pictures). The sheet stays exactly the maker's
// copy — the categories the maker chose are shown on the request itself, not in the file.
(function () {
  // the same header check the server makes (portal.js picSize): a huge canvas in a small file is never decoded here (security review)
  const MAX_PIXELS = 25000000;
  function sizeOf(b) {
    if (!(b instanceof Uint8Array) || b.length < 30) return null;
    const u16 = (i) => (b[i] << 8) | b[i + 1]; const u32 = (i) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
    const le16 = (i) => b[i] | (b[i + 1] << 8); const le24 = (i) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
    if (b[0] === 0x89 && b[1] === 0x50) return { w: u32(16), h: u32(20) };
    if (b[0] === 0xff && b[1] === 0xd8) {
      for (let i = 2; i + 9 < b.length;) {
        if (b[i] !== 0xff) return null; const m = b[i + 1]; if (m === 0xff) { i++; continue; }
        if (m === 0x00 || m === 0x01 || (m >= 0xd0 && m <= 0xda)) return null; // the server's rule (portal.js picSize): fail closed
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: u16(i + 7), h: u16(i + 5) };
        const len = u16(i + 2); if (len < 2) return null;
        i += 2 + len;
      }
      return null;
    }
    const tag = String.fromCharCode(b[12], b[13], b[14], b[15]);
    if (tag === 'VP8X') return { w: le24(24) + 1, h: le24(27) + 1 };
    if (tag === 'VP8L') { const x = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24); return { w: (x & 0x3fff) + 1, h: ((x >> 14) & 0x3fff) + 1 }; }
    if (tag === 'VP8 ') return { w: le16(26) & 0x3fff, h: le16(28) & 0x3fff };
    return null;
  }
  async function thumb(bytes) { // the reference cell: a 210×240 JPEG on white (the studio's own size)
    const sz = sizeOf(bytes); if (!sz || !(sz.w > 0 && sz.h > 0) || sz.w * sz.h > MAX_PIXELS) return null;
    try {
      const bmp = await createImageBitmap(new Blob([bytes])); const cv = document.createElement('canvas'); cv.width = 210; cv.height = 240;
      const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 210, 240);
      const k = Math.min(210 / bmp.width, 240 / bmp.height); const w = bmp.width * k; const hh = bmp.height * k; ctx.drawImage(bmp, (210 - w) / 2, (240 - hh) / 2, w, hh); if (bmp.close) bmp.close();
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
