// SF-042 · 42.1 — الخط كامل على المتجر كله (whole.mjs): أوردر من الموقع ← «مكتمل» ← مدة الانتظار ← الرصيد في «الحسابات»
// وفي البوابة ← طلب سحب ← موافقة ← حركة التحويل ← الرصيد نقص.
// الأوردر بيتعمل من صفحة الدفع على الموقع الحقيقي (نفس اللي 41.1 بيعمله) — مش بإدخال صفوف في الجداول.
import { expect, test } from '@playwright/test';
import { serve } from '../../tools/storefront/serve.mjs';
import { wholeShop } from '../../tools/storefront/whole.mjs';
import { browserShift } from './clock.mjs';
import { makerMoneyActs } from '../../supabase/functions/_shared/maker-money.js';

test.describe.configure({ timeout: 120000 });

const SITE_PRODUCT = 777042; // منتج الموقع في التست
const MAKER = '00000000-0000-4000-8000-000000004201'; // مبتكر التست (uuid)
const CHECKOUT = { en: '/checkout/' };

test('42.1 · order on the site → completed → the waiting days → the balance → withdraw → approval → the transfer move', async ({ page }) => {
  const shop = await wholeShop();
  const site = await serve(0, { product: null });
  try {
    // مبتكر + منتج ليه صاحب، والصف اللي `shop_facts` بيبني عليه «المنتج موجود»
    await shop.db.query(
      "insert into public.vendors (id, name, woo_vendor_id) values ($1, 'مبتكر 42.1', 4242) on conflict (id) do nothing",
      [MAKER],
    );
    await shop.db.query(
      `insert into public.products (id, sku, name, image_url, vendor_id, price, regular_price, status,
      permalink, lang, type, stock_status, manage_stock, stock_quantity, backorders, category_ids)
      values ($1, 'SF042-1', 'كرسي 42', null, $2, 500, 500, 'publish', '/product/chair-42/', 'en', 'simple', 'instock', true, 20, 'no', '{}')
      on conflict (id) do nothing`,
      [SITE_PRODUCT, MAKER],
    );
    await shop.db.query(
      "insert into public.sf_products (product_id, shipping_class) values ($1, 'plain') on conflict do nothing",
      [SITE_PRODUCT],
    );

    await page.route((url) => url.pathname.startsWith('/api'), async (route) => {
      const request = route.request();
      const action = request.headers()['x-store-action'] || 'quote';
      const answer = await fetch(shop.url + '/api/' + action, {
        method: 'POST',
        headers: { origin: shop.url, 'content-type': 'application/json', 'x-store-action': action },
        body: request.postData() || '{}',
      });
      const text = await answer.text();
      await route.fulfill({ status: answer.status, headers: { 'content-type': 'application/json' }, body: text });
    });
    await browserShift(page);
    await page.addInitScript((line) => {
      localStorage.setItem('sf:cart', JSON.stringify([line]));
      localStorage.setItem('sf:cart:at', String(Date.now()));
    }, { id: SITE_PRODUCT, qty: 1 });
    await page.goto(`http://localhost:${site.port}${CHECKOUT.en}`);
    await page.evaluate(() => document.fonts.ready);
    await page.fill('#sf-name', 'سلمى محمود');
    await page.fill('#sf-phone', '01012345678');
    await page.selectOption('#sf-state', 'EG-01');
    await expect(page.locator('#sf-area-list option')).not.toHaveCount(0);
    await page.fill('#sf-area', '12');
    await page.fill('#sf-street', '12 شارع النيل، الدور 3');
    await page.waitForTimeout(3200);
    await page.check('#sf-terms');
    await expect(page.locator('[data-sf-go]')).toBeEnabled();
    await page.click('[data-sf-go]');
    await expect(page).toHaveURL(/\/checkout\/order-received\/\d+\/$/, { timeout: 30000 });

    // الأوردر اللي الموقع كتبه: سطره ومالكه
    const got = await shop.db.query(`select o.id, oi.total, oi.vendor_id from public.orders o
      join public.order_items oi on oi.order_id = o.id order by o.placed_at desc limit 1`);
    expect(got.rows.length).toBe(1);
    const orderId = Number(got.rows[0].id);
    // الموقع بيكتب سطر الأوردر؛ مالكه هو اللي على السطر (والسواق بيحطه وقت المزامنة لو السطر جاي من غير مالك)
    const vendor = got.rows[0].vendor_id ? String(got.rows[0].vendor_id) : MAKER;
    if (!got.rows[0].vendor_id) {
      await shop.db.query('update public.order_items set vendor_id = $1 where order_id = $2', [MAKER, orderId]);
    }
    const total = Number(got.rows[0].total);

    // إعدادات الدفتر (الخمسة كلهم) — من غيرها mk_rules بترجّع null وmk_order بيرفض
    await shop.db.query(`insert into public.settings (section, data) values ('maker_book',
      '{"wait_days":7,"least":100,"due":["completed"],"cod_excluded":true,"shipping_to":"admin"}'::jsonb)
      on conflict (section) do update set data = excluded.data`);
    await shop.db.query(`insert into public.settings (section, data) values ('store', '{"platform":"system"}'::jsonb)
      on conflict (section) do update set data = public.settings.data || excluded.data`); // المنصة اللي الدفتر بيشتغل عليها
    expect((await shop.db.query('select public.mk_platform() as p')).rows[0].p).toBe('system');

    const day = (await shop.db.query('select public.mk_cairo_day() as d')).rows[0].d;
    const written = await shop.db.query(
      `select public.mk_order(jsonb_build_object('main', $1::bigint, 'day', $2::date, 'cash', false, 'orders',
      jsonb_build_array(jsonb_build_object('id', $1::bigint, 'vendor', $3::uuid, 'parts', jsonb_build_array(
        jsonb_build_object('part', '1', 'total', $4::numeric, 'ibtekr', $5::numeric, 'maker', $6::numeric, 'rate', 20, 'from', 'vendor')))))) as w`,
      [orderId, day, vendor, total, Math.round(total * 0.2 * 100) / 100, total - Math.round(total * 0.2 * 100) / 100],
    );
    expect(written.rows[0].w && written.rows[0].w.error).toBeFalsy();

    // «مكتمل» — الرصيد لسه صفر لأن مدة الانتظار (7 أيام) ماعدّتش
    await shop.db.query('select public.mk_status($1, $2, $3::date)', [orderId, 'completed', day]);
    const fresh = await shop.db.query('select public.mk_balance($1, $2::date) as b', [vendor, day]);
    expect(Number(fresh.rows[0].b)).toBe(0);

    // بعد مدة الانتظار: الرصيد بان، ومجموع الكشف = الرصيد
    const later = await shop.db.query('select ($1::date + 8) as d', [day]);
    const day8 = later.rows[0].d;
    await shop.db.query('select public.mk_mirror(array[$1]::uuid[], $2::date)', [vendor, day8]);
    const bal = await shop.db.query('select public.mk_balance($1, $2::date) as b', [vendor, day8]);
    const share = total - Math.round(total * 0.2 * 100) / 100;
    expect(Number(bal.rows[0].b)).toBe(share);

    const st = await shop.db.query('select public.mk_statement($1, $2::date, $3::date) as s', [vendor, day, day8]);
    const moves = st.rows[0].s || [];
    const sum = moves.reduce((t, m) => t + Number(m.debit || 0) - Number(m.credit || 0), 0); // a maker's balance grows on debit (the shop owes him)
    expect(Math.round(sum * 100) / 100).toBe(Number(bal.rows[0].b)); // ok — the statement's moves add up to the balance

    // طلب سحب ← موافقة ← حركة تحويل ← الرصيد نقص
    const ask = (await shop.db.query('select public.mk_withdraw_ask($1, $2::numeric, $3::date, $4::text) as a', [
      vendor,
      share,
      day8,
      'حساب البنك',
    ])).rows[0].a;
    expect(ask && ask.error).toBeFalsy();
    const decided =
      (await shop.db.query('select public.mk_withdraw_decide($1, true, $2::date) as d', [ask.id, day8])).rows[0].d;
    expect(decided && decided.error).toBeFalsy();
    const after = await shop.db.query('select public.mk_balance($1, $2::date) as b', [vendor, day8]);
    expect(Number(after.rows[0].b)).toBe(0);
    // ok — the approval left exactly one movement on the account, and the balance dropped by the same amount
    const mv = await shop.db.query(
      'select amount, account, direction from public.acc_account_moves where withdraw_id = $1',
      [ask.id],
    );
    expect(mv.rows.length).toBe(1);
    expect(Number(mv.rows[0].amount)).toBe(share);
    expect(mv.rows[0].account).toBe('حساب البنك');
    expect(mv.rows[0].direction).toBe('withdraw');
    const sum2 = await shop.db.query(
      'select coalesce(sum(amount),0)::numeric as s from public.acc_account_moves where withdraw_id = $1',
      [ask.id],
    );
    expect(Number(sum2.rows[0].s)).toBe(share);
  } finally {
    site.close();
    shop.close();
  }
});

// 42.1c — الصرف من غير حساب مابيتوافقش، والتحصيل بيمشي من غير حساب (الاستثناء متقاس مش مفترض)
test('42.1c · a payout with no account leaves no pending request, and the next one with an account goes through', async () => {
  const shop = await wholeShop();
  try {
    const M = '00000000-0000-4000-8000-000000004202';
    await shop.db.query(
      "insert into public.vendors (id, name, woo_vendor_id) values ($1, 'مبتكر 42.1c', 4243) on conflict (id) do nothing",
      [M],
    );
    await shop.db.query(`insert into public.settings (section, data) values ('maker_book',
      '{"wait_days":7,"least":100,"due":["completed"],"cod_excluded":true,"shipping_to":"admin"}'::jsonb) on conflict (section) do update set data = excluded.data`);
    await shop.db.query(`insert into public.settings (section, data) values ('store', '{"platform":"system"}'::jsonb)
      on conflict (section) do update set data = public.settings.data || excluded.data`);
    const day = (await shop.db.query('select public.mk_cairo_day() as d')).rows[0].d;
    await shop.db.query(
      `select public.mk_order(jsonb_build_object('main', $1::bigint, 'day', $2::date, 'cash', false, 'orders',
      jsonb_build_array(jsonb_build_object('id', $1::bigint, 'vendor', $3::uuid, 'parts', jsonb_build_array(
        jsonb_build_object('part', '1', 'total', $4::numeric, 'ibtekr', $5::numeric, 'maker', $6::numeric, 'rate', 20, 'from', 'vendor'))))))`,
      [991400, day, M, 500, 100, 400],
    );
    await shop.db.query('select public.mk_status($1::bigint, $2, $3::date)', [991400, 'completed', day]);
    const d8 = (await shop.db.query('select ($1::date + 8) as d', [day])).rows[0].d;
    // صرف من غير حساب: مابيتسجّلش صف خالص — المبتكر مايفضلش عنده طلب `waiting` مش قابل للموافقة
    const ask =
      (await shop.db.query('select public.mk_withdraw_ask($1, $2::numeric, $3::date) as a', [M, 400, d8])).rows[0].a;
    expect(ask.answer).toBe('account'); // ok — refused at the door
    const rows = await shop.db.query('select count(*)::int as n from public.mk_withdraws where vendor_id = $1', [M]);
    expect(rows.rows[0].n).toBe(0); // ok — the vendor is left with no waiting request they cannot complete
    expect(Number((await shop.db.query('select public.mk_balance($1, $2::date) as b', [M, d8])).rows[0].b)).toBe(400);
    // والطلب اللي بعده بحساب بيعدّي
    const again = (await shop.db.query('select public.mk_withdraw_ask($1, $2::numeric, $3::date, $4::text) as a', [
      M,
      400,
      d8,
      'حساب بوسطة',
    ])).rows[0].a;
    expect(again.answer).toBe('waiting');
    expect(
      (await shop.db.query('select public.mk_withdraw_decide($1::bigint, true, $2::date) as d', [again.id, d8])).rows[0]
        .d,
    ).toBe('approved');
  } finally {
    await shop.close();
  }
});

test('42.1d · a collect with no account is approved', async () => {
  const shop = await wholeShop();
  try {
    const M = '00000000-0000-4000-8000-000000004203';
    await shop.db.query(
      "insert into public.vendors (id, name, woo_vendor_id) values ($1, 'مبتكر 42.1d', 4244) on conflict (id) do nothing",
      [M],
    );
    await shop.db.query(`insert into public.settings (section, data) values ('maker_book',
      '{"wait_days":7,"least":100,"due":["completed"],"cod_excluded":true,"shipping_to":"admin"}'::jsonb) on conflict (section) do update set data = excluded.data`);
    await shop.db.query(`insert into public.settings (section, data) values ('store', '{"platform":"system"}'::jsonb)
      on conflict (section) do update set data = public.settings.data || excluded.data`);
    const day = (await shop.db.query('select public.mk_cairo_day() as d')).rows[0].d;
    await shop.db.query(
      `select public.mk_order(jsonb_build_object('main', $1::bigint, 'day', $2::date, 'cash', false, 'orders',
      jsonb_build_array(jsonb_build_object('id', $1::bigint, 'vendor', $3::uuid, 'parts', jsonb_build_array(
        jsonb_build_object('part', '1', 'total', $4::numeric, 'ibtekr', $5::numeric, 'maker', $6::numeric, 'rate', 20, 'from', 'vendor'))))))`,
      [991500, day, M, 500, 100, 400],
    );
    await shop.db.query('select public.mk_status($1::bigint, $2, $3::date)', [991500, 'completed', day]);
    const d8 = (await shop.db.query('select ($1::date + 8) as d', [day])).rows[0].d;
    // مفيش صرف معلّق للمبتكر ده، والطلب تحصيل من غير حساب
    const ask = (await shop.db.query("select public.mk_withdraw_ask($1, $2::numeric, $3::date, null, 'collect') as a", [
      M,
      400,
      d8,
    ])).rows[0].a;
    expect(ask.answer).toBe('waiting');
    const ok =
      (await shop.db.query('select public.mk_withdraw_decide($1::bigint, true, $2::date) as d', [ask.id, d8])).rows[0]
        .d;
    expect(ok).toBe('approved'); // ok — a collect with no account was approved
    expect(Number((await shop.db.query('select public.mk_balance($1, $2::date) as b', [M, d8])).rows[0].b)).toBe(0);
    const mv = await shop.db.query('select count(*)::int as n from public.acc_account_moves where withdraw_id = $1', [
      ask.id,
    ]);
    expect(mv.rows[0].n).toBe(0); // التحصيل مالوش حركة كاش على حساب — اللي بيعمله acc_settle_collect
  } finally {
    await shop.close();
  }
});

// 42.1e — السحب من الباب اللي الشاشة بتدخل منه: الفعل نفسه (`makerMoneyActs`)، مش SQL مباشر.
test('42.1e · a payout requested through the action carries its account and can be approved', async () => {
  const shop = await wholeShop();
  try {
    const M = '00000000-0000-4000-8000-000000004204';
    await shop.db.query(
      "insert into public.vendors (id, name, woo_vendor_id) values ($1, 'مبتكر 42.1e', 4245) on conflict (id) do nothing",
      [M],
    );
    await shop.db.query(`insert into public.settings (section, data) values ('maker_book',
      '{"wait_days":7,"least":100,"due":["completed"],"cod_excluded":true,"shipping_to":"admin"}'::jsonb) on conflict (section) do update set data = excluded.data`);
    await shop.db.query(`insert into public.settings (section, data) values ('store', '{"platform":"system"}'::jsonb)
      on conflict (section) do update set data = public.settings.data || excluded.data`);
    const day = (await shop.db.query('select public.mk_cairo_day() as d')).rows[0].d;
    await shop.db.query(
      `select public.mk_order(jsonb_build_object('main', $1::bigint, 'day', $2::date, 'cash', false, 'orders',
      jsonb_build_array(jsonb_build_object('id', $1::bigint, 'vendor', $3::uuid, 'parts', jsonb_build_array(
        jsonb_build_object('part', '1', 'total', $4::numeric, 'ibtekr', $5::numeric, 'maker', $6::numeric, 'rate', 20, 'from', 'vendor'))))))`,
      [991600, day, M, 500, 100, 400],
    );
    await shop.db.query('select public.mk_status($1::bigint, $2, $3::date)', [991600, 'completed', day]);
    const d8 = (await shop.db.query('select ($1::date + 8) as d', [day])).rows[0].d;
    const rpc = async (name, args) => {
      const places = Object.keys(args).map((_, i) => '$' + (i + 1)).join(',');
      return (await shop.db.query(`select public.${name}(${places}) as out`, Object.values(args))).rows[0].out;
    };
    const acts = makerMoneyActs({ db: { rpc }, now: new Date(new Date(d8).toISOString().slice(0, 10) + 'T10:00:00Z') });
    const no = await acts.withdraw_create({ vendor_id: M, amount: 400 });
    expect(no.body.result).toBe('account');
    expect(
      (await shop.db.query('select count(*)::int as n from public.mk_withdraws where vendor_id = $1', [M])).rows[0].n,
    ).toBe(0);
    const yes = await acts.withdraw_create({ vendor_id: M, amount: 400, account: 'حساب البنك' });
    expect(yes.body.result).toBe('ok');
    const ok = await acts.withdraw_approve({ id: yes.body.id });
    expect(ok.body.result).toBe('approved'); // ok — a payout requested through the action reaches approval
    expect(
      (await shop.db.query('select count(*)::int as n from public.acc_account_moves where withdraw_id = $1', [
        yes.body.id,
      ])).rows[0].n,
    ).toBe(1);
  } finally {
    await shop.close();
  }
});
