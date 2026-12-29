// اختبارات قبول P3: كل منتج بصفوفه وقوالبه من الـ seed. الملف ده من المراجعة، ومايتعدّلش عشان يعدّي.
// (28 ديسمبر، القرار 56: الشاشة بقت شاشة البروتوتايب المقفول، فتلات اختبارات بيوصلوا لنفس القاعدة من مكانها الجديد: التيشيرت بيفتح على
// «المنتج» مش «القوالب»، و«رتّب الصفحات» بيترتّب بالإيد أو بالأسهم على النقط، ومفيش «رجّع الترتيب» — «تراجع» هو اللي بيرجّعه.)
// «اعمل تصميمك» phase 2 (docs/superpowers/plans/2026-12-23-design-editor.md): the customer's page on design.ibtekr.club — the editor
// for the `full` shape, on the seed's own data (REVIEW item 20): the twelve mug templates, the eight occasions and the six fonts from
// tools/design-seed/, handed to the page by the server's own configOf — not a configuration made up for the test.
import { test, expect } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { configOf } from '../../supabase/functions/_shared/design-doc.js';

const PAGE = 'https://design.ibtekr.club/', FN = 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/design', STORE = 'https://ibtekr.club';
const root = new URL('../../design/', import.meta.url);
const TYPE = { html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', woff2: 'font/woff2' };
const CSP = /Content-Security-Policy "([^"]+)"/.exec(readFileSync(new URL('.htaccess', root), 'utf8'))[1];
const PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const seed = (name) => JSON.parse(readFileSync(new URL('../../tools/design-seed/' + name, import.meta.url), 'utf8'));

// the seed as the database holds it, then the server's own answer to `config` for the customer's language
const mug = seed('templates.page.json').filter((t) => (t.products || []).includes('mug'));
const rows = {
  areas: [{ id: 'area-1', design_product_id: 'dp', side: 'front', name_ar: 'قدّام', name_en: 'Front', w_mm: 205, h_mm: 90, clip: 'rect', locked: false, extra_price: 0, position: 0 }],
  templates: mug.map((t) => ({ id: t.id, name_ar: t.ar, name_en: t.en, occasions: t.occ, bg: t.bg, artwork: t.art, artwork_over: t.over, elements: t.elements, w_mm: t.w, h_mm: t.h, size_w: t.size?.w, size_h: t.size?.h })),
  fonts: seed('fonts.json').map((f, i) => ({ slug: f.id, name_ar: f.ar, name_en: f.en, family: f.family, weight: f.weight, file_path: f.file, position: i, active: true, is_default: !!f.def })),
  occasions: seed('occasions.json').map((o, i) => ({ slug: o.id, name_ar: o.ar, name_en: o.en, starts_on: o.from, ends_on: o.to, position: i, active: true })),
};
const CONFIG = (lang, rowsIn = rows, shape = null) => configOf({ product: { id: 16, name: 'المج السحري', image_url: STORE + '/wp-content/uploads/mug.webp', price: 250 }, ...rowsIn, lang, shape,
  limits: { photos: 8, maxBytes: 20971520, chars: 60, textPx: 200 } });

async function open(page, opts = {}) {
  const calls = [], errors = [];
  const design = { id: '00000000-0000-4000-8000-00000000d001', token: 't' + 'x'.repeat(42), no: 1049, version: 0, doc: null, locked: !!opts.locked, lang: 'ar' };
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/status of (4|5)\d\d/.test(m.text())) errors.push(m.text()); });
  await page.route(PAGE + '**', (r) => { const p = new URL(r.request().url()).pathname, f = new URL('.' + (p === '/' ? '/index.html' : p), root); return existsSync(f) ? r.fulfill({ body: readFileSync(f), contentType: TYPE[p.split('.').pop()] ?? 'text/html', headers: { 'content-security-policy': CSP, 'referrer-policy': 'no-referrer' } }) : r.fulfill({ status: 404, body: '' }); });
  await page.route(FN + '/upload/**', (r) => r.fulfill({ status: 200, body: '' }));
  await page.route(STORE + '/**', (r) => (r.request().resourceType() === 'image' ? r.fulfill({ body: PX, contentType: 'image/png' }) : r.fulfill({ body: `<!doctype html><title>store</title><p id="from">${r.request().headers().referer ?? 'direct'}</p>`, contentType: 'text/html' })));
  await page.route(FN, async (r) => {
    const head = { 'access-control-allow-origin': 'https://design.ibtekr.club', 'access-control-allow-headers': 'content-type' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: head });
    const b = r.request().postDataJSON(); calls.push(b);
    const say = (status, body) => r.fulfill({ status, headers: head, json: body });
    const own = opts.answer?.[b.action]?.(b, design); if (own) return say(...own);
    if (opts.slow && b.action === 'save') await new Promise((ok) => setTimeout(ok, opts.slow));
    // the start carries the design and the page's configuration (REVIEW: the load speed), so a new design is one request
    if (b.action === 'start') return say(200, { id: design.id, no: design.no, token: design.token, group: opts.group || null,
      design: { no: design.no, status: typeof opts.status === 'function' ? opts.status() : opts.status || 'draft', locked: design.locked, lang: b.lang ?? 'ar', variation: null, group: opts.group || null,
        area: (opts.rows || rows).areas[0], areas: (opts.rows || rows).areas, version: design.version, doc: design.doc, photos: opts.photos || {},
        product: { name: 'المج السحري', price: 250, image: STORE + '/wp-content/uploads/mug.webp', url: STORE + '/product/mug/' } },
      config: CONFIG(b.lang === 'en' ? 'en' : 'ar', opts.rows || rows, opts.shape || null) });
    if (b.action === 'config') return say(200, { ...CONFIG(b.lang === 'en' ? 'en' : 'ar', opts.rows || rows, opts.shape || null), turnstile: null });
    if (b.action === 'load') return say(200, { no: design.no, status: typeof opts.status === 'function' ? opts.status() : opts.status || 'draft', locked: design.locked, lang: b.lang ?? 'ar', variation: null, group: opts.group || null, area: (opts.rows || rows).areas[0], areas: (opts.rows || rows).areas, version: design.version, doc: design.doc, photos: opts.photos || {}, product: { name: 'المج السحري', price: 250, image: STORE + '/wp-content/uploads/mug.webp', url: STORE + '/product/mug/' } });
    if (b.action === 'photo_start') return say(200, { url: FN + '/upload/' + design.id + '/p.png', path: design.id + '/p.png', headers: {} });
    if (b.action === 'photo_done') return say(200, { id: 'asset-1', w: 900, h: 700, url: STORE + '/wp-content/uploads/mine.png' });
    if (b.action === 'save') { if (b.version !== design.version) return say(409, { error: 'version', version: design.version }); design.doc = b.doc; design.version += 1; return say(200, { version: design.version }); }
    if (b.action === 'confirm') { design.confirmed = b.version; return say(200, { confirmed: b.version }); }
    if (b.action === 'photo_remove' || b.action === 'photo_restore') return say(200, {});
    if (b.action === 'to_cart') return say(200, { url: STORE + '/product/mug/?ibtekr-design=' + 'k'.repeat(43) });
    return say(400, { error: 'unknown_action' });
  });
  return { calls, errors, design };
}

const saves = (calls) => calls.filter((c) => c.action === 'save');
const P=seed('products.page.json'),TP=seed('templates.page.json');
const prod=(key)=>{const p=P.find(x=>x.key===key);const ts=TP.filter(t=>(t.products||[]).includes(key));return{p,rows:{...rows,templates:ts.map((t)=>({id:t.id,name_ar:t.ar,name_en:t.en,occasions:t.occ,bg:t.bg,artwork:t.art,artwork_over:t.over,elements:t.elements,w_mm:t.w,h_mm:t.h,size_w:t.size?.w,size_h:t.size?.h})),areas:p.areas.map((a,i)=>({id:`${key}-${a.side}`,design_product_id:'dp',side:a.side,name_ar:a.ar,name_en:a.en,w_mm:a.w,h_mm:a.h,clip:a.clip,locked:false,extra_price:a.price||0,position:i,opt:a.opt??null,opt_value:a.optValue??null,first_template:a.first??null,page_key:a.page??null,question:a.question??null}))},shape:{...p}}};
const ph=(o)=>{let n=0;return{photo_start:()=>[200,{url:FN+'/upload/x/p.png',path:'x/'+(++n)+'.png',headers:{}}],photo_done:(b)=>[200,{id:'asset-'+b.path.match(/\d+/)[0],w:900,h:700,url:STORE+'/wp-content/uploads/mine.png'}],...o}};
const file=(i)=>({name:`p${i}.png`,mimeType:'image/png',buffer:PX});
const go=async(page,k,o={},lang='ar')=>{const x=prod(k);const r=await open(page,{rows:x.rows,shape:x.shape,answer:ph(),...o});await page.goto(PAGE+'?product=16&lang='+lang);await expect(page.locator('.shell, .ed').first()).toBeVisible({timeout:8000});await page.waitForTimeout(350);return r};
const last=(c)=>saves(c).at(-1)?.doc; const L=(...a)=>console.log('>>',...a.map(x=>typeof x==='string'?x:JSON.stringify(x)));
const V=(d,i=0)=>d.variants[i];
const saved=async(page,calls,fn,why)=>{await expect.poll(()=>{const d=last(calls);return d?fn(d):null},{timeout:9000,message:why}).toBeTruthy()};
test('القوالب: مقاس القالب بالمللي زي مقاس الوش بتاعه (مش بوحدات البروتوتايب)', () => { const bad=[]; const fits=(a,t)=>{const k=Math.min(a.w/t.w,a.h/t.h);return k>=0.9&&k<=1.1;}; for(const p of P)for(const t of TP.filter(x=>(x.products||[]).includes(p.key))){if(!t.w)continue;const named=p.areas.find((x)=>x.first===t.id||`${p.key}-${x.first}`===t.id);const a=named||p.areas.find((x)=>fits(x,t));if(!a){bad.push(`${p.key}/${t.id} ${t.w}x${t.h} مش على مقاس أي وش`);continue;}const k=Math.min(a.w/t.w,a.h/t.h);if(k<0.9||k>1.1)bad.push(`${p.key}/${t.id} ${t.w}x${t.h} قصاد ${a.w}x${a.h}`);}expect(bad.slice(0,5)).toEqual([]);});
test('القوالب: كل first على أي وش موجود فعلًا في قوالب المنتج', () => { const bad=[];for(const p of P){const ids=new Set(TP.filter(t=>(t.products||[]).includes(p.key)).map(t=>t.id));for(const a of p.areas)if(a.first&&!ids.has(a.first))bad.push(p.key+':'+a.first);}expect(bad).toEqual([]);});
for(const x of P) test('الشاشة: '+x.key+' من غير null ولا undefined ولا كلام المج، وفي المعاينة كمان', async({page})=>{const{errors}=await go(page,x.key);const clean=async(where)=>{const t=await page.locator('body').innerText();expect(t,where).not.toMatch(/null|undefined/);if(!/^(mug|white)$/.test(x.key))expect(t.replace(/المج السحري/g,''),where).not.toMatch(/المج/);};await clean('المحرر');for(const b of await page.locator('.tabs [role=tab]:visible').all()){await b.click();await clean('تاب');expect((await b.innerText()).trim(),'كل تاب ليه اسم').not.toBe('');}if(!x.gate&&x.shape!=='steps'){await page.locator('.btn.gold').first().click();await expect(page.locator('.pvwrap')).toBeVisible();await clean('المعاينة');}expect(errors).toEqual([]);});
test('التيشيرت: بيفتح على اختيارات البروتوتايب، وبتتحفظ', async({page})=>{const{calls}=await go(page,'tee');await page.locator('[data-tab=tpl]').click();await page.locator('.tp').nth(1).click();await saved(page,calls,(d)=>V(d).opts?.color==='#FFFFFF'&&V(d).opts?.who==='m'&&V(d).opts?.size==='L','أبيض · رجالي · L');});
test('التيشيرت: اختيار النسخة التانية مايغيّرش الأولى', async({page})=>{const{calls}=await go(page,'tee');await page.locator('[data-tab=item]').click();await page.locator('[data-opt=color][data-value="#1C1B1A"]').click();await page.locator('.vars').getByRole('button').last().click();await page.locator('[data-tab=item]').click();await page.locator('[data-opt=color][data-value="#005642"]').click();await saved(page,calls,(d)=>d.variants.length===2&&V(d,0).opts.color==='#1C1B1A'&&V(d,1).opts.color==='#005642','كل نسخة بلونها');});
test('الألبوم: 25 صورة مرة واحدة، وكل صورة في مكان واحد وعلى أكتر من صفحة من غير ما الغلاف ياخدهم', async({page})=>{const{calls}=await go(page,'album');await page.locator('.gate input[type=file]').setInputFiles(Array.from({length:25},(_,i)=>file(i)));await page.getByRole('button',{name:'رتّب الألبوم'}).first().click({timeout:25000});await expect(page.locator('.gate')).toBeHidden();await saved(page,calls,(d)=>{const per=V(d).areas.map(a=>a.objs.filter(o=>o.p).map(o=>o.p));const all=per.flat();const slots=V(d).areas.flatMap(a=>a.objs.filter(o=>o.k==='frame')).length;return new Set(all).size===all.length&&all.length===Math.min(25,slots)&&per.every(l=>l.length>0);},'كل الأماكن اتملت من غير تكرار، وكل صفحة فيها صورة');});
const what=(d)=>JSON.stringify(V(d).areas.map(a=>[a.id,a.objs.map(o=>o.id).join()]));
const up=async(page,n)=>{await page.locator('.arrange-open').click();await page.locator('.arrange .pgo').nth(n).locator('.grip').press('ArrowUp');await page.locator('.arrange .btn.green').click();await expect(page.locator('.arrange')).toBeHidden();};
test('النتيجة: «تراجع» بيرجّع ترتيب الصفحات في المحفوظ كمان', async({page})=>{const{calls}=await go(page,'cal');await saved(page,calls,(d)=>V(d).areas.length===13,'اتحفظت');const was=what(last(calls));await up(page,3);await saved(page,calls,(d)=>what(d)!==was,'صفحتين اتبدّلوا');await page.getByRole('button',{name:'تراجع'}).first().click();await saved(page,calls,(d)=>what(d)===was&&V(d).order.slice(0,5).join()==='cal-0,cal-1,cal-2,cal-3,cal-4','الترتيب القديم');});
test('النتيجة: اللي على الصفحة بيتنقل، والشهور في مكانها', async({page})=>{const{calls}=await go(page,'cal');const names=()=>page.locator('.areas button[data-area] .t').allInnerTexts();await saved(page,calls,(d)=>V(d).areas.length===13,'اتحفظت');const was=await names(),on=JSON.parse(what(last(calls)));await up(page,3);await saved(page,calls,(d)=>{const now=JSON.parse(what(d));return now[2][1]===on[3][1]&&now[3][1]===on[2][1]},'التصميم اتنقل');expect(await names()).toEqual(was);});
test('الكوسترات: «انسخه على الباقي» خطوة تراجع واحدة لكلهم', async({page})=>{const{calls}=await go(page,'coast');const art=(d)=>V(d).areas.map(a=>a.objs.find(o=>o.k==='art')?.tpl||'');await page.locator('.tp').nth(2).click();await page.waitForTimeout(1500);const was=JSON.stringify(art(last(calls)).slice(1));await page.locator('.copy-all').click();await saved(page,calls,(d)=>new Set(art(d)).size===1,'كلهم زي بعض');await page.getByRole('button',{name:'تراجع'}).first().click();await saved(page,calls,(d)=>JSON.stringify(art(d).slice(1))===was,'رجعوا كلهم بضغطة');});
test('المعاينة: نسختين = النسختين قدام العميل قبل ما يوافق', async({page})=>{await go(page,'tee');await page.locator('.vars').getByRole('button').last().click();await page.locator('.btn.gold').first().click();await expect(page.locator('.pvwrap')).toContainText('1 من 2');});
