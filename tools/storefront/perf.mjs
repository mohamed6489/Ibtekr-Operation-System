// How fast the live site is today, page by page (package storefront-0, output 3): Lighthouse's mobile run on its simulated
// Slow 4G (150 ms round trip, 1.6 Mbps, a 4× slower processor), the median of three runs, plus INP from real taps. The new
// site is measured with the same command, so the two tables compare like with like.
//
//   npm i --prefix <dir> lighthouse
//   LIGHTHOUSE_DIR=<dir> CHROME_PATH=/opt/pw-browsers/chromium node tools/storefront/perf.mjs --out <file.json> [--only home,product] [--runs 3] [--base https://…]
//
// Reads pages only: nothing is added to a cart. Requests to the ad and analytics hosts (pages.mjs) are blocked, so a run is
// not counted as a visit — which also means their own weight is not in these numbers.
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SCREENS, LANGS, SITE, TRACKERS } from './pages.mjs';

const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; };
const round = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? Number(v.toFixed(d)) : null);

/** The taps INP is measured on, per screen: menus, search, filters and the gallery — none of them writes anything. */
export const TAPS = {
  all: ['.dgwt-wcas-search-icon', '.js-dgwt-wcas-om-return', '.wd-toolbar-link a'],
  category: ['.wd-close-side', '.wd-toolbar-sidebar a', '.wd-close-side'],
  product: ['.wd-close-side', '.woocommerce-product-gallery .wd-btn-arrow.wd-next', '.variations .wd-swatch:not(.wd-active)', '.wd-accordion-title.tab-title-reviews'],
};

/** The five pages the budget is written for; the ones not measured are named in the file, never left out silently. */
export const FIVE = ['home', 'category', 'product', 'cart', 'checkout'];
export const missingOf = (rows) => FIVE.flatMap((s) => LANGS.map((l) => `${s} ${l}`)).filter((k) => !rows.some((r) => `${r.screen} ${r.lang}` === k));

/** One Lighthouse result → the numbers the budget is written in. */
export function numbersOf(lhr) {
  const a = lhr.audits, ms = (k) => round(a[k]?.numericValue), kb = (v) => round(v / 1024);
  const byType = Object.fromEntries((a['resource-summary']?.details?.items ?? []).map((x) => [x.resourceType, { kb: kb(x.transferSize), requests: x.requestCount }]));
  const reqs = (a['network-requests']?.details?.items ?? []).filter((r) => /^https?:/.test(r.url)); // data: urls are not requests
  return {
    weight_kb: kb(a['total-byte-weight']?.numericValue ?? 0), requests: reqs.length,
    ttfb_ms: ms('server-response-time'), fcp_ms: ms('first-contentful-paint'), lcp_ms: ms('largest-contentful-paint'), cls: round(a['cumulative-layout-shift']?.numericValue, 3),
    tbt_ms: ms('total-blocking-time'), speed_index_ms: ms('speed-index'),
    scores: Object.fromEntries(Object.entries(lhr.categories).map(([k, c]) => [k, c.score == null ? null : Math.round(c.score * 100)])),
    by_type: byType, dom_nodes: round(a['dom-size-insight']?.numericValue ?? a['dom-size']?.numericValue),
  };
}

/** The middle run by LCP (ties by weight): one whole run, not a number from each. */
export function middle(runs) {
  const s = [...runs].sort((x, y) => (x.lcp_ms - y.lcp_ms) || (x.weight_kb - y.weight_kb));
  return s[Math.floor((s.length - 1) / 2)];
}

async function main() {
  const dir = resolve(process.env.LIGHTHOUSE_DIR || '.'), out = arg('out'), runs = Number(arg('runs', 3)), base = arg('base', SITE);
  const only = (arg('only', '') || '').split(',').filter(Boolean);
  if (!out) { console.error('perf: --out <file.json> is required'); process.exit(2); }
  const from = (p) => import(pathToFileURL(join(dir, 'node_modules', p)).href);
  const { default: lighthouse, startFlow } = await from('lighthouse/core/index.js');
  const { default: puppeteer } = await from('puppeteer-core/lib/puppeteer/puppeteer-core.js');
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH, headless: true, args: ['--no-sandbox'] });
  const port = Number(new URL(browser.wsEndpoint()).port);
  const blocked = TRACKERS.map((t) => `*${t}*`);
  const rows = [];
  try {
    for (const s of SCREENS.filter((x) => (only.length ? only.includes(x.key) : !x.needs || x.key === 'cart'))) {
      for (const lang of LANGS) {
        const url = base + s[lang];
        await (await fetch(url)).text(); // the page cache is warm, as it is for a visitor
        const got = [];
        let version = null;
        for (let i = 0; i < runs; i++) {
          const r = await lighthouse(url, { port, logLevel: 'error', blockedUrlPatterns: blocked, onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'] });
          if (r?.lhr?.runtimeError) throw new Error(`${url}: ${r.lhr.runtimeError.code}`);
          version = r.lhr.lighthouseVersion;
          got.push({ ...numbersOf(r.lhr), final_url: r.lhr.finalDisplayedUrl });
        }
        const page = await browser.newPage();
        const flow = await startFlow(page, { flags: { blockedUrlPatterns: blocked, logLevel: 'error' } });
        await flow.navigate(url);
        await flow.startTimespan();
        let taps = 0;
        for (const sel of [...TAPS.all, ...(TAPS[s.key] ?? [])]) {
          const el = await page.evaluateHandle((q) => [...document.querySelectorAll(q)].find((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }) ?? null, sel);
          if (!el.asElement()) continue;
          try { await el.asElement().tap(); taps++; await new Promise((ok) => setTimeout(ok, 1200)); } catch { /* covered or gone: the next tap */ }
        }
        await flow.endTimespan();
        const span = (await flow.createFlowResult()).steps[1].lhr.audits;
        await page.close();
        const row = { screen: s.key, lang, url, empty_cart: s.key === 'cart' || undefined, runs: got.length, ...middle(got), inp_ms: round(span['interaction-to-next-paint']?.numericValue), inp_taps: taps, all_lcp_ms: got.map((g) => g.lcp_ms) };
        rows.push(row);
        console.log(`${s.key} ${lang}: ${row.weight_kb} KB · ${row.requests} req · LCP ${row.lcp_ms} · CLS ${row.cls} · INP ${row.inp_ms} (${taps} taps) · perf ${row.scores.performance}`);
        writeFileSync(out, JSON.stringify({ taken: new Date().toISOString(), lighthouse: version, network: 'Slow 4G (simulated: 150 ms RTT, 1.6 Mbps, CPU ×4)', site: base, missing: missingOf(rows), rows }, null, 2) + '\n');
      }
    }
  } finally { await browser.close(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
