// تقرير المقارنة (SF-032 §2): كل أوردر تجربة قصاد نسخته — الإجمالي والشحن والخصم وسعر كل سطر ونصيب كل مبتكر.
// **قراية بس:** مابيكتبش على ووكومرس ولا على قاعدتنا. اللي بيتحفظ هو النتيجة (`shop_twin_save`)، مش الحساب.
//
// الستة اللي عليهم `ours` في `dokan.json` فروق **مقصودة** (المرتجع والحالة) — أي فرق تاني = فشل.
// والتقرير أرقام أوردرات وأعداد بس: مفيش اسم ولا تليفون ولا عنوان (32.6).

/** الحقول اللي بتتقارن، بالترتيب اللي بيتقال بيه. */
export const FIELDS = ['total', 'shipping', 'discount', 'lines', 'makers'];

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const cents = (v) => Math.round(num(v) * 100) / 100;

/** أوردر واحد قصاد نسخته: صف لكل حقل، والفرق بالقرش. */
export function compareOrder(ours, twin) {
  const rows = [];
  const put = (field, a, b) => {
    const d = cents(a) - cents(b);
    rows.push({ field, ours: cents(a), twin: cents(b), diff: d });
  };
  put('total', ours.total, twin.total);
  put('shipping', ours.shipping, twin.shipping);
  put('discount', ours.discount, twin.discount);
  const al = ours.lines || [], bl = twin.lines || [];
  put('lines', al.length, bl.length);
  for (let i = 0; i < Math.min(al.length, bl.length); i++) {
    put('line[' + i + ']', al[i].price * num(al[i].qty), bl[i].price * num(bl[i].qty));
  }
  const am = ours.makers || {}, bm = twin.makers || {};
  for (const k of [...new Set([...Object.keys(am), ...Object.keys(bm)])].sort()) put('maker:' + k, am[k], bm[k]);
  const bad = rows.filter((r) => r.diff !== 0);
  return { rows, ok: bad.length === 0, differences: bad.map((r) => r.field) };
}

/** الأوردر ده من الستة المقصودين؟ المرتجع والحالة هما اللي بيفرقوا في دفترنا عن Dokan. */
export function intentional(order) {
  const st = String(order?.status ?? '').toLowerCase();
  return !!(order?.refunded || ['refunded', 'cancelled', 'failed'].includes(st));
}

/** الحكم على أوردر: `same` · `ours` (فرق مقصود ومكتوب سببه) · `fail`. */
export function verdictOf(compared, order) {
  if (compared.ok) return { verdict: 'same', why: '' };
  if (intentional(order)) {
    return { verdict: 'ours', why: 'المرتجع والحالة: دفترنا ما بيدّيش المبتكر حاجة والأوردر مسترجع أو ملغي' };
  }
  return { verdict: 'fail', why: 'فرق مش من الستة المقصودين: ' + compared.differences.join(' · ') };
}

/** تقرير `.md` — أرقام أوردرات وأعداد بس. */
export function reportOf(list) {
  const n = (v) => Number(v || 0).toLocaleString('en-US');
  const same = list.filter((x) => x.verdict === 'same').length;
  const ours = list.filter((x) => x.verdict === 'ours').length;
  const fail = list.filter((x) => x.verdict === 'fail');
  const out = [];
  out.push('# تقرير المقارنة — أوردر التجربة قصاد نسخته');
  out.push('');
  out.push(
    `- الأوردرات: **${n(list.length)}** · مطابق: **${n(same)}** · فرق مقصود (\`ours\`): **${n(ours)}** · فشل: **${
      n(fail.length)
    }**`,
  );
  if (fail.length) {
    out.push('');
    out.push('## الفروق اللي مش مقصودة');
    for (const f of fail) out.push(`- أوردر ${f.orderId}: ${f.why}`);
  }
  const clean = reportSafe(out.join('\n'));
  return clean;
}

/** حراسة 32.6: مفيش تليفون (7 أرقام ورا بعض) ولا بريد في التقرير. */
export function reportSafe(text) {
  const bad = /\b\d{7,}\b|@/.test(text);
  if (bad) throw new Error('التقرير فيه بيان زبون — ممنوع');
  return text;
}
