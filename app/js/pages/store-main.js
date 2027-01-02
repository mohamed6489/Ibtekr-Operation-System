// «المتجر الإلكتروني» — the panel's page for the shop itself (brief-SF-022-v1 §1 and §5). One page, five tabs; a tab
// whose packages have not arrived draws nothing at all, so what is here is what exists: the overview, and «الوصول
// للعميل» holding «التواصل». The page is registered as `shop` (the name `store` belongs to another setting) and its
// addresses are shop-<tab>-<screen>.
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit;
  const { h, Button } = U;
  const S = () => window.IBShop;
  const st = { tab: 'over', board: null, loading: false, loaded: false, err: '' };
  const TABS = [
    { id: 'over', label: 'نظرة عامة' },
    { id: 'look', label: 'الشكل' },
    { id: 'text', label: 'المحتوى' },
    { id: 'sell', label: 'البيع' },
    { id: 'reach', label: 'الوصول للعميل' },
  ];
  const draw = () => {
    if (window.IBPages && window.IBPages.current === 'shop') window.IBPages.render('shop');
  };

  function route(hs) {
    const m = /^shop(?:-(over|look|text|sell|reach)(?:-(page-(\d+|new)|\w+))?)?$/.exec(String(hs || ''));
    if (!m) return false;
    st.tab = m[1] || 'over';
    st.screen = m[2] ? m[2].replace(/^page-.*$/, 'page') : null;
    st.pageNo = m[3] || null;
    return true;
  }
  const defaultHash = () => 'shop-' + st.tab;
  const setTab = (id) => {
    st.tab = id;
    st.screen = null;
    try {
      history.replaceState(null, '', '#' + defaultHash());
    } catch (e) { /* sandbox */ }
    draw();
  };

  async function load() {
    if (!S()) return;
    st.loading = true;
    const r = await S().board();
    st.loading = false;
    st.loaded = true;
    if (r.ok) {
      st.board = r.data || null;
      st.err = '';
    } else st.err = r.reason === 'forbidden' ? 'مش مسموحلك تفتح المتجر' : 'مقدرناش نجيب حالة المتجر — جرّب تاني';
    draw();
  }

  /** The day's orders as a sentence, like the three cards above it — a bare number reads as a stray digit in RTL. */
  const ordersSaid = (n) => {
    const v = Number(n) || 0;
    return v === 0 ? 'مفيش أوردرات النهارده' : v === 1 ? 'أوردر واحد النهارده' : K.n0(v) + ' أوردر النهارده';
  };

  function overview() {
    if (st.loading && !st.loaded) return [U.InlineNote({ children: 'بنحمّل حالة المتجر…' })];
    if (st.err) return [U.InlineNote({ tone: 'danger', children: st.err })];
    const b = st.board || {};
    const last = b.last || null;
    return [
      h(
        'section',
        { class: 'shp-card', 'data-shop-live': '' },
        h('h3', {}, b.live ? 'الموقع حي' : 'نسخة تجربة'),
        h('p', {}, b.live ? 'اللي بينشر هنا بيبان للزوار.' : 'مفيش حاجة بتطلع للزوار لحد ما الموقع يتحوّل حي.'),
      ),
      h(
        'section',
        { class: 'shp-card', 'data-shop-last': '' },
        h('h3', {}, 'آخر نشر'),
        h('p', {}, last ? `${last.kind}${last.key ? ' · ' + last.key : ''} — نسخة ${last.version}` : 'مفيش نشر لسه'),
      ),
      h(
        'section',
        { class: 'shp-card', 'data-shop-drafts': '' },
        h('h3', {}, 'مسودات مستنية'),
        h(
          'p',
          {},
          (b.drafts || []).length ? `${(b.drafts || []).length} مستند فيه تعديل لسه منتشرش` : 'مفيش مسودات مستنية',
        ),
      ),
      h(
        'section',
        { class: 'shp-card', 'data-shop-today': '' },
        h('h3', {}, 'أوردرات النهارده من الموقع'),
        h('p', {}, ordersSaid(b.today)),
      ),
    ];
  }

  /** A tab whose packages have not arrived: the tab stays, the screen is not there (brief §1). */
  const later = () => [U.InlineNote({ children: 'الشاشة دي لسه ماجتش.' })];

  function view() {
    if (!st.loaded && !st.loading) load();
    const body = st.tab === 'over'
      ? overview()
      : st.tab === 'look'
      ? (window.IBStoreLook ? window.IBStoreLook.view() : later())
      : st.tab === 'text'
      ? (st.screen === 'page' && window.IBStoreBlocks
        ? composer()
        : st.screen === 'pages' && window.IBStorePages
        ? window.IBStorePages.view()
        : st.screen === 'collections' && window.IBStoreCollections
        ? window.IBStoreCollections.view()
        : st.screen === 'templates' && window.IBStoreTemplates
        ? window.IBStoreTemplates.view()
        : st.screen === 'pictures' && window.IBStorePicture
        ? window.IBStorePicture.view()
        : st.screen === 'menus' && window.IBStoreMenus
        ? window.IBStoreMenus.view()
        : st.screen === 'texts' && window.IBStoreTexts
        ? window.IBStoreTexts.view()
        : st.screen === 'search' && window.IBStoreSearch
        ? window.IBStoreSearch.view()
        : contentList())
      : st.tab === 'sell'
      ? (st.screen === 'shipping' && window.IBStoreShipping
        ? window.IBStoreShipping.view()
        : st.screen === 'checkout' && window.IBStoreCheckout
        ? window.IBStoreCheckout.view()
        : st.screen === 'coupons' && window.IBStoreCoupons
        ? window.IBStoreCoupons.view()
        : st.screen === 'fields' && window.IBStoreFields
        ? window.IBStoreFields.view()
        : st.screen === 'try' && window.IBStoreTry
        ? window.IBStoreTry.view()
        : st.screen === 'reviews' && window.IBStoreReviews
        ? window.IBStoreReviews.view()
        : sellList())
      : st.tab === 'reach'
      ? (st.screen === 'contact'
        ? window.IBStoreContact.view()
        : st.screen === 'mails' && window.IBStoreMails
        ? window.IBStoreMails.view()
        : st.screen === 'track' && window.IBStoreTrack
        ? window.IBStoreTrack.view()
        : st.screen === 'feeds' && window.IBStoreFeeds
        ? window.IBStoreFeeds.view()
        : st.screen === 'moves' && window.IBStoreMoves
        ? window.IBStoreMoves.view()
        : st.screen === 'google' && window.IBStoreGoogle
        ? window.IBStoreGoogle.view({
          path: st.seoPath || '',
          seoTitle: st.seoTitle,
          seoDescription: st.seoDescription,
        })
        : st.screen === 'forms' && window.IBStoreForms
        ? window.IBStoreForms.view()
        : contactList())
      : later();
    return [
      K.PageHead('المتجر الإلكتروني', 'الموقع نفسه: بتعدّل مسودة، بتشوفها قبل أي حد، وبعدين بتنشر'),
      K.MainTabs({ items: TABS, active: st.tab, label: 'أقسام المتجر', onChange: setTab }),
      ...body,
    ];
  }

  /** «المركّب»: one page's blocks (brief-SF-023-v1 §2) — loaded for the number in the address, once per number. */
  function composer() {
    const B = window.IBStoreBlocks;
    if (String(B.state.no) !== String(st.pageNo)) B.load(st.pageNo);
    return B.view();
  }

  /** «المحتوى»: the screens it holds so far. A screen whose package has not arrived is not here. */
  /** تاب «البيع»: الشحن والدفع والكوبونات وخانات التخصيص — كلهم فلوس، وكلهم `store.money`. */
  function sellList() {
    return [
      h(
        'ul',
        { class: 'shp-list' },
        h(
          'li',
          {},
          h(
            'a',
            { href: '#shop-sell-shipping', 'data-shop-open': 'shipping' },
            'الشحن — المناطق وأسعار الكلاس، والشحن المجاني من مبلغ',
          ),
        ),
        h(
          'li',
          {},
          h(
            'a',
            { href: '#shop-sell-checkout', 'data-shop-open': 'checkout' },
            'الدفع — الطرق والعربون والشروط والضمان',
          ),
        ),
        h(
          'li',
          {},
          h(
            'a',
            { href: '#shop-sell-coupons', 'data-shop-open': 'coupons' },
            'الكوبونات — الكود وخصمه وشروطه، ومين استعمله',
          ),
        ),
        h(
          'li',
          {},
          h(
            'a',
            { href: '#shop-sell-fields', 'data-shop-open': 'fields' },
            'خانات التخصيص — نوعها وسعرها وعلى أنهي منتجات',
          ),
        ),
        h(
          'li',
          {},
          h('a', { href: '#shop-sell-try', 'data-shop-open': 'try' }, 'جرّب سلة — الحساب بالمنشور جنب الحساب بالمسودة'),
        ),
        h(
          'li',
          {},
          h(
            'a',
            { href: '#shop-sell-reviews', 'data-shop-open': 'reviews' },
            'التقييمات — اللي ظاهر واللي مخفي، والسبب',
          ),
        ),
      ),
    ];
  }

  function contentList() {
    return [
      h(
        'ul',
        { class: 'shp-list' },
        h(
          'li',
          {},
          h(
            'a',
            { href: '#shop-text-pages', 'data-shop-open': 'pages' },
            'الصفحات — الصفحات والمقالات، عنوانها وحالتها',
          ),
        ),
        h(
          'li',
          {},
          h(
            'a',
            { href: '#shop-text-collections', 'data-shop-open': 'collections' },
            'المجموعات — مجموعة بقاعدة أو بالإيد، وعدد منتجاتها دلوقتي',
          ),
        ),
        h(
          'li',
          {},
          h(
            'a',
            { href: '#shop-text-templates', 'data-shop-open': 'templates' },
            'الشكل — شكل القسم وشكل المنتج، والاستثناء اللي بيورّث',
          ),
        ),
        h(
          'li',
          {},
          h(
            'a',
            { href: '#shop-text-pictures', 'data-shop-open': 'pictures' },
            'الصور — مكتبة الصور ومقاساتها والاسم البديل',
          ),
        ),
        h(
          'li',
          {},
          h(
            'a',
            { href: '#shop-text-menus', 'data-shop-open': 'menus' },
            'القوايم — قوايم الموقع في اللغتين، تلات مستويات',
          ),
        ),
        h(
          'li',
          {},
          h('a', { href: '#shop-text-texts', 'data-shop-open': 'texts' }, 'النصوص — كل كلمة على الموقع، والأصلي جنبها'),
        ),
        h(
          'li',
          {},
          h(
            'a',
            { href: '#shop-text-search', 'data-shop-open': 'search' },
            'البحث — الكلام المرادف والنتايج المثبّتة والأقسام الأشهر',
          ),
        ),
      ),
    ];
  }

  function contactList() {
    return [
      h(
        'ul',
        { class: 'shp-list' },
        h(
          'li',
          {},
          h(
            'a',
            { href: '#shop-reach-contact', 'data-shop-open': 'contact' },
            'التواصل — واتساب · تليفون · إيميل · المواعيد',
          ),
        ),
        h(
          'li',
          {},
          h(
            'a',
            { href: '#shop-reach-mails', 'data-shop-open': 'mails' },
            'إيميلات الأوردر — الستة اللي بيوصلوا للزبون، بلغته',
          ),
        ),
        h(
          'li',
          {},
          h(
            'a',
            { href: '#shop-reach-track', 'data-shop-open': 'track' },
            'التتبّع — أرقام ميتا وتيك توك وجوجل، وشكل كل رقم',
          ),
        ),
        h(
          'li',
          {},
          h(
            'a',
            { href: '#shop-reach-feeds', 'data-shop-open': 'feeds' },
            'الفيدز — العناوين القديمة، وكام منتج داخل وليه',
          ),
        ),
        h(
          'li',
          {},
          h(
            'a',
            { href: '#shop-reach-moves', 'data-shop-open': 'moves' },
            'التحويلات — المسار القديم بيوصل فين، وكل سطر بسببه',
          ),
        ),
        h(
          'li',
          {},
          h(
            'a',
            { href: '#shop-reach-google', 'data-shop-open': 'google' },
            'عناوين جوجل — عنوان كل صفحة ووصفها في اللغتين',
          ),
        ),
        h(
          'li',
          {},
          h(
            'a',
            { href: '#shop-reach-forms', 'data-shop-open': 'forms' },
            'الفورمز — الأربعة اللي على الموقع، ومين بيستقبل كل واحد',
          ),
        ),
      ),
    ];
  }

  window.IBStore = { state: st, load, route, setTab };
  window.IBPages.register('shop', { title: 'المتجر الإلكتروني', hash: route, defaultHash, view });
})();
