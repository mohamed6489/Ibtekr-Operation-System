import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wholeShop } from '../../tools/storefront/whole.mjs';
// 32.5 · 30 أوردر في كل حالة (مكتمل عدّت مدته · مكتمل جوه المدة · جاري · ملغي · مسترجع) من 3 مبتكرين:
// بعد ما كلهم يخلصوا، رصيد كل مبتكر = مجموع نصيبه من الأوردرات المكتملة اللي مدة انتظارها عدّت **بس**،
// وتغيير الحالة مرتين مابيضاعفش الرصيد، والملغي والمسترجع مالهمش أي نصيب.
// الحارس بيفشل لو أوردر اتعدّ مرتين، أو أوردر لسه جوه المدة دخل الرصيد، أو ملغي/مسترجع دخل.
const M1 = '00000000-0000-4000-8000-0000000000c1';
const M2 = '00000000-0000-4000-8000-0000000000c2';
const M3 = '00000000-0000-4000-8000-0000000000c3';
const MAKERS = [M1, M2, M3];
const PER_STATE = 30;

test('32.5 · خمس حالات × 30 أوردر × 3 مبتكرين: الرصيد = المكتمل اللي عدّت مدته بس، مرة واحدة', async () => {
  const shop = await wholeShop();
  try {
    await shop.db.query(`insert into public.settings (section, data) values ('maker_book',
      '{"wait_days":7,"least":100,"due":["completed"],"cod_excluded":true,"shipping_to":"admin"}'::jsonb)
      on conflict (section) do update set data = excluded.data`);
    await shop.db.query(`insert into public.settings (section, data) values ('store', '{"platform":"system"}'::jsonb)
      on conflict (section) do update set data = public.settings.data || excluded.data`);
    for (const [i, v] of MAKERS.entries()) {
      await shop.db.query(
        `insert into public.vendors (id, name, lead_days) values ($1, $2, 3) on conflict (id) do nothing`,
        [v, 'M' + i],
      );
    }
    const today = (await shop.db.query('select public.mk_cairo_day() as d')).rows[0].d;
    const dayAgo = async (n) => (await shop.db.query(`select ($1::date - $2::int) as d`, [today, n])).rows[0].d;

    const STATES = [
      ['done-old', 30, 'completed', true],
      ['done-new', 2, 'completed', false],
      ['moving', 30, 'processing', false],
      ['cancelled', 30, 'cancelled', false],
      ['refunded', 30, 'refunded', false],
    ];
    let id = 700000;
    const expected = new Map(MAKERS.map((v) => [v, 0]));
    const idsByState = new Map();
    for (const [label, age, status, counts] of STATES) {
      const day = await dayAgo(age);
      const ids = [];
      for (let i = 0; i < PER_STATE; i++) {
        const vendor = MAKERS[i % 3];
        id += 1;
        const w = await shop.db.query(
          `select public.mk_order(jsonb_build_object('main', $1::bigint, 'day', $2::date, 'cash', false, 'orders',
          jsonb_build_array(jsonb_build_object('id', $1::bigint, 'vendor', $3::uuid, 'parts', jsonb_build_array(
            jsonb_build_object('part', '1', 'total', 1000, 'ibtekr', 200, 'maker', 800, 'rate', 20, 'from', 'vendor')))))) as w`,
          [id, day, vendor],
        );
        assert.ok(!w.rows[0].w || !w.rows[0].w.error, label + ': mk_order رفض — ' + JSON.stringify(w.rows[0].w));
        if (status !== 'new') {
          await shop.db.query('select public.mk_status($1::bigint, $2::text, $3::date)', [id, status, day]);
        }
        ids.push(id);
        if (counts) expected.set(vendor, expected.get(vendor) + 800);
      }
      idsByState.set(label, ids);
    }
    // الحالة تتغيّر تاني لنفس القيمة: مفيش حركة زيادة
    for (const [label, age, status] of STATES) {
      const day = await dayAgo(age);
      for (const oid of idsByState.get(label).slice(0, 3)) {
        await shop.db.query('select public.mk_status($1::bigint, $2::text, $3::date)', [oid, status, day]);
      }
    }
    for (const v of MAKERS) {
      const bal = Number(
        (await shop.db.query('select public.mk_balance($1::uuid, $2::date) as b', [v, today])).rows[0].b,
      );
      assert.equal(
        bal,
        expected.get(v),
        'رصيد المبتكر ' + v + ' مش متساوي — متوقع ' + expected.get(v) + ' وطلع ' + bal,
      );
    }
    const total = Number(
      (await shop.db.query('select coalesce(sum(public.mk_balance(v, $1::date)), 0) as t from unnest($2::uuid[]) v', [
        today,
        MAKERS,
      ])).rows[0].t,
    );
    assert.equal(total, 30 * 800, 'المجموع مش 30 أوردر مكتمل عدّت مدتهم بس');
  } finally {
    await shop.close();
  }
});
