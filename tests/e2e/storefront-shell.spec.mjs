// SF-008 · browser test v3 · on b16bfc7f · 2026-12-29 · its place in the repository:
// tests/e2e/storefront-shell.spec.mjs The shell as a visitor sees it and touches it: on a phone, a tablet and a wide
// screen, in both languages. The look is the prototype's (build.py and storefront.css) in the system's own colours;
// the measures come from the old site (docs/storefront/old-site). The parts are found by these names and no others:
// data-sf-offer · data-sf-copy · data-sf-said · data-sf-logo · data-sf-open · data-sf-drawer · data-sf-close ·
// data-sf-find · data-sf-mega (the line that opens) · data-sf-panel (what it opens) · data-sf-bottom ·
// data-sf-count="cart|wishlist".
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { serve } from '../../tools/storefront/serve.mjs';

const at = (f) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8'),
  old = JSON.parse(at('tests/fixtures/shell-2026-12.json'));
const token = (k) => {
  const h = at('app/css/app.css').match(new RegExp(`${k}:#([0-9a-f]{6})`, 'i'))[1];
  return `rgb(${[0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ')})`;
};
const WIDE = 1024, HOME = { en: '/', ar: '/ar/' }, q = (n) => `[data-sf-${n}]`;
let shell;
test.beforeAll(async () => {
  shell = await serve(0);
});
test.afterAll(() => shell?.close());
// what stands in the phone's menu where the wide one has «home»: four departments with their own pages (rule م5)
const HOMES = {
  en: {
    of: 'Home',
    lines: [['Furniture', 'furniture'], ['Textiles', 'textiles'], ['Kitchenware', 'kitchen-ware'], ['Kids', 'kids']],
  },
  ar: {
    of: 'مستلزمات المنزل',
    lines: [
      ['الأثاث', 'furniture-ar'],
      ['المفروشات', 'textiles'],
      ['أدوات المطبخ', '%d8%a7%d8%af%d9%88%d8%a7%d8%aa-%d9%85%d8%b7%d8%a8%d8%ae'],
      ['الأطفال', 'kids'],
    ],
  },
};
/** The lines under one list of the phone's menu: the wide menu's own, and the four in the place of «home». */
const linesUnder = (list, lang) => {
  const nav = old.menus[lang].nav, from = nav.findIndex((row) => row.d === 1 && row.to === list.to) + 1;
  const end = nav.findIndex((row, place) => place >= from && row.d <= 1);
  const four = HOMES[lang].lines.map(([label, at]) => ({ label, to: `${HOME[lang]}product-category/${at}/` }));
  let isHome = false;
  return nav.slice(from, end < 0 ? undefined : end).flatMap((row) => {
    if (row.d > 2) return isHome ? [] : [row];
    isHome = row.label === HOMES[lang].of && row.to === list.to;
    return isHome ? four : [row];
  });
};
/** Every request that leaves the shell is stopped here, and told: only the old site's pictures may be asked for. */
const open = async (page, path) => {
  page.sf = [];
  await page.route((u) => u.hostname !== 'localhost', (r) => {
    page.sf.push(r.request().url());
    return r.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="75" height="60"/>',
    });
  });
  await page.goto(`http://localhost:${shell.port}${path}`);
  await page.evaluate(() => document.fonts.ready);
};
const box = (page, sel) =>
  page.evaluate((s) => {
    const e = [...document.querySelectorAll(s)].find((x) =>
      x.checkVisibility() && x.getBoundingClientRect().height > 0
    );
    if (!e) return null;
    const { top, bottom, left, right, width, height } = e.getBoundingClientRect();
    return { top, bottom, left, right, width, height, mid: (top + bottom) / 2, centre: (left + right) / 2 };
  }, sel);
const seen = (sel) => `${sel} >> visible=true`;
const expanded = (page) =>
  page.evaluate((s) => {
    const e = document.querySelector(s);
    return e.getAttribute('aria-expanded') === 'true' || !!(e.closest('details')?.open);
  }, q('mega'));
/** What a finger or the keyboard can press, each once: a link, a button, a line that opens, a box to write in. */
const pressable = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('a,button,summary,input:not([type=hidden])')].filter((e) =>
      e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest('[inert]')
    ).map((e) => {
      const l = e.tagName === 'INPUT' ? e.closest('label') ?? e : e, r = l.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), bottom: r.bottom, what: e.outerHTML.slice(0, 90) };
    }).filter((r) => r.w > 0 && r.bottom > 0)
  );

/** What lies over what: two things to press that share a place, neither of them inside the other. */
const over = (page, root) =>
  page.evaluate((r) => {
    const all = [...document.querySelector(r).querySelectorAll('a,button,summary,input:not([type=hidden])')].filter((
        e,
      ) => e.checkVisibility({ visibilityProperty: true })
      ).map((e) => {
        let { left, right, top, bottom } = e.getBoundingClientRect();
        for (let p = e.parentElement; p; p = p.parentElement) {
          if (getComputedStyle(p).overflowY !== 'visible' && p !== document.body && p !== document.documentElement) {
            const c = p.getBoundingClientRect();
            left = Math.max(left, c.left);
            right = Math.min(right, c.right);
            top = Math.max(top, c.top);
            bottom = Math.min(bottom, c.bottom);
          }
        }
        return { e, b: { left, right, top, bottom } };
      }).filter((x) => x.b.right > x.b.left && x.b.bottom > x.b.top),
      out = [];
    for (const [i, x] of all.entries()) {
      for (const y of all.slice(i + 1)) {
        if (x.e.contains(y.e) || y.e.contains(x.e)) continue;
        const w = Math.min(x.b.right, y.b.right) - Math.max(x.b.left, y.b.left),
          h = Math.min(x.b.bottom, y.b.bottom) - Math.max(x.b.top, y.b.top);
        if (w > 2 && h > 2) out.push(`${x.e.textContent.trim().slice(0, 30)} × ${y.e.textContent.trim().slice(0, 30)}`);
      }
    }
    return out;
  }, root);
/** The arrow of a line, and the side its point is on: one drawing, no mark of the browser's own beside it. */
const arrows = (page, sel) =>
  page.evaluate((s) =>
    [...document.querySelectorAll(s)].filter((e) => e.checkVisibility()).map((e) => {
      const mark = getComputedStyle(e).display === 'list-item' && getComputedStyle(e).listStyleType !== 'none',
        svg = [...e.querySelectorAll('svg')],
        line = svg.at(-1)?.querySelector('path');
      if (mark || svg.length !== 1 || !line) {
        return `${e.textContent.trim()}: ${mark ? "the browser's mark too" : `${svg.length} drawings`}`;
      }
      const tip = line.getPointAtLength(line.getTotalLength() / 2).matrixTransform(line.getScreenCTM()),
        b = svg[0].getBoundingClientRect(),
        dx = tip.x - (b.left + b.right) / 2,
        dy = tip.y - (b.top + b.bottom) / 2;
      return Math.abs(dy) > Math.abs(dx) ? (dy > 0 ? 'down' : 'up') : dx > 0 ? 'right' : 'left';
    }), sel);

for (const [width, height] of [[390, 844], [820, 1180], [1440, 900]]) {
  for (const lang of ['en', 'ar']) {
    test.describe(`${width} · ${lang}`, () => {
      const wide = width >= WIDE, menus = old.menus[lang];
      test.use({ viewport: { width, height }, hasTouch: !wide });

      test("the look: the shop's colours, its logo and its letters, and the page starts near the top", async ({ page }) => {
        await open(page, HOME[lang]);
        const css = (sel, k) =>
          page.locator(sel).first().evaluate((e, p) => {
            while (e && p === 'background-color' && getComputedStyle(e)[p] === 'rgba(0, 0, 0, 0)') e = e.parentElement;
            return getComputedStyle(e)[p];
          }, k);
        expect([await css(q('offer'), 'background-color'), await css(`${q('copy')} *`, 'background-color')]).toEqual([
          token('--color-brand-default'),
          token('--color-text-gold'),
        ]);
        expect([token('--color-bg-layout'), token('--color-bg-base')]).toContain(await css('body', 'background-color'));
        expect(await css('body', 'color')).toBe(token('--color-text-primary'));
        const logo = page.locator(seen(`header ${q('logo')} img`));
        await expect(logo).toHaveCount(1);
        expect(
          await logo.evaluate((
            i,
          ) => [i.complete && i.naturalWidth > 0, new RegExp('^/_sf/logo-').test(new URL(i.src).pathname), !!i.alt]),
        ).toEqual([true, true, true]);
        const size = await logo.boundingBox();
        expect(size.width).toBeGreaterThanOrEqual(wide ? 150 : 118);
        expect(size.width / size.height).toBeCloseTo(157 / 26, 0);
        expect(await css('body', 'font-family')).toMatch(/^"?Cairo/);
        expect(
          await page.evaluate(() =>
            [...document.fonts].some((f) => f.family.includes('Cairo') && f.status === 'loaded')
          ),
        ).toBe(true);
        expect((await box(page, 'main')).top).toBeLessThanOrEqual(wide ? 224 : 124);
        expect(await page.locator('h1').evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeLessThanOrEqual(
          wide ? 40 : 28,
        );
        if (wide) {
          const m = `header a[href="${menus.member[0].to}"]`;
          expect([await css(m, 'background-color'), await css(m, 'color')]).toEqual([
            token('--color-brand-default'),
            token('--color-text-gold'),
          ]);
        }
      });

      test("the header is the old site's: one row on a phone, and four lines on a wide screen with the lists closed", async ({ page }) => {
        await open(page, HOME[lang]);
        const parts = wide
          ? [`header ${q('logo')}`, 'header form[role=search]', `header a[href$="/cart/"]`]
          : [q('open'), `header ${q('logo')}`, q('find'), `header a[href$="/cart/"]`];
        const row = [];
        for (const p of parts) row.push(await box(page, p));
        expect(row.every(Boolean)).toBe(true);
        for (const r of row) expect(Math.abs(r.mid - row[0].mid)).toBeLessThanOrEqual(6);
        const order = row.map((r) => (lang === 'ar' ? -r.centre : r.centre));
        expect(order).toEqual([...order].sort((a, b) => a - b));
        if (!wide) {
          expect(Math.abs(row[1].centre - width / 2)).toBeLessThanOrEqual(8);
          await expect(page.locator(q('mega'))).toBeHidden();
          return;
        }
        const lines = await page.locator('header nav').filter({ has: page.locator(q('mega')) }).evaluate((n) =>
          [...n.querySelectorAll('a,summary,button')].filter((e) => e.checkVisibility()).map((e) =>
            e.textContent.trim()
          ).filter(Boolean)
        );
        expect(lines).toEqual([...menus.nav.filter((x) => x.d === 0), ...menus.member].map((x) => x.label));
        await expect(page.locator(q('open'))).toBeHidden();
      });

      test('nothing scrolls sideways, every press has room for a finger and a name, and nothing is asked of another host', async ({ page }) => {
        await open(page, HOME[lang]);
        expect(
          await page.evaluate(() => {
            document.body.style.overflowX = 'visible';
            return document.documentElement.scrollWidth - document.documentElement.clientWidth;
          }),
        ).toBeLessThanOrEqual(0);
        const least = wide ? 24 : 44;
        expect((await pressable(page)).filter((r) => r.h < least || r.w < least)).toEqual([]);
        expect(
          await page.evaluate(() =>
            [...document.querySelectorAll('a,button,summary,input:not([type=hidden])')].filter((e) =>
              !(e.getAttribute('aria-label') || e.textContent.trim() || e.querySelector('img[alt]:not([alt=""])'))
            ).map((e) => e.outerHTML.slice(0, 90))
          ),
        ).toEqual([]);
        expect(
          await page.evaluate(() =>
            [...document.querySelectorAll('input:not([type=hidden])')].filter((e) =>
              parseFloat(getComputedStyle(e).fontSize) < 16
            ).length
          ),
        ).toBe(0); // under 16 an iPhone enlarges the page by itself
        await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
        await page.waitForTimeout(200);
        expect(page.sf.filter((u) => !u.startsWith(old.site + '/wp-content/uploads/'))).toEqual([]);
      });

      test('the offer: the code is copied by one press, and says so for two seconds', async ({ page, context }) => {
        await context.grantPermissions(['clipboard-read', 'clipboard-write']);
        await open(page, HOME[lang]);
        const said = page.locator(q('said')), word = lang === 'ar' ? 'اتنسخ' : 'Copied';
        await expect(page.locator('body')).not.toContainText(word);
        await page.locator(q('copy')).click();
        await expect(said).toBeVisible();
        await expect(said).toContainText(word);
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(menus.offer.code);
        expect(await said.evaluate((e) => !!e.closest('[role=status],[aria-live=polite]'))).toBe(true);
        await page.waitForTimeout(1200);
        await expect(said).toContainText(word);
        await expect(page.locator('body')).not.toContainText(word, { timeout: 2500 });
      });

      test('the header leaves room going down and comes back going up, and the page does not jump', async ({ page }) => {
        await page.addInitScript(() => {
          window.jump = 0;
          new PerformanceObserver((l) => {
            for (const e of l.getEntries()) window.jump += e.value;
          }).observe({ type: 'layout-shift', buffered: true });
        });
        await open(page, HOME[lang]);
        await page.evaluate(() => {
          document.querySelector('main').style.minHeight = '3000px';
        });
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        await page.evaluate(() => {
          window.jump = 0;
        });
        const shown = async () => Math.max(0, (await box(page, 'header')).bottom),
          go = async (to) => {
            for (let i = 0; i < 8; i += 1) {
              await page.evaluate((d) => scrollBy(0, d), to / 8);
              await page.waitForTimeout(16);
            }
            await page.waitForTimeout(350);
          };
        await go(1200);
        expect(await shown()).toBeLessThanOrEqual(60);
        await go(-240);
        const back = await box(page, wide ? 'header form[role=search]' : q('open'));
        expect(back.top).toBeGreaterThanOrEqual(0);
        expect(back.bottom).toBeLessThanOrEqual(wide ? 224 : 64);
        expect(await page.evaluate(() => window.jump)).toBeLessThan(0.02);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        expect(
          await page.locator('header').first().evaluate((e) =>
            getComputedStyle(e).transitionDuration.split(',').every((t) => parseFloat(t) <= 0.01)
          ),
        ).toBe(true);
      });

      test('the counts of the cart and the wishlist: nothing at zero, and the number the page is told', async ({ page }) => {
        await open(page, HOME[lang]);
        const all = page.locator('[data-sf-count]'),
          tell = (d) => page.evaluate((x) => document.dispatchEvent(new CustomEvent('sf:count', { detail: x })), d);
        expect(await all.count()).toBeGreaterThanOrEqual(2);
        for (const c of await all.all()) await expect(c).toBeHidden();
        await tell({ cart: 3, wishlist: 1 });
        await expect(page.locator(seen('[data-sf-count="cart"]')).first()).toHaveText('3');
        await expect(page.locator(seen('[data-sf-count="wishlist"]')).first()).toHaveText('1');
        await tell({ cart: 0 });
        await expect(page.locator(seen('[data-sf-count="cart"]'))).toHaveCount(0);
        await expect(page.locator(seen('[data-sf-count="wishlist"]')).first()).toHaveText('1');
      });

      if (wide) {
        test('the shop-by list: over the page and not in it, four lists side by side, by a press, by the keyboard and by the pointer', async ({ page }) => {
          await open(page, HOME[lang]);
          const opener = page.locator(q('mega')).first(),
            press = async () =>
              (await opener.evaluate((e) => e.tagName)) === 'DETAILS' ? opener.locator('summary').first() : opener,
            top = await press(),
            panel = page.locator(q('panel')).first(),
            tall = (await box(page, 'header')).height;
          await expect(panel).toBeHidden();
          await top.click();
          await expect(panel).toBeVisible();
          expect(await expanded(page)).toBe(true);
          expect(Math.abs((await box(page, 'header')).height - tall)).toBeLessThanOrEqual(1);
          const first = menus.nav.findIndex((x) => x.d === 0 && menus.nav[menus.nav.indexOf(x) + 1]?.d === 1),
            under = (i) => {
              const out = [];
              for (let k = i + 1; k < menus.nav.length && menus.nav[k].d > menus.nav[i].d; k += 1) out.push(k);
              return out;
            };
          const four = under(first).filter((k) => menus.nav[k].d === 1),
            link = (x) => panel.locator(`a[href="${x.to}"]`).filter({ hasText: x.label });
          for (const [n, k] of four.entries()) {
            const mine = under(k).map((i) => menus.nav[i]),
              rest = four.filter((o) => o !== k).flatMap((o) => under(o)).map((i) => menus.nav[i]).filter((x) =>
                !mine.some((y) => y.to === x.to) && !four.some((o) => menus.nav[o].to === x.to)
              );
            const name = panel.getByText(menus.nav[k].label, { exact: true }).first();
            if (n) await (n % 2 ? name.hover() : name.click());
            for (const x of mine) await expect(link(x).first(), `${menus.nav[k].label} › ${x.label}`).toBeVisible();
            for (const x of rest) await expect(link(x).first(), `${x.label} belongs to another list`).toBeHidden();
            const own = panel.locator(`a[href="${menus.nav[k].to}"]`);
            expect(
              await own.evaluateAll((l) => l.some((e) => e.checkVisibility())),
              `${menus.nav[k].label}: its own page`,
            ).toBe(true);
            const heads = mine.filter((x, i) => mine[i + 1]?.d > x.d);
            if (heads.length > 1) {
              const xs = [];
              for (const h of heads) xs.push(Math.round((await link(h).first().boundingBox()).x));
              expect(new Set(xs).size, 'a column for every heading').toBe(heads.length);
            }
          }
          await page.keyboard.press('Escape');
          await expect(panel).toBeHidden();
          expect(await expanded(page)).toBe(false);
          expect(await page.evaluate((s) => !!document.activeElement.closest(s), q('mega'))).toBe(true);
          await page.keyboard.press('Enter');
          await expect(panel).toBeVisible();
          await page.mouse.click(width / 2, height - 20);
          await expect(panel).toBeHidden();
        });
      }

      if (!wide) {
        test('the drawer: four ways out, the keyboard stays in it and comes back to its button, the page behind stands still, and Back is not spent', async ({ page }) => {
          await open(page, HOME[lang === 'ar' ? 'en' : 'ar']);
          const from = page.url();
          await page.goto(`http://localhost:${shell.port}${HOME[lang]}`);
          await page.evaluate(() => {
            document.querySelector('main').style.minHeight = '2000px';
            scrollTo(0, 300);
          });
          await page.waitForTimeout(300);
          await page.evaluate(() => scrollTo(0, 260));
          await page.waitForTimeout(300);
          const here = page.url(),
            btn = page.locator(q('open')),
            drawer = page.locator(q('drawer')),
            panel = page.locator(`${q('drawer')} ${q('close')}`),
            focused = () => page.evaluate((s) => !!document.activeElement.closest(s), q('drawer')),
            y = () => page.evaluate(() => scrollY),
            was = await y();
          const shut = async (how, n) => {
            await expect(panel, n).toBeHidden();
            expect(await page.evaluate((s) => document.activeElement.matches(s), q('open')), `${n}: back on its button`)
              .toBe(true);
            expect([page.url(), await y()], n).toEqual([here, was]);
          };
          await btn.click();
          await expect(panel).toBeVisible();
          expect(await focused()).toBe(true);
          expect(
            await drawer.evaluate((e) =>
              (e.getAttribute('role') ?? (e.tagName === 'DIALOG' ? 'dialog' : '')) + ' ' +
              !!e.getAttribute('aria-label')
            ),
          ).toBe('dialog true');
          for (let i = 0; i < 40; i += 1) {
            await page.keyboard.press(i < 34 ? 'Tab' : 'Shift+Tab');
            if (!(await focused())) {
              expect(
                await page.evaluate(() => document.activeElement === document.body),
                'the keyboard is on the page behind',
              ).toBe(true);
            }
          }
          await page.mouse.move(width / 2, height - 60);
          await page.mouse.wheel(0, 700);
          await page.waitForTimeout(250);
          expect(await y(), 'the page behind stands still').toBe(was);
          await panel.click();
          await shut('', '✕');
          await btn.click();
          await page.keyboard.press('Escape');
          await shut('', 'Escape');
          await btn.click();
          await expect(panel).toBeVisible();
          await page.goBack();
          await shut('', 'Back');
          await btn.click();
          await expect(panel).toBeVisible();
          await page.mouse.click(lang === 'ar' ? 6 : width - 6, height / 2);
          await shut('', 'a press outside');
          await page.waitForTimeout(150);
          await page.goBack();
          expect(page.url(), 'one Back leaves the page, however many times the drawer was opened').toBe(from);
        });
      }

      if (!wide) {
        test("the drawer's lines: the first list is open, one is open at a time, its own page first, and a press on a line goes there", async ({ page }) => {
          await open(page, HOME[lang]);
          await page.locator(q('open')).click();
          const drawer = page.locator(q('drawer')),
            shown = () =>
              drawer.evaluate((d) =>
                [...d.querySelectorAll('a')].filter((e) => e.checkVisibility()).map((e) => e.getAttribute('href'))
              );
          const closed = await shown(),
            lists = menus.drawer.filter((x) => menus.nav.some((n) => n.d === 1 && n.to === x.to));
          expect(lists.length).toBe(4);
          expect(closed).toEqual(expect.arrayContaining(
            menus.drawer.filter((x) => !lists.includes(x) && !/^(English|العربية)$/.test(x.label)).map((x) => x.to),
          ));
          expect(
            await drawer.locator('a[hreflang]').evaluateAll((l) => l.map((e) => e.getAttribute('href'))),
          ).toEqual([HOME[lang === 'ar' ? 'en' : 'ar']]);
          // «shop by category» is open when the menu comes, and one group at the top is open at a time (rule م5)
          const groups = drawer.locator('details[name]'),
            opened = () =>
              groups.evaluateAll((all) =>
                all.filter((one) => one.open).map((one) => one.querySelector('summary').textContent.trim())
              );
          await expect(groups).toHaveCount(4);
          expect(await opened()).toEqual([lists[0].label]);
          for (const x of lists) {
            const line = drawer.getByText(x.label, { exact: true }).first();
            if (x !== lists[0]) await line.click();
            expect(await opened(), 'the others are closed').toEqual([x.label]);
            const group = groups.nth(lists.indexOf(x)), kids = linesUnder(x, lang);
            const more = await group.locator('a:visible').evaluateAll((all) =>
              all.map((one) => one.getAttribute('href'))
            );
            expect(more[0], `${x.label}: its own page first`).toBe(x.to);
            expect(more, x.label).toEqual(expect.arrayContaining(kids.map(({ to }) => to)));
            const words = await group.innerText();
            for (const { label } of kids) expect(words, `${x.label} › ${label}`).toContain(label);
          }
          const last = drawer.getByText(lists.at(-1).label, { exact: true }).first();
          await last.click();
          expect(await opened(), 'closes again').toEqual([]);
          const go = drawer.locator(`a[href="${menus.drawer.at(-1).to}"]`).first();
          await go.click();
          await page.waitForURL((u) => u.pathname === menus.drawer.at(-1).to);
          await expect(page.locator(`${q('drawer')} ${q('close')}`)).toBeHidden();
        });
      }

      if (!wide) {
        test('the bar at the bottom: four places with a picture and a word, always there, and nothing of the page under it; the search opens where the thumb asks', async ({ page }) => {
          await open(page, HOME[lang]);
          const bar = page.locator(q('bottom')), b = await box(page, q('bottom'));
          expect(Math.abs(b.bottom - height)).toBeLessThanOrEqual(1);
          expect(b.height).toBeGreaterThanOrEqual(56);
          expect(b.height).toBeLessThanOrEqual(68);
          expect(
            await bar.locator('a').evaluateAll((l) =>
              l.map((e) => [e.getAttribute('href'), !!e.querySelector('svg,img'), e.innerText.trim().length > 0])
            ),
          ).toEqual(menus.bottom.map((x) => [x.to, true, true]));
          expect(
            new Set(await bar.locator('svg').evaluateAll((l) => l.map((e) => e.innerHTML))).size,
            'four drawings, not one twice',
          ).toBe(4);
          await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
          await page.waitForTimeout(300);
          expect((await box(page, 'footer')).bottom).toBeLessThanOrEqual((await box(page, q('bottom'))).top + 1);
          await page.evaluate(() => scrollTo(0, 0));
          await page.waitForTimeout(300);
          await page.locator(q('find')).click();
          const field = page.locator(seen('header input[name=s]'));
          await expect(field).toBeVisible();
          await expect(field).toBeFocused();
          await field.fill(lang === 'ar' ? 'مرايا' : 'mirror');
          await page.keyboard.press('Enter');
          await page.waitForURL((u) =>
            u.pathname === HOME[lang] && u.searchParams.get('post_type') === 'product' &&
            u.searchParams.get('s') === (lang === 'ar' ? 'مرايا' : 'mirror')
          );
        });
      }

      test('nothing lies over anything, and an arrow points the way the page reads: at rest, and with every list open', async ({ page }) => {
        await open(page, HOME[lang]);
        expect([await over(page, 'header'), await over(page, 'footer'), await over(page, q('bottom'))]).toEqual([
          [],
          [],
          [],
        ]);
        const side = lang === 'ar' ? 'left' : 'right';
        if (wide) {
          await page.locator('header summary').first().click();
          expect(await over(page, q('panel'))).toEqual([]);
          const four = await arrows(page, `${q('panel')} summary`);
          expect(four).toEqual([side, side, side, side]);
          return;
        }
        await page.locator(q('open')).click();
        const lines = page.locator(`${q('drawer')} summary`), n = await lines.count();
        expect(await arrows(page, `${q('drawer')} summary`)).toEqual(Array(n).fill(side));
        for (let i = 0; i < n; i += 1) {
          const line = lines.nth(i);
          await line.click();
          await page.waitForTimeout(220);
          const s = await line.boundingBox(),
            d = await page.locator(q('drawer')).boundingBox(),
            kids = await line.evaluate((e) =>
              [...e.parentElement.querySelectorAll('a')].filter((a) => a.checkVisibility()).map((a) => {
                const b = a.getBoundingClientRect();
                return { top: b.top, width: b.width };
              })
            );
          expect(kids.length).toBeGreaterThan(1);
          expect(
            kids.filter((k, j) =>
              k.top < s.y + s.height - 1 || k.width < d.width * 0.6 || (j && k.top < kids[j - 1].top + 40)
            ),
            'each under its line, one under the other',
          ).toEqual([]);
          expect((await arrows(page, `${q('drawer')} summary`))[i]).toBe('down');
        }
        expect(await over(page, q('drawer')), 'the four of them open at once').toEqual([]);
      });

      test('the page begins where the header ends, with an offer or without one; a header that is out of the way comes back for the keyboard', async ({ page }) => {
        await open(page, HOME[lang]);
        const gap = async () => Math.abs((await box(page, 'main')).top - (await box(page, 'header')).bottom);
        expect(await gap()).toBeLessThanOrEqual(1);
        await page.locator(q('offer')).evaluate((e) => e.remove());
        expect(await gap()).toBeLessThanOrEqual(1);
        await page.evaluate(() => {
          document.querySelector('main').style.minHeight = '3000px';
        });
        for (const y of [100, 300, 600, 900]) {
          await page.evaluate((v) => scrollTo(0, v), y);
          await page.waitForTimeout(60);
        }
        await page.waitForTimeout(250);
        await page.locator(`header ${q('logo')}`).first().focus();
        await page.waitForTimeout(300);
        expect((await box(page, `header ${q('logo')}`)).top).toBeGreaterThanOrEqual(0);
      });

      test("the words are drawn by the shop's own letters, every sign its names and titles use", async ({ page }) => {
        await open(page, HOME[lang]);
        expect(
          await page.evaluate(async () => {
            const signs = [...'’‘“”é–—…×•·aA9ضغك؟،'], c = document.createElement('canvas').getContext('2d');
            await Promise.all([400, 700].map((w) => document.fonts.load(`${w} 64px Cairo`, signs.join(''))));
            const wide = (ch, other) => {
              c.font = `700 64px Cairo, ${other}`;
              return c.measureText(ch).width;
            };
            return signs.filter((ch) => wide(ch, 'monospace') !== wide(ch, 'serif'));
          }),
        ).toEqual([]);
      });

      test('a page that is not there has its search in sight; a press beside an open list is not lost', async ({ page }) => {
        await open(page, `${HOME[lang]}there-is-no-such-page/`);
        const field = page.locator('main input[name=s]');
        await expect(field).toBeVisible();
        await field.fill('x');
        await field.press('Enter');
        await page.waitForURL((u) => u.searchParams.get('s') === 'x');
        await open(page, HOME[lang]);
        const cart = page.locator(seen('header a[href$="/cart/"]'));
        if (wide) await page.locator('header summary').first().click();
        else {
          const find = page.locator(q('find')), box2 = page.locator('header input[name=s]');
          await find.click();
          await expect(box2).toBeVisible();
          await find.click();
          await expect(box2).toBeHidden();
          await find.click();
          await page.keyboard.press('Escape');
          await expect(box2).toBeHidden();
          expect(await find.evaluate((e) => e === document.activeElement)).toBe(true);
        }
        const here = page.url();
        await cart.click();
        if (!wide) return page.waitForURL((u) => u.pathname.endsWith('/cart/'));
        // on a wide screen the bag opens beside the page (brief-SF-016), and the page stays
        await expect(page.locator(q('cart-drawer'))).toBeVisible();
        expect(page.url()).toBe(here);
      });

      test("the footer: the logo, the shop's words, the five pages in their pictures, the two posts, and the two lists", async ({ page }) => {
        await open(page, HOME[lang]);
        const f = page.locator('footer');
        await expect(f.locator(`${q('logo')} img`)).toBeVisible();
        await expect(f).toContainText(menus.said);
        expect(
          await f.locator('a[aria-label]').evaluateAll((l) =>
            l.filter((e) => /facebook|instagram|youtube|linkedin|tiktok/.test(e.href)).map((
              e,
            ) => [!!e.querySelector('svg'), e.innerText.trim(), Math.round(e.getBoundingClientRect().width)])
          ),
        ).toEqual(menus.social.map(() => [true, '', expect.any(Number)]));
        expect(await f.locator('img[loading=lazy]').count()).toBe(menus.posts.length);
        const cols = [];
        for (const l of menus.lists) {
          cols.push(await f.getByRole('heading', { name: l.title, exact: true }).boundingBox());
        }
        expect(Math.abs(cols[0].y - cols[1].y), 'side by side').toBeLessThanOrEqual(4);
        await expect(page.locator(q('bottom')))[wide ? 'toBeHidden' : 'toBeVisible']();
      });
    });
  }
}

test('with no script at all, every line of the shop-by list is still a press away', async ({ browser }) => {
  const c = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } }),
    page = await c.newPage();
  await page.route((u) => u.hostname !== 'localhost', (r) => r.abort());
  await page.goto(`http://localhost:${shell.port}/`);
  const nav = page.locator('header nav').filter({ has: page.locator(q('mega')) }),
    got = new Set(),
    look = async () => {
      for (
        const h of await nav.locator('a >> visible=true').evaluateAll((l) => l.map((e) => e.getAttribute('href')))
      ) got.add(h);
    };
  await look();
  const lines = nav.locator('summary');
  expect(await lines.count()).toBeGreaterThan(0);
  await lines.first().click();
  await look();
  for (let i = 1; i < await lines.count(); i += 1) {
    if (await lines.nth(i).isVisible()) {
      await lines.nth(i).click();
      await look();
    }
  }
  expect(old.menus.en.nav.map((x) => x.to).filter((t) => !got.has(t))).toEqual([]);
  await c.close();
});
