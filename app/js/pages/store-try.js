// «جرّب سلة» — آلة التجربة (brief-SF-024-v1 §6): سلة وهمية، والحساب **بالمنشور جنب الحساب بالمسودة**، بنفس
// `IBMoney.quoteOf` اللي الموقع بيحسب بيه — مفيش حساب تاني هنا. وكل رقم بيقول جه منين: من المسودة ولا من المنشور.
// النداءان هما `shop_try_facts(p_draft := true)` و`(p_draft := false)`، والاتنين بيرجعوا نفس مفاتيح `shop_facts`.
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit;
  const { h, Button } = U;
  const S = () => window.IBShop;
  const draw = () => {
    if (window.IBPages && window.IBPages.current === 'shop') window.IBPages.render('shop');
  };
  const st = {
    loading: false,
    loaded: false,
    err: '',
    said: '',
    id: '',
    qty: '1',
    state: '',
    code: '',
    sides: null,
    facts: null,
    zones: null,
  };

  /** A shipping price from the shop's own document, using the site's own rule (`IBShipPrice`), never a second one. */
  // `IBShipPrice.quoteOf(state, cart, zones)` — نفس الدالة اللي الموقع بيحسب بيها: المحافظة بكودها، والسلة، والمناطق
  const shipOf = (doc) =>
  (
    state,
    kinds,
  ) => (window.IBShipPrice ? window.IBShipPrice.quoteOf(state, kinds, (doc && doc.zones) || []) : null);

  /** One side of the comparison: the facts as the function returned them, quoted by the shared engine. */
  function quoteOf(facts) {
    if (!window.IBMoney) return null;
    const ask = {
      lines: [{ id: Number(st.id), qty: Number(st.qty) || 1 }],
      codes: st.code ? [st.code] : [],
      state: st.state || null,
    };
    const withShip = { ...facts, ship: shipOf(facts.shipDoc), free: facts.free };
    try {
      return window.IBMoney.quoteOf(withShip, ask);
    } catch (e) {
      return null;
    }
  }

  async function run() {
    st.loading = true;
    st.err = '';
    st.said = '';
    const live = await S().tryFacts(
      [{ id: Number(st.id), qty: Number(st.qty) || 1 }],
      st.code ? [st.code] : [],
      'ar',
      false,
    );
    const draft = await S().tryFacts(
      [{ id: Number(st.id), qty: Number(st.qty) || 1 }],
      st.code ? [st.code] : [],
      'ar',
      true,
    );
    st.loading = false;
    st.loaded = true;
    if (!live.ok || !draft.ok) {
      st.err = 'مقدرناش نحسب — جرّب تاني';
      draw();
      return;
    }
    st.facts = live.data || {};
    st.sides = { live: quoteOf(live.data || {}), draft: quoteOf(draft.data || {}) };
    if (!st.sides.live || !st.sides.draft) {
      st.err = 'الحساب مارجعش سلة كاملة';
      draw();
      return;
    }
    draw();
  }

  // القايمة بتيجي من مستند الشحن قبل أي حساب: صفوت بيختار المحافظة قبل ما يدوس «احسب»
  const zonesOf = () => st.zones || ((st.facts && st.facts.shipDoc && st.facts.shipDoc.zones) || []);

  async function loadZones() {
    if (st.zones) return;
    const r = await S().doc('shipping', '');
    const d = (r && r.ok && r.data) || {};
    st.zones = ((d.draft || d.live || {}).zones) || [];
    draw();
  }

  const money = (n) => (n == null ? '—' : `${K.n0(n)} جنيه`);
  const rowOf = (label, a, b) =>
    h(
      'tr',
      { 'data-try-row': label },
      h('th', {}, label),
      h('td', { 'data-try-live': label }, money(a)),
      h('td', { 'data-try-draft': label, class: a !== b ? 'sfd-diff' : '' }, money(b)),
    );

  function view() {
    const can = S() ? S().can().money : false;
    if (can && !st.zones) loadZones();
    const s = st.sides;
    const body = !can
      ? [U.InlineNote({ tone: 'danger', children: 'مش مسموحلك تشوف الحساب — محتاج صلاحية الفلوس' })]
      : st.err
      ? [U.InlineNote({ tone: 'danger', children: st.err })]
      : [
        h(
          'div',
          { class: 'sft-tools sft-try-form' },
          h(
            'label',
            { class: 'sft-f' },
            h('span', {}, 'المنتج'),
            h('input', {
              class: 'sft-q',
              'data-try-id': '',
              value: st.id,
              placeholder: 'رقم المنتج',
              oninput: (e) => {
                st.id = e.target.value;
              },
            }),
          ),
          h(
            'label',
            { class: 'sft-f' },
            h('span', {}, 'الكمية'),
            h('input', {
              class: 'sft-q',
              'data-try-qty': '',
              type: 'number',
              min: '1',
              value: st.qty,
              oninput: (e) => {
                st.qty = e.target.value;
              },
            }),
          ),
          // «المنطقة» مش «المحافظة»: مستند الشحن بيسعّر المنطقة، والقاهرة والجيزة منطقة واحدة عنده — فالتسمية
          // بتقول اللي بيتسعّر فعلاً بدل ما توعد بمحافظة مالهاش سعر لوحدها
          h(
            'label',
            { class: 'sft-f' },
            h('span', {}, 'المنطقة'),
            // القايمة من مناطق مستند الشحن نفسه: دي المناطق اللي المحل بيعرّفها فعلاً، وأسماءها بلغته
            h(
              'select',
              {
                class: 'sft-q',
                'data-try-state': '',
                onchange: (e) => {
                  st.state = e.target.value;
                },
              },
              h('option', { value: '', selected: !st.state }, 'اختار المنطقة'),
              ...zonesOf().map((z) =>
                h(
                  'option',
                  { value: (z.states || [])[0] || '', selected: st.state === (z.states || [])[0] },
                  z.name || z.key,
                )
              ),
            ),
          ),
          h(
            'label',
            { class: 'sft-f' },
            h('span', {}, 'كود كوبون'),
            h('input', {
              class: 'sft-q',
              'data-try-code': '',
              value: st.code,
              placeholder: 'لو فيه',
              oninput: (e) => {
                st.code = e.target.value;
              },
            }),
          ),
          Button({ label: 'احسب', attrs: { 'data-try-run': '' }, onClick: run }),
        ),
        s
          ? h(
            'section',
            { class: 'sfd-lang', 'data-try-sides': '' },
            h(
              'table',
              { class: 'sfd-table' },
              h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'المنشور'), h('th', {}, 'بالمسودة'))),
              h(
                'tbody',
                {},
                rowOf('البضاعة', s.live.sums.goods, s.draft.sums.goods),
                rowOf('الخصم', s.live.sums.off, s.draft.sums.off),
                rowOf('الشحن', s.live.sums.ship, s.draft.sums.ship),
                rowOf('الإجمالي', s.live.sums.total, s.draft.sums.total),
              ),
            ),
            h(
              'div',
              { class: 'sfd-said', 'data-try-same': '' },
              JSON.stringify(s.live.sums) === JSON.stringify(s.draft.sums)
                ? 'مفيش مسودة بتغيّر الرقم — الاتنين زي بعض'
                : 'المسودة بتغيّر الرقم — الفرق مكتوب فوق',
            ),
          )
          : [U.InlineNote({ children: 'اكتب منتج وكمية واضغط «احسب» — الحساب بيجي من نفس محرّك الموقع.' })],
        h(
          'div',
          { class: 'sfd-bar' },
          h(
            'span',
            { class: 'sfd-said', 'data-try-said': '' },
            st.said || 'الحساب واحد في الاتنين — الشاشة بتستعمل نفس حساب الموقع، مفيش حساب تاني هنا',
          ),
        ),
      ];
    return [K.PageHead('جرّب سلة', 'سلة وهمية: الحساب بالمنشور جنب الحساب بالمسودة، بنفس محرّك الموقع'), ...body];
  }

  window.IBStoreTry = { state: st, run, view };
})();
