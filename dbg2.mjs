import { chromium } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';
import { configOf } from '/workspace/repo/supabase/functions/_shared/design-doc.js';
const PAGE='https://design.ibtekr.club/', FN='https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/design', root='/workspace/repo/design/';
const seed=(n)=>JSON.parse(readFileSync('/workspace/repo/tools/design-seed/'+n,'utf8'));
const mug=seed('templates.json').filter(t=>(t.products||[]).includes('mug'));
const rows={areas:[{id:'area-1',name_ar:'قدّام',name_en:'Front',w_mm:205,h_mm:90,clip:'rect',locked:false,extra_price:0,position:0}],
 templates:mug.map(t=>({id:t.id,name_ar:t.ar,name_en:t.en,occasions:t.occ,bg:t.bg,artwork:t.art,artwork_over:t.over,elements:t.elements,w_mm:t.w,h_mm:t.h,size_w:t.size?.w,size_h:t.size?.h})),
 fonts:seed('fonts.json').map((f,i)=>({slug:f.id,name_ar:f.ar,name_en:f.en,family:f.family,weight:f.weight,file_path:f.file,position:i,active:true,is_default:!!f.def})),
 occasions:seed('occasions.json').map((o,i)=>({slug:o.id,name_ar:o.ar,name_en:o.en,starts_on:o.from,ends_on:o.to,position:i,active:true}))};
const b=await chromium.launch(); const page=await b.newPage({viewport:{width:1440,height:900}});
const errs=[]; page.on('pageerror',e=>errs.push(String(e))); page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await page.route(PAGE+'**',r=>{const p=new URL(r.request().url()).pathname;const f=root+(p==='/'?'index.html':p.slice(1));return existsSync(f)?r.fulfill({body:readFileSync(f),contentType:p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.svg')?'image/svg+xml':'text/html'}):r.fulfill({status:404,body:''})});
await page.route(FN,async r=>{const b=r.request().postDataJSON();const h={'access-control-allow-origin':'https://design.ibtekr.club'};const say=(s,x)=>r.fulfill({status:s,headers:h,json:x});
 if(b.action==='start')return say(200,{id:'00000000-0000-4000-8000-00000000d001',no:1049,token:'t'+'x'.repeat(42)});
 if(b.action==='config')return say(200,{...configOf({product:{id:16,name:'م',image_url:null,price:1},...rows,lang:b.lang||'ar',limits:{}}),turnstile:null});
 if(b.action==='load')return say(200,{no:1049,status:'draft',locked:false,lang:'ar',area:rows.areas[0],version:0,doc:null,photos:{},product:{}});
 if(b.action==='save')return say(200,{version:(b.version||0)+1});
 return say(400,{error:'x'});});
await page.goto(PAGE+'?product=16&lang=ar'); await page.waitForTimeout(1500);
await page.evaluate(()=>{const b=document.querySelector('.board');b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:700,clientY:400,pointerId:1}));});
console.log('synthetic downId', await page.evaluate(()=>window.__downId), 'sel', await page.locator('.sel').isVisible());
const g=page.locator('.board > .m > svg [data-obj]').last(); const bb=await g.boundingBox();
const cx=bb.x+bb.width/2, cy=bb.y+bb.height/2;
console.log('probe', await page.evaluate(([x,y])=>{const el=document.elementFromPoint(x,y);const b=document.querySelector('.board').getBoundingClientRect();const g=el&&el.closest?el.closest('[data-obj]'):null;const sv=document.querySelector('.board > .m > svg').getBoundingClientRect();return {tag:el&&el.tagName, cls:el&&el.className, obj:g&&g.getAttribute('data-obj'), board:[Math.round(b.left),Math.round(b.top),Math.round(b.width),Math.round(b.height)], svg:[Math.round(sv.left),Math.round(sv.top),Math.round(sv.width),Math.round(sv.height)], pt:[Math.round(x),Math.round(y)]};},[cx,cy]));
await page.mouse.move(cx, cy); await page.mouse.down();
await page.mouse.move(cx+60, cy-20,{steps:6}); await page.mouse.up();
console.log('mounts', await page.evaluate(()=>window.__mounts), 'downId', await page.evaluate(()=>window.__downId), 'mvId', await page.evaluate(()=>window.__mvId), 'boards', await page.evaluate(()=>document.querySelectorAll('.board').length));
console.log('mv', await page.evaluate(()=>window.__mv), 'hasDrag', await page.evaluate(()=>window.__hasDrag), 'docx', await page.evaluate(()=>window.__docx));
console.log('mv',await page.evaluate(()=>window.__mv),'hd',await page.evaluate(()=>window.__hd),'end',await page.evaluate(()=>window.__end));
console.log('down', JSON.stringify(await page.evaluate(()=>window.__d)));
console.log('transforms', await page.evaluate(()=>[...document.querySelectorAll('.board > .m > svg [data-obj]')].map(g=>g.getAttribute('data-obj')+':'+g.getAttribute('transform'))));
console.log('box now', (await g.boundingBox()).x, 'was', bb.x);
console.log('errs', errs.slice(0,3));
await b.close();
