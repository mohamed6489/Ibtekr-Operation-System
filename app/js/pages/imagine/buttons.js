/* «تخيّل مع ابتكر» — the two buttons on the store's product pages: «ابني أوضتك» and «جرّبها في أوضتك» (decision 34 in
   docs/superpowers/plans/2026-12-23-imagine.md). What they say, how they look, where they stand and which products carry them = the team's
   (settings «imagine».buttons); the rules here are the server's own (supabase/functions/_shared/imagine.js — BUTTONS0 · buttonsOf ·
   buttonFor; tests/tools/imagine-buttons.test.mjs compares them) and the drawing is one: the panel's preview and the store show the same
   thing. Used by the panel as it is, and inside the generated app/imagine-buttons.js with site-buttons.js (tools/imagine/embed.mjs). */
(function () {
  'use strict';
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const DEF = {
    on: false, place: 'after', layout: 'row', shape: 'soft', size: 'm',
    room: { text: { ar: 'ابني أوضتك حواليها', en: 'Build a room around it' }, look: 'line', icon: true },
    piece: { text: { ar: 'جرّبها في أوضتك', en: 'See it in your room' }, look: 'green', icon: true },
    note: { ar: '', en: '' }, all: 'none', cats: {}, products: {},
  };
  const OK = { place: ['after', 'before', 'price', 'gallery'], layout: ['stack', 'row'], shape: ['soft', 'round', 'square'], size: ['m', 'l'], look: ['gold', 'green', 'dark', 'line', 'soft'], kind: ['both', 'room', 'piece', 'none'] };
  const text = (s, n) => String(s ?? '').replace(/[<>]/g, '').trim().slice(0, n);
  function of(saved) {
    const s = isObj(saved) ? saved : {}, one = (k, v, d) => (OK[k].includes(v) ? v : d);
    const words = (t, d) => { const x = isObj(t) ? t : {}; return { ar: text(x.ar, 100) || d.ar, en: text(x.en, 100) || d.en }; };
    const btn = (k) => { const b = isObj(s[k]) ? s[k] : {}, d = DEF[k]; return { text: words(b.text, d.text), look: one('look', b.look, d.look), icon: typeof b.icon === 'boolean' ? b.icon : d.icon }; };
    const map = (m) => Object.fromEntries(Object.entries(isObj(m) ? m : {}).filter(([id, v]) => /^[0-9]{1,12}$/.test(id) && OK.kind.includes(v)));
    return { on: s.on === true, place: one('place', s.place, DEF.place), layout: one('layout', s.layout, DEF.layout), shape: one('shape', s.shape, DEF.shape), size: one('size', s.size, DEF.size),
      room: btn('room'), piece: btn('piece'), note: words(s.note, DEF.note), all: one('kind', s.all, DEF.all), cats: map(s.cats), products: map(s.products) };
  }
  // which buttons a product carries: its own word, else the places it stands in (`at` — each with the ones above it, `up`: id → parent),
  // else the word for every piece of the home; a piece outside the home (`at` empty) carries its own word only
  function kindFor(b, id, at, up) {
    const own = b.products[String(id)]; if (own) return own; if (!at.length) return 'none';
    const said = []; for (const c of at) { const seen = new Set(); for (let x = c; x && !seen.has(x); x = Number(up(x)) || 0) { seen.add(x); const v = b.cats[String(x)]; if (v) { said.push(v); break; } } }
    const all = said.length ? said : [b.all], room = all.some((v) => v === 'both' || v === 'room'), piece = all.some((v) => v === 'both' || v === 'piece');
    return room && piece ? 'both' : room ? 'room' : piece ? 'piece' : 'none';
  }
  // the product numbers of the server's answer («3o7.1.4» — each the distance from the one before it, base 36)
  function has(packed, id) { let at = 0; for (const x of String(packed || '').split('.')) { const n = parseInt(x, 36); if (!(n > 0)) return false; at += n; if (at === id) return true; if (at > id) return false; } return false; }

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const IC = { room: '<path d="M4 11.5 12 5l8 6.5"/><path d="M6 10.5V19h12v-8.5"/><path d="M10 19v-5h4v5"/>', piece: '<path d="M8 4H5a1 1 0 0 0-1 1v3M16 4h3a1 1 0 0 1 1 1v3M8 20H5a1 1 0 0 1-1-1v-3M16 20h3a1 1 0 0 0 1-1v-3"/><path d="M8 12.5V11a1.5 1.5 0 0 1 1.5-1.5h5A1.5 1.5 0 0 1 16 11v1.5M7 12.5h10V15H7z"/>' };
  const CSS = `:host{display:block}
*{box-sizing:border-box}
.w{display:grid;gap:10px;font-size:14px;line-height:1.4}
.b{display:flex;flex-direction:column;gap:10px}
.l-row{flex-direction:row;flex-wrap:wrap}
.l-row button{flex:1 1 150px}
button{position:relative;display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:44px;margin:0;padding:6px 14px;border:1.5px solid transparent;border-radius:6px;background:transparent;color:inherit;font:inherit;font-weight:700;text-align:center;cursor:pointer;transition:background .15s,color .15s,border-color .15s;-webkit-tap-highlight-color:transparent}
.z-l button{min-height:52px;font-size:15.5px}
.s-round button{border-radius:999px}.s-square button{border-radius:0}
svg{width:20px;height:20px;flex:none;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.k-gold{background:#C39E57;color:#2E2A1B}.k-gold:hover{background:#B28F4D}
.k-green{background:#005642;color:#FFF7EF}.k-green:hover{background:#0A6B54}
.k-dark{background:#2E2A1B;color:#FFF7EF}.k-dark:hover{background:#4A4430}
.k-line{border-color:#005642;color:#005642}.k-line:hover{background:#E3EFEA}
.k-soft{background:#F1E9D5;color:#005642}.k-soft:hover{background:#E8DCC0}
button:focus-visible{outline:2px solid #C39E57;outline-offset:2px}
button[aria-busy]{cursor:progress}button[aria-busy]>*{opacity:.25}
button[aria-busy]::after{content:"";position:absolute;width:18px;height:18px;border:2px solid currentColor;border-inline-start-color:transparent;border-radius:50%;animation:t .8s linear infinite}
p{margin:0;font-size:12.5px;text-align:center;color:#5E5848}
.over{gap:6px}.over .b{align-items:flex-end;gap:6px}.over button{width:auto;flex:none;min-height:40px;padding:4px 14px;box-shadow:0 2px 10px rgba(23,20,13,.22)}.over .k-line{background:#FFFDF9}.over p{display:none}
@media (pointer:coarse){.over button{min-height:44px}}
@keyframes t{to{transform:rotate(1turn)}}
@media (prefers-reduced-motion:reduce){button[aria-busy]::after{animation-duration:3s}}`;
  /** The buttons as they are drawn (for a shadow root): look = the server's `look` (or of(settings)), which = both · room · piece. */
  function html(look, which, lang) {
    const en = lang === 'en', one = (k) => { const b = look[k], w = en ? b.text.en : b.text.ar; return `<button type="button" class="k-${esc(b.look)}" data-imagine="${k}">${b.icon ? `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>` : ''}${w ? `<span>${esc(w)}</span>` : ''}</button>`; };
    const both = (which === 'both' || which === 'piece' ? one('piece') : '') + (which === 'both' || which === 'room' ? one('room') : ''), note = look.note && (en ? look.note.en : look.note.ar);
    return `<style>${CSS}</style><div class="w ${look.place === 'gallery' ? 'over' : ''}" dir="${en ? 'ltr' : 'rtl'}"><div class="b l-${esc(look.layout)} s-${esc(look.shape)} z-${esc(look.size)}">${both}</div>${note ? `<p>${esc(note)}</p>` : ''}</div>`;
  }
  window.IBImagineButtons = { DEF, OK, of, kindFor, has, html };
})();
