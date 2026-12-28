// P7: the print file from the reviewer's browser — the trip from «draw» to «approved», and every way it can stop on the way.
//
// The drawing itself is printfiles.js (tested with real bytes: a 205 × 90 mm PDF whose page pdfinfo reads as 581.102 × 255.118 pts, a
// 600-pixel preview, a PNG with real transparency). What is checked here is the order of the trip and the refusals, with the three
// collaborators handed in — no browser and no database needed, and the report says the trip was not run against either.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const win = {};
vm.runInNewContext(readFileSync(new URL('../../app/js/pages/design-print-file.js', import.meta.url), 'utf8'), { window: win });
const F = win.IBDesignPrintFile;
const j = (v) => JSON.parse(JSON.stringify(v));

const design = (o = {}) => ({ id: '00000000-0000-4000-8000-00000000d001', no: 1052, status: 'pending_review', doc_version: 4, confirmed_version: 4, ...o });
const product = { print: 'print', file: 'PDF', dpi: 300 };
const fonts = [{ id: 'cairo', family: 'Cairo', weight: 700 }];
const opts = (o = {}) => ({ doc: { v: 1, w: 205, h: 90, objs: [] }, areas: [{ w: 205, h: 90 }], fonts, order: 185231, loaded: () => true, ...o });
const file = { name: 'IB-185231_D-1052_20.5x9cm.pdf', blob: {}, width: 2421, height: 1063, dpi: 300, kind: 'pdf' };

test('nothing is drawn when the server would refuse it anyway', () => {
  assert.deepEqual(j(F.preflight(null, product, opts())), { ok: false, reason: 'design' });
  // the customer's version is not the one the file would be drawn from
  assert.deepEqual(j(F.preflight(design({ confirmed_version: 3 }), product, opts())), { ok: false, reason: 'version' });
  assert.deepEqual(j(F.preflight(design({ status: 'printed' }), product, opts())), { ok: false, reason: 'version' });
  // a font that did not load is a file in the wrong typeface, not a file
  const r = F.preflight(design(), product, opts({ loaded: (f) => f.family !== 'Cairo' }));
  assert.equal(r.ok, false);
  assert.deepEqual(j(r.fonts), ['Cairo']);
  // and the dpi is the product row's own
  assert.equal(F.preflight(design(), product, opts()).dpi, 300);
  assert.equal(F.preflight(design(), { ...product, dpi: 600 }, opts()).dpi, 600);
});

test('the file goes in the design’s own folder, named the way the plan names it', () => {
  assert.equal(F.pathOf(design(), 'IB-185231_D-1052_20.5x9cm.pdf'), '00000000-0000-4000-8000-00000000d001/IB-185231_D-1052_20.5x9cm.pdf');
  assert.equal(F.pathOf({ id: 'not-a-uuid' }, 'x.pdf'), null, 'and a design that is not one has no path');
  // nothing that could climb out of the folder gets through
  assert.equal(F.pathOf(design(), '../x.pdf'), '00000000-0000-4000-8000-00000000d001/..x.pdf');
});

test('the trip is draw, then upload, then approve — in that order, with the picture’s own size', async () => {
  const seen = [];
  const deps = {
    draw: async (a) => { seen.push(['draw', a.product.dpi]); return [file]; },
    upload: async (path, blob) => { seen.push(['upload', path, blob === file.blob]); return { ok: true }; },
    approve: async (a) => { seen.push(['approve', a.path, a.version, a.w, a.h]); return { ok: true, w: a.w, h: a.h }; },
  };
  const r = await F.approveDesign(design(), product, opts(), deps);
  assert.equal(r.ok, true);
  assert.deepEqual(j(seen), [
    ['draw', 300],
    ['upload', '00000000-0000-4000-8000-00000000d001/IB-185231_D-1052_20.5x9cm.pdf', true],
    // the size the server checks is the picture's own, not something the page decided
    ['approve', '00000000-0000-4000-8000-00000000d001/IB-185231_D-1052_20.5x9cm.pdf', 4, 2421, 1063],
  ]);
  assert.equal(r.name, file.name);
});

test('a refusal stops the trip where it happened, and says which one it was', async () => {
  const noUpload = { draw: async () => [file], upload: async () => ({ ok: false, error: 'storage' }), approve: async () => { throw new Error('approved after a failed upload'); } };
  const a = await F.approveDesign(design(), product, opts(), noUpload);
  assert.equal(a.ok, false);
  assert.equal(a.reason, 'upload');
  assert.match(a.text, /ماطلعش للرفع/, 'a failed upload is not «the file is missing»: it has to be tried again');

  const refused = { draw: async () => [file], upload: async () => ({ ok: true }), approve: async () => ({ ok: false, reason: 'size', w: 2421, h: 1063 }) };
  const b = await F.approveDesign(design(), product, opts(), refused);
  assert.equal(b.ok, false);
  assert.match(b.text, /مقاس الملف بالبكسل مش مقاس المنتج/);

  const stale = { draw: async () => [file], upload: async () => ({ ok: true }), approve: async () => ({ ok: false, reason: 'version' }) };
  assert.match((await F.approveDesign(design(), product, opts(), stale)).text, /اتغيّر بعد ما الملف اترسم/);

  // and a pre-flight refusal never reaches the drawing at all
  let drew = false;
  const none = { draw: async () => { drew = true; return [file]; }, upload: async () => ({ ok: true }), approve: async () => ({ ok: true }) };
  const c = await F.approveDesign(design({ confirmed_version: 2 }), product, opts(), none);
  assert.equal(c.ok, false);
  assert.equal(drew, false);
});
