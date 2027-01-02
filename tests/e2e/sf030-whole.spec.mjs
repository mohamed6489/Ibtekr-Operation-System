// SF-030 · 30.1 — الخط الكامل: أربع فورمز × لغتين، من صفحة على الموقع لحد صف في «طلبات الفريق» بالدور الصح.
// الحارس ده اتولد من عيبين ماكانش أي تست تاني بيشوفهم: بلوك بنوع متضارب (الفورم ماكانش بيترسم على أي صفحة)،
// وسر مش موجود في الهارنس (التوكن بيطلع فاضي فكل إرسال 403). الاتنين اتصلّحوا هنا، والفحص بيتأكد منهم.
import { expect, test } from '@playwright/test';
import { serve } from '../../tools/storefront/serve.mjs';
import { SECRET, wholeShop } from '../../tools/storefront/whole.mjs';

test.describe.configure({ timeout: 180000 });

const PAGE = { en: '/contact-us/', ar: '/ar/contact-us/' };
const FILL = {
  help: {
    first: 'سلمى',
    last: 'محمود',
    email: 'salma@example.invalid',
    phone: '+201000000001',
    message: 'محتاجة مساعدة في الأوردر',
  },
  short: {
    name: 'سلمى محمود',
    company: 'ابتكر',
    email: 'salma@example.invalid',
    phone: '+201000000002',
    note: 'سؤال سريع',
  },
  contact: {
    first: 'سلمى',
    last: 'محمود',
    email: 'salma@example.invalid',
    phone: '+201000000003',
    message: 'عايزة أتكلم مع حد',
  },
  vendor: {
    name: 'Sara Adel',
    email: 'sara@example.invalid',
    phone: '+201000000004',
    brand: 'Sara Home',
    social: 'https://instagram.com/sara',
    products: '1-15',
    photos: 'yes',
    heard: 'instagram',
    message: 'We make lamps',
  },
};
const CASES_ALL = [
  { kind: 'help', lang: 'en', role: 'cs' },
  { kind: 'help', lang: 'ar', role: 'cs' },
  { kind: 'short', lang: 'en', role: 'cs' },
  { kind: 'short', lang: 'ar', role: 'cs' },
  { kind: 'contact', lang: 'en', role: 'cs' },
  { kind: 'contact', lang: 'ar', role: 'cs' },
  { kind: 'vendor', lang: 'en', role: 'vendors_followup' },
];

const CASES = CASES_ALL;

test('30.1أ · المستمع متزرّع: إرسال صناعي بيتلغي افتراضيًا وبيبعت طلب واحد', async ({ page }) => {
  let sent = 0;
  const shop = await wholeShop();
  try {
    await page.route((url) => url.pathname === '/api/form', async (route) => {
      sent += 1;
      const answer = await fetch(shop.url + '/api/form', {
        method: 'POST',
        headers: { origin: shop.url, 'content-type': 'application/json', 'x-store-action': 'form' },
        body: route.request().postData() || '{}',
      });
      const body = await answer.text();
      await route.fulfill({ status: answer.status, headers: { 'content-type': 'application/json' }, body });
    });
    const site = await serve(0, {
      secret: SECRET,
      page: {
        path: '/contact-us/',
        blocks: [{ kind: 'form', form: 'help' }],
        title: 't',
        heading: 't',
        html: '',
        image: null,
        other: null,
        index: true,
      },
    });
    try {
      await page.goto(`http://localhost:${site.port}/contact-us/`);
      await expect(page.locator('html[data-form-live="1"]')).toHaveCount(1, { timeout: 10000 }); // السكربت اشتغل
      await page.waitForTimeout(3200);
      // الفحص على فورم مليان: الفاضي بيترفض من السيرفر بالحرف (invalid: first/empty)
      for (const [field, value] of Object.entries(FILL.help)) {
        await page.locator(`form[data-form-lang] [name="${field}"]`).fill(value);
      }
      const prevented = await page.evaluate(() => {
        const form = document.querySelector('form[data-form-lang]');
        const event = new Event('submit', { bubbles: true, cancelable: true });
        form.dispatchEvent(event);
        return event.defaultPrevented;
      });
      expect(prevented, 'the submit listener is not attached').toBe(true);
      await expect(page.locator('.sf-f-done')).toHaveCount(1, { timeout: 20000 });
      expect(sent, 'the synthetic submit did not send exactly one request').toBe(1);
    } finally {
      site.close();
    }
  } finally {
    await shop.close();
  }
});

test('30.1 · الفورم من الصفحة لحد الطلب بالدور الصح، والعنوان نضيف', async ({ page }) => {
  let sentCount = 0;
  const shop = await wholeShop();
  const site = await serve(0, { secret: SECRET });
  try {
    await page.route((url) => url.pathname.startsWith('/api'), async (route) => {
      const request = route.request();
      // الفعل من المسار زي ما الـWorker بياخده — مش افتراضي، وإلا كل نداء بيتحوّل لـ`form`
      if (new URL(request.url()).pathname === '/api/form') sentCount += 1;
      const action = request.headers()['x-store-action'] || new URL(request.url()).pathname.replace(/^\/api\//, '');
      const answer = await fetch(shop.url + '/api/' + action, {
        method: 'POST',
        headers: { origin: shop.url, 'content-type': 'application/json', 'x-store-action': action },
        body: request.postData() || '{}',
      });
      const text = await answer.text();
      if (action === 'form') console.log('FORM-RES', answer.status, text.slice(0, 200));

      await route.fulfill({ status: answer.status, headers: { 'content-type': 'application/json' }, body: text });
    });

    for (const one of CASES) {
      const path = PAGE[one.lang];
      const formSite = await serve(0, {
        secret: SECRET,
        page: {
          path,
          blocks: [{ kind: 'form', form: one.kind }],
          title: 'تواصل',
          heading: 'تواصل',
          html: '',
          image: null,
          other: null,
          index: true,
        },
      });
      try {
        const raw = await (await fetch(`http://localhost:${formSite.port}${path}`)).text();
        // 1) الصفحة بتحمل سكربت الفورم اللي المانيفست بيسمّيه (مش نسخة قديمة)
        const asked = [...new Set([...raw.matchAll(/\/_sf\/([\w.-]+\.js)/g)].map((m) => m[1]))];
        expect(asked.some((f) => f.startsWith('form.')), 'the page does not load the form script').toBe(true);
        // 2) والتوكن مسكوك في الـHTML (سر ناقص = توكن فاضي = كل إرسال 403)
        const token = /name="f-token" data-form-token value="([^"]*)"/.exec(raw)?.[1] || '';
        expect(token.split('|').length, 'the form token is empty in the served page').toBe(3);
        // 3) الفورم نفسه مرسوم بنوعه
        expect(raw).toContain(`data-form-kind="${one.kind}"`);

        await page.goto(`http://localhost:${formSite.port}${path}`);
        await page.evaluate(() => document.fonts.ready);
        // السكربت اشتغل فعلًا (علامة على <html>) — «اتحمّل ومانفّذش» فشل تاني غير «نفّذ وماسمعش»
        await expect(page.locator('html[data-form-live="1"]')).toHaveCount(1, { timeout: 10000 });
        await page.waitForTimeout(3200); // القاعدة: أقل من 3 ثواني = fast، والوقت بيقيسه السيرفر
        for (const [field, value] of Object.entries(FILL[one.kind])) {
          const el = page.locator(`form[data-form-lang] [name="${field}"]`);
          const tag = await el.first().evaluate((n) => n.tagName.toLowerCase());
          if (tag === 'select') await el.selectOption(value);
          else await el.fill(value);
        }
        if (one.kind === 'vendor') await page.check('#f-categories-0');
        console.log(
          'VALID',
          await page.evaluate(() => {
            const f = document.querySelector('form[data-form-lang]');
            return {
              valid: f.checkValidity(),
              bad: [...f.querySelectorAll(':invalid')].map((n) => n.name),
              btn: !!f.querySelector('button[type=submit]'),
            };
          }),
        );
        await page.locator('form[data-form-lang] button[type="submit"]').click();
        await expect(page.locator('.sf-f-done')).toContainText(one.lang === 'ar' ? 'شكرًا' : 'Thank you', {
          timeout: 20000,
        });

        // 4) الصف في «طلبات الفريق»: الدور الصح، والعنوان نضيف
        const got = await shop.db.query(
          `select id, title, description, assignee_role from public.tickets order by id desc limit 1`,
        );
        expect(got.rows.length).toBe(1);
        const row = got.rows[0];
        const role = (await shop.db.query(`select name from public.roles where id = $1`, [one.role])).rows[0].name;
        expect(row.assignee_role, 'the ticket went to the wrong role').toBe(role);
        expect(row.title).not.toMatch(/[0-9٠-٩]/);
        expect(row.title).not.toContain('@');
        expect(row.title).not.toContain('سلمى');
        expect(row.title).not.toContain('Sara');
        const said = FILL[one.kind].message || FILL[one.kind].note;
        expect(row.description).toContain(said);
        // 5) والحدثين على الطلب
        const ev = await shop.db.query(`select count(*)::int as n from public.ticket_events where ticket_id = $1`, [
          row.id,
        ]);
        expect(ev.rows[0].n).toBe(2);
      } finally {
        formSite.close();
      }
    }
  } finally {
    site.close();
    await shop.close();
  }
});
