// 28.3ز — الحارس اللي بيشوف الطلب، مش اللي بيرجّع قيمة: صفحة حقيقية في متصفح، وسم `data-track`، وشبكة بتتسمع.
// العيب اللي الحارس ده اتولد منه: `pixels.js` كان مساعدين وبس — مفيش init، مفيش سكريبت بيتحمّل، مفيش طلب بيروح لأي منصة،
// وكل الاختبارات اللي كانت مع الباكدج خضراء. الاختبار القديم (`pixels-shell`) بيتأكد إن الوسم مكتوب في الـHTML — ده مش طلب.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import manifest from '../../storefront/public/_sf/manifest.json' with { type: 'json' };

const ROOT = path.resolve('storefront/public/_sf');
const PIXELS = '/_sf/' + manifest['pixels.js'];
const IDS = { meta: '1234567890123456', ga4: 'G-TEST123' };

/** سيرفر صغير بيقدّم `_sf` والصفحة اللي عليها الوسم — مفيش سيرفر المنتج، وده مش محتاج. */
async function serve(tag) {
  const server = http.createServer(async (req, res) => {
    if (req.url === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><html><head>${tag}</head><body><p>page</p></body></html>`);
      return;
    }
    const file = path.join(ROOT, req.url.replace('/_sf/', ''));
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('');
    }
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return { server, url: `http://127.0.0.1:${server.address().port}/` };
}

const tagHtml = `<script type="module" src="${PIXELS}" data-track='${JSON.stringify(IDS)}'></script>`;

test('28.3ز · الصفحة بتطلب سكريبت ميتا فعلًا لما الوسم موجود (والطلب بيتسمع في الشبكة)', async () => {
  const { server, url } = await serve(tagHtml);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const asked = [];
    // كل طلب لبرّه بيتسجل وبعدين بيتقفل — إحنا بنقيس الطلب نفسه، مش رد المنصة
    await page.route('**/*', (route) => {
      const u = route.request().url();
      if (u.startsWith('http://127.0.0.1')) return route.continue();
      asked.push(u);
      return route.abort();
    });
    await page.goto(url);
    await page.waitForTimeout(300);
    // أول لمسة = التحميل فورًا (بدل الـ4 ثواني)
    await page.mouse.click(2, 2);
    await page.waitForTimeout(800);
    assert.ok(
      asked.some((u) => u.startsWith('https://connect.facebook.net/en_US/fbevents.js')),
      'مفيش طلب لميتا: ' + JSON.stringify(asked),
    ); // ok — the pixel is asked for
    assert.ok(
      asked.some((u) => u.startsWith('https://www.googletagmanager.com/gtag/js?id=G-TEST123')),
      'مفيش طلب لجوجل بالرقم اللي في الوسم: ' + JSON.stringify(asked),
    ); // ok — the id off the tag rides the request
  } finally {
    await browser.close();
    server.close();
  }
});

test('28.3ز٢ · حدث الشراء بيتبعت للمنصات بالحمولة الصح، مرة واحدة', async () => {
  const { server, url } = await serve(tagHtml);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    // `fbq` بتحطها المنصة نفسها لما سكريبتها يتحمّل — هنا بنحطها بدالها وبنسجّل اللي بيتنادى بيه
    await page.addInitScript(() => {
      window.__calls = [];
      window.fbq = (...a) => window.__calls.push(a);
    });
    await page.route('**/*', (route) => {
      const u = route.request().url();
      if (u.startsWith('http://127.0.0.1')) return route.continue();
      return route.abort();
    });
    await page.goto(url);
    await page.mouse.click(2, 2);
    await page.waitForTimeout(800);
    await page.evaluate(() =>
      window.dispatchEvent(new CustomEvent('sf:purchase', { detail: { number: '77', total: 250 } }))
    );
    await page.waitForTimeout(200);
    const calls = await page.evaluate(() => window.__calls);
    const buy = calls.filter((c) => c[1] === 'Purchase');
    assert.equal(buy.length, 1, 'الشراء اتبعت ' + buy.length + ' مرة: ' + JSON.stringify(calls)); // ok — one Purchase
    assert.deepEqual(buy[0][2], { value: 250, currency: 'EGP' }); // ok — the money
    assert.deepEqual(buy[0][3], { eventID: 'order-77' }); // ok — the same event id the server sends
  } finally {
    await browser.close();
    server.close();
  }
});

test('28.3ز٣ · الفتحة التانية للشكر: مفيش وسم، فمفيش شراء خالص', async () => {
  // القشرة بتحط الوسم على `fresh` بس (28.3و٢ في pixels-shell)، والصفحة هنا زي الفتحة التانية: مفيش وسم
  const { server, url } = await serve('<script type="module" src="' + PIXELS + '"></script>');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.addInitScript(() => {
      window.__calls = [];
      window.fbq = (...a) => window.__calls.push(a);
    });
    await page.route(
      '**/*',
      (route) => (route.request().url().startsWith('http://127.0.0.1') ? route.continue() : route.abort()),
    );
    await page.goto(url);
    await page.mouse.click(2, 2);
    await page.waitForTimeout(500);
    await page.evaluate(() =>
      window.dispatchEvent(new CustomEvent('sf:purchase', { detail: { number: '77', total: 250 } }))
    );
    await page.waitForTimeout(200);
    const calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls, []); // ok — no tag, no pixel, no Purchase
  } finally {
    await browser.close();
    server.close();
  }
});
