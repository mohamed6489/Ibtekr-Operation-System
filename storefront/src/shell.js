// The shell's own behaviour, and nothing else: the drawer (the ✕, Back, Escape and a press outside), the list that
// opens over the page, the header that leaves room going down and comes back going up, the copied offer code, and the
// counts of the cart and the wishlist. A page without this file still reads, still opens its lists and still walks
// its links.
(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  var lang = root.getAttribute('lang') === 'ar' ? 'ar' : 'en';
  var WORD = { en: 'Copied', ar: 'اتنسخ' };

  /* ---------- the counts ---------- */
  var counts = { cart: 0, wishlist: 0 };
  function paint() {
    var all = doc.querySelectorAll('[data-sf-count]');
    for (var i = 0; i < all.length; i += 1) {
      var kind = all[i].getAttribute('data-sf-count'), v = Number(counts[kind] || 0);
      all[i].textContent = String(v);
      all[i].hidden = !(v > 0);
    }
  }
  doc.addEventListener('sf:count', function (e) {
    var d = (e && e.detail) || {};
    if ('cart' in d) counts.cart = Number(d.cart) || 0;
    if ('wishlist' in d) counts.wishlist = Number(d.wishlist) || 0;
    paint();
  });
  paint();

  /* ---------- the offer code ---------- */
  var copy = doc.querySelector('[data-sf-copy]'), said = doc.querySelector('[data-sf-said]'), saidAt = 0;
  if (copy) {
    copy.addEventListener('click', function () {
      var code = copy.getAttribute('data-sf-copy') || '';
      try {
        if (navigator.clipboard) navigator.clipboard.writeText(code);
      } catch (e) { /* a browser that will not: the code is still on the screen */ }
      if (said) {
        said.textContent = WORD[lang];
        clearTimeout(saidAt);
        saidAt = setTimeout(function () {
          said.textContent = '';
        }, 2000);
      }
    });
  }

  /* ---------- the drawer ---------- */
  var dlg = doc.querySelector('[data-sf-drawer]'), openBtn = doc.querySelector('[data-sf-open]'), pushed = false;
  function shutDrawer() {
    if (!dlg || !dlg.open) return;
    dlg.close();
    if (pushed) {
      pushed = false;
      history.back();
    }
  }
  function openDrawer() {
    if (!dlg || dlg.open) return;
    var y = scrollY;
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
    // the browser puts the focus in the dialog and takes the page with it: put the page back where the visitor left it
    var back = function () {
      if (scrollY !== y) scrollTo(0, y);
    };
    back();
    requestAnimationFrame(back);
    setTimeout(back, 0);
    try {
      history.pushState({ sfDrawer: 1 }, '');
      pushed = true;
    } catch (e) {
      pushed = false;
    }
  }
  if (openBtn) {
    openBtn.addEventListener('click', function (e) {
      e.preventDefault();
      openDrawer();
    });
  }
  if (dlg) {
    dlg.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-sf-close]') : null;
      if (t || e.target === dlg) {
        e.preventDefault();
        shutDrawer();
      }
    });
    dlg.addEventListener('cancel', function (e) {
      e.preventDefault();
      shutDrawer();
    });
  }
  function still(e) {
    if (!dlg || !dlg.open) return;
    // what can turn by itself may turn; everything behind the drawer does not
    for (var t = e.target; t && t !== doc.body; t = t.parentElement) {
      var o = getComputedStyle(t).overflowY;
      if ((o === 'auto' || o === 'scroll') && t.scrollHeight > t.clientHeight + 2) return;
    }
    e.preventDefault();
  }
  addEventListener('wheel', still, { passive: false, capture: true });
  addEventListener('touchmove', still, { passive: false, capture: true });
  addEventListener('popstate', function () {
    if (dlg && dlg.open) {
      dlg.close();
      pushed = false;
    }
  });

  /* ---------- the lists over the page ---------- */
  var megas = [].slice.call(doc.querySelectorAll('[data-sf-mega]'));
  megas.forEach(function (mega) {
    var top = mega.querySelector('summary');
    var rails = [].slice.call(mega.querySelectorAll('.sf-rail'));
    function said(open) {
      if (top) top.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    said(mega.open);
    mega.addEventListener('toggle', function () {
      said(mega.open);
    });
    rails.forEach(function (rail) {
      var head = rail.querySelector('summary');
      function pick(e) {
        if (e) e.preventDefault();
        rails.forEach(function (o) {
          if (o !== rail) o.open = false;
        });
        rail.open = true;
      }
      if (head) {
        head.addEventListener('click', pick);
        head.addEventListener('pointerenter', function () {
          pick();
        });
      }
    });
  });
  function openMega() {
    return megas.filter(function (m) {
      return m.open;
    })[0] || null;
  }
  function shutMega(m) {
    if (!m) return;
    m.open = false;
    var t = m.querySelector('summary');
    if (t) t.focus();
  }
  // a press beside it closes it, and is still a press: a visitor who asks for the cart goes to the cart
  doc.addEventListener('click', function (e) {
    var m = openMega();
    if (m && !e.target.closest('[data-sf-mega]')) m.open = false;
  }, true);
  doc.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var m = openMega();
    if (m) {
      e.preventDefault();
      shutMega(m);
    }
  });

  /* ---------- the search, on a phone ---------- */
  var find = doc.querySelector('[data-sf-find]'), hd = doc.querySelector('.sf-hd');
  function search(on) {
    if (on) hd.setAttribute('data-search', '');
    else hd.removeAttribute('data-search');
    find.setAttribute('aria-expanded', on ? 'true' : 'false');
    var field = hd.querySelector('input[name=s]');
    if (on && field) field.focus();
    else if (!on) find.focus();
  }
  if (find && hd) {
    find.addEventListener('click', function () {
      search(!hd.hasAttribute('data-search'));
    });
    hd.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && hd.hasAttribute('data-search')) search(false);
    });
  }

  /* ---------- the header leaves room going down, and comes back going up ---------- */
  if (hd) {
    var last = scrollY;
    addEventListener('scroll', function () {
      var y = scrollY, d = y - last, room = hd.offsetHeight - 60;
      last = y;
      if (y > 200 && d > 4 && room > 0 && !openMega()) {
        hd.style.setProperty('--sf-lift', '-' + Math.round(room) + 'px');
        hd.setAttribute('data-lift', '');
      } else if (d < -4 || y <= 200) hd.removeAttribute('data-lift');
    }, { passive: true });
    // the keyboard comes to a line of it: the line is on the screen
    hd.addEventListener('focusin', function () {
      hd.removeAttribute('data-lift');
    });
  }
})();
