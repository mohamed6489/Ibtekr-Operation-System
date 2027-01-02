// store-forms · الفعل `count` (SF-029 §4 · العقد §3.2): عدّ الـ 404 اللي الـ Worker جمعه في الذاكرة.
// **الفحص نفسه اللي في الداتابيز** (`shop_missing_ok`): إيميل · 7 أرقام · توكن 20 حرف · حساب/دفع · أطول من 200.
// هنا كمان عشان الـ Worker مايبعتش أصلاً حاجة ممنوعة، والداتابيز بترفض تاني — مرتين، زي البريف.

/** الحد اللي البريف بيقوله: 2,000 عنوان مختلف في اليوم. */
export const MOST = 2000;

/** المسار ينفع يتسجّل؟ بيرجّع المسار نضيف (من غير query) أو null. */
export function cleanPath(raw) {
  let p = String(raw == null ? '' : raw).split('?')[0].trim().slice(0, 200);
  if (!p) return null;
  if (/[^\s]@[^\s]/.test(p)) return null; // إيميل
  if (/[0-9]{7,}/.test(p)) return null; // تليفون أو رقم أوردر
  if (/[A-Za-z0-9]{20,}/.test(p)) return null; // مفتاح أو توكن
  if (/(^|\/)(my-account|checkout|حسابى|حسابي|الدفع)(\/|$)/i.test(p)) return null;
  return p;
}

/**
 * الفعل: ينضّف الصفوف، ويقصّها على الحد، وبعدين يكتب.
 * @param deps `{ add }` — `add(rows)` بيكتب في `shop_missing_add`.
 * @param body `{ rows: [{path, n}] }`.
 * @returns `{ took, wrote }` — كام عنوان وصل، وكام واحد اتكتب.
 */
export async function countAct(deps, body) {
  const rows = Array.isArray(body && body.rows) ? body.rows : [];
  const byPath = new Map();
  for (const one of rows) {
    const path = cleanPath(one && one.path);
    if (!path) continue;
    const n = Math.max(1, Math.min(1000000, Number(one && one.n) || 1));
    byPath.set(path, Math.min(1000000, (byPath.get(path) || 0) + n));
  }
  const out = [...byPath.entries()].slice(0, MOST).map(([path, n]) => ({ path, n }));
  if (!out.length) return { took: rows.length, wrote: 0 };
  const wrote = await deps.add(out);
  return { took: rows.length, wrote: Number(wrote) || 0 };
}
