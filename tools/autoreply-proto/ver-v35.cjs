// v35 checks: vars (no stray, all filled), every keyword routes to its own item, modes resolve, no console errors
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; p.on('pageerror', (e) => errs.push(String(e.message || e))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('http://127.0.0.1:4391/full.html');
  await p.waitForFunction(() => window.IBPages && window.IBPages.current === 'autoreply' && document.querySelector('#pg-autoreply .ar-body'), null, { timeout: 30000 });
  const out = await p.evaluate(() => {
    const A = IBPages.all().autoreply.api; const R = A.rules(); const C = A.cat();
    const stray = []; const unfilled = []; const route = []; const noModes = [];
    const keyOf = (r) => r.kind + ':' + r.el + ':' + r.d;
    for (const r of R) {
      for (const t of [r.text, r.textEn]) { const s = A.strayVar(r, t); if (s) stray.push(r.to + ' «' + r.name + '» {' + s + '}'); }
      const v = A.sampleVars(r.to, r); const f = A.fill(r.text, v); const left = (f.match(/\{[^{}]+\}/g) || []); if (left.length) unfilled.push(r.to + ' «' + r.name + '» ' + left.join(' '));
      for (const k of r.keys.concat(r.keysEn)) { const m = A.match(r.to, k); if (!m) { route.push(r.to + ' «' + r.name + '» «' + k + '» → (nothing)'); continue; }
        const hit = R.find((x) => x.id === m.id); if (hit.id !== r.id && keyOf(hit) !== keyOf(r)) route.push(r.to + ' «' + r.name + '» «' + k + '» → «' + hit.name + '» (' + m.k + ')'); }
    }
    for (const [k, sp] of Object.entries(C.modes)) { if (sp.cat) { const st = window.IBNotifCatalog.statesOf(sp.cat[0], sp.cat[1], {}); if (!st || !st.filter((x) => x.id !== 'any').length) noModes.push(k); } }
    return { n: R.length, stray, unfilled, route, noModes };
  });
  console.log('items', out.n); console.log('stray', out.stray.length, out.stray.slice(0, 40)); console.log('unfilled', out.unfilled.length, out.unfilled.slice(0, 40));
  console.log('route', out.route.length); out.route.forEach((x) => console.log('  ' + x)); console.log('noModes', out.noModes); console.log('errors', errs.length, errs.slice(0, 5));
  await b.close();
})();
