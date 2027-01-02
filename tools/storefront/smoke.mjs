// فحص بعد الفتح (SF-043 §4): 12 فحص، كل واحد باسمه. الفحص بياخد `ctx` (اللي بيعرف يقرا من الموقع والقاعدة)،
// وبيرجّع `{ ok, why }`. **مافيش فحص بيكتب** — الفحص بيقرا وبيقول.
//
// الفكرة: كل فحص بيمسك «كسر صامت» واحد. لو الحماية اتشالت، الفحص هو اللي بيقع — مش العميل اللي بيكتشفها.

export const CHECKS = [
  { name: 'live', why: 'الموقع مش مفتوح', run: async (c) => ({ ok: (await c.mode())?.live === true }) },
  { name: 'platform', why: 'المنصة لسه woo', run: async (c) => ({ ok: (await c.platform()) === 'system' }) },
  {
    name: 'trial-secrets',
    why: 'أسرار التجربة لسه موجودة',
    run: async (c) => ({ ok: (await c.trialSecrets()) === 0 }),
  },
  { name: 'workers-dev', why: 'workers.dev لسه مفتوح', run: async (c) => ({ ok: (await c.workersDev()) === false }) },
  { name: 'preview', why: 'عنوان معاينة لسه بيرد', run: async (c) => ({ ok: (await c.previewOpen()) === false }) },
  { name: 'old-site', why: 'القديم لسه مفتوح للعامة', run: async (c) => ({ ok: (await c.oldSiteLocked()) === true }) },
  {
    name: 'catalog-numbers',
    why: 'أرقام الكتالوج لسه في مدى التجربة',
    run: async (c) => ({ ok: (await c.numbersFresh()) === true }),
  },
  { name: 'no-stage', why: 'أثر التجربة في الكتالوج الحي', run: async (c) => ({ ok: (await c.stageLeft()) === 0 }) },
  { name: 'order-path', why: 'مسار الأوردر مش بيرد', run: async (c) => ({ ok: (await c.orderPath()) === true }) },
  { name: 'mail', why: 'المرسل مش مضبوط', run: async (c) => ({ ok: (await c.mailSender()) === true }) },
  { name: 'sitemap', why: 'خريطة الموقع مش 200', run: async (c) => ({ ok: (await c.sitemap()) === 200 }) },
  { name: 'speed', why: 'السرعة عدّت الميزانية', run: async (c) => ({ ok: (await c.speedMs()) < 2500 }) },
];

/** بيشغّل الفحوص كلها ويرجّع اللي وقع باسمه. `ctx` بياخد دالة لكل فحص. */
export async function smoke(ctx) {
  const results = [];
  for (const check of CHECKS) {
    let ok = false, why = '';
    try {
      const r = await check.run(ctx);
      ok = !!r.ok;
    } catch (e) {
      ok = false;
      why = String(e && e.message || e);
    }
    results.push({ name: check.name, ok, why: ok ? '' : (why || check.why) });
  }
  const broken = results.filter((r) => !r.ok);
  return { ok: broken.length === 0, results, broken: broken.map((b) => b.name) };
}

/** الكلام اللي بيتطبع: أسماء الفحوص بس. */
export function smokeText(out) {
  return out.results.map((r) => `${r.ok ? '✓' : '✗'} ${r.name}${r.ok ? '' : ' — ' + r.why}`).join('\n');
}
