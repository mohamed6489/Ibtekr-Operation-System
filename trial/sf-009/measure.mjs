// the saved page, drawn with its own styles and no script at all: the numbers of its blocks. node measure.mjs <en|ar> <width>
import { createRequire } from 'node:module'; import { readFileSync } from 'node:fs';
const [lang, width] = [process.argv[2], Number(process.argv[3])]; const { chromium } = createRequire('/home/user/Ibtekr-Operation-System/')('playwright');
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }), c = await b.newContext({ javaScriptEnabled: false, viewport: { width, height: width === 390 ? 844 : 1000 }, ignoreHTTPSErrors: false }), p = await c.newPage(); let n = 0;
await p.route('**/*', (r) => { const u = new URL(r.request().url()); if (u.protocol === 'data:') return r.continue(); if (u.host === 'ibtekr.club' && u.pathname === '/__saved') return r.fulfill({ contentType: 'text/html', body: readFileSync(`home-${lang}.html`, 'utf8').replace(/data-lazy-src(set)?=/g, 'src$1=').replace(/src="data:image\/svg[^"]*"/g, '') }); if (u.host === 'ibtekr.club' && /\.(css|woff2?|ttf)$/.test(u.pathname)) { n += 1; return r.continue(); } return r.abort(); });
await p.goto('https://ibtekr.club/__saved', { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(500);
const out = await p.evaluate(() => {
  const px = (v) => Math.round(parseFloat(v) * 10) / 10, R = (e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.left)},${Math.round(r.top + scrollY)} ${Math.round(r.width)}×${Math.round(r.height)}`; };
  const T = (e) => { const s = getComputedStyle(e); return `${px(s.fontSize)}/${s.lineHeight === 'normal' ? 'n' : px(s.lineHeight)} w${s.fontWeight} ${s.color.replace(/rgba?\(|\)/g, '')} ${s.textTransform === 'none' ? '' : s.textTransform} ${s.letterSpacing === 'normal' ? '' : 'ls' + s.letterSpacing} ${s.textAlign}`; };
  const B = (e) => { const s = getComputedStyle(e); return `bg ${s.backgroundColor.replace(/rgba?\(|\)/g, '')} pad ${s.padding} rad ${s.borderRadius} bor ${s.borderTopWidth} ${s.borderTopColor.replace(/rgba?\(|\)/g, '')}`; };
  const root = document.querySelector('[data-elementor-type="wp-page"]'), lines = [];
  for (const top of [...root.querySelectorAll('.e-parent')].filter((e) => !e.parentElement.closest('.e-parent'))) {
    if (!top.checkVisibility()) continue; const s = getComputedStyle(top); lines.push(`# ${top.dataset.id} ${R(top)} bg ${s.backgroundColor.replace(/rgba?\(|\)/g, '')} pad ${s.padding} mar ${s.margin} gap ${s.gap}`);
    for (const e of top.querySelectorAll('.elementor-heading-title,.wd-entities-title,.title,h3,h4,.elementor-widget-text-editor p,.elementor-button,.price,.wd-nav-link,.wd-text-block p,.wd-post-date,.wd-post-cat a,.wd-read-more a,.btn,.product-label,.wd-add-btn a,.elementor-icon')) { if (!e.checkVisibility()) continue; const t = e.textContent.replace(/\s+/g, ' ').trim().slice(0, 40); const k = `  ${e.className.toString().split(' ')[0] || e.tagName} “${t}” ${R(e)} ${T(e)}${/btn|button|label|date|cat/.test(e.className + e.parentElement.className) ? ' ' + B(e) : ''}`; lines.push(k); }
    for (const i of [...top.querySelectorAll('img')].filter((x) => x.checkVisibility()).slice(0, 12)) lines.push(`  img ${R(i)} rad ${getComputedStyle(i).borderRadius} fit ${getComputedStyle(i).objectFit}`);
  }
  return lines;
});
console.log(`== ${lang} ${width} · ${n} style files`); console.log(out.join('\n')); await b.close();
