// editor: the customer's screen for the `full` shape — templates, photos, words, background, layers, the palette and its hex, undo
// and redo, zoom, autosave, and the design opening again after it was locked (PLAN sections 4 and 5). The drawing is render.js, the
// document is doc.js; this file is only the screen. Everything it says comes from text.js in the page's own language.
import { renderSvg } from './render.js';
import * as D from './doc.js';

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
const icon = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); return s; };
export const ICON = {
  back: 'M15 5l-7 7 7 7', undo: 'M9 7L4 12l5 5M4 12h9a6 6 0 010 12', redo: 'M15 7l5 5-5 5M20 12h-9a6 6 0 000 12',
  minus: 'M5 12h14', plus: 'M12 5v14M5 12h14', fit: 'M4 9V4h5M20 15v5h-5M20 9V4h-5M4 15v5h5',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z',
  eyeoff: 'M3 3l18 18M10.6 6.2A9.6 9.6 0 0112 6c6 0 10 6 10 6a17 17 0 01-3 3.6M6.2 8.3A17 17 0 002 12s4 6 10 6c1.4 0 2.7-.3 3.8-.8',
  up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  photo: 'M4 5h16v14H4zM8 11l3 3 3-4 4 5H6z', text: 'M6 5h12M12 5v14M9 19h6', close: 'M6 6l12 12M18 6L6 18',
};

const CLIP = 'clip';

/** Everything the screen needs, and nothing else: the words, the product's own configuration, the design, and how to save it. */
export function mount(host, o) {
  const { t, lang, config, design, save, confirmDesign, photoStart, photoDone, uploadFile, cart, leave, openLatest } = o;
  const dir = lang === 'en' ? 'ltr' : 'rtl';
  const areas = config.areas || [];
  let area = areas.find((a) => a.id === design.area) || areas[0];
  const hist = new D.History(design.doc || D.newDoc({ area }));
  // a design that was never saved is version 0 (not 1): the first save has to match the row the server made
  const startVersion = Number.isInteger(design.version) ? design.version : 0;
  const state = { tab: 'tpl', occ: null, sel: null, zoom: 1, fit: 1, step: 'design', version: startVersion, saving: 0, savedAt: 0, conflict: false, busy: false, notes: [], carted: false };
  const photos = { ...(design.photos || {}) }; // asset id → href, for the pictures this design already has
  const sizes = new Map(); // asset id → {w, h} of the original, for the «small for this size» note
  let timer = 0, dead = false;

  const root = el('div', { className: 'shell' });
  const bar = el('header', { className: 'bar' });
  const tools = el('div', { className: 'tools' });
  const main = el('main');
  const stagewrap = el('div', { className: 'stagewrap' });
  const hint = el('p', { className: 'hint', textContent: t.tapToEdit });
  const panel = el('section', { className: 'panel' });
  const foot = el('footer', { className: 'foot' });
  host.replaceChildren(root);
  root.append(bar, tools, main, panel, foot);

  const T = (k, ...a) => { const v = t[k]; return typeof v === 'function' ? v(...a) : v; };
  const fontFamily = (id) => (config.fonts || []).find((f) => f.id === id)?.family || id || 'Cairo';
  const fontList = (config.fonts || []).map((f) => ({ id: f.id, family: f.family || f.id, weight: f.weight || 400 }));
  const artOf = (tpl, over) => { const one = (config.templates || []).find((x) => x.id === tpl); return one && !over ? (one.art || '') : ''; };

  // ---------------------------------------------------------------- the stage
  const stage = el('div', { className: 'stage' });
  const selBox = el('div', { className: 'sel', hidden: true });
  stagewrap.append(stage, hint);
  main.append(stagewrap);

  function drawStage() {
    const doc = hist.doc;
    const svg = renderSvg(doc, { w: doc.w, h: doc.h, shape: area.shape || 'rect' }, { art: artOf, photos, fonts: fontList, dir });
    stage.innerHTML = svg;
    const node = stage.firstElementChild;
    const scale = state.fit * state.zoom;
    stage.style.width = Math.max(80, Math.round(doc.w * scale)) + 'px';
    stage.style.height = Math.max(60, Math.round(doc.h * scale)) + 'px';
    const groups = [...node.querySelectorAll(':scope > g > g')];
    const shown = doc.objs.filter((x) => x.off !== true);
    groups.forEach((g, i) => { if (shown[i]) g.setAttribute('data-obj', shown[i].id); });
    stage.append(selBox);
    drawSel();
  }

  function fitStage() {
    const box = stagewrap.getBoundingClientRect();
    const doc = hist.doc;
    const w = Math.max(120, box.width - 32), h = Math.max(120, box.height - 32);
    state.fit = Math.min(w / doc.w, h / doc.h);
    drawStage();
  }

  function drawSel() {
    const id = state.sel;
    const g = id && stage.querySelector(`[data-obj="${id}"]`);
    const obj = id && hist.doc.objs.find((x) => x.id === id);
    if (!g || !obj || obj.off === true) { selBox.hidden = true; return; }
    const b = g.getBBox();
    const k = state.fit * state.zoom;
    Object.assign(selBox.style, { insetInlineStart: (b.x * k) + 'px', insetBlockStart: (b.y * k) + 'px', width: Math.max(8, b.width * k) + 'px', height: Math.max(8, b.height * k) + 'px' });
    selBox.hidden = false;
    selBox.setAttribute('data-for', id);
  }

  const select = (id) => { state.sel = id; drawSel(); drawPanel(); };

  // a tap picks the topmost thing under the finger; a drag moves it
  let drag = null;
  stage.addEventListener('pointerdown', (e) => {
    if (state.step !== 'design' || design.locked) return;
    const svg = stage.querySelector('svg');
    if (!svg) return;
    const box = svg.getBoundingClientRect();
    const k = hist.doc.w / box.width;
    const px = (e.clientX - box.left) * k, py = (e.clientY - box.top) * k;
    let hit = null;
    for (const g of [...svg.querySelectorAll(':scope > g > g')]) {
      const id = g.getAttribute('data-obj');
      if (!id) continue;
      const b = g.getBBox();
      if (px >= b.x - 1 && px <= b.x + b.width + 1 && py >= b.y - 1 && py <= b.y + b.height + 1) hit = { id, b };
    }
    if (!hit) { select(null); return; }
    const obj = hist.doc.objs.find((x) => x.id === hit.id);
    if (!obj) return;
    select(hit.id);
    drag = { id: hit.id, dx: px - obj.x, dy: py - obj.y, moved: false, start: { x: obj.x, y: obj.y }, before: D.clone(hist.doc) };
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const svg = stage.querySelector('svg');
    if (!svg) return;
    const box = svg.getBoundingClientRect();
    const k = hist.doc.w / box.width;
    const doc = D.clone(hist.doc);
    const obj = doc.objs.find((x) => x.id === drag.id);
    if (!obj) return;
    const x = (e.clientX - box.left) * k - drag.dx, y = (e.clientY - box.top) * k - drag.dy;
    if (Math.abs(x - drag.start.x) < 0.4 && Math.abs(y - drag.start.y) < 0.4) return;
    drag.moved = true;
    D.moveObj(doc, drag.id, x, y);
    hist.replace(doc);
    drawStage();
  });
  const endDrag = () => { if (!drag) return; const moved = drag.moved, before = drag.before, after = hist.doc; drag = null; if (!moved) return; hist.replace(before); hist.push(after); commit(false); };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  // ---------------------------------------------------------------- the shell
  function drawBar() {
    const home = el('a', { className: 'home', href: 'https://ibtekr.club/', 'aria-label': 'ابتكر' });
    home.append(el('img', { src: 'img/logo.svg', width: 132, height: 22, alt: '' }));
    const no = el('span', { className: 'no' }, T('designNo') + ' ', el('b', { textContent: 'D-' + (design.no || '') }));
    const now = state.step === 'preview' ? 1 : 0;
    const steps = el('ol', { className: 'steps' }, ...[0, 1, 2].map((i) => el('li', { textContent: T('steps')[i], ...(i === now ? { 'aria-current': 'step' } : {}) })));
    bar.replaceChildren(home, no, steps);
  }

  function drawTools() {
    const doc = hist.doc;
    const undo = el('button', { className: 'ib', type: 'button', 'aria-label': T('undo'), title: T('undo'), ...(hist.canUndo ? {} : { 'aria-disabled': 'true' }) }, icon(ICON.undo));
    undo.onclick = () => { if (!hist.canUndo) return; hist.undo(); state.sel = null; drawAll(); commit(false); };
    const redo = el('button', { className: 'ib', type: 'button', 'aria-label': T('redo'), title: T('redo'), ...(hist.canRedo ? {} : { 'aria-disabled': 'true' }) }, icon(ICON.redo));
    redo.onclick = () => { if (!hist.canRedo) return; hist.redo(); state.sel = null; drawAll(); commit(false); };
    const out = el('output', { textContent: Math.round(state.zoom * 100) + '%' });
    const zo = el('button', { className: 'ib', type: 'button', 'aria-label': T('zoomOut'), title: T('zoomOut') }, icon(ICON.minus));
    zo.onclick = () => { state.zoom = Math.max(0.5, Math.round((state.zoom - 0.2) * 10) / 10); drawStage(); drawTools(); };
    const zi = el('button', { className: 'ib', type: 'button', 'aria-label': T('zoomIn'), title: T('zoomIn') }, icon(ICON.plus));
    zi.onclick = () => { state.zoom = Math.min(3, Math.round((state.zoom + 0.2) * 10) / 10); drawStage(); drawTools(); };
    const fit = el('button', { className: 'ib', type: 'button', 'aria-label': T('fit'), title: T('fit') }, icon(ICON.fit));
    fit.onclick = () => { state.zoom = 1; fitStage(); drawTools(); };
    const areaSel = areas.length > 1 ? el('select', { 'aria-label': T('area') }, ...areas.map((a, i) => el('option', { value: a.id, textContent: a[lang] || T('areaOf', i + 1, areas.length) }))) : null;
    if (areaSel) {
      areaSel.value = area.id;
      areaSel.onchange = () => { area = areas.find((a) => a.id === areaSel.value) || area; const doc = D.clone(hist.doc); doc.w = area.w; doc.h = area.h; hist.replace(doc); state.sel = null; drawAll(); commit(true); };
    }
    tools.replaceChildren(undo, redo, el('span', { className: 'sp' }), ...(areaSel ? [areaSel] : []), el('div', { className: 'zoom' }, zo, out, zi, fit));
  }

  function drawFoot() {
    const saved = state.conflict ? null : state.saving ? el('p', { className: 'ok', textContent: T('saving') }) : state.savedAt ? el('p', { className: 'ok', textContent: T('saved') }) : null;
    if (state.step === 'preview' && !design.locked) {
      const box = el('input', { type: 'checkbox', id: 'ok' });
      const go = el('button', { className: 'btn main', type: 'button', textContent: T('toCart'), 'aria-disabled': 'true' });
      // ticking the sentence only lets the button go: the footer is not rebuilt under the customer's finger
      box.onchange = () => { state.confirmed = box.checked; go.setAttribute('aria-disabled', String(!box.checked)); };
      state.confirmed = false;
      go.onclick = () => { if (!state.confirmed) { foot.append(el('p', { className: 'err', role: 'alert', textContent: T('mustConfirm') })); return; } goToCart(go); };
      const back = el('button', { className: 'btn line', type: 'button', textContent: T('prev') });
      back.onclick = () => { state.step = 'design'; drawAll(); };
      foot.replaceChildren(saved || el('span'), el('div', { className: 'row' }, el('label', { className: 'check' }, box, el('span', { textContent: T('confirm') })), go), el('p', { className: 'note', textContent: T('confirmNote') }), back);
    } else if (state.step === 'design' && !design.locked) {
      const next = el('button', { className: 'btn main', type: 'button', textContent: T('preview') });
      next.onclick = () => { state.step = 'preview'; drawAll(); };
      foot.replaceChildren(saved || el('span'), el('div', { className: 'row' }, el('span', { className: 'note', textContent: T('readyText') }), next));
    } else foot.replaceChildren();
  }

  function drawAll() { drawBar(); drawTools(); drawStage(); drawPanel(); drawFoot(); }

  // a change the customer made: history, screen, and a save a moment later
  function commit(repaint = true) {
    if (repaint) drawStage();
    drawTools(); drawPanel(); drawFoot();
    scheduleSave();
  }

  host.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); e.shiftKey ? hist.canRedo && hist.redo() : hist.canUndo && hist.undo(); state.sel = null; drawAll(); commit(false); return; }
    if (e.key === 'Escape' && state.sel) { e.preventDefault(); select(null); return; } // Escape closes the selection, not the popup around us
    if (state.sel && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) && state.step === 'design') {
      e.preventDefault();
      const doc = D.clone(hist.doc), obj = doc.objs.find((x) => x.id === state.sel);
      if (!obj) return;
      const step = e.shiftKey ? 5 : 1;
      D.moveObj(doc, obj.id, obj.x + (e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0), obj.y + (e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0));
      hist.replace(doc); commit();
    }
  });

  // ---------------------------------------------------------------- saving
  function scheduleSave() { if (design.locked) return; clearTimeout(timer); timer = setTimeout(flush, 1200); }
  async function flush() {
    clearTimeout(timer);
    if (dead || design.locked || state.conflict) return;
    const body = D.toServer(hist.doc);
    state.saving += 1; drawFoot();
    const r = await save({ area: area.id, doc: body, version: state.version });
    state.saving -= 1;
    if (dead) return;
    if (r.ok) { state.version = r.data.version ?? state.version; state.savedAt = Date.now(); }
    else if (r.status === 409) { state.conflict = true; }
    else state.savedAt = 0;
    drawFoot(); if (state.conflict) drawPanel();
  }

  // ---------------------------------------------------------------- the cart
  async function goToCart(btn) {
    btn.setAttribute('aria-disabled', 'true'); btn.textContent = T('adding');
    await flush();
    if (state.conflict) { drawPanel(); btn.removeAttribute('aria-disabled'); btn.textContent = T('toCart'); return; }
    const c = await confirmDesign({ version: state.version, notes: state.notes });
    if (!c.ok) { btn.removeAttribute('aria-disabled'); btn.textContent = T('toCart'); foot.append(el('p', { className: 'err', role: 'alert', textContent: T('saveFailed') })); return; }
    const r = await cart();
    if (!r.ok) { btn.removeAttribute('aria-disabled'); btn.textContent = T('toCart'); foot.append(el('p', { className: 'err', role: 'alert', textContent: T('failed') })); return; }
    leave(r.url);
  }

  // ---------------------------------------------------------------- the panels
  const INKS = () => (config.palette && config.palette.length ? config.palette : ['#2E2A1B', '#FFF7EF', '#005642', '#C39E57', '#A3273B', '#6E1526', '#0E3B4A', '#1F2A44', '#D9683A', '#E6BA65']);
  const tplThumb = (tpl) => {
    const doc = { v: 1, w: area.w, h: area.h, bg: tpl.bg || null, objs: (tpl.objs || []).map((o) => ({ ...o, ...(o.k === 'art' ? { tpl: tpl.id } : {}) })) };
    if (tpl.art && !doc.objs.some((o) => o.k === 'art')) doc.objs.unshift({ id: 'art', k: 'art', tpl: tpl.id, x: doc.w / 2, y: doc.h / 2, w: doc.w, h: doc.h });
    const wrap = el('span', { className: 'tpl-art' });
    wrap.innerHTML = renderSvg(doc, { w: area.w, h: area.h, shape: area.shape || 'rect' }, { art: artOf, photos, fonts: fontList, dir });
    return wrap.firstElementChild;
  };

  function panelTemplates(body) {
    const occ = el('div', { className: 'chips' }, el('button', { className: 'chip', type: 'button', textContent: T('allOccasions'), 'aria-pressed': String(!state.occ) }), ...(config.occasions || []).map((x) => {
      const b = el('button', { className: 'chip', type: 'button', textContent: x[lang] || x.id, 'aria-pressed': String(state.occ === x.id) });
      b.onclick = () => { state.occ = state.occ === x.id ? null : x.id; drawPanel(); };
      return b;
    }));
    occ.firstElementChild.onclick = () => { state.occ = null; drawPanel(); };
    const list = (config.templates || []).filter((x) => !state.occ || (x.occ || []).includes(state.occ));
    const grid = el('div', { className: 'grid' });
    for (const tpl of list) {
      const b = el('button', { className: 'tpl', type: 'button', 'aria-label': tpl[lang] || tpl.id, title: tpl[lang] || tpl.id, 'aria-pressed': String(hist.doc.objs.some((x) => x.k === 'art' && x.tpl === tpl.id)) }, tplThumb(tpl), el('span', { textContent: tpl[lang] || tpl.id }));
      b.onclick = () => { const doc = D.clone(hist.doc); D.applyTemplate(doc, { ...tpl, objs: tpl.objs || [] }); hist.push(doc); state.sel = null; commit(); };
      grid.append(b);
    }
    body.append(occ, list.length ? grid : el('p', { className: 'note', textContent: T('noTemplates') }));
  }

  function panelPhotos(body) {
    const input = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true });
    const up = el('button', { className: 'btn line', type: 'button', textContent: T('upload') });
    up.onclick = () => input.click();
    input.onchange = async () => { const f = input.files && input.files[0]; if (f) await addPhoto(f, up); input.value = ''; };
    body.append(el('div', { className: 'group' }, up, input, el('p', { className: 'note', textContent: T('photoHint') })));
    const mine = Object.keys(photos);
    if (!mine.length) { body.append(el('p', { className: 'note', textContent: T('noPhotos') })); return; }
    const grid = el('div', { className: 'pics' });
    for (const id of mine) {
      const small = sizes.get(id) && Math.min(sizes.get(id).w, sizes.get(id).h) < 700;
      const b = el('button', { className: 'pic' + (small ? ' bad' : ''), type: 'button', 'aria-label': T('photoLayer'), title: T('addPhoto') });
      b.append(el('img', { src: photos[id], alt: '' }));
      b.onclick = () => { placePhoto(id); };
      const x = el('button', { className: 'x', type: 'button', 'aria-label': T('deletePhoto'), title: T('deletePhoto'), textContent: '×' });
      x.onclick = (e) => { e.stopPropagation(); deletePhoto(id); };
      const one = el('span', { className: 'pic' }, b);
      one.append(x);
      grid.append(one);
    }
    body.append(grid, smallNote(mine));
  }

  const smallNote = (ids) => { const bad = ids.filter((id) => sizes.get(id) && Math.min(sizes.get(id).w, sizes.get(id).h) < 700); return bad.length ? el('p', { className: 'warn', textContent: T('photoBad') }) : el('span'); };

  function placePhoto(assetId) {
    const doc = D.clone(hist.doc);
    const sel = doc.objs.find((x) => x.id === state.sel && (x.k === 'frame' || x.k === 'photo'));
    if (sel) D.setPhoto(doc, sel.id, assetId);
    else { const f = D.addFrame(doc, assetId); if (f) state.sel = f.id; }
    hist.push(doc); commit();
  }

  function deletePhoto(assetId) {
    const doc = D.clone(hist.doc);
    let used = false;
    for (const o of doc.objs) if (o.p === assetId) { o.p = undefined; used = true; }
    hist.push(doc);
    delete photos[assetId];
    commit();
    if (used) panel.append(el('p', { className: 'note', textContent: T('photoGone') }));
  }

  async function addPhoto(file, btn) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { panel.append(el('p', { className: 'err', textContent: T('photoHint') })); return; }
    const limit = (config.limits && config.limits.maxBytes) || 20 * 1024 * 1024;
    if (file.size > limit) { panel.append(el('p', { className: 'err', textContent: T('photoHint') })); return; }
    btn.textContent = T('uploading'); btn.setAttribute('aria-disabled', 'true');
    const start = await photoStart({ mime: file.type, bytes: file.size });
    if (!start.ok) { btn.removeAttribute('aria-disabled'); btn.textContent = T('upload'); panel.append(el('p', { className: 'err', textContent: T('saveFailed') })); return; }
    const put = await uploadFile(start.data.url, file, start.data.headers || {});
    if (!put.ok) { btn.removeAttribute('aria-disabled'); btn.textContent = T('upload'); panel.append(el('p', { className: 'err', textContent: T('failed') })); return; }
    const done = await photoDone({ path: start.data.path });
    btn.removeAttribute('aria-disabled'); btn.textContent = T('upload');
    if (!done.ok) { panel.append(el('p', { className: 'err', textContent: T('failed') })); return; }
    photos[done.data.id] = done.data.url;
    sizes.set(done.data.id, { w: done.data.w, h: done.data.h });
    placePhoto(done.data.id);
  }

  function panelText(body) {
    const doc = hist.doc;
    const sel = doc.objs.find((x) => x.id === state.sel && x.k === 'text');
    const add = el('button', { className: 'btn line', type: 'button', textContent: T('addText') });
    add.onclick = () => { const d = D.clone(hist.doc); const def = (config.fonts || []).find((f) => f.def) || (config.fonts || [])[0] || { id: 'Cairo' }; const o = D.addText(d, { font: def.id, text: T('emptyText') }); if (o) state.sel = o.id; hist.push(d); commit(); };
    body.append(el('div', { className: 'group' }, add));
    if (!sel) { body.append(el('p', { className: 'note', textContent: T('tapToEdit') })); return; }
    const ta = el('textarea', { value: sel.t, maxLength: D.MAX_LINE_CHARS * D.MAX_LINES, 'aria-label': T('words') });
    let t0 = 0;
    ta.oninput = () => { clearTimeout(t0); const v = ta.value; t0 = setTimeout(() => { const d = D.clone(hist.doc); D.setText(d, sel.id, { t: v }); hist.replace(d); commit(false); drawStage(); }, 250); };
    ta.onblur = () => { const d = D.clone(hist.doc); D.setText(d, sel.id, { t: ta.value }); hist.push(d); commit(); };
    body.append(el('label', { className: 'field' }, el('span', { textContent: T('words') }), ta));
    const fonts = el('div', { className: 'chips' }, ...(config.fonts || []).map((f) => {
      const b = el('button', { className: 'chip', type: 'button', textContent: f[lang] || f.id, 'aria-pressed': String(sel.f === f.id) });
      b.style.setProperty('font-family', `'${f.family || f.id}'`);
      b.onclick = () => setText({ f: f.id });
      return b;
    }));
    body.append(el('div', { className: 'group' }, el('h3', { textContent: T('font') }), fonts));
    body.append(colourGroup(T('colour'), sel.c, (c) => setText({ c })));
    body.append(sizeGroup(sel));
    const align = el('div', { className: 'chips' }, ...['right', 'center', 'left'].map((a) => {
      const b = el('button', { className: 'chip', type: 'button', textContent: T(a), 'aria-pressed': String((sel.al || 'center') === a) });
      b.onclick = () => setText({ al: a });
      return b;
    }));
    body.append(el('div', { className: 'group' }, el('h3', { textContent: T('align') }), align, el('p', { className: 'note', textContent: T('textHint') })));
    const del = el('button', { className: 'btn line', type: 'button', textContent: T('remove') });
    del.onclick = () => removeSelected();
    body.append(del);
  }

  function setText(patch) { const d = D.clone(hist.doc); D.setText(d, state.sel, patch); hist.push(d); commit(); }

  function sizeGroup(sel) {
    const px = D.pxOfMm(sel.z);
    const inp = el('input', { type: 'text', inputMode: 'numeric', dir: 'ltr', value: String(px), 'aria-label': T('size') });
    const apply = (v) => { const n = Number(String(v).replace(/[^\d.]/g, '')); if (Number.isFinite(n) && n >= 4) setText({ z: D.mmOfPx(n) }); };
    inp.onchange = () => apply(inp.value);
    inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); apply(inp.value); } };
    const minus = el('button', { className: 'ib', type: 'button', 'aria-label': T('zoomOut'), title: T('zoomOut') }, icon(ICON.minus));
    minus.onclick = () => setText({ z: D.mmOfPx(Math.max(4, px - 2)) });
    const plus = el('button', { className: 'ib', type: 'button', 'aria-label': T('zoomIn'), title: T('zoomIn') }, icon(ICON.plus));
    plus.onclick = () => setText({ z: D.mmOfPx(px + 2) });
    return el('div', { className: 'group' }, el('h3', { textContent: T('size') }), el('div', { className: 'size' }, minus, inp, el('b', { textContent: 'px' }), plus));
  }

  function colourGroup(label, value, onPick) {
    const sw = el('div', { className: 'sw' }, ...INKS().map((c) => {
      const b = el('button', { type: 'button', 'aria-label': c, title: c, 'aria-pressed': String(String(value || '').toUpperCase() === c.toUpperCase()) });
      b.style.setProperty('background', c);
      b.onclick = () => onPick(c);
      return b;
    }));
    const hex = el('input', { type: 'text', value: (value || '').toUpperCase(), maxLength: 7, dir: 'ltr', 'aria-label': T('hex'), placeholder: '#005642' });
    hex.onchange = () => { const v = hex.value.trim(); if (/^#[0-9a-f]{6}$/i.test(v)) onPick(v.toUpperCase()); else hex.value = (value || '').toUpperCase(); };
    hex.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); hex.blur(); } };
    return el('div', { className: 'group' }, el('h3', { textContent: label }), sw, el('div', { className: 'hexrow' }, hex, el('b', { textContent: T('hex') })));
  }

  function panelBg(body) {
    const none = el('button', { className: 'btn line', type: 'button', textContent: T('bgNone'), 'aria-pressed': String(!hist.doc.bg) });
    none.onclick = () => setBg(null);
    body.append(none, colourGroup(T('background'), hist.doc.bg || '', (c) => setBg(c)));
  }
  function setBg(c) { const d = D.clone(hist.doc); D.setBg(d, c); hist.push(d); commit(); }

  function panelLayers(body) {
    const doc = hist.doc;
    const name = (o) => (o.k === 'text' ? (o.t.trim().replace(/\n/g, ' ') || T('emptyLayer')) : o.k === 'art' ? T('artLayer') : o.p ? T('photoLayer') : T('emptyFrame'));
    const list = el('ul', { className: 'layers' });
    for (const o of [...doc.objs].reverse()) {
      const row = el('li', { className: 'layer', 'aria-selected': String(state.sel === o.id) });
      const nm = el('button', { className: 'nm', type: 'button', textContent: name(o), 'data-off': String(o.off === true) });
      nm.onclick = () => select(o.id);
      const eye = el('button', { className: 'ib', type: 'button', 'aria-label': o.off ? T('show') : T('hide'), title: o.off ? T('show') : T('hide') }, icon(o.off ? ICON.eyeoff : ICON.eye));
      eye.onclick = () => { const d = D.clone(hist.doc); D.toggleHidden(d, o.id); hist.push(d); commit(); };
      const up = el('button', { className: 'ib', type: 'button', 'aria-label': T('up'), title: T('up') }, icon(ICON.up));
      up.onclick = () => { const d = D.clone(hist.doc); D.raise(d, o.id, 1); hist.push(d); commit(); };
      const down = el('button', { className: 'ib', type: 'button', 'aria-label': T('down'), title: T('down') }, icon(ICON.down));
      down.onclick = () => { const d = D.clone(hist.doc); D.raise(d, o.id, -1); hist.push(d); commit(); };
      const rm = el('button', { className: 'ib', type: 'button', 'aria-label': T('remove'), title: T('remove') }, icon(ICON.trash));
      rm.onclick = () => { state.sel = o.id; removeSelected(); };
      row.append(nm, eye, up, down, rm);
      list.append(row);
    }
    body.append(list);
  }

  function removeSelected() { const d = D.clone(hist.doc); D.removeObj(d, state.sel); state.sel = null; hist.push(d); commit(); }

  function drawPanel() {
    const tabs = el('div', { className: 'tabs', role: 'tablist' });
    const body = el('div', { className: 'body' });
    const names = { tpl: 'tpl', photo: 'photo', text: 'text', bg: 'bg', layers: 'layers' };
    for (const k of ['tpl', 'photo', 'text', 'bg', 'layers']) {
      const b = el('button', { type: 'button', role: 'tab', 'aria-selected': String(state.tab === k), textContent: T('tabs')[names[k]] });
      b.onclick = () => { state.tab = k; drawPanel(); };
      tabs.append(b);
    }
    if (state.conflict) {
      const open = el('button', { className: 'btn line', type: 'button', textContent: T('conflictOpen') });
      open.onclick = () => openLatest();
      body.append(el('div', { className: 'warn', role: 'alert' }, el('b', { textContent: T('conflict') }), el('span', { textContent: T('conflictText') }), open));
    }
    // the words tab opens on the words: the design's own first line, so the customer sees what they came to change (the prototype
    // picks the thing being edited the same way)
    if (state.tab === 'text' && !hist.doc.objs.some((o) => o.id === state.sel && o.k === 'text')) {
      const first = hist.doc.objs.find((o) => o.k === 'text' && o.off !== true);
      if (first) state.sel = first.id;
    }
    if (state.tab === 'tpl') panelTemplates(body);
    else if (state.tab === 'photo') panelPhotos(body);
    else if (state.tab === 'text') panelText(body);
    else if (state.tab === 'bg') panelBg(body);
    else panelLayers(body);
    panel.replaceChildren(tabs, body);
  }

  // ---------------------------------------------------------------- start
  state.confirmed = false;
  drawAll();
  requestAnimationFrame(() => { fitStage(); });
  addEventListener('resize', () => { if (!dead) fitStage(); });
  return { drawAll, fitStage, state, get doc() { return hist.doc; }, destroy() { dead = true; clearTimeout(timer); removeEventListener('resize', fitStage); }, commit, select };
}
