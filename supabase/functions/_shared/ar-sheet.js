/* Ibtekr — «الرد الآلي»'s sheets (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4c2 — decision 29): «محتاج المعلومات دي في
   شيت؟» — «أيوه» = the answer's rows as an Excel file. Pure: the file's bytes (a store-only ZIP of a minimal XLSX, right-to-left, the
   products page's own writer — app/js/pages/products-domain.js zip / xlsxFiles — without formulas: every cell is a number or an inline
   string, so a value that starts with «=» is never a formula), and the rows of an answer that has no list of its own (its variables).

     xlsxBytes(rows, sheetName) → Uint8Array (.xlsx)
     varsRows(vars, en)         → [[البند, القيمة], …] — the answer's own variables, the person's names out
     sheetName(title)           → a sheet's / a file's name: letters, digits, spaces and «-» only, 31 at most
     SHEET_ASK / SHEET_SENT / SHEET_FAIL / SHEET_CHOICES — the lines, both languages
   Nothing here reads the database or keeps a file: the runner (_shared/ar-run.ts) writes it to the private bucket «ar-sheets» (0232) and
   sends a link signed for an hour. No phone, no address: the rows are the answer's, read by the member's own permissions. */

const str = (v) => String(v == null ? '' : v);
const enc = (x) => (typeof x === 'string' ? new TextEncoder().encode(x) : x);
let CRC = null;
function crc32(b) {
  if (!CRC) { CRC = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
  let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0;
}
// files: [{ name, data }] → a stored ZIP (UTF-8 names)
function zip(files, when) {
  const d = when || new Date(); const time = ((d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1)) & 0xffff; const date = (((d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate()) & 0xffff;
  const parts = []; const central = []; let off = 0;
  const u16 = (v) => [v & 255, (v >>> 8) & 255]; const u32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  for (const f of files) {
    const name = enc(f.name); const data = enc(f.data); const crc = crc32(data);
    const head = [0x50, 0x4b, 3, 4, ...u16(20), ...u16(0x0800), ...u16(0), ...u16(time), ...u16(date), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0)];
    parts.push(Uint8Array.from(head), name, data);
    central.push(Uint8Array.from([0x50, 0x4b, 1, 2, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(time), ...u16(date), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), name);
    off += head.length + name.length + data.length;
  }
  const cdSize = central.reduce((a, b) => a + b.length, 0);
  const end = Uint8Array.from([0x50, 0x4b, 5, 6, ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cdSize), ...u32(off), ...u16(0)]);
  const all = parts.concat(central, [end]); const out = new Uint8Array(all.reduce((a, b) => a + b.length, 0)); let p = 0; for (const b of all) { out.set(b, p); p += b.length; } return out;
}
// the XML's own characters out, and the ones XML 1.0 can't hold
const xesc = (v) => str(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colName = (i) => { let s = ''; i += 1; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
export function sheetName(title) { return str(title).replace(/[^\p{L}\p{N} \-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 31) || 'Sheet1'; }
/** rows: arrays of cells (a finite number = a number cell, anything else = its text) → the .xlsx bytes, the sheet right-to-left */
export function xlsxBytes(rows, title, when) {
  const NS = 'http://schemas.openxmlformats.org/';
  const sd = (Array.isArray(rows) ? rows : []).slice(0, 5000).map((row, ri) => '<row r="' + (ri + 1) + '">' + (Array.isArray(row) ? row : []).slice(0, 40).map((c, ci) => {
    const ref = colName(ci) + (ri + 1); if (c == null || c === '') return '';
    if (typeof c === 'number' && Number.isFinite(c)) return '<c r="' + ref + '"><v>' + c + '</v></c>';
    return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + xesc(str(c).slice(0, 2000)) + '</t></is></c>';
  }).join('') + '</row>').join('');
  return zip([
    { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="' + NS + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>' },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="' + NS + 'package/2006/relationships"><Relationship Id="rId1" Type="' + NS + 'officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="' + NS + 'spreadsheetml/2006/main" xmlns:r="' + NS + 'officeDocument/2006/relationships"><sheets><sheet name="' + xesc(sheetName(title)) + '" sheetId="1" r:id="rId1"/></sheets></workbook>' },
    { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="' + NS + 'package/2006/relationships"><Relationship Id="rId1" Type="' + NS + 'officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>' },
    { name: 'xl/worksheets/sheet1.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="' + NS + 'spreadsheetml/2006/main"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"/></sheetViews><sheetData>' + sd + '</sheetData></worksheet>' }], when);
}

// the person's names are never a row (the runner fills them itself)
const NAMES = ['الاسم', 'العميل', 'العضو', 'المدير'];
/** an answer without a list of its own: its variables as rows — [البند, القيمة] */
export function varsRows(vars, en) {
  const out = [[en ? 'Item' : 'البند', en ? 'Value' : 'القيمة']];
  for (const [k, v] of Object.entries(vars && typeof vars === 'object' ? vars : {})) if (!NAMES.includes(k) && typeof v === 'string' && v.trim()) out.push([k.replace(/_/g, ' '), v]);
  return out;
}
export const SHEET_ASK = ['محتاج المعلومات دي في شيت؟', 'Need this in a sheet?'];
export const SHEET_CHOICES = [{ label: 'أيوه', labelEn: 'Yes', to: 'sheet:yes' }, { label: 'لأ', labelEn: 'No', to: 'sheet:no' }];
export const SHEET_SENT = ['اتفضل — المعلومات في الشيت ده 👇 (اللينك شغّال ساعة)\n{الملف}', 'Here it is 👇 (the link works for an hour)\n{الملف}'];
export const SHEET_FAIL = ['معلش ماقدرتش أعمل الشيت دلوقتي 🙏 جرّب تاني كمان شوية.', "Sorry, I couldn't make the sheet right now 🙏 try again in a bit."];
