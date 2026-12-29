// كتاب القصة وعلبة الشوكولاتة جنب البروتوتايب المقفول، سطر سطر: نفس الكلام ونفس تقسيم السطور، وكل سطر في مكانه وبمقاسه.
// أرقام البروتوتايب في tools/design-seed/story-ref.json (اتقاست من البروتوتايب نفسه)، وكلها نسبة من عرض الصفحة المطبوعة.
import { expect, test } from '@playwright/test';
import { openProduct, seed } from './design-kit.mjs';

const REF = seed('story-ref.json');
const NAME = { ar: { 5: 'حسناء', 6: 'ياسمين', 10: 'منىمحمدعلي' }, en: { 5: 'Layla', 6: 'Yasmin', 10: 'Mohamedali' } };
const SAY = {
  ar: { short: ['القاهرة', 'نور', 'بحبك', 'ماما'], long: ['الإسكندرية', 'ياسمين ومريم', 'كل سنة وانتي طيبة يا أحلى بنت في الدنيا', 'ماما وبابا'] },
  en: { short: ['Cairo', 'Nour', 'Love you', 'Mama'], long: ['Alexandria', 'Yasmin', 'Happy birthday to the sweetest girl in the world', 'Mama and Papa'] },
};
const NEAR = 0.004; // نص في المية من عرض الصفحة تقريبًا: أقل من ملّي في كتاب 21 سم

/** سطور الصفحة اللي على الشاشة: حتت السطر الواحد (الاسم جوه الجملة حتة لوحده) متجمّعة، والحروف اللي على القطع بنص كل حرف. */
const READ = () => {
  const leaf = document.querySelector('.leaf'), b = leaf.getBoundingClientRect(), n = (v) => v / b.width;
  const bits = [...leaf.querySelectorAll('text')].filter((t) => t.textContent.trim() && t.getBoundingClientRect().width > 0)
    .map((t) => ({ t: t.textContent.replace(/\s+/g, ' ').trim(), r: t.getBoundingClientRect(), z: parseFloat(getComputedStyle(t).fontSize) * (t.getScreenCTM().a) }));
  const rows = [];
  for (const x of bits) { const row = rows.find((l) => Math.abs(l[0].r.bottom - x.r.bottom) < 3); if (row) row.push(x); else rows.push([x]); }
  return rows.sort((p, q) => p[0].r.top - q[0].r.top).map((l) => {
    const left = Math.min(...l.map((x) => x.r.left)), right = Math.max(...l.map((x) => x.r.right));
    return { letters: l.map((x) => x.t).join('').replace(/\s/g, ''), x: n(left - b.left), y: n(l[0].r.top - b.top), w: n(right - left), z: n(l[0].z), mids: l.map((x) => n((x.r.left + x.r.right) / 2 - b.left)) };
  });
};
const sorted = (s) => [...s.replace(/\s/g, '')].sort().join('');

for (const [id, pages] of Object.entries(REF)) {
  test(`${id}: كل سطر مكان سطر البروتوتايب`, async ({ page }) => {
    const [product, kind, lang, a, b] = id.split('-'), letters = kind === 'open' ? a : 5, say = SAY[lang][kind === 'open' ? 'short' : b || a];
    await page.setViewportSize({ width: 1440, height: 900 });
    const { errors } = await openProduct(page, product, { lang });
    const step = (i) => page.locator('.quiz .qh').nth(i).click(), next = () => page.locator('.quiz .qn .btn').last().click(), put = (key, v) => page.locator(`[data-q="${key}"]`).fill(v), name = NAME[lang][letters];
    const steps = product === 'book' ? ['cover', 'city', 'friend', 'gift'] : ['lid', 'open', 'card'];
    if (product === 'book') {
      await page.getByRole('button', { name: a === 'f' ? /^(بنت|Girl)$|^A girl$/ : /^(ولد|Boy)$|^A boy$/ }).click();
      await put('cover', name); await next(); await put('city', say[0]); await next(); await put('friend', say[1]); await next(); await put('gift', say[2]); await put('from', say[3]);
    } else {
      await page.locator('.looks button').nth('abcd'.indexOf(kind === 'open' ? 'a' : kind)).click();
      await next(); await put('open', name); await next(); await put('card', say[2]); await put('from', say[3]);
    }
    for (const [i, key] of steps.entries()) {
      await step(i);
      const want = pages[key];
      if (!want) continue; // اسم الصاحب آخره 12 حرف: مقاس البروتوتايب للاسم الإنجليزي الأطول منه مالوش مقابل عند عميل
      if (want.cells) {
        await expect.poll(async () => (await page.evaluate(READ)).reduce((s, l) => s + l.mids.length, 0), { message: key }).toBe(want.cells.length);
        const got = (await page.evaluate(READ)).flatMap((l) => [...l.mids].sort((p, q) => p - q)), mids = [...want.cells].sort((p, q) => p[1] - q[1] || p[0] - q[0]).map((c) => c[0]);
        got.forEach((x, k) => expect.soft(Math.abs(x - mids[k]), `${key}: الحرف ${k + 1} في نص قطعته`).toBeLessThan(0.012));
        continue;
      }
      const find = (l, all) => all.find((x) => sorted(x.letters) === sorted(l.t));
      await expect.poll(async () => { const all = await page.evaluate(READ); return want.lines.filter((l) => !find(l, all)).map((l) => l.t); }, { message: `${key}: نفس السطور`, timeout: 6000 }).toEqual([]);
      const all = await page.evaluate(READ);
      for (const l of want.lines) {
        const o = find(l, all);
        for (const k of ['x', 'y', 'w', 'z']) expect.soft(Math.abs(o[k] - l[k]), `${key} «${l.t}» ${k}: ${o[k].toFixed(4)} والبروتوتايب ${l[k]}`).toBeLessThan(k === 'w' ? NEAR * 2 : NEAR);
      }
    }
    expect(errors).toEqual([]);
  });
}
