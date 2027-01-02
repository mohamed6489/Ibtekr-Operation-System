// نسخة المقارنة (SF-032 §2): أوردر تجربة بيتكتب على **نسخة** ووكومرس، عشان `compare.mjs` يقارن جنيه بجنيه.
//
// **تلات أقفال، وكلها في الكود مش في التوثيق:**
//   1. العنوان لازم يبدأ بـ`https://stage.` **بالظبط** — «فيه `stage.` في النص» مش كفاية (`https://evil/stage.x` بيدخل).
//   2. `TWIN_ALLOWED=1` في البيئة — مش متغيّر «موجود»، لازم يساوي `1`.
//   3. بيطبع اللي هيعمله ويقف، ومابيكتبش غير بـ`--go`.
// والأوردر نفسه لازم يكون `origin = 'store'` — أوردر من مكان تاني مش تجربة.
//
// النسخة مابتتعدّلش بعد ما تتعمل (Dokan بيعيد التقسيم)؛ الحالة بتتغيّر على الفرعيين بس. عشان كده `planOf` بيعمل
// الحمولة مرة واحدة، و`run` بيرفض لو الأوردر عنده نسخة قبل كده (`wooId`).

const STAGE = 'https://stage.';
const REFUSED = {
  url: 'the twin writes to a site whose address starts with https://stage. — nothing else',
  allowed: 'TWIN_ALLOWED must be 1',
  go: 'dry run: nothing is written without --go',
  origin: 'only an order from the store is copied (origin = store)',
  copied: 'this order already has a twin — the copy is never rewritten',
  empty: 'the order has no lines to copy',
};

/** الأقفال الأربعة (التلاتة بتوع العنوان والبيئة والتنفيذ + الأوردر نفسه) — بترجّع السبب مش boolean. */
export function locksOf({ url = '', env = {}, argv = [], order = null } = {}) {
  if (!String(url).startsWith(STAGE)) return { ok: false, why: REFUSED.url };
  if (String(env.TWIN_ALLOWED ?? '') !== '1') return { ok: false, why: REFUSED.allowed };
  if (order && String(order.origin ?? '') !== 'store') return { ok: false, why: REFUSED.origin };
  if (order && order.wooId) return { ok: false, why: REFUSED.copied };
  if (order && !(Array.isArray(order.lines) && order.lines.length)) return { ok: false, why: REFUSED.empty };
  if (!argv.includes('--go')) return { ok: false, why: REFUSED.go, dry: true };
  return { ok: true, why: '' };
}

/** حمولة ووكومرس من أوردر عندنا: نفس المنتجات والكميات والخيارات، والعنوان، والدفع. مفيش بيان زبون زيادة عن اللازم. */
export function planOf(order) {
  const lines = (order.lines || []).map((l) => ({
    product_id: Number(l.wooId || l.productId || 0),
    variation_id: l.variationId ? Number(l.variationId) : 0,
    quantity: Number(l.qty || 1),
    ...(l.options && Object.keys(l.options).length
      ? { meta_data: Object.entries(l.options).map(([key, value]) => ({ key, value })) }
      : {}),
  }));
  const a = order.address || {};
  return {
    set_paid: false,
    status: 'pending',
    currency: order.currency || 'EGP',
    line_items: lines,
    billing: {
      first_name: a.name || '',
      last_name: '',
      address_1: a.street || '',
      city: a.area || '',
      state: a.state || '',
      postcode: a.postcode || '',
      country: 'EG',
      phone: a.phone || '',
    },
    shipping: {
      first_name: a.name || '',
      address_1: a.street || '',
      city: a.area || '',
      state: a.state || '',
      country: 'EG',
    },
    ...(order.shippingTotal != null
      ? { shipping_lines: [{ method_id: 'flat_rate', method_title: 'شحن', total: String(order.shippingTotal) }] }
      : {}),
    ...(order.note ? { customer_note: order.note } : {}),
  };
}

/** الكلام اللي بيتطبع قبل أي كتابة — أرقام المنتجات والكميات بس، مفيش اسم ولا تليفون. */
export function sayOf(plan, orderId) {
  const lines = plan.line_items.map((l) =>
    `#${l.product_id}${l.variation_id ? '/' + l.variation_id : ''}×${l.quantity}`
  );
  return `twin: order ${orderId} → ${lines.length} line(s) [${lines.join(' ')}] · ${
    plan.line_items.reduce((s, l) => s + l.quantity, 0)
  } piece(s)`;
}

/**
 * التنفيذ: `db.order(id)` بيجيب الأوردر (بنفس شكل `planOf`)، و`post(path, body)` بيكتب على النسخة.
 * بيرجّع `{ wrote, why, wooId }` — والرفض بيرجّع `wrote: false` وسببه، مش exception.
 */
export async function run({ url = '', env = {}, argv = [], orderId, db, post, say = () => {} } = {}) {
  const order = await db.order(orderId);
  if (!order) return { wrote: false, why: 'no such order' };
  const locks = locksOf({ url, env, argv, order });
  if (!locks.ok) return { wrote: false, why: locks.why, dry: !!locks.dry };
  const plan = planOf(order);
  say(sayOf(plan, orderId));
  const answer = await post('orders', plan);
  return { wrote: true, why: '', wooId: Number(answer?.id || 0) };
}

export const LOCKS = REFUSED;
export const STAGE_PREFIX = STAGE;
