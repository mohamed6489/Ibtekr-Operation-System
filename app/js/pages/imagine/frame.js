/* «تخيّل مع ابتكر» — where the page lives (decision 25 in docs/superpowers/plans/2026-12-23-imagine.md). The same files run in three places:
   on a page of their own (app/imagine.html, and the team's panel); inside a page of the store — the generated app/imagine-embed.js
   (tools/imagine/embed.mjs), which draws in a Shadow DOM so the theme's styles and ours never meet: the content in the page, and the
   popups on <body> over everything the theme keeps on the screen; or as the popup alone over any other page of the store (`pop`,
   decision 34 — opened by app/imagine-buttons.js: there is no page of ours under it). The page's code asks this file — id · q · qa · on ·
   active · top · to · lang · title · copy · file · lock — and never `document` or `window.scrollTo` directly. Loaded before the page's other files. */
(function () {
  'use strict';
  const kit = window.IBImagineHost || null; // the embed's only: { css, el } — the page's styles and the box it was given (none = the popup alone)
  if (kit) delete window.IBImagineHost;
  const site = !!kit; const pop = site && !kit.el;
  const de = document.documentElement;
  let roots = [document]; let wraps = [de]; let host = null; let over = null;

  if (site) {
    host = kit.el;
    const inside = (el) => {
      const root = el.attachShadow({ mode: 'open' });
      const st = document.createElement('style'); st.textContent = kit.css;
      const w = document.createElement('div'); w.className = 'im-root';
      root.append(st, w); return [root, w];
    };
    const box = (tag, id, cls) => { const e = document.createElement(tag); e.id = id; if (cls) e.className = cls; return e; };
    let r1 = null, w1 = null;
    if (!pop) {
      [r1, w1] = inside(host);
      const app = box('div', 'app'); app.innerHTML = '<div class="wrap page"><div class="skel" style="height:320px"></div></div>'; w1.append(app);
    }
    // over everything the store keeps on the screen: the theme's header (390), its toolbar (350) and side cart (500), and the WhatsApp bubble
    // of a plugin that stands over all of them (it covered the popup's own buttons on a phone)
    over = box('div', 'ibtekr-imagine-over'); over.style.cssText = 'position:relative;z-index:2147483600'; document.body.append(over);
    const [r2, w2] = inside(over);
    const toast = box('div', 'toast', 'toast'); toast.setAttribute('role', 'status'); toast.hidden = true;
    w2.append(box('div', 'studio'), box('div', 'layer'), toast); // the popup, the sheets over it, a word over both
    roots = pop ? [r2] : [r1, r2]; wraps = pop ? [w2] : [w1, w2];
    if (![...document.fonts].some((f) => /cairo/i.test(f.family))) { // the store's own font is Cairo; a page without it gets it
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800&display=swap'; document.head.append(l);
    }
  }

  const first = (fn) => { for (const r of roots) { const x = fn(r); if (x) return x; } return null; };
  const id = (x) => first((r) => r.getElementById(x));
  const q = (sel) => first((r) => r.querySelector(sel));
  const qa = (sel) => roots.flatMap((r) => [...r.querySelectorAll(sel)]);
  // an event heard on <document> only names the box when it comes from inside it: the page listens in its own roots
  const on = (type, fn, opt) => { for (const r of roots) r.addEventListener(type, fn, opt); };
  const active = () => first((r) => r.activeElement);

  // the bar the theme keeps over the top (or the bottom) of the screen, if it has one: its height
  function bar(at) {
    if (!site) return 0;
    const y = at === 'top' ? 3 : window.innerHeight - 4; let h = 0;
    for (let e of document.elementsFromPoint(de.clientWidth / 2, y)) {
      for (; e && e !== document.body && e !== de && e !== host; e = e.parentElement) {
        const p = getComputedStyle(e).position; if (p !== 'fixed' && p !== 'sticky') continue;
        const r = e.getBoundingClientRect(); const x = at === 'top' ? r.bottom : window.innerHeight - r.top;
        if (r.width >= de.clientWidth * 0.8 && x < window.innerHeight / 4) h = Math.max(h, x);
      }
    }
    return Math.round(h);
  }
  // the page under the popup stays where it is: nothing scrolls it, and what the scroll bar took stays taken (no jump sideways)
  let held = null;
  function lock(on) {
    const b = document.body;
    if (on && !held) {
      const gap = window.innerWidth - de.clientWidth; held = { o: de.style.overflow, p: b.style.paddingRight };
      if (gap > 0) b.style.paddingRight = (parseFloat(getComputedStyle(b).paddingRight) || 0) + gap + 'px'; de.style.overflow = 'hidden';
    } else if (!on && held) { de.style.overflow = held.o; b.style.paddingRight = held.p; held = null; }
  }
  const go = (y, smooth) => window.scrollTo({ top: Math.max(0, y), behavior: smooth ? 'smooth' : 'auto' });
  // the start of the page: on the store the start of our box — and a page that already shows it stays where it is
  function top() {
    if (!site) return go(0); if (pop) return;
    const y = host.getBoundingClientRect().top; if (y < bar('top')) go(y + window.scrollY - bar('top'));
  }
  const to = (el, smooth) => { if (el) go(el.getBoundingClientRect().top + window.scrollY - bar('top') - 12, smooth); };

  function lang(l) { for (const w of wraps) { w.lang = l; w.dir = l === 'ar' ? 'rtl' : 'ltr'; } }
  const title = (t) => { if (!site) document.title = t; }; // on the store the page has the title the team gave it

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* an old browser, or not allowed */ }
    const t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.append(t); t.select(); let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    t.remove(); return ok;
  }

  // a picture held as data (data:image/…;base64,…) as a file. Not with fetch(): our own site's policy (connect-src in app/.htaccess) refuses
  // it a data address — the picture would never be downloaded, shared or put in the bucket (tests/e2e/imagine-policy.spec.mjs)
  function file(url, name) {
    const m = /^data:image\/(jpeg|png|webp);base64,/.exec(url || ''); if (!m) return null;
    const s = atob(url.slice(m[0].length)), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    return new File([a], name + '.' + m[1].replace('jpeg', 'jpg'), { type: 'image/' + m[1] });
  }

  // on the store: as wide as the screen whatever box the theme put it in, right under the header and down to the footer — the theme's own
  // paddings around a page's content are taken back, up to the nearest thing it shows next to us (from the paddings, not from where the box
  // is now: the page grows after this) — and the bars of ours that stay at the bottom go over the theme's
  const seen = (e, side) => { for (let x = e[side]; x; x = x[side]) if (x.offsetHeight > 0) return true; return false; };
  const px = (v) => parseFloat(v) || 0;
  function fit() {
    if (!site || pop || !host.isConnected) return;
    const all = document.body.getBoundingClientRect(), st = host.style; // the theme's own width: the scroll bar is not part of it
    const page = host.closest('.main-page-wrapper, .wd-page-content') || host.closest('main');
    let a = !!page && !seen(host, 'previousElementSibling'), b = !!page && !seen(host, 'nextElementSibling'), up = 0, down = 0;
    for (let e = host.parentElement; e && (a || b); e = e.parentElement) {
      const s = getComputedStyle(e);
      if (a) up += px(s.paddingTop) + px(s.borderTopWidth); if (b) down += px(s.paddingBottom) + px(s.borderBottomWidth);
      if (e === page) break;
      a = a && !seen(e, 'previousElementSibling'); b = b && !seen(e, 'nextElementSibling');
      if (a) up += px(s.marginTop); if (b) down += px(s.marginBottom);
    }
    st.display = 'flow-root'; st.position = 'relative'; st.margin = -up + 'px 0 ' + -down + 'px'; // flow-root: a margin inside never moves the box
    st.width = all.width + 'px'; st.left = all.left - (host.getBoundingClientRect().left - px(st.left)) + 'px';
    bars();
  }
  const bars = () => { if (!site) return; const h = bar('bottom') + 'px'; if (host) host.style.setProperty('--im-bottom', h); over.style.setProperty('--im-bottom', h); };
  if (site) {
    fit();
    let due = 0; const later = () => { cancelAnimationFrame(due); due = requestAnimationFrame(fit); };
    window.addEventListener('resize', later); window.addEventListener('load', later);
    setTimeout(bars, 1500); // the theme's toolbar comes with its own scripts
  }

  window.IBImagineFrame = { site, pop, id, q, qa, on, active, top, to, y: () => window.scrollY, back: (y) => go(y), lang, title, copy, file, fit, bars, lock,
    // the language of the store's page we are on (WPML writes it on <html>)
    pageLang: () => (site ? (/^en/i.test(de.lang || '') ? 'en' : 'ar') : null) };
})();
