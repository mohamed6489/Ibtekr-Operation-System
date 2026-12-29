// «اعمل تصميمك» — the store's file: «ابدأ التصميم» opens the design page over the product page, a full page on a phone.
// The store loads it from this address (tools/wp-snippets/ibtekr-design.php); if it does not load, the button is a plain link to the page.
// Everything is drawn in a shadow root: the store's theme is not touched, and no word of the page reaches this file's markup.
// Messages go to the page's own origin and are read from it alone (never '*'); the page answers on the same channel (js/frame.js).
(function () {
  'use strict';
  if (window.IBDesignPopup) return; // the line pasted twice = one page
  var me = document.currentScript;
  if (!me || !me.src) return;
  // https://design.ibtekr.club — where the page is, and the only address it is asked at. The store's file names it in data-page: a cache
  // plugin (WP Rocket) may serve this file from its own copy on the store, and then the script's address is the store's
  var PAGE = new URL(me.getAttribute('data-page') || me.src).origin;
  var CLOSE = { ar: 'اقفل التصميم', en: 'Close the design' };

  var CSS = ':host{all:initial}' +
    '.over{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(23,20,13,.55);font:16px/1.5 Cairo,system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif}' +
    '.box{position:relative;width:min(1180px,100%);height:min(92vh,100%);overflow:hidden;border-radius:8px;background:#fff7ef;box-shadow:0 18px 60px rgba(23,20,13,.35)}' +
    'iframe{display:block;width:100%;height:100%;border:0;background:#fff7ef}' +
    '.x{position:absolute;top:8px;inset-inline-end:8px;z-index:1;display:flex;align-items:center;justify-content:center;width:44px;height:44px;margin:0;padding:0;border:1px solid #8f887b;border-radius:8px;background:#fff7ef;color:#005642;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '.x:hover{background:#efe3cb}.x:focus-visible{outline:3px solid #005642;outline-offset:2px}' +
    '.x svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}' +
    '@media (max-width:820px){.over{padding:0}.box{width:100%;height:100%;border-radius:0}}';

  var host = document.createElement('div');
  host.setAttribute('data-ibtekr-design-popup', '');
  var root = host.attachShadow({ mode: 'open' });
  var style = document.createElement('style'); style.textContent = CSS;

  var open = null; // { over, box, frame, button, scroll, pushed }
  function lang() { return /^en/i.test(document.documentElement.lang || '') ? 'en' : 'ar'; }

  // The staging copy's banner (tools/wp-snippets/ibtekr-staging-quiet.php) is fixed at the top of every page. The popup starts below it,
  // so the banner covers neither the close button nor the top of the design page. On the live store there is no banner and nothing moves.
  function quietBar() {
    var bar = document.getElementById('ibtekr-quiet');
    return bar ? Math.round(bar.getBoundingClientRect().height) : 0;
  }

  // The page behind the popup is inert while it is open (Tab stays inside the popup, the page is not read out either), and it comes
  // back exactly as it was when the popup closes.
  function behind(on) {
    Array.prototype.forEach.call(document.body.children, function (el) {
      if (el === host) return;
      if (on) {
        if (el.__ibtekrInert === undefined) { el.__ibtekrInert = el.inert === true; el.inert = true; }
      } else if (el.__ibtekrInert !== undefined) { el.inert = el.__ibtekrInert; delete el.__ibtekrInert; }
    });
  }

  function draw(url, button) {
    var name = (button && button.textContent ? button.textContent : '').trim() || 'اعمل تصميمك';
    var over = document.createElement('div'); over.className = 'over'; over.setAttribute('role', 'dialog'); over.setAttribute('aria-modal', 'true');
    over.setAttribute('aria-label', name); // a dialog with a name: «ابدأ التصميم» reads as what it opens
    var box = document.createElement('div'); box.className = 'box';
    var frame = document.createElement('iframe');
    frame.src = url; frame.title = (button.textContent || '').trim() || 'اعمل تصميمك';
    frame.setAttribute('referrerpolicy', 'no-referrer');
    var x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.setAttribute('aria-label', CLOSE[lang()]); x.title = CLOSE[lang()];
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
    var line = document.createElementNS('http://www.w3.org/2000/svg', 'path'); line.setAttribute('d', 'M6 6l12 12M18 6 6 18');
    svg.append(line); x.append(svg);
    x.addEventListener('click', function () { close(true); });
    box.append(frame, x); over.append(box); root.replaceChildren(style, over);
    if (!host.isConnected) document.body.append(host);
    return { over: over, box: box, frame: frame, button: button, scroll: document.body.style.overflow, pushed: false };
  }

  function openPage(url, button) {
    if (open) return;
    open = draw(url, button);
    var bar = quietBar();
    if (bar > 0) open.over.style.top = bar + 'px'; // the staging banner keeps its strip; the popup starts under it
    try { history.pushState({ ibtekrDesign: 1 }, '', location.href); open.pushed = true; } catch (e) { /* a page that cannot push still opens */ }
    document.body.style.overflow = 'hidden';
    behind(true);
    root.querySelector('.x').focus();
    open.frame.addEventListener('load', function () {
      if (open && open.frame.contentWindow) open.frame.contentWindow.postMessage({ type: 'ibtekr-design-open' }, PAGE);
    });
  }

  // close(back): the close button and Escape give the history entry back, so the phone's back button is where it was before the popup
  function close(back) {
    if (!open) return;
    var o = open, pushed = o.pushed; open = null;
    host.remove();
    document.body.style.overflow = o.scroll;
    behind(false);
    if (o.button && o.button.isConnected) o.button.focus(); // the focus goes back to the button that opened it
    if (back && pushed) history.back();
  }

  // what the page asks for: it wants to leave (the cart, its product, the store) — the popup closes and the store's own page goes there
  function leave(url) {
    var target = null;
    try { target = new URL(String(url), location.href); } catch (e) { return; }
    if (target.origin !== location.origin) return; // the store's own pages only
    close(false);
    // replace, not assign: the popup's own step is gone from the history, so one «back» from the cart is the product page again
    if (target.pathname + target.search !== location.pathname + location.search) location.replace(target.href);
  }

  addEventListener('message', function (e) {
    if (e.origin !== PAGE || !open || e.source !== open.frame.contentWindow) return;
    var d = e.data;
    if (!d || typeof d !== 'object') return;
    // Escape pressed while the keyboard is inside the design page: the page says «close» on the same channel and the store closes
    if (d.type === 'ibtekr-design-close') { close(true); return; }
    if (d.type !== 'ibtekr-design-leave') return;
    leave(d.url);
  });

  addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && open) { e.preventDefault(); close(true); }
  });
  addEventListener('popstate', function () { if (open) close(false); }); // the back button closes the popup, not the product page

  // «ابدأ التصميم» anywhere on the page: the product page, the theme's sticky bar, the quick view. A middle click or a modifier opens
  // the link the way the browser would, and a button that is not a link still opens the page.
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('[data-ibtekr-design]');
    if (!a || a.closest('[data-ibtekr-design-popup]')) return;
    var url = a.getAttribute('href');
    if (!url || !/^https?:\/\//i.test(url)) return;
    e.preventDefault();
    openPage(url, a);
  });

  window.IBDesignPopup = { open: openPage, close: function () { close(true); }, page: PAGE };
})();
