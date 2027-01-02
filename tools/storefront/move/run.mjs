// مشغّل يوم النقل (SF-043 §3): بيمشي على الخطوات واحدة واحدة، وبيسجّل كل واحدة في `shop_move_log`.
//
// **تلات أقفال:**
//   1. القاعدة مكتوبة بالاسم في الأمر، ولازم تطابق `MOVE_DB` — «مش متأكد» = مفيش تشغيل (43.3).
//   2. الخطوة مابتشرعش غير لما اللي قبلها في السجل تكون **نجحت** (آخر نتيجة، مش أولها).
//   3. `--dry` هو الافتراضي؛ مفيش تنفيذ غير بـ`--go`، ومفيش سر في الأمر ولا في السجل.
//
// الخطوات نفسها (12) من الورقة في `docs/storefront/move-day.md` — الأسماء هنا هي اللي بتتسجل.

export const STEPS = [
  { n: 1, key: 'archive', name: 'آخر أرشيف: الداتابيز والملفات، وعدّهم' },
  { n: 2, key: 'freeze-woo', name: 'القديم «بنحدّث الموقع» على الدفع بس، و15 دقيقة' },
  { n: 3, key: 'last-withdrawals', name: 'آخر سحبة من ووكومرس وDokan، وعدّ' },
  { n: 4, key: 'ledger', name: 'الدفتر: الأوردرات المفتوحة ثم رصيد البداية' },
  { n: 5, key: 'catalog', name: 'الكتالوج والكلام من التجربة للحي' },
  { n: 6, key: 'numbers', name: 'أرقام جديدة ثم `shop_move_platform(system)`' },
  { n: 7, key: 'silence-woo', name: 'القديم يسكت: sender · إيميلات · ويب هوكس · cron' },
  { n: 8, key: 'trial-secrets', name: 'أسرار التجربة تتشال، وبعدها `shop_mode.live = true`' },
  { n: 9, key: 'domain', name: 'الدومين على الـ Worker، والمعاينة والقديم مقفولين' },
  { n: 10, key: 'smoke', name: '`smoke.mjs` وأوردر حقيقي صغير' },
  { n: 11, key: 'search', name: 'Search Console · Merchant Center · كتالوج ميتا' },
  { n: 12, key: 'first-day', name: '24 ساعة: أوردرات · أعطال · 404 · 503 · إيميلات · سرعة' },
];

export const REFUSED = {
  dbName: 'the database must be named in the command and match MOVE_DB — no guessing',
  order: 'the step before this one has not succeeded in the log',
  go: 'dry run: nothing runs without --go',
  step: 'no such step',
};

/** حراسة خطوة واحدة: بترجّع السبب مش boolean. `log` = دالة بترجّع آخر نتيجة لخطوة. */
export async function guardOf({ step, dbName = '', envName = '', argv = [], log } = {}) {
  const s = STEPS.find((x) => x.n === Number(step));
  if (!s) return { ok: false, why: REFUSED.step };
  if (!dbName || dbName !== envName) return { ok: false, why: REFUSED.dbName };
  if (s.n > 1) {
    const before = await log(s.n - 1);
    if (!before || before.result !== 'ok') return { ok: false, why: REFUSED.order };
  }
  if (!argv.includes('--go')) return { ok: false, why: REFUSED.go, dry: true };
  return { ok: true, why: '' };
}

/**
 * تنفيذ خطوة: الحراسة ← الفحص ← التنفيذ ← التسجيل. الفحص بياخد آخر نتيجة، والتنفيذ بيرجّع `{ok, note}`.
 * `dry` بيوقف بعد الحراسة، ومابيسجّلش حاجة.
 */
export async function runStep({ step, dbName, envName, argv, log, check, act, save }) {
  const g = await guardOf({ step, dbName, envName, argv, log });
  if (!g.ok) return { ran: false, why: g.why, dry: !!g.dry };
  if (check) {
    const c = await check();
    if (!c || !c.ok) {
      await save(Number(step), 'failed', (c && c.note) || 'الفحص وقع');
      return { ran: true, ok: false, why: (c && c.note) || 'الفحص وقع' };
    }
  }
  const a = (await act()) || { ok: true, note: '' };
  await save(Number(step), a.ok === false ? 'failed' : 'ok', a.note || '');
  return { ran: true, ok: a.ok !== false, note: a.note || '' };
}

/** الملخّص: أرقام الخطوات بس، مفيش سر ولا بيان زبون. */
export function summaryOf(results) {
  return results.map((r) => `${r.step}: ${r.ran ? (r.ok ? 'تم' : 'فشل') : 'ماتنفّذش — ' + r.why}`).join('\n');
}
