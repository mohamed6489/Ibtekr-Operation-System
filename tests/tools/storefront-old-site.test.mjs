// The old site as it was measured (package storefront-0, outputs 2 and 3): the pictures and the numbers are whole, what is
// missing is named, and nothing private is in any file of the package.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LANGS, SCREENS, WIDTHS, gridOf, isTracker, matrix } from '../../tools/storefront/pages.mjs';
import { FIVE, middle, missingOf, numbersOf } from '../../tools/storefront/perf.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), read = (f) => readFileSync(root + f, 'utf8');
const SHOTS = 'docs/storefront/old-site/';

test('the matrix: six screens, three widths, two languages', () => {
  const m = matrix(); assert.equal(m.length, 36); assert.equal(new Set(m.map((x) => x.file)).size, 36);
  assert.deepEqual([SCREENS.length, WIDTHS, LANGS], [6, [390, 820, 1440], ['ar', 'en']]); assert.ok(m.every((x) => x.lang === 'ar' === new URL(x.url).pathname.startsWith('/ar/')));
  assert.ok(isTracker('https://www.google-analytics.com/g/collect?v=2')); assert.ok(!isTracker('https://ibtekr.club/wp-content/uploads/a.webp'));
});

test('the pictures: every one that is listed is here as it was taken, and the missing ones are named', () => {
  const j = JSON.parse(read(SHOTS + 'shots.json')), readme = read(SHOTS + 'README.md');
  assert.equal(j.wanted, 36); assert.equal(j.have + j.missing.length, 36); assert.equal(j.shots.length, j.have); assert.equal(j.have, 24);
  assert.ok(j.missing.every((k) => /^(checkout|thanks)-/.test(k)), 'only what needs a cart or an order is missing');
  for (const s of j.shots) {
    assert.equal(s.status, 200); assert.equal(s.files.length, 2);
    for (const f of s.files) { const b = readFileSync(root + SHOTS + f.file); assert.equal(createHash('sha256').update(b).digest('hex'), f.sha256, f.file); assert.equal(b.toString('latin1', 8, 12), 'WEBP'); assert.ok(readme.includes(f.file), f.file); }
  }
  assert.deepEqual(readdirSync(root + SHOTS).filter((f) => f.endsWith('.webp')).sort(), j.shots.flatMap((s) => s.files.map((f) => f.file)).sort());
  assert.equal(readme, gridOf(j.shots, { base: j.site, day: j.taken, missing: j.missing.length }));
});

test('the numbers: each measured page has all of them, from three runs', () => {
  const p = JSON.parse(read('tests/fixtures/perf-2026-12.json'));
  assert.match(p.network, /Slow 4G/); assert.deepEqual(p.missing, ['checkout ar', 'checkout en']); assert.equal(p.rows.length + p.missing.length, FIVE.length * 2);
  for (const r of p.rows) {
    assert.equal(r.runs, 3); assert.equal(r.all_lcp_ms.length, 3); assert.ok(r.all_lcp_ms.includes(r.lcp_ms), `${r.screen} ${r.lang}: the middle run is one of the three`);
    for (const k of ['weight_kb', 'requests', 'lcp_ms', 'cls', 'inp_ms', 'ttfb_ms']) assert.ok(Number.isFinite(r[k]), `${r.screen} ${r.lang}: ${k}`);
    for (const k of ['performance', 'accessibility', 'best-practices', 'seo']) assert.ok(r.scores[k] >= 0 && r.scores[k] <= 100, k);
  }
  assert.deepEqual(missingOf([{ screen: 'home', lang: 'ar' }]).slice(0, 2), ['home en', 'category ar']);
});

test('one Lighthouse result → our numbers; the middle run is a whole run', () => {
  const n = numbersOf({ audits: { 'total-byte-weight': { numericValue: 819200 }, 'network-requests': { details: { items: [{ url: 'https://a/' }, { url: 'data:image/svg+xml,x' }, { url: 'https://b/' }] } }, 'largest-contentful-paint': { numericValue: 2704.4 }, 'cumulative-layout-shift': { numericValue: 0.01234 } }, categories: { performance: { score: 0.949 }, seo: { score: null } } });
  assert.deepEqual([n.weight_kb, n.requests, n.lcp_ms, n.cls, n.scores, n.tbt_ms], [800, 2, 2704, 0.012, { performance: 95, seo: null }, null]);
  const runs = [{ lcp_ms: 3, weight_kb: 1 }, { lcp_ms: 1, weight_kb: 9 }, { lcp_ms: 2, weight_kb: 5 }]; assert.deepEqual(middle(runs), runs[2]);
});

test('no phone, mail address or key in any file of the package', () => {
  const walk = (p) => (statSync(root + p).isDirectory() ? readdirSync(root + p).flatMap((f) => walk(p + '/' + f)) : [p]);
  const files = [...walk('tools/storefront'), ...walk('docs/storefront'), ...walk('tests/fixtures/ledger'), ...readdirSync(root + 'tests/fixtures').filter((f) => /^(urls|redirects|perf)-/.test(f)).map((f) => 'tests/fixtures/' + f), 'docs/superpowers/plans/2026-12-28-storefront-0.md'].filter((f) => !f.endsWith('.webp') && existsSync(root + f));
  assert.ok(files.length > 12);
  const bad = [];
  for (const f of files) {
    const t = read(f).replace(/%[0-9a-f]{2}/gi, (x) => x.toLowerCase()); let plain = t; try { plain = decodeURIComponent(t.replace(/%(?![0-9a-f]{2})/g, '%25')); } catch { /* read as it is */ }
    const latin = plain.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)); // an Egyptian mobile in any digits, alone
    if (/(?<![\dA-Za-z.])(?:\+?20|0)?1[0125]\d{8}(?!\d)/.test(latin)) bad.push(`${f}: a phone`);
    for (const m of plain.match(/[\w.+-]+@[\w-]+\.[a-z]{2,}/gi) ?? []) if (!/@(example\.com|playwright)/.test(m)) bad.push(`${f}: ${m.replace(/^[^@]+/, '…')}`);
    if (/\b(ck|cs)_[0-9a-f]{20,}|\beyJ[\w-]{20,}|\bsk-[\w-]{20,}|\bsb_secret_|-----BEGIN/.test(t)) bad.push(`${f}: a key`);
  }
  assert.deepEqual(bad, []);
});
