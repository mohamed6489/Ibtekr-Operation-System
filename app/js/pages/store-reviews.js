// «التقييمات» — قراية، وإخفاء بسبب، ورجوع (brief-SF-030 §4).
// العدد والمتوسط بيتحسبوا من الظاهر بس، والإخفاء بيرجّعهم يتغيّروا — عشان كده الشاشة بتعرضهم فوق.
(function () {
  'use strict';
  const { h } = window.IBUI;
  const st = { show: 'all', q: '', count: 0, average: 0, items: [], pages: 1, page: 1, why: '', said: '', busy: false };

  const fromOut = (out) => {
    const o = out || {};
    st.count = Number(o.count) || 0;
    st.average = Number(o.average) || 0;
    st.items = Array.isArray(o.items) ? o.items : [];
    st.pages = Number(o.pages) || 1;
    st.page = Number(o.page) || 1;
    return st;
  };

  async function load(show, page) {
    st.show = show || st.show;
    st.page = page || st.page;
    try {
      fromOut(await window.IBShop.reviews({ show: st.show, q: st.q, page: st.page }));
    } catch (e) {
      st.said = 'التقييمات ماجتش: ' + ((e && e.message) || 'خطأ');
    }
    return st;
  }

  /** إخفاء أو رجوع: السبب مطلوب، والرفض بيوصل بكلامه. */
  async function hide(id, hideIt, why) {
    const reason = String(why == null ? st.why : why).trim();
    if (reason.length < 3) {
      st.said = 'اكتب سبب الأول — الإخفاء من غير سبب بيبان زي الحذف';
      return st.said;
    }
    try {
      await window.IBShop.reviewHide({ id, hide: !!hideIt, why: reason });
      st.said = hideIt ? 'اتخفي — العدد والمتوسط اتحدّثوا' : 'رجع ظاهر';
      await load();
    } catch (e) {
      st.said = 'مارجعش: ' + ((e && e.message) || 'خطأ');
    }
    return st.said;
  }

  const stars = (n) => '★'.repeat(Math.max(0, Math.min(5, Number(n) || 0)));

  const row = (r) =>
    h(
      'tr',
      { class: 'sfr-row', 'data-review': String(r.id), 'data-hidden': r.hidden ? '1' : '0' },
      h('td', { class: 'sfr-rate' }, stars(r.rating)),
      h('td', {}, h('bdi', {}, r.words || '—')),
      h('td', {}, h('bdi', {}, r.name || '—')),
      h('td', {}, String(r.day || '—')),
      h(
        'td',
        {},
        r.hidden
          ? h('span', { class: 'sfr-hidden', 'data-review-state': String(r.id) }, 'مخفي — ' + (r.why || ''))
          : h('span', { 'data-review-state': String(r.id) }, 'ظاهر'),
      ),
      h(
        'td',
        {},
        h('button', {
          class: 'btn btn-quiet',
          'data-review-toggle': String(r.id),
          onclick: () => hide(r.id, !r.hidden).then(() => window.IBPages.render('shop')),
        }, r.hidden ? 'رجّعه' : 'اخفيه'),
      ),
    );

  function view() {
    if (!st.items.length && !st.said && !st.asked) {
      st.asked = true;
      load().then(() => window.IBPages.render('shop'));
    }
    return [
      h(
        'div',
        { class: 'sfr', 'data-reviews-screen': '' },
        h('h3', { class: 'sfd-h' }, 'التقييمات'),
        h(
          'p',
          { class: 'sfr-nums', 'data-reviews-nums': '' },
          'الظاهر: ' + st.count + ' تقييم · المتوسط ' + (st.average ? st.average.toFixed(1) : '0') + ' من 5',
        ),
        h(
          'div',
          { class: 'sfd-actions' },
          ['all', 'shown', 'hidden'].map((k) =>
            h('button', {
              class: 'btn btn-quiet' + (st.show === k ? ' is-on' : ''),
              'data-reviews-show': k,
              onclick: () => load(k, 1).then(() => window.IBPages.render('shop')),
            }, k === 'all' ? 'الكل' : k === 'shown' ? 'الظاهر' : 'المخفي')
          ),
        ),
        h(
          'div',
          { class: 'sfd-actions' },
          h('input', {
            class: 'input',
            'data-reviews-why': '',
            value: st.why,
            placeholder: 'سبب الإخفاء',
            oninput: (e) => {
              st.why = e.target.value;
            },
          }),
          h('span', { class: 'sfd-note', 'data-reviews-said': '' }, st.said),
        ),
        h(
          'div',
          { class: 'scroll-x' },
          h(
            'table',
            { class: 'sfr-table' },
            h(
              'thead',
              {},
              h(
                'tr',
                {},
                h('th', {}, 'النجوم'),
                h('th', {}, 'التقييم'),
                h('th', {}, 'الاسم'),
                h('th', {}, 'اليوم'),
                h('th', {}, 'الحالة'),
                h('th', {}, ''),
              ),
            ),
            h(
              'tbody',
              {},
              st.items.length ? st.items.map(row) : h('tr', {}, h('td', { colspan: '6' }, 'مفيش تقييمات بالفلتر ده')),
            ),
          ),
        ),
        h('p', { class: 'sfd-note' }, 'تقييم الفريق للزبون مش هنا ومالوش مكان في الموقع.'),
      ),
    ];
  }

  window.IBStoreReviews = { view, load, hide, fromOut, state: st };
})();
