/* «تخيّل مع ابتكر» — the team's panel = the prototype's own admin (the Artifact «تخيّل مع ابتكر», js1 + js2 admin) as it is
   (decision 21 in docs/superpowers/plans/2026-12-23-imagine.md). Runs after app.js on app/imagine-admin.html, on the same globals;
   persist() goes to the server through IBImagineAdmin (panel.js). Only the prototype's sample numbers, the «restore demo» button and the
   fashion editor (still «قريبًا») were taken out; the AI tab is the system's own tool and the weekly limit. */
/* ================= admin ================= */
const stats = L => IBImagineAdmin.statsOf(L); // the page's own counters (the server's — imagine_stats), not the prototype's sample
const pendingImgs = () => S.looks.filter(l=>!hasImg(l));
function adminShell(sec, inner){
  const nav=[['admin-overview','chart',L10().aOverview],['admin-library','grid',L10().aLibrary,S.looks.length],['admin-queue','queue',L10().aQueue,pendingImgs().length]];
  const set=[['admin-ai','plug',L10().aAI],['admin-mapping','link',L10().aMap],['admin-questions','list',L10().aQ],['admin-commerce','tag',L10().aCom]];
  app.innerHTML = protoBar('admin') + `<div class="admin"><nav class="side" aria-label="${L10().vAdmin}">
    <div class="brand">${LOGO}</div>
    ${nav.map(([h,i,t,c])=>`<a href="#${h}" class="${sec===h?'on':''}">${ic(i)}${t}${c!=null?`<span class="cnt num">${nf(c)}</span>`:''}</a>`).join('')}
    <a href="#admin-new-room" class="${sec==='admin-new'?'on':''}">${ic('plus')}${L10().aNew}</a>
    <div class="grp-l">${L10().aSettings}</div>
    ${set.map(([h,i,t])=>`<a href="#${h}" class="${sec===h?'on':''}">${ic(i)}${t}</a>`).join('')}
    <div class="spacer"></div><a class="lnk" href="imagine.html" target="_blank" rel="noopener">${ic('eye')}${IBImagineAdmin.word('customer')}</a></nav>
    <main class="main"><div class="in">${inner}</div></main></div>`;
}
function adminOverview(){
  const pub=S.looks.filter(l=>l.status==='pub'), st=S.looks.map(L=>({L,...stats(L)}));
  const views=st.reduce((s,x)=>s+x.views,0), atc=st.reduce((s,x)=>s+x.atc,0), rev=st.reduce((s,x)=>s+x.wa,0);
  const top=[...st].sort((a,b)=>b.atc-a.atc).slice(0,7), max=top[0]?.atc||1, alerts=S.looks.filter(L=>L.oos), pend=pendingImgs();
  adminShell('admin-overview',`
   <div class="page-h"><div><h1>${L10().aOverview}</h1><p class="xs muted">${ic('info','s')} ${IBImagineAdmin.word('sample')}</p></div><a class="btn btn-gold" href="#admin-new-room">${ic('plus')}${L10().aNew}</a></div>
   ${IBImagineAdmin.seedCard()}
   <div class="kpis"><div class="kpi"><div class="l">${L10().kPub}</div><div class="v num">${nf(pub.length)}</div></div><div class="kpi"><div class="l">${L10().kViews}</div><div class="v num">${nf(views)}</div></div>
     <div class="kpi"><div class="l">${L10().kATC}</div><div class="v num">${nf(atc)}</div></div><div class="kpi"><div class="l">${IBImagineAdmin.word('kWa')}</div><div class="v num">${nf(rev)}</div></div></div>
   <div class="cols">
     <div class="box"><h2>${L10().topLooks}</h2><div class="bars">${top.map(x=>`<div class="bar"><a href="#admin-edit-${x.L.id}" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink);text-decoration:none">${esc(lv(x.L.title))}</a><span class="tr"><i style="width:${x.atc/max*100}%"></i></span><span class="v num">${nf(x.atc)}</span></div>`).join('')}</div></div>
     <div class="stack" style="gap:18px">
       <div class="box"><h2>${L10().imgState}</h2><div class="row between"><span class="tag b-ok">${ic('check','s')}${L10().imgDone}: <span class="num">${nf(S.looks.length-pend.length)}</span></span><span class="tag b-warn">${ic('image','s')}${L10().imgPending}: <span class="num">${nf(pend.length)}</span></span></div>
         <div class="progress" style="margin-top:12px;height:8px"><i style="width:${(S.looks.length-pend.length)/Math.max(1,S.looks.length)*100}%"></i></div>
         <a class="btn btn-line btn-s" href="#admin-queue" style="margin-top:12px">${ic('queue','s')}${L10().aQueue}</a></div>
       <div class="box"><h2>${L10().stock}</h2>${alerts.length?alerts.map(L=>{const fx=S.replaced[L.id]?.[L.oos];return `<div class="row between" style="padding-block:6px;flex-wrap:nowrap"><span><a href="#admin-edit-${L.id}">${esc(lv(L.title))}</a><br><span class="xs muted">${esc(pname(P(L.oos)))} · ${L10().oos}</span></span><span class="tag ${fx?'b-ok':'b-warn'}">${fx?L10().replaced:L10().altShown}</span></div>`}).join(''):''}
         <p class="xs muted" style="padding-top:6px">${ic('check','s')} ${nf(S.looks.length-alerts.length)} ${isAr()?'تصميم':'designs'}: ${L10().allOk}</p></div>
     </div></div>`);
  IBImagineAdmin.seedWire(); // the starting looks (decision 18 — panel.js)
}
function libRows(){
  const f=S.lib, q=f.q.trim().toLowerCase();
  return S.looks.filter(L=>(f.type==='all'||L.kind===f.type)&&(f.st==='all'||L.status===f.st)&&(!q||(L.title.ar+' '+L.title.en).toLowerCase().includes(q)));
}
function adminLibrary(){
  const f=S.lib, rows=libRows();
  adminShell('admin-library',`
   <div class="page-h"><div><h1>${L10().aLibrary}</h1><p class="small muted"><span class="num">${nf(S.looks.length)}</span> ${isAr()?'تصميم':'designs'}</p></div>
     <div class="row"><a class="btn btn-gold" href="#admin-new-room">${ic('plus')}${L10().newRoom}</a></div></div>
   <div class="box" style="padding:12px"><div class="row between">
     <label class="search" style="max-width:300px"><span class="sr">${L10().searchLib}</span>${ic('search')}<input id="libQ" type="search" placeholder="${L10().searchLib}" value="${esc(f.q)}"></label>
     <div class="row"><div class="seg">${['all','room','fashion'].map(k=>`<button data-libtype="${k}" aria-pressed="${f.type===k}">${k==='all'?L10().all:k==='room'?L10().rooms:L10().fashion}</button>`).join('')}</div>
       <select class="inp-s" id="libSt" aria-label="${L10().status}"><option value="all">${L10().status}: ${L10().all}</option>${Object.entries(L10().st).map(([k,v])=>`<option value="${k}" ${f.st===k?'selected':''}>${v}</option>`).join('')}</select></div></div></div>
   <div class="box" style="padding:6px 12px"><div class="tbl-w">${rows.length?`<table class="lib"><thead><tr><th></th><th>${L10().colD}</th><th>${L10().colT}</th><th>${L10().colP}</th><th>${L10().colTot}</th><th>${L10().colImg}</th><th>${L10().colS}</th><th></th></tr></thead><tbody>
    ${rows.map(L=>`<tr><td><img class="mini" src="${esc(L.thumb||L.image||pimg(heroOf(L),'t'))}" alt="" loading="lazy"></td>
      <td style="min-width:180px"><a href="#admin-edit-${L.id}" style="font-weight:700;color:var(--ink);text-decoration:none">${esc(lv(L.title))}</a><div class="xs muted">${esc(labelOf(L)||'')}${L.oos?` · <span style="color:var(--warn)">${L10().altShown}</span>`:''}</div></td>
      <td>${L.kind==='room'?L10().rooms:L10().fashion}</td><td class="num">${nf(L.items.length)}</td><td style="white-space:nowrap">${money(lookTotal(L))}</td>
      <td>${hasImg(L)?`<span class="tag b-ok">${L10().imgDone}</span>`:`<span class="tag b-warn">${L10().imgPending}</span>`}</td>
      <td><span class="tag ${L.status==='pub'?'b-green':L.status==='draft'?'b-gold':''}">${L10().st[L.status]}</span></td>
      <td><div class="row" style="flex-wrap:nowrap;gap:4px"><a class="btn btn-line btn-s" href="#admin-edit-${L.id}">${ic('edit','s')}${L10().editA}</a>
        <span class="rel"><button class="icon-btn sq" data-menu="${L.id}" aria-label="more" aria-haspopup="menu">${ic('dots','s')}</button></span></div></td></tr>`).join('')}
   </tbody></table>`:`<div class="empty">${ic('search')}<b>${L10().noResults}</b></div>`}</div></div>`);
}
function openMenu(btn){
  document.querySelectorAll('.menu').forEach(m=>m.remove());
  const L=lookById(btn.dataset.menu), m=document.createElement('div'); m.className='menu'; m.setAttribute('role','menu');
  m.innerHTML=`<button data-act="view" data-id="${L.id}">${ic('eye','s')}${L10().view}</button><button data-act="dup" data-id="${L.id}">${ic('dup','s')}${L10().dupA}</button>
   <button data-act="toggle" data-id="${L.id}">${ic(L.status==='pub'?'eyeoff':'eye','s')}${L.status==='pub'?L10().hideA:L10().pubA}</button><button data-act="del" data-id="${L.id}" class="dang">${ic('trash','s')}${L10().delA}</button>`;
  btn.parentElement.appendChild(m);
}
function confirmDelete(id){
  const L=lookById(id);
  layer.innerHTML=`<div class="scrim" data-close-scrim><div class="sheet" style="width:min(440px,100%)" role="alertdialog" aria-modal="true" aria-labelledby="dt"><div class="sheet-body">
   <h2 id="dt" style="font-size:19px">${L10().delQ(esc(lv(L.title)))}</h2><p class="small muted">${L10().delS}</p></div>
   <div class="sheet-foot"><button class="btn btn-ghost" data-close>${L10().cancel}</button><button class="btn btn-danger" data-delyes="${id}">${ic('trash','s')}${L10().delYes}</button></div></div></div>`;
}
function newLook(kind){
  const id=(kind==='room'?'r-':'f-')+Date.now().toString(36);
  const base={id, kind, title:{ar:'',en:''}, desc:{ar:'',en:''}, items:[], hero:null, styles:[], colors:[], status:'draft', image:null, hotspots:{}, created:new Date().toISOString().slice(0,10), isNew:true};
  if(kind==='room') Object.assign(base,{room:'living', light:'natural'}); else Object.assign(base,{who:'women', occasion:'daily', main:'abaya'});
  return base;
}
function genPrompt(D){
  const names=D.items.map(i=>P(i.id)?.en).filter(Boolean).join(', ');
  if(D.kind==='room') return `Photorealistic interior photo of an Egyptian ${T.en.roomOpts[D.room].toLowerCase()}, ${(D.styles||[]).map(v=>optEn('room','styles',v)).join(' + ')||'natural'} style, ${(D.colors||[]).map(v=>optEn('room','colors',v)).join(', ')||'neutral'} palette, ${(optEn('room','light',D.light)||'natural light').toLowerCase()}. Place EXACTLY these handmade products from the reference images, keeping shape, colour, weave and proportions unchanged: ${names}. Eye-level wide shot, natural daylight, no text, no logos.`;
  return `Fashion lookbook photo, full-body ${D.who==='men'?'male':'female, modestly styled'} model, ${T.en.occOpts[D.occasion].toLowerCase()} setting in Egypt. Use EXACTLY these handmade products from the reference images without changing pattern, colours or stitching: ${names}. Soft daylight, no text, no logos.`;
}
let HOT=null;
function adminEditor(){
  const D=S.draft, isNew=!!D.isNew, kind=D.kind, total=D.items.reduce((s,i)=>s+P(i.id).price*i.qty,0), err=S.draftErr||{};
  const chipset=(exp,key,multi)=>`<div class="chips">${qq(exp,key).opts.map(o=>`<button class="chip" data-dk="${key}" data-v="${o.v}" data-multi="${multi?1:''}" aria-pressed="${multi?(D[key]||[]).includes(o.v):D[key]===o.v}">${o.sw?`<span class="sw">${o.sw.map(c=>`<i style="background:${c}"></i>`).join('')}</span>`:''}${esc(lv(o))}</button>`).join('')}</div>`;
  if(HOT && !D.items.some(i=>i.id===HOT)) HOT=null; if(!HOT && D.items[0]) HOT=D.items[0].id;
  const idx=id=>D.items.findIndex(i=>i.id==id)+1;
  const preview={...D, status:'pub'};
  adminShell(isNew?'admin-new':'admin-library',`
   <div class="page-h"><div><nav class="crumbs" style="padding:0"><a href="#admin-library">${L10().aLibrary}</a>${ic('chev','flip s')}<span>${isNew?L10().edTitleNew:esc(lv(D.title)||L10().edTitle)}</span></nav><h1>${isNew?(kind==='room'?L10().newRoom:L10().newLookF):L10().edTitle}</h1></div>
     <div class="row">${isNew?'':`<button class="btn btn-danger" data-act="del" data-id="${D.id}">${ic('trash','s')}${L10().delA}</button>`}<a class="btn btn-ghost" href="#admin-library">${L10().discard}</a><button class="btn btn-gold" id="saveDraft">${ic('check')}${L10().saveD}</button></div></div>
   <div class="cols">
    <div class="stack" style="gap:18px">
     <section class="box form"><div class="h2">${ic('edit','s')}${L10().secBasic}</div>
       <div class="two"><div class="field"><label for="dtAr">${L10().tAr}</label><input class="inp ${err.title?'bad':''}" id="dtAr" data-df="title.ar" value="${esc(D.title.ar)}">${err.title?`<span class="err-t">${L10().needTitle}</span>`:''}</div>
         <div class="field"><label for="dtEn">${L10().tEn}</label><input class="inp ltr" id="dtEn" data-df="title.en" value="${esc(D.title.en)}"></div></div>
       <div class="two"><div class="field"><label for="ddAr">${L10().dAr}</label><textarea class="inp" id="ddAr" data-df="desc.ar">${esc(D.desc.ar)}</textarea></div>
         <div class="field"><label for="ddEn">${L10().dEn}</label><textarea class="inp ltr" id="ddEn" data-df="desc.en">${esc(D.desc.en)}</textarea></div></div>
       <div class="field"><span class="lab">${L10().status}</span><div class="seg">${Object.entries(L10().st).map(([k,v])=>`<button data-dstatus="${k}" aria-pressed="${D.status===k}">${v}</button>`).join('')}</div></div></section>
     <section class="box form"><div class="h2">${ic('tag','s')}${L10().secClass}</div>
       
       ${kind==='room'?`<div class="two"><div class="field"><label for="dRoom">${L10().roomT}</label><select class="inp" id="dRoom" data-dsel="room">${Object.entries(L10().roomOpts).map(([k,v])=>`<option value="${k}" ${D.room===k?'selected':''}>${v}</option>`).join('')}</select></div>
         <div class="field"><label for="dLight">${L10().lightT}</label><select class="inp" id="dLight" data-dsel="light">${qq('room','light').opts.map(o=>`<option value="${o.v}" ${D.light===o.v?'selected':''}>${esc(lv(o))}</option>`).join('')}</select></div></div>
         <div class="field"><span class="lab">${L10().stylesT}</span>${chipset('room','styles',true)}</div><div class="field"><span class="lab">${L10().colorsT}</span>${chipset('room','colors',true)}</div>`
       :`<div class="two"><div class="field"><label for="dOcc">${L10().occT}</label><select class="inp" id="dOcc" data-dsel="occasion">${Object.entries(L10().occOpts).map(([k,v])=>`<option value="${k}" ${D.occasion===k?'selected':''}>${v}</option>`).join('')}</select></div>
         <div class="field"><label for="dMain">${L10().mainT}</label><select class="inp" id="dMain" data-dsel="main">${Object.entries(L10().mainOpts).map(([k,v])=>`<option value="${k}" ${D.main===k?'selected':''}>${v}</option>`).join('')}</select></div></div>
         <div class="field"><span class="lab">${L10().who}</span><div class="seg">${['women','men'].map(k=>`<button data-dwho="${k}" aria-pressed="${D.who===k}">${L10()[k]}</button>`).join('')}</div></div>
         <div class="field"><span class="lab">${L10().stylesT}</span>${chipset('fashion','styles',true)}</div><div class="field"><span class="lab">${L10().colorsT}</span>${chipset('fashion','colors',true)}</div>`}</section>
     <section class="box"><div class="row between" style="margin-bottom:8px"><div class="h2" style="margin:0">${ic('bag','s')}${L10().secProd} <span class="muted num small">(${nf(D.items.length)})</span></div><button class="btn btn-green btn-s" id="openPicker">${ic('plus','s')}${L10().addProducts}</button></div>
       ${err.items?`<p class="err-t">${L10().need2}</p>`:''}
       ${D.items.length?`<div class="ed-items">${D.items.map(it=>{const p=P(it.id);return `<div class="ed-item"><img src="${pimg(it.id,'t')}" alt=""><div style="min-width:0"><b class="small" style="display:block">${esc(pname(p))}</b><span class="xs muted"><span class="ltr">${esc(p.maker)}</span> · ${money(p.price)}</span></div>
         <label class="hero-r"><input type="radio" name="hero" data-dhero="${it.id}" ${D.hero===it.id?'checked':''}>${L10().heroP}</label>
         <span class="qty"><button data-dqty="${it.id}" data-d="-1" aria-label="−">${ic('minus','s')}</button><span class="num">${nf(it.qty)}</span><button data-dqty="${it.id}" data-d="1" aria-label="+">${ic('plus','s')}</button></span>
         <button class="icon-btn sq" data-drm="${it.id}" aria-label="${L10().remove}">${ic('trash','s')}</button></div>`}).join('')}</div>
         <div class="row between" style="border-top:1px dashed var(--line-2);padding-top:10px;margin-top:4px"><span class="muted small">${L10().total}</span><b>${money(total)}</b></div>`:`<div class="empty" style="padding:22px">${ic('bag')}<p class="small">${L10().noProducts}</p></div>`}</section>
     <section class="box stack"><div class="h2" style="margin:0">${ic('image','s')}${L10().secImg}</div>
       ${D.image?`<div class="ed-scene" id="edScene"><img src="${D.image}" alt="">${Object.entries(D.hotspots||{}).filter(([id])=>D.items.some(i=>i.id==id)).map(([id,[x,y]])=>`<span class="dot num" style="left:${x}%;top:${y}%;pointer-events:none;${+id===HOT?'background:var(--green);color:var(--on-green)':''}">${nf(idx(id))}</span>`).join('')}</div>
         <p class="xs muted">${ic('pin','s')} ${L10().hotHelp}</p>
         <div class="row" style="align-items:flex-start"><span class="lbl">${L10().placeFor}</span><div class="pchips">${D.items.map(it=>`<button data-hot="${it.id}" aria-pressed="${HOT===it.id}"><img src="${pimg(it.id,'t')}" alt=""><span class="num">${nf(idx(it.id))}</span>${(D.hotspots||{})[it.id]?`<span class="ok">${ic('check','s')}</span>`:''}</button>`).join('')}</div></div>
         <div class="row"><label class="btn btn-line btn-s" style="cursor:pointer">${ic('upload','s')}${L10().replaceImg}<input type="file" accept="image/*" id="upImg" hidden></label>${HOT&&(D.hotspots||{})[HOT]?`<button class="btn btn-ghost btn-s" id="clearDot">${L10().clearDot}</button>`:''}<button class="btn btn-ghost btn-s" id="rmImg">${ic('trash','s')}${L10().removeImg}</button></div>`
       :`<div class="callout">${ic('info')}<span>${L10().imgNoteUp}<br><span class="muted">${L10().imgNotePending}</span></span></div>
         <div class="row"><label class="btn btn-gold" style="cursor:pointer">${ic('upload')}${L10().upload}<input type="file" accept="image/*" id="upImg" hidden></label><button class="btn btn-line" id="genOne">${ic('spark')}${L10().genAI}</button></div>
         <div id="genBox"></div>`}
       <details><summary class="small" style="cursor:pointer;font-weight:700">${L10().prompt}</summary><div class="field" style="margin-top:8px"><textarea class="inp ltr" id="dPrompt" data-df="prompt" style="text-align:left;min-height:110px">${esc(D.prompt||genPrompt(D))}</textarea><button class="btn btn-ghost btn-s" id="autoPrompt" style="justify-self:start">${ic('refresh','s')}${L10().autoPrompt}</button></div></details>
     </section>
    </div>
    <aside class="stack" style="position:sticky;top:16px;gap:12px"><div class="lbl">${L10().secPrev}</div>${D.items.length?'<div style="pointer-events:none">'+lookCard(preview)+'</div>':`<div class="box empty">${ic('image')}<p class="small">${L10().noProducts}</p></div>`}
      <button class="btn btn-gold btn-l" id="saveDraft2">${ic('check')}${L10().saveD}</button></aside>
   </div>`);
}
function openPicker(){
  const D=S.draft, pf=S.pick||(S.pick={q:'',cat:'all'});
  const fashionGroups=['clothes','bags','accessories'];
  const cats=Object.entries(S.data.cats).filter(([k,c])=>D.kind==='room'?!fashionGroups.includes(c.group):fashionGroups.includes(c.group));
  const q=pf.q.trim().toLowerCase();
  const list=Object.values(S.data.products).filter(p=>cats.some(([k])=>k===p.cat)&&(pf.cat==='all'||p.cat===pf.cat)&&(!q||`${p.ar} ${p.en} ${p.maker}`.toLowerCase().includes(q)));
  const has=id=>D.items.some(i=>i.id===id);
  layer.innerHTML=`<div class="scrim" data-close-scrim><div class="sheet wide" role="dialog" aria-modal="true" aria-labelledby="pkt">
   <div class="sheet-head"><div class="row between"><div><h2 id="pkt" style="font-size:18px;font-weight:800">${L10().pickerT}</h2><p class="xs muted">${L10().pickerS} · <span class="num">${nf(list.length)}</span></p></div><button class="icon-btn" data-close aria-label="close">${ic('close')}</button></div>
     <div class="row"><label class="search" style="max-width:none"><span class="sr">search</span>${ic('search')}<input id="pkQ" type="search" placeholder="${L10().searchPh}" value="${esc(pf.q)}"></label>
       <select class="inp-s" id="pkCat" aria-label="category"><option value="all">${L10().allCats}</option>${cats.map(([k,c])=>`<option value="${k}" ${pf.cat===k?'selected':''}>${esc(lv(c))}</option>`).join('')}</select></div></div>
   <div class="sheet-body"><div class="pgrid">${list.slice(0,120).map(p=>`<button class="ptile" data-pk="${p.id}" aria-pressed="${has(p.id)}"><img src="${pimg(p.id,'t')}" alt="" loading="lazy"><div><b>${esc(pname(p))}</b><span class="xs muted ltr">${esc(p.maker)}</span><span class="small" style="font-weight:800">${money(p.price)}</span></div></button>`).join('')}</div></div>
   <div class="sheet-foot"><span class="small muted">${esc(lv(D.title))}</span><button class="btn btn-gold" data-close>${L10().done(nf(D.items.length))}</button></div></div></div>`;
}
function adminQueue(){
  const list=pendingImgs();
  adminShell('admin-queue',`
   <div class="page-h"><div><h1>${L10().queueT}</h1><p class="small muted">${L10().queueS}</p></div>
     <div class="row"><span class="small muted">${IBImagineAdmin.costLine(S.queueSel.size)}</span><button class="btn btn-gold" id="genSel" ${S.queueSel.size?'':'disabled'}>${ic('spark')}${L10().genSel}</button></div></div>
   <div id="genBox"></div>
   <div class="box" style="padding:6px 12px"><div class="tbl-w">${list.length?`<table class="que"><thead><tr><th><input type="checkbox" class="tcheck" id="qAll" aria-label="all" ${S.queueSel.size===list.length?'checked':''}></th><th></th><th>${L10().colD}</th><th>${L10().colP}</th><th>${L10().provider||'AI'}</th><th></th></tr></thead><tbody>
   ${list.map(L=>`<tr><td><input type="checkbox" class="tcheck" data-qsel="${L.id}" ${S.queueSel.has(L.id)?'checked':''} aria-label="${esc(lv(L.title))}"></td><td><div class="thumbs">${lookItems(L).slice(0,4).map(it=>`<img src="${pimg(it.id,'t')}" alt="">`).join('')}</div></td>
     <td><b>${esc(lv(L.title))}</b><div class="xs muted">${esc(labelOf(L)||'')} · ${L10().st[L.status]}</div></td><td class="num">${nf(L.items.length)}</td><td class="small">${esc(IBImagineAdmin.toolName())}</td>
     <td><a class="btn btn-line btn-s" href="#admin-edit-${L.id}">${ic('upload','s')}${L10().uploadFor}</a></td></tr>`).join('')}</tbody></table>`:`<div class="empty">${ic('check')}<b>${L10().imgDone}</b></div>`}</div></div>`);
}
function runGen(box, ids){ IBImagineAdmin.generate(box, ids); }
function adminAI(){ adminShell('admin-ai', IBImagineAdmin.aiPanel()); IBImagineAdmin.aiWire(); }
function adminMapping(){} // js2's mapping by roles replaces it (adminMapping = function … below)
function adminQuestions(){
  const cur=S.qTab, arr=S.Q[cur];
  adminShell('admin-questions',`<div class="page-h"><div><h1>${L10().aQ}</h1><p class="small muted">${L10().qNote}</p></div><div class="seg">${['room','fashion'].map(k=>`<button data-qtab="${k}" aria-pressed="${cur===k}">${k==='room'?L10().rooms:L10().fashion}</button>`).join('')}</div></div>
   ${arr.map((q,i)=>`<div class="q ${q.on?'':'off'}"><div class="row between"><span class="row" style="gap:8px"><span class="tag num">${nf(i+1)}</span>${ic(q.icon)}<b>${esc(lv(q.label))}</b></span>
     <span class="row" style="gap:6px"><button class="icon-btn sq" data-qmove="${i}" data-d="-1" aria-label="up" ${i===0?'disabled':''}>${ic('up','s')}</button><button class="icon-btn sq" data-qmove="${i}" data-d="1" aria-label="down" ${i===arr.length-1?'disabled':''}>${ic('down','s')}</button>
     <label class="switch"><input type="checkbox" data-qon="${i}" ${q.on?'checked':''}> ${q.on?L10().shown:L10().off}</label></span></div>
     ${q.type==='range'?`<p class="small muted">${L10().from} ${money(q.min)} ${L10().to} ${money(q.max)}</p>`:
      (q.groups||[{opts:q.opts,label:null}]).map((g,gi)=>`${g.label?`<span class="lbl">${esc(lv(g.label))}</span>`:''}<div class="chips">${g.opts.map((o,oi)=>`<span class="chip">${o.sw?`<span class="sw">${o.sw.map(c=>`<i style="background:${c}"></i>`).join('')}</span>`:''}${esc(lv(o))}<button class="x" data-qdel="${i}.${gi}.${oi}" aria-label="${L10().remove}">×</button></span>`).join('')}
       <span class="row" style="gap:6px"><input class="inp r" style="width:150px" placeholder="${L10().optPh}" id="qadd-${i}-${gi}"><button class="btn btn-line btn-s" data-qadd="${i}.${gi}">${ic('plus','s')}${L10().addOpt}</button></span></div>`).join('')}</div>`).join('')}`);
}
function adminCommerce(){
  const st=S.settings;
  adminShell('admin-commerce',`<div class="page-h"><h1>${L10().aCom}</h1></div>
   <div class="box form">
     <div class="two"><div class="field"><label for="fnAr">${L10().fName} (AR)</label><input class="inp" id="fnAr" value="${esc(st.name.ar)}"></div><div class="field"><label for="fnEn">${L10().fName} (EN)</label><input class="inp ltr" id="fnEn" value="${esc(st.name.en)}"></div></div>
     <div class="two"><div class="field"><span class="lab">${DW().title}</span><a class="btn btn-line" href="#admin-discounts">${ic('tag','s')}${DW().open}</a></div><div class="field"><label for="waN">${L10().waN}</label><input class="inp ltr" id="waN" inputmode="tel" value="+${st.whatsapp}"></div></div>
     <div class="field"><label for="dAr">${L10().disclaimer} (AR)</label><textarea class="inp" id="dAr">${esc(st.disclaimer.ar)}</textarea></div>
     <div class="field"><label for="dEn">${L10().disclaimer} (EN)</label><textarea class="inp ltr" id="dEn">${esc(st.disclaimer.en)}</textarea></div>
     <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="lab" style="margin-bottom:6px">${L10().oosRule}</legend>
       ${['alt','hide','show'].map(k=>`<label class="row" style="min-height:32px"><input type="radio" name="oos" value="${k}" ${st.oos===k?'checked':''}> ${L10()['oos'+k[0].toUpperCase()+k.slice(1)]}</label>`).join('')}</fieldset>
     <div><button class="btn btn-gold btn-l" id="saveCom">${L10().saveSet}</button></div></div>`);
}


function saveDraft(){
  const D=S.draft, err={}; if(!D.title.ar.trim()) err.title=1; if(D.items.length<2) err.items=1;
  if(Object.keys(err).length){ S.draftErr=err; adminEditor(); toast(err.title?L10().needTitle:L10().need2); return }
  if(!D.title.en.trim()) D.title.en=D.title.ar; if(!D.hero||!D.items.some(i=>i.id===D.hero)) D.hero=D.items[0].id;
  const wasNew=D.isNew; delete D.isNew;
  const i=S.looks.findIndex(l=>l.id===D.id); if(i>=0) S.looks[i]=clone(D); else S.looks.unshift(clone(D));
  delete S.sel[D.id]; persist(); S.draft=null; toast(wasNew?L10().created:L10().savedD); go('admin-library');
}

document.addEventListener('click', e=>{
  if(e.target.matches('[data-close-scrim]')) return;
  const sc=e.target.closest('#edScene'); if(sc && HOT){ const r=sc.getBoundingClientRect(); const x=Math.round((e.clientX-r.left)/r.width*1000)/10, y=Math.round((e.clientY-r.top)/r.height*1000)/10; S.draft.hotspots={...(S.draft.hotspots||{}),[HOT]:[x,y]}; adminEditor(); return }
  const t=e.target.closest('button,a'); if(!t) return; const d=t.dataset;
  if('close' in d && (route().startsWith('admin-edit')||route().startsWith('admin-new'))){ adminEditor(); return }
  // admin: library
  if(d.libtype){ S.lib.type=d.libtype; adminLibrary(); return }
  if(d.menu){ openMenu(t); return }
  if(d.act){ const L=lookById(d.id); document.querySelectorAll('.menu').forEach(m=>m.remove());
    if(d.act==='view'){ go('look-'+L.id); return }
    if(d.act==='dup'){ const c=clone(L); c.id=L.id.split('-')[0]+'-'+Date.now().toString(36); c.title={ar:L.title.ar+L10().copySuffix,en:L.title.en+L10().copySuffix}; c.status='draft'; S.looks.splice(S.looks.indexOf(L)+1,0,c); persist(); toast(L10().dupT); adminLibrary(); return }
    if(d.act==='toggle'){ L.status=L.status==='pub'?'hidden':'pub'; persist(); toast(L10().st[L.status]); adminLibrary(); return }
    if(d.act==='del'){ confirmDelete(L.id); return } }
  if(d.delyes){ S.looks=S.looks.filter(l=>l.id!==d.delyes); S.favs.delete(d.delyes); S.draft=null; persist(); closeLayer(); toast(L10().deleted); go('admin-library'); return }
  // admin: editor
  if(S.draft && (route().startsWith('admin-edit')||route().startsWith('admin-new'))){
    const D=S.draft;
    if(t.id==='saveDraft'||t.id==='saveDraft2'){ saveDraft(); return }
    if(d.dstatus){ D.status=d.dstatus; adminEditor(); return }
    if(d.dkind){ if(D.kind!==d.dkind){ D.kind=d.dkind; D.styles=[]; D.colors=[]; if(D.kind==='room'){D.room=D.room||'living';D.light=D.light||'natural'} else {D.who=D.who||'women';D.occasion=D.occasion||'daily';D.main=D.main||'abaya'} } adminEditor(); return }
    if(d.dwho){ D.who=d.dwho; adminEditor(); return }
    if(d.dk){ const arr=D[d.dk]=D[d.dk]||[]; const i=arr.indexOf(d.v); i>=0?arr.splice(i,1):arr.push(d.v); adminEditor(); return }
    if(t.id==='openPicker'){ openPicker(); return }
    if(d.pk){ const id=+d.pk, i=D.items.findIndex(x=>x.id===id); if(i>=0) D.items.splice(i,1); else { D.items.push({id,qty:1}); if(!D.hero) D.hero=id; } openPicker(); return }
    if(d.dqty){ const it=D.items.find(i=>i.id==d.dqty); it.qty=Math.max(1,it.qty+ +d.d); adminEditor(); return }
    if(d.drm){ D.items=D.items.filter(i=>i.id!=d.drm); if(D.hotspots) delete D.hotspots[d.drm]; if(D.hero==d.drm) D.hero=D.items[0]?.id||null; adminEditor(); return }
    if(d.hot){ HOT=+d.hot; adminEditor(); return }
    if(t.id==='clearDot'){ delete D.hotspots[HOT]; adminEditor(); return }
    if(t.id==='rmImg'){ D.image=null; D.imageSrc=null; D.hotspots={}; adminEditor(); return }
    if(t.id==='autoPrompt'){ D.prompt=''; adminEditor(); return }
    if(t.id==='genOne'){ runGen('genBox',[D.id]); return }
  }
  if(t.id==='genSel'){ runGen('genBox',[...S.queueSel]); return }
  if(d.qtab){ S.qTab=d.qtab; adminQuestions(); return }
  if(d.qmove!==undefined){ const arr=S.Q[S.qTab], i=+d.qmove, j=i+ +d.d; [arr[i],arr[j]]=[arr[j],arr[i]]; persist(); adminQuestions(); return }
  if(d.qdel){ const [i,gi,oi]=d.qdel.split('.').map(Number), q=S.Q[S.qTab][i], g=q.groups?q.groups[gi]:q; if(g.opts.length>1){ g.opts.splice(oi,1); persist(); } adminQuestions(); return }
  if(d.qadd){ const [i,gi]=d.qadd.split('.').map(Number), inp=document.getElementById(`qadd-${i}-${gi}`), v=inp.value.trim(); if(!v){ inp.focus(); return } const q=S.Q[S.qTab][i], g=q.groups?q.groups[gi]:q;
    g.opts.push({v:'c'+Date.now().toString(36), ar:v, en:v, img:q.type==='img'?g.opts[0].img:undefined, sw:g.opts[0]?.sw?['#E6DAC3','#C39E57','#005642']:undefined}); persist(); adminQuestions(); return }
  if(t.id==='saveCom'){ const st=S.settings, val=id=>document.getElementById(id).value.trim(); st.name={ar:val('fnAr')||st.name.ar,en:val('fnEn')||st.name.en}; st.whatsapp=val('waN').replace(/\D/g,'')||st.whatsapp;
    st.disclaimer={ar:val('dAr'),en:val('dEn')}; st.oos=document.querySelector('input[name=oos]:checked')?.value||'alt'; persist(); toast(L10().savedSet); adminCommerce(); return }
});

document.addEventListener('input', e=>{
  const t=e.target;
  if(t.id==='libQ'){ S.lib.q=t.value; const pos=t.selectionStart; adminLibrary(); const q=document.getElementById('libQ'); q.focus(); try{q.setSelectionRange(pos,pos)}catch(_){} }
  if(t.id==='pkQ'){ S.pick.q=t.value; const pos=t.selectionStart; openPicker(); const q=document.getElementById('pkQ'); q.focus(); try{q.setSelectionRange(pos,pos)}catch(_){} }
  if(t.dataset.df && S.draft){ const [a,b]=t.dataset.df.split('.'); if(b) S.draft[a][b]=t.value; else S.draft[a]=t.value; }
});

document.addEventListener('change', e=>{
  const t=e.target, d=t.dataset;
  if(t.id==='libSt'){ S.lib.st=t.value; adminLibrary(); return }
  if(t.id==='pkCat'){ S.pick.cat=t.value; openPicker(); return }
  if(d.dsel && S.draft){ S.draft[d.dsel]=t.value; adminEditor(); return }
  if(d.dhero && S.draft){ S.draft.hero=+d.dhero; adminEditor(); return }
  if(t.id==='upImg' && t.files[0]){ readImage(t.files[0], url=>{ S.draft.image=url; S.draft.imageSrc='upload'; S.draft.hotspots={}; HOT=S.draft.items[0]?.id||null; adminEditor(); }); return }
  if(t.id==='qAll'){ const list=pendingImgs(); S.queueSel=new Set(t.checked?list.map(l=>l.id):[]); adminQueue(); return }
  if(d.qsel){ t.checked?S.queueSel.add(d.qsel):S.queueSel.delete(d.qsel); adminQueue(); return }
  if(d.qon!==undefined){ S.Q[S.qTab][+d.qon].on=t.checked; persist(); adminQuestions() }
});

/* ---- admin overrides ---- */
adminShell = function(sec, inner){
  const t=L10();
  const nav=[['admin-overview','chart',t.aOverview],['admin-library','grid',t.aLibrary,S.looks.filter(l=>l.kind==='room').length],['admin-queue','queue',t.aQueue,pendingImgs().filter(l=>l.kind==='room').length]];
  const set=[['admin-rules','tag',t.aRules],['admin-palettes','palette',t.aPal],['admin-mapping','link',t.aMap],['admin-ai','plug',t.aAI],['admin-questions','list',t.aQ],['admin-discounts','tag',DW().title],['admin-commerce','store',t.aCom]];
  app.innerHTML = protoBar('admin') + `<div class="admin"><nav class="side" aria-label="${t.vAdmin}"><div class="brand">${LOGO}</div>
    ${nav.map(([h,i,tt,c])=>`<a href="#${h}" class="${sec===h?'on':''}">${ic(i)}${tt}${c!=null?`<span class="cnt num">${nf(c)}</span>`:''}</a>`).join('')}
    <a href="#admin-new-room" class="${sec==='admin-new'?'on':''}">${ic('plus')}${t.aNew}</a><div class="grp-l">${t.aSettings}</div>
    ${set.map(([h,i,tt])=>`<a href="#${h}" class="${sec===h?'on':''}">${ic(i)}${tt}</a>`).join('')}<div class="spacer"></div><a class="lnk" href="imagine.html" target="_blank" rel="noopener">${ic('eye')}${IBImagineAdmin.word('customer')}</a></nav>
    <main class="main"><div class="in">${inner}</div></main></div>`;
};
function adminRules(){
  const r=rules(), t=L10(), noSize=Object.values(S.data.products).filter(p=>p.cat&&!p.dims&&(p.sec==='furniture'||p.sec==='rugs'));
  adminShell('admin-rules',`<div class="page-h"><div><h1>${t.aRules}</h1><p class="small muted">${t.rulesS}</p></div></div>
   <div class="box form"><div class="two">${[['smallMax',t.smallMax],['medMax',t.medMax],['clear',t.clear],['maxPct',t.maxPct],['chF',t.chF]].map(([k,l])=>`<div class="field"><label for="ru-${k}">${l}</label><input class="inp ltr" id="ru-${k}" data-rule="${k}" type="number" step="0.1" value="${r[k]}"></div>`).join('')}</div></div>
   <div class="box"><div class="h2">${t.perSec}</div><div class="tbl-w"><table class="ruletbl"><thead><tr><th>${t.cls}</th>${Object.keys(t.secs).map(s=>`<th>${t.secs[s]}</th>`).join('')}<th>${t.total}</th></tr></thead><tbody>
    ${['S','M','L'].map(c=>`<tr><td><b>${t.sizeCls[c]}</b></td>${Object.keys(t.secs).map(s=>`<td><input class="inp ltr" type="number" min="0" max="4" data-cnt="${c}.${s}" value="${r.counts[c][s]}"></td>`).join('')}<td class="num"><b>${nf(Math.min(10,Object.values(r.counts[c]).reduce((a,b)=>a+b,0)))}</b></td></tr>`).join('')}</tbody></table></div></div>
   <div class="box"><div class="h2">${ic('info','s')}${t.noSizeT} <span class="tag b-warn num">${nf(noSize.length)}</span></div><p class="small muted">${t.noSizeS(nf(noSize.length))}</p>
    <div class="ptiles" style="margin-top:10px">${noSize.slice(0,12).map(p=>`<a class="ptile" href="${p.url}" target="_blank" rel="noopener" style="text-decoration:none;color:inherit"><img src="${pimg(p.id)}" alt="" loading="lazy"><div><b>${esc(pname(p))}</b><span class="xs muted">${esc(lv(node(p.cat)))}</span></div></a>`).join('')}</div></div>`);
}
function adminPalettes(){
  const t=L10(), cur=S.palTab||'boho', all=[...new Set(Object.values(S.data.products).flatMap(p=>p.colors||[]))];
  adminShell('admin-palettes',`<div class="page-h"><div><h1>${t.aPal}</h1><p class="small muted">${t.palS}</p></div></div>
   <div class="row">${STYLES.map(s=>`<button class="chip" data-paltab="${s.v}" aria-pressed="${cur===s.v}">${esc(lv(s))}</button>`).join('')}</div>
   <div class="box">${(pals()[cur]||[]).map((p,i)=>`<div class="pal-edit"><span class="bars">${p.sw.map(c=>`<i style="background:${c}"></i>`).join('')}</span><div><b>${esc(lv(p))}</b><div class="chips" style="margin-top:4px">${p.tags.map(c=>`<span class="chip" style="min-height:28px">${colorName(c)}</span>`).join('')}</div></div><button class="icon-btn sq" data-paldel="${i}" aria-label="${t.remove}">${ic('trash','s')}</button></div>`).join('')}</div>
   <div class="box form"><div class="h2">${ic('plus','s')}${t.addPal}</div><div class="two"><div class="field"><label for="pn">${t.palName}</label><input class="inp" id="pn"></div>
     <div class="field"><span class="lab">${isAr()?'الألوان':'Colours'}</span><div class="row"><input type="color" id="pc1" value="#F3EBDD"><input type="color" id="pc2" value="#C39E57"><input type="color" id="pc3" value="#005642"></div></div></div>
     <div class="field"><span class="lab">${t.tags}</span><div class="chips">${all.slice(0,20).map(c=>`<label class="chip"><input type="checkbox" data-ptag="${esc(c)}"> ${colorName(c)}</label>`).join('')}</div></div>
     <div><button class="btn btn-gold" id="palAdd">${ic('plus')}${t.addPal}</button></div></div>`);
}
adminMapping = function(){
  const t=L10(), cur=S.mapTabR||'living', R0=roles()[cur];
  const rows=[...R0.furn,R0.rug,R0.cush,...R0.light,...R0.decor];
  const leafs=Object.values(S.data.tree).filter(n=>!n.kids.length&&n.n);
  adminShell('admin-mapping',`<div class="page-h"><div><h1>${t.aMap}</h1><p class="small muted">${t.mapNote}</p></div></div>
   <div class="row">${Object.keys(ROLES0).map(k=>`<button class="chip" data-maptabr="${k}" aria-pressed="${cur===k}">${t.roomOpts[k]}</button>`).join('')}</div>
   <div class="box"><div class="tbl-w"><table><thead><tr><th>${t.roleT}</th><th>${t.catsT}</th><th>${t.avail}</th></tr></thead><tbody>
   ${rows.map((r,ri)=>`<tr><td><b>${t.secs[r.sec]}</b><div class="xs muted">${r.k}</div></td><td><div class="chips">${r.cats.map((c,ci)=>node(c)?`<span class="chip" style="min-height:30px">${esc(lv(node(c)))}<button class="x" data-rcdel="${ri}.${ci}" aria-label="${t.remove}">×</button></span>`:'').join('')}
     <select class="inp-s" data-rcadd="${ri}" aria-label="${t.addCat}"><option value="">+ ${t.addCat}</option>${leafs.filter(n=>!r.cats.includes(n.id)).map(n=>`<option value="${n.id}">${esc(lv(node(n.parent)||{}))} › ${esc(lv(n))}</option>`).join('')}</select></div></td>
     <td><span class="tag b-ok num">${nf(Object.values(S.data.products).filter(p=>p.cat&&r.cats.some(c=>underNode(p.cat,c))).length)}</span></td></tr>`).join('')}</tbody></table></div></div>`);
};
adminCommerce = (function(orig){ return function(){ orig(); const t=L10(); const box=document.querySelector('.main .box.form'); if(!box) return; const f=document.createElement('fieldset'); f.className='field'; f.style.cssText='border:0;padding:0;margin:0';
  f.innerHTML=`<legend class="lab" style="margin-bottom:6px">${t.fashionSt}</legend>${[['soon',t.fsSoonO],['hidden',t.fsHideO]].map(([k,l])=>`<label class="row" style="min-height:32px"><input type="radio" name="fsst" value="${k}" ${(S.settings.fashion||'soon')===k?'checked':''}> ${l}</label>`).join('')}`;
  box.insertBefore(f, box.lastElementChild); }; })(adminCommerce);
openPicker = function(){
  ensureThumbs(); const D=S.draft, pf=S.pick||(S.pick={q:'',cat:'all'}), t=L10();
  const q=pf.q.trim().toLowerCase(), leafs=Object.values(S.data.tree).filter(n=>!n.kids.length&&n.n);
  const list=Object.values(S.data.products).filter(p=>p.cat&&(pf.cat==='all'||underNode(p.cat,+pf.cat))&&(!q||`${p.ar} ${p.en} ${p.maker}`.toLowerCase().includes(q)));
  const has=id=>D.items.some(i=>i.id===id);
  layer.innerHTML=`<div class="scrim" data-close-scrim><div class="sheet wide" role="dialog" aria-modal="true" aria-labelledby="pkt"><div class="sheet-head"><div class="row between"><div><h2 id="pkt" style="font-size:18px;font-weight:800">${t.pickerT}</h2><p class="xs muted">${t.pickerS} · <span class="num">${nf(list.length)}</span></p></div><button class="icon-btn" data-close aria-label="close">${ic('close')}</button></div>
   <div class="row"><label class="search" style="max-width:none"><span class="sr">search</span>${ic('search')}<input id="pkQ" type="search" placeholder="${t.searchPh}" value="${esc(pf.q)}"></label>
   <select class="inp-s" id="pkCat" aria-label="category"><option value="all">${t.allCats}</option>${S.data.roots.map(r=>`<optgroup label="${esc(lv(node(r)))}">${leafs.filter(n=>underNode(n.id,r)).map(n=>`<option value="${n.id}" ${String(pf.cat)===String(n.id)?'selected':''}>${esc(lv(n))} (${n.n})</option>`).join('')}</optgroup>`).join('')}</select></div></div>
   <div class="sheet-body"><div class="pgrid">${list.slice(0,120).map(p=>`<button class="ptile" data-pk="${p.id}" aria-pressed="${has(p.id)}"><img src="${pimg(p.id)}" alt="" loading="lazy"><div><b>${esc(pname(p))}</b><span class="xs muted ltr">${esc(p.maker)}</span>${p.dims?`<span class="size-t">${dimTxt(p)}</span>`:''}<span class="small" style="font-weight:800">${money(p.price)}</span></div></button>`).join('')}</div></div>
   <div class="sheet-foot"><span class="small muted">${esc(lv(D.title))}</span><button class="btn btn-gold" data-close>${t.done(nf(D.items.length))}</button></div></div></div>`;
};

document.addEventListener('click', e=>{
  const t=e.target.closest('button,a,label'); if(!t) return; const d=t.dataset;
  if(d.paltab){ S.palTab=d.paltab; adminPalettes(); return; }
  if(d.paldel!==undefined){ const arr=pals()[S.palTab||'boho']; if(arr.length>1){ arr.splice(+d.paldel,1); persist(); } adminPalettes(); return; }
  if(t.id==='palAdd'){ const n=document.getElementById('pn').value.trim(); if(!n){ document.getElementById('pn').focus(); return; } const tags=[...document.querySelectorAll('[data-ptag]:checked')].map(x=>x.dataset.ptag);
    pals()[S.palTab||'boho'].push({id:'p'+Date.now().toString(36),ar:n,en:n,sw:['pc1','pc2','pc3'].map(i=>document.getElementById(i).value),tags:tags.length?tags:['beige']}); persist(); toast(L10().savedSet); adminPalettes(); return; }
  if(d.maptabr){ S.mapTabR=d.maptabr; adminMapping(); return; }
  if(d.rcdel){ const [ri,ci]=d.rcdel.split('.').map(Number); const R0=roles()[S.mapTabR||'living']; const rows=[...R0.furn,R0.rug,R0.cush,...R0.light,...R0.decor]; if(rows[ri].cats.length>1){ rows[ri].cats.splice(ci,1); persist(); } adminMapping(); return; }
}, true);

document.addEventListener('change', e=>{
  const t=e.target, d=t.dataset;
  if(d.rule){ rules()[d.rule]=+t.value; persist(); toast(L10().savedSet); }
  if(d.cnt){ const [c,s]=d.cnt.split('.'); rules().counts[c][s]=Math.max(0,Math.min(4,+t.value||0)); persist(); adminRules(); toast(L10().savedSet); }
  if(d.rcadd!==undefined && t.value){ const R0=roles()[S.mapTabR||'living']; const rows=[...R0.furn,R0.rug,R0.cush,...R0.light,...R0.decor]; rows[+d.rcadd].cats.push(+t.value); persist(); adminMapping(); toast(L10().savedSet); }
  if(t.name==='fsst'){ S.settings.fashion=t.value; persist(); toast(L10().savedSet); }
}, true);
/* ---- the panel's routes (the prototype's render, admin part) ---- */
const persistLocal = persist;
persist = function(){ persistLocal(); IBImagineAdmin.persist(); };
const renderShop = render;
render = function(){
  if(!S.data) return; applyLang(); const r=route();
  if(!r.startsWith('admin')) return renderShop();
  document.title = lv(S.settings.name) + ' — ' + L10().vAdmin;
  if(r==='admin-overview') return adminOverview();
  if(r==='admin-library') return adminLibrary();
  if(r==='admin-queue') return adminQueue();
  if(r.startsWith('admin-new-')){ if(!S.draft||!S.draft.isNew){ S.draft=newLook('room'); S.draftErr=null; HOT=null } return adminEditor(); }
  if(r.startsWith('admin-edit-')){ const id=r.slice(11); const L=lookById(id); if(!L) return go('admin-library'); if(!S.draft||S.draft.id!==id){ S.draft=clone(L); S.draftErr=null; HOT=null } return adminEditor(); }
  if(r==='admin-ai') return adminAI();
  if(r==='admin-mapping') return adminMapping();
  if(r==='admin-questions') return adminQuestions();
  if(r==='admin-discounts') return adminDiscounts();
  if(r==='admin-commerce') return adminCommerce();
  if(r==='admin-rules') return adminRules();
  if(r==='admin-palettes') return adminPalettes();
  return go('admin-overview');
};
window.addEventListener('hashchange',()=>{ const r=route(); if(!r.startsWith('admin-edit-')&&!r.startsWith('admin-new-')) S.draft=null; });

/* ---- «إعدادات الخصم» (decision 16 — صفوت «رقم ٣»): fixed values on the cart, each a site coupon imagine-<min>; the admin edits, the
   team sees; the customer sees them on entry (tiersStrip) and the checkout link takes the highest the cart reaches. ---- */
const DW = () => (S.lang === 'en' ? {
  title:'Discount settings', open:'Open the discount settings', sub:'A discount on the customer’s whole «Imagine» cart: the higher the cart’s value, the bigger the discount. Each value is one coupon on the site, applied by itself in the checkout link.',
  readOnly:'Only the admin changes the discount — you can see it here.', tiers:'Values and their discounts', from:'When the cart reaches (EGP)', pct:'Discount (%)', code:'The coupon on the site',
  add:'Add a value', del:'Remove', save:'Save the discount', saved:'The discount is saved — the site’s coupons are being updated', reset:'Back to the defaults',
  preview:'What the customer sees', previewS:'On the home of «Imagine», in the cart and under every total.', site:'The coupons on the site', sync:'Update the coupons on the site', syncing:'Updating…',
  never:'Not updated in this visit yet — they update by themselves after a save.', okAt:t=>`Updated ${t}`, failed:'Not updated', counts:c=>`${c.made} new · ${c.updated} updated · ${c.drafted} taken off`,
  leak:'A fixed code can be shared and used on the site outside «Imagine».', max:'Up to 5 values.', none:'No discount — add a value.',
  err:{min:'Each value from 100 to 10,000,000 EGP, growing from one row to the next.', pct:'Each discount above 0 and up to 50%, growing with the value.'},
  example:(v,p,d)=>`A cart of ${v} gets ${p}% = ${d} off`,
} : {
  title:'إعدادات الخصم', open:'افتح إعدادات الخصم', sub:'خصم على سلة العميل كلها من «تخيّل»: كل ما قيمة السلة تكبر، الخصم يكبر. كل قيمة كوبون واحد على الموقع، وبيتحط لوحده في لينك الدفع.',
  readOnly:'تعديل الخصم للأدمن بس — إنت بتشوفه هنا.', tiers:'القيم وخصمها', from:'لما السلة توصل لـ (ج.م)', pct:'نسبة الخصم (٪)', code:'الكوبون على الموقع',
  add:'ضيف قيمة', del:'شيل', save:'احفظ الخصم', saved:'الخصم اتحفظ — كوبونات الموقع بتتحدّث', reset:'رجّع الافتراضي',
  preview:'شكلها عند العميل', previewS:'في أول «تخيّل» وفي السلة وتحت كل إجمالي.', site:'الكوبونات على الموقع', sync:'حدّث الكوبونات على الموقع', syncing:'بنحدّث…',
  never:'لسه ماتحدّثتش في الزيارة دي — بتتحدّث لوحدها بعد الحفظ.', okAt:t=>`اتحدّثت ${t}`, failed:'مااتحدّثتش', counts:c=>`${nf(c.made)} جديد · ${nf(c.updated)} اتحدّث · ${nf(c.drafted)} اتشال`,
  leak:'الكود الثابت ممكن ينتشر ويتستخدم على الموقع من غير «تخيّل».', max:'لحد ٥ قيم.', none:'مفيش خصم — ضيف قيمة.',
  err:{min:'كل قيمة من ١٠٠ لـ ١٠٬٠٠٠٬٠٠٠ ج.م، وكل صف أكبر من اللي قبله.', pct:'كل خصم أكبر من صفر ولحد ٥٠٪، ويكبر مع القيمة.'},
  example:(v,p,d)=>`سلة بـ ${v} تاخد ${p}٪ = خصم ${d}`,
});
function discDraft(){ if(!S.discDraft) S.discDraft=clone((window.IBImagineDiscount&&IBImagineDiscount.tiersOf(S.settings.tiers))||(window.IBImagineDiscount?IBImagineDiscount.TIERS0:[])); return S.discDraft; }
function discErr(rows){
  if(!rows.length) return null; let pm=0, pp=0;
  for(const r of rows){ if(!Number.isInteger(r.min)||r.min<100||r.min>10000000||r.min<=pm) return 'min'; if(!(r.pct>0&&r.pct<=50)||r.pct<=pp) return 'pct'; pm=r.min; pp=r.pct; }
  return null;
}
function adminDiscounts(){
  const w=DW(), adm=IBImagineAdmin.isAdmin(), rows=discDraft(), err=discErr(rows), cs=IBImagineAdmin.couponState(), pre=String(S.settings.coupon||'imagine');
  const dis=adm?'':'disabled';
  const ex=rows.length?rows[rows.length-1]:null;
  const stTxt=cs.busy?w.syncing:cs.at==null?w.never:cs.ok?`${w.okAt(cs.at.toLocaleTimeString(isAr()?'ar-EG':'en-GB',{hour:'numeric',minute:'2-digit'}))}${cs.counts?' · '+w.counts(cs.counts):''}`:`${w.failed}${cs.message?' — '+esc(cs.message):''}`;
  adminShell('admin-discounts',`<div class="page-h"><div><h1>${w.title}</h1><p class="small muted" style="max-width:62ch">${w.sub}</p></div>
     ${adm?`<button class="btn btn-gold" id="discSave" ${err?'disabled':''}>${ic('check')}${w.save}</button>`:''}</div>
   ${adm?'':`<div class="box disc-ro" role="note">${ic('info','s')} ${w.readOnly}</div>`}
   <div class="disc-grid">
    <div class="box"><div class="row between" style="margin-bottom:10px"><div class="h2" style="margin:0">${w.tiers}</div><span class="xs muted">${w.max}</span></div>
     ${rows.length?`<div class="disc-rows" role="list">${rows.map((r,i)=>`<div class="disc-row" role="listitem">
       <span class="disc-n num" aria-hidden="true">${nf(i+1)}</span>
       <div class="field"><label for="dmin-${i}">${w.from}</label><input class="inp ltr num" id="dmin-${i}" data-dmin="${i}" type="number" inputmode="numeric" min="100" step="100" value="${r.min}" ${dis}></div>
       <div class="field"><label for="dpct-${i}">${w.pct}</label><input class="inp ltr num" id="dpct-${i}" data-dpct="${i}" type="number" inputmode="decimal" min="1" max="50" step="0.5" value="${r.pct}" ${dis}></div>
       <div class="field disc-code"><span class="lab">${w.code}</span><code class="ltr">${esc(pre)}-${r.min}</code></div>
       ${adm?`<button class="icon-btn disc-del" data-ddel="${i}" aria-label="${w.del} ${nf(i+1)}">${ic('trash')}</button>`:''}
     </div>`).join('')}</div>`:`<div class="empty">${ic('tag')}<b>${w.none}</b></div>`}
     ${err?`<p class="disc-err" role="alert">${ic('info','s')} ${w.err[err]}</p>`:''}
     ${adm?`<div class="row" style="margin-top:12px;gap:8px"><button class="btn btn-line" id="discAdd" ${rows.length>=5?'disabled':''}>${ic('plus','s')}${w.add}</button><button class="btn btn-ghost" id="discReset">${ic('refresh','s')}${w.reset}</button></div>`:''}
    </div>
    <div class="stack" style="gap:18px">
     <div class="box"><div class="h2">${ic('eye','s')}${w.preview}</div><p class="xs muted" style="margin-bottom:10px">${w.previewS}</p>
      ${rows.length&&!err?`<div class="tiers-chips">${rows.map(t=>`<span class="tier-chip"><span class="num">${isAr()?'من':'From'} ${money(t.min)}</span><b class="num">${nf(t.pct)}٪</b></span>`).join('')}</div>
      ${ex?`<p class="small" style="margin-top:10px">${w.example(money(ex.min),nf(ex.pct),money(ex.min*ex.pct/100))}</p>`:''}`:`<p class="small muted">—</p>`}</div>
     <div class="box"><div class="h2">${ic('store','s')}${w.site}</div>
      <p class="small ${cs.ok===false?'disc-bad':''}" aria-live="polite">${stTxt}</p>
      <p class="xs muted" style="margin-top:6px">${ic('info','s')} ${w.leak}</p>
      <button class="btn btn-line" id="discSync" style="margin-top:10px" ${cs.busy?'disabled':''}>${ic('refresh','s')}${cs.busy?w.syncing:w.sync}</button></div>
    </div>
   </div>`);
}
document.addEventListener('input', e=>{
  const t=e.target; if(!t.dataset) return;
  if(t.dataset.dmin!=null||t.dataset.dpct!=null){ const rows=discDraft(), i=+(t.dataset.dmin??t.dataset.dpct);
    if(t.dataset.dmin!=null) rows[i].min=Math.round(+t.value||0); else rows[i].pct=Math.round((+t.value||0)*2)/2;
    const id=t.id, pos=t.selectionStart; adminDiscounts(); const n=document.getElementById(id); if(n){ n.focus(); try{ n.setSelectionRange(pos,pos) }catch(_){} } }
});
document.addEventListener('click', e=>{
  const b=e.target.closest&&e.target.closest('#discAdd,#discReset,#discSave,#discSync,[data-ddel]'); if(!b) return;
  if(b.id==='discAdd'){ const rows=discDraft(), last=rows[rows.length-1]; if(rows.length<5) rows.push(last?{min:last.min*2,pct:Math.min(50,last.pct+3)}:{min:10000,pct:5}); adminDiscounts(); return; }
  if(b.id==='discReset'){ S.discDraft=clone(IBImagineDiscount.TIERS0); adminDiscounts(); return; }
  if(b.dataset.ddel!=null){ discDraft().splice(+b.dataset.ddel,1); adminDiscounts(); return; }
  if(b.id==='discSync'){ IBImagineAdmin.syncCoupons(); return; }
  if(b.id==='discSave'){ const rows=discDraft(); if(discErr(rows)) return; S.settings.tiers=rows.length?clone(rows):null; persist(); toast(DW().saved); return; }
});
window.addEventListener('hashchange',()=>{ if(route()!=='admin-discounts') S.discDraft=null; });
