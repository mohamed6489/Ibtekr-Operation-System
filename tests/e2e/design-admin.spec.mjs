// «اعمل تصميمك» › «تصميمات العملاء» in the real page: the four lists, one design, and every decision to its end — with the print files
// read back from what was uploaded (their pixels, their pages), since a file that is wrong is seen on the mug. Mocked Supabase only.
import { test, expect } from '@playwright/test';
import { inflateSync } from 'node:zlib';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { designSite } from './design-site.mjs';
import { near, pngOf, shown } from './png.mjs';

const id = (n) => 'd0000000-0000-4000-8000-00000000000' + n, A1 = 'a0000000-0000-4000-8000-0000000000a1', A2 = 'a0000000-0000-4000-8000-0000000000a2', TEE = 'b0000000-0000-4000-8000-000000000001', MUG = 'b0000000-0000-4000-8000-000000000002', CUP = 'b0000000-0000-4000-8000-000000000003', A3 = 'a0000000-0000-4000-8000-0000000000a3', A4 = 'a0000000-0000-4000-8000-0000000000a4', PH = 'c0000000-0000-4000-8000-000000000001';
const text = (t, f = 'cairo', c = '#2E2A1B') => ({ id: 'o' + t.length, k: 'text', t, f, c, z: 14, x: 75, y: 90, al: 'center', mw: 120 });
let mock = null, errors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'the mocked Supabase only');
  errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && /design|Content Security/i.test(m.text())) errors.push(m.text()); });
  mock = await installSupabaseMock(page);
  const at = (h) => new Date(Date.now() - h * 3600e3).toISOString(), o = mock.orders[0], S = mock.design;
  S.products = [{ id: TEE, print: 'print', file: 'png', dpi: 300 }, { id: MUG, print: 'print', file: 'pdf', dpi: 300 }, { id: CUP, print: 'engrave', file: 'svg', dpi: 300 }];
  S.areas = [{ id: A1, design_product_id: TEE, side: 'front', name_ar: 'قدام', w_mm: 150, h_mm: 200, clip: 'rect', position: 0 }, { id: A2, design_product_id: TEE, side: 'back', name_ar: 'الضهر', w_mm: 100, h_mm: 100, clip: 'rect', position: 1 }, { id: A3, design_product_id: MUG, side: 'wrap', name_ar: '', w_mm: 205, h_mm: 90, clip: 'rect', position: 0 }, { id: A4, design_product_id: CUP, side: 'front', name_ar: '', w_mm: 60, h_mm: 60, clip: 'rect', position: 0 }];
  S.templates = [{ id: 'mug-party', name_ar: 'حفلة', artwork: '<rect x="0" y="0" width="410" height="20" fill="#C0392B"/>', artwork_over: null, size_w: 410, size_h: 180 }];
  S.fonts = [['cairo', 'Cairo', 700, 'القاهرة'], ['lalezar', 'Lalezar', 400, 'لالزار'], ['marhey', 'Marhey', 600, 'مرهي']].map(([slug, family, weight, name_ar]) => ({ slug, family, weight, name_ar }));
  const base = (n, product, status, h, x) => ({ id: id(n), no: 1050 + n, status, wait: null, version: 4, lang: 'ar', product, status_at: at(h), confirmed_at: at(h + 1), approved_at: null, approved_by: null, got_at: null, printed_at: null, asked: null, sent: [], sent_at: null, opened_at: null, was: false, back: false, till: null, notes: [], preview: id(n) + '/preview.webp', files: [], faces: 1, opts: null, fields: [], name: 'مج سحري', image: null, maker: 'Art Craft', order_id: o.id, order: String(o.number || o.id), state: 'جاري التنفيذ', confirm: 'مؤكد بعربون', who: 'سلوى زيتوني', closed: false, paid: true, ...x });
  S.rows = [
    base(1, TEE, 'pending_review', 30, { name: 'تيشيرت', faces: 2, opts: { size: 'L' }, fields: [{ key: 'size', choices: [{ value: 'L', ar: 'مقاس L' }] }], notes: [{ k: 'weak', id: 'p1', level: 'warning', area: A2 }] }),
    base(2, MUG, 'pending_review', 2, { who: 'عمر', paid: false, confirm: 'مؤكد بدون عربون' }), base(3, CUP, 'pending_review', 1, { name: 'كوباية محفورة', who: 'نادر' }),
    base(4, MUG, 'needs_changes', 3, { wait: 'edit', asked: 'كبّر الكلام شوية', sent: ['wa'], who: 'ياسمين' }),
    base(5, MUG, 'approved', 5, { files: [{ area: A3, path: id(5) + '/IB-1_D-1055_20.5x9cm.pdf', w: 2421, h: 1063, kind: 'pdf' }], approved_by: 'صفوت', approved_at: at(5), who: 'هاني' }),
    base(6, MUG, 'printed', 9, { printed_at: at(9), who: 'منى' }),
  ];
  const mug = { v: 1, w: 205, h: 90, bg: '#FFF7EF', objs: [{ id: 'a', k: 'art', tpl: 'mug-party', x: 102.5, y: 45, w: 205, h: 90 }, { ...text('كل سنة وإنت طيب', 'lalezar'), x: 102, y: 55 }] };
  S.docs = Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [id(n), { doc_version: 4, area_id: n === 1 ? A1 : n === 3 ? A4 : A3, prev_doc: null, doc: n === 1
    ? { v: 3, active: 'v1', variants: [{ id: 'v1', opts: { size: 'L' }, order: [A1, A2], areas: [{ id: A1, bg: '#FFFFFF', objs: [text('كركديه ساقع')] }, { id: A2, bg: null, objs: [{ id: 'p1', k: 'photo', p: PH, x: 50, y: 50, w: 60, h: 60, zm: 1, px: 0.5, py: 0.5 }] }] }] }
    : n === 3 ? { v: 1, w: 60, h: 60, bg: '#FFFFFF', objs: [{ ...text('نادر', 'cairo'), x: 30, y: 35, mw: 50 }] } : JSON.parse(JSON.stringify(mug)) }]));
  S.photos = { [id(1)]: [{ id: PH, path: id(1) + '/p.png', w: 1, h: 1 }] }; S.events = { [id(1)]: [{ at: at(30), what: 'ordered' }], [id(5)]: [{ at: at(5), what: 'approved' }] };
});
test.afterEach(() => { expect(errors).toEqual([]); });

async function open(page, who = 'admin') {
  await page.goto('/'); await page.fill('#lg-id', who + '.dev@ibtekr.local'); await page.fill('#lg-pw', DEV_PW); await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
}
const P = (page) => page.locator('#pg-design'), card = (page, n) => P(page).locator(`.da-d[data-no="${1050 + n}"]`), review = (page) => page.locator('.modal.da-review');
async function page1(page) { await open(page); await page.evaluate(() => { location.hash = 'design-designs'; }); await expect(card(page, 1)).toBeVisible(); }
const calls = (fn) => mock.design.calls.filter((c) => c.fn === fn), row = (n) => mock.design.rows.find((r) => r.id === id(n)), files = () => Object.keys(mock.design.uploads);
const pngSize = (b) => [b.readUInt32BE(16), b.readUInt32BE(20)];

test('the page is in the menu after «المنتجات», with the lists as cards — the oldest first, «متأخر», the search', async ({ page }) => {
  await open(page); await page.locator('.sidebar .nav-item[data-page="design"]').click(); await P(page).getByRole('tab', { name: /^تصميمات العملاء/ }).click();
  await expect(P(page).locator('.da-seg .chip')).toHaveText(['مستني المراجعة3', 'مستني العميل1', 'جاهز للطباعة1', 'اتطبع1']);
  expect(await P(page).locator('.da-d').evaluateAll((l) => l.map((x) => x.dataset.no))).toEqual(['1051', '1052', '1053']);
  await expect(card(page, 1)).toContainText('متأخر · من 30 ساعة'); await expect(card(page, 1)).toContainText('الصورة هتطلع مش واضحة'); await expect(card(page, 1)).toContainText('مقاس L'); await expect(card(page, 1)).toContainText('وشّين');
  await P(page).locator('#da-rq').fill('هاني'); await expect(P(page).locator('.da-d')).toHaveCount(1); await expect(card(page, 5)).toContainText('جاهز للطباعة'); await P(page).locator('#da-rq').fill('');
  await P(page).locator('[data-seg="fix"]').click(); await expect(card(page, 4)).toContainText('طلبنا تعديل من 3 ساعات. اللينك لسه ماتفتحش.');
  await P(page).locator('[data-seg="printed"]').click(); await expect(card(page, 6)).toContainText('حالة الأوردر: جاري التنفيذ');
});

test('«وافق عليه»: a file for every face at its own pixels, then the next design; and «ارجع فيه» takes it back', async ({ page }) => {
  await page1(page); await P(page).getByRole('button', { name: 'ابدأ المراجعة' }).click(); const m = review(page);
  await expect(m.locator('.da-face')).toHaveCount(2); await expect(m).toContainText('1 من 3'); await expect(m).toContainText('كركديه ساقع'); await expect(m).toContainText('Art Craft'); await expect(m).toContainText('مش واضحة');
  await expect.poll(() => m.locator('.da-face img').evaluateAll((l) => l.every((i) => i.naturalWidth > 100))).toBe(true);
  await m.getByRole('button', { name: 'وافق عليه' }).click(); await page.getByRole('button', { name: 'أيوه، اطبعه' }).click(); // a note is on it: it asks first
  await expect(m.locator('.da-banner')).toContainText('اتوافق على تصميم سلوى زيتوني، والملف وصل لـArt Craft.'); await expect(m).toContainText('1 من 2'); await expect(m).toContainText('D-1052');
  const up = files(); expect(up).toHaveLength(2); expect(up[0]).toMatch(/\/IB-\d+_D-1051_15x20cm_1\.png$/); expect(up.map((p) => pngSize(mock.design.uploads[p]))).toEqual([[1772, 2362], [1181, 1181]]);
  expect(calls('design_approve')[0].p_files.map((f) => f.area)).toEqual([A1, A2]);
  await m.getByRole('button', { name: 'ارجع فيه' }).click(); await expect(m).toContainText('D-1051'); expect(row(1).status).toBe('pending_review');
  // a second approval keeps the first file and takes the next name
  await m.getByRole('button', { name: 'وافق عليه' }).click(); await page.getByRole('button', { name: 'أيوه، اطبعه' }).click(); await expect(m.locator('.da-banner')).toBeVisible(); expect(files()).toHaveLength(4); expect(files()[2]).toMatch(/_1-2\.png$/);
});

test('a PDF has a page the size of the face, with the template and the words on it; an engraving is outlines', async ({ page }) => {
  await page1(page); await card(page, 2).getByRole('button', { name: 'راجعه' }).click(); const m = review(page); await expect(m).toContainText('حفلة'); await m.getByRole('button', { name: 'وافق عليه' }).click();
  await expect(m.locator('.da-banner')).toContainText('هيوصل للمبتكر أول ما العربون يتسجّل'); // no deposit yet
  const pdf = mock.design.uploads[files()[0]], head = pdf.toString('latin1'); expect(head.startsWith('%PDF-')).toBe(true); expect(head.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  const box = /\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/.exec(head); expect(Number(box[1])).toBeCloseTo(205 / 25.4 * 72, 1); expect(Number(box[2])).toBeCloseTo(90 / 25.4 * 72, 1);
  const w = Number(/\/Width (\d+)/.exec(head)[1]), hh = Number(/\/Height (\d+)/.exec(head)[1]); expect([w, hh]).toEqual([2421, 1063]);
  const i = pdf.indexOf('stream', pdf.indexOf('/Width')), from = pdf[i + 6] === 13 ? i + 8 : i + 7, px = inflateSync(pdf.subarray(from), { finishFlush: 2 }), stride = px.length === (w * 3 + 1) * hh ? w * 3 + 1 : w * 3, at = (x, y) => [...px.subarray(y * stride + (stride - w * 3) + x * 3, y * stride + (stride - w * 3) + x * 3 + 3)];
  expect(at(1200, 40)).toEqual([192, 57, 43]); expect(at(20, 1000)).toEqual([255, 247, 239]); // the template's red band and the design's own ground
  let ink = 0; for (let y = 400; y < 750; y += 3) for (let x = 600; x < 1800; x += 3) if (at(x, y)[0] < 100) ink += 1; expect(ink).toBeGreaterThan(300);
  await expect(m).toContainText('D-1053'); // the one that took its place in the queue
  await m.getByRole('button', { name: 'وافق عليه' }).click(); await expect(m.locator('.da-banner')).toContainText('نادر');
  const svg = mock.design.uploads[files()[1]].toString('utf8'); expect(files()[1]).toMatch(/_6x6cm\.svg$/); expect(svg).toContain('width="60mm" height="60mm"'); expect(svg).toContain('<path'); expect(svg).not.toContain('<text');
});

test('«اطلب تعديل»: the words, the ways, and the design waits for the customer; a message that did not go says so', async ({ page }) => {
  await page1(page); await P(page).getByRole('button', { name: 'ابدأ المراجعة' }).click(); const m = review(page); await m.getByRole('button', { name: 'اطلب تعديل' }).click();
  const f = page.locator('.modal').last(); await expect(f).toContainText('اطلب تعديل من سلوى زيتوني'); await expect(f.locator('textarea')).toHaveValue(/جودة أعلى/); await expect(f.getByRole('radio', { name: 'الاتنين' })).toHaveAttribute('aria-checked', 'true');
  await f.getByRole('button', { name: 'ابعت اللينك' }).click(); await expect(m.locator('.da-banner')).toContainText('لينك التعديل اتبعت لـسلوى زيتوني على واتساب وإيميل.');
  expect(row(1)).toMatchObject({ status: 'needs_changes', wait: 'edit' }); expect(calls('team_send')[0].via).toEqual(['wa', 'mail']);
  mock.design.reach = []; await m.getByRole('button', { name: 'اطلب تعديل' }).click(); await page.locator('.modal').last().getByRole('button', { name: 'ابعت اللينك' }).click(); await expect(m.locator('.da-banner')).toContainText('بس اللينك ماوصلش لـعمر');
});

test('«عدّله إنت»: the customer’s page opens on his design, and what was changed goes to him to agree; closing without it gives his design back', async ({ page }) => {
  const page0 = `<!doctype html><button>save</button><script>addEventListener('message',(e)=>{if(e.data.type==='ibtekr-design-open'){window.o=e.origin;parent.postMessage({type:'ibtekr-design-ready'},e.origin)}});document.querySelector('button').onclick=()=>parent.postMessage({type:'ibtekr-design-saved'},window.o)</script>`;
  await page.context().route('https://design.ibtekr.club/**', (r) => r.fulfill({ contentType: 'text/html', body: page0 }));
  await page1(page); await P(page).locator('[data-seg="fix"]').click(); await card(page, 4).getByRole('button', { name: 'إجراءات D-1054' }).click(); await page.getByRole('menuitem', { name: 'عدّله إنت' }).click();
  const m = page.locator('.modal.da-te'); await m.getByRole('button', { name: 'ابعته للموافقة' }).click(); await expect(m).toContainText('عدّل التصميم الأول'); await expect(m).toContainText('اكتب غيّرت إيه');
  await m.getByRole('button', { name: 'افتح تصميم ياسمين' }).click(); const w = page.locator('.modal.da-work'); await expect(w.locator('.da-if-w')).toBeHidden(); expect(row(4).wait).toBe('team');
  const d = mock.design.docs[id(4)]; d.prev_doc = d.doc; d.doc = JSON.parse(JSON.stringify(d.doc).replace('كل سنة وإنت طيب', 'كل سنة وإنتي طيبة')); d.doc_version = row(4).version = 5;
  await w.frameLocator('iframe').getByRole('button').click(); await expect(w).toHaveCount(0); await expect(m.locator('.da-ba img')).toHaveCount(2);
  await m.locator('textarea').fill('كتبنا الاسم بالمؤنث'); await m.getByRole('button', { name: 'ابعته للموافقة' }).click(); await expect(m).toHaveCount(0);
  expect(row(4)).toMatchObject({ status: 'needs_changes', wait: 'agree', asked: 'كتبنا الاسم بالمؤنث' }); expect(calls('design_approve')[0]).toMatchObject({ p_agree: true, p_version: 5 }); await expect(card(page, 4)).toContainText('عدّلناه وبعتناه يتوافق عليه على واتساب وإيميل');
  // opened again and closed: nothing was sent, so his own design is back in the review
  await card(page, 4).locator('.da-d-pic').click(); await expect(review(page)).toContainText('التعديل اللي عملناه'); await review(page).getByRole('button', { name: 'عدّله إنت' }).click(); await m.getByRole('button', { name: 'افتح تصميم ياسمين' }).click(); await expect(w.locator('.da-if-w')).toBeHidden();
  await w.locator('.modal-h button').last().click(); await page.getByRole('button', { name: 'اقفل من غير حفظ' }).click(); await m.getByRole('button', { name: 'إلغاء' }).click(); await expect.poll(() => row(4).status).toBe('pending_review');
});

test('«اطبعه زي ما هو», «رجّعه للمراجعة», and the file comes down', async ({ page }) => {
  await page1(page); await P(page).locator('[data-seg="fix"]').click(); await card(page, 4).getByRole('button', { name: 'إجراءات D-1054' }).click(); await page.getByRole('menuitem', { name: 'اطبعه زي ما هو' }).click(); await page.getByRole('button', { name: 'اطبعه', exact: true }).click();
  await expect.poll(() => row(4).status).toBe('approved'); await P(page).locator('[data-seg="ok"]').click(); await expect(card(page, 4)).toBeVisible();
  const down = page.waitForEvent('download'); await card(page, 5).getByRole('button', { name: 'ملف الطباعة' }).click(); expect((await down).suggestedFilename()).toBe('IB-1_D-1055_20.5x9cm.pdf');
  await card(page, 5).locator('.da-d-pic').click(); await expect(review(page)).toContainText('وافق عليه صفوت'); await review(page).getByRole('button', { name: 'رجّعه للمراجعة' }).click(); await page.getByRole('button', { name: 'رجّعه', exact: true }).click(); await expect.poll(() => row(5).status).toBe('pending_review'); await expect(review(page)).toHaveCount(0);
});

test('the order’s popup has the design’s row, and «افتح التصميم» opens it over the order', async ({ page }) => {
  mock.design.rows = mock.design.rows.filter((r) => r.id === id(5)); await open(page); await page.evaluate(() => { location.hash = 'orders'; }); await page.waitForFunction(() => window.OrdersApp && window.OrdersApp.peek);
  const o = String(mock.orders[0].id); await expect.poll(() => page.evaluate((x) => !!window.OrdersApp.get(x), o)).toBe(true); await page.evaluate((x) => { window.OrdersApp.peek(x); }, o);
  const r = page.locator('[data-ddes-row="1055"]'); await expect(r).toContainText('D-1055'); await expect(r).toContainText('جاهز للطباعة'); await expect(r.getByRole('button', { name: 'نزّل ملف الطباعة' })).toBeVisible();
  await r.getByRole('button', { name: 'افتح التصميم' }).click(); await expect(review(page)).toContainText('هاني'); const b = await review(page).getByRole('button', { name: 'نزّل ملف الطباعة' }).last().boundingBox(); expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y).closest('.da-review'), [b.x + 5, b.y + 5])).toBe(true);
});

test('«على المنتج»: on its own picture in the colour he chose, a product that turns from three sides, and a mug in its photographs', async ({ page }) => {
  const S = mock.design, body = (c, x0, x1) => pngOf(300, 400, (x, y) => (x > x0 && x < x1 && y > 40 && y < 370 ? c : [255, 255, 255])), RED = [170, 30, 40]; await designSite(page);
  S.lib = { 'products/grey.png': body([150, 150, 150], 50, 250), 'products/red.png': body(RED, 50, 250), 'products/jar.png': body([222, 214, 200], 75, 225) };
  Object.assign(S.products[0], { fields: [{ key: 'color', ar: 'اللون', choices: [{ value: '#969696', ar: 'رمادي' }, { value: '#AA1E28', ar: 'أحمر', pic: 'design-lib:products/red.png' }] }] }); Object.assign(S.products[1], { mug: true, draw: 'magic' }); Object.assign(S.products[2], { print: 'print', file: 'png', mug: true, turn: { around: 300, box: [25, 10, 50, 82], face: [27, 30, 46, 40] } });
  S.areas.slice(0, 2).forEach((a, i) => Object.assign(a, { pic: 'design-lib:products/grey.png', pic_w: 300, pic_h: 400, img_x: .3, img_y: i ? .3 : .25, img_w: .4, img_h: i ? .3 : .4 })); Object.assign(S.areas[3], { pic: 'design-lib:products/jar.png', pic_w: 300, pic_h: 400, img_x: .25, img_y: .3, img_w: .5, img_h: .2 }); row(1).opts = { color: '#AA1E28' };
  await page1(page); await card(page, 1).locator('.da-d-pic').click(); const m = review(page), tab = (t) => m.getByRole('tab', { name: t, exact: true }), names = () => m.locator('.da-face > b');
  await expect(tab('على المنتج')).toHaveAttribute('aria-selected', 'true'); await expect(names()).toHaveText(['قدام', 'الضهر']); const on = m.locator('.da-onp').first(); await expect(on.locator('> img').first()).toHaveAttribute('src', /design-lib\/products\/red\.png$/);
  await expect.poll(() => m.locator('.da-onp img').evaluateAll((l) => l.every((i) => i.complete && i.naturalWidth > 90))).toBe(true); const [shirt, print, wall] = await shown(on, [.22, .5], [.34, .28], [.04, .5]); expect([near(shirt, RED), near(print, [255, 255, 255]), near(wall, [255, 255, 255])]).toEqual([true, true, true]); // his own ground is white, and only where it is printed
  const b = await on.boundingBox(); expect(b.width / b.height).toBeCloseTo(.75, 1); if (process.env.SHOTS_DIR) await page.screenshot({ path: process.env.SHOTS_DIR + '/review-on.png' });
  await tab('اللي هيتطبع').click(); await expect(m.locator('.da-onp')).toHaveCount(0); await expect(m.locator('.da-face img')).toHaveCount(2);
  await m.getByRole('button', { name: 'اللي بعده' }).click(); await expect(m).toContainText('D-1052'); await expect(names()).toHaveText(['من قدّام', 'الإيد يمين', 'الإيد شمال']); const cup = m.locator('.da-face canvas'); await expect(cup).toHaveCount(3); await expect.poll(async () => near((await shown(cup.first(), [.5, .55]))[0], [250, 240, 230], 40)).toBe(true); if (process.env.SHOTS_DIR) { await page.waitForTimeout(1500); await page.screenshot({ path: process.env.SHOTS_DIR + '/review-mug.png' }); }
  await m.locator('.da-face').nth(1).click(); const z = page.locator('.modal.da-zoom'); await expect(z).toContainText('الإيد يمين'); await expect(z.locator('canvas')).toBeVisible(); await z.getByRole('button', { name: 'إغلاق' }).last().click();
  await m.getByRole('button', { name: 'اللي بعده' }).click(); await expect(m).toContainText('D-1053'); await expect(names()).toHaveText(['من قدّام', 'من اليمين', 'من الشمال']); if (process.env.SHOTS_DIR) { await page.waitForTimeout(1500); await page.screenshot({ path: process.env.SHOTS_DIR + '/review-jar.png' }); }
});

test('a team that does not review has no page; and the page holds on the three sizes', async ({ page }) => {
  await open(page, 'accounts'); await expect(page.locator('.sidebar .nav-item[data-page="orders"]')).toBeVisible(); await expect(page.locator('.sidebar .nav-item[data-page="design"]')).toBeHidden();
});
for (const [w, hh] of [[1440, 900], [820, 1180], [390, 844]]) test(`the shape at ${w}`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: hh }); await page1(page); await expect.poll(() => P(page).locator('.da-d-pic img').evaluateAll((l) => l.every((i) => i.complete && i.naturalWidth > 0))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0); await page.screenshot({ path: `test-results/shots/design-${w}.png` });
  await card(page, 1).locator('.da-d-pic').click(); await expect(review(page).locator('.da-face')).toHaveCount(2); await expect.poll(() => review(page).locator('.da-face img').evaluateAll((l) => l.every((i) => i.naturalWidth > 100))).toBe(true);
  const b = await review(page).boundingBox(); expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(w + 1); await page.screenshot({ path: `test-results/shots/design-review-${w}.png` });
  await review(page).getByRole('button', { name: 'اطلب تعديل' }).click(); await expect(page.locator('.modal').last().locator('textarea')).toBeVisible(); await page.screenshot({ path: `test-results/shots/design-ask-${w}.png` });
});
