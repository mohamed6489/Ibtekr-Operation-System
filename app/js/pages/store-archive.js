// «الأرشيف» (SF-032 §3) — قراية بس، وللأدمن بس.
//
// اللي فيها: ملاحظات الأوردرات القديمة · كشف حساب المبتكرين · سحوبات Dokan · وصفوف المقارنة.
// **مفيش زرار بيكتب:** الشاشة مابتنادي غير `select` — والـRLS على الجداول بتسمح بالقراية لـ`is_admin()` وبس،
// فحتى لو حد فتح الشاشة بصلاحية تانية، القاعدة بترجّع صفر صفوف مش بتفتح.
(function () {
  'use strict';
  const U = () => window.IBUI, P = () => window.IBPages;
  const st = { tab: 'notes', rows: null, loading: false, err: '', page: 1, size: 50, total: null };
  const draw = () => {
    if (P() && P().current === 'archive') P().render('archive');
  };

  const TABS = [
    ['notes', 'ملاحظات الأوردرات', 'old_order_notes', ['order_id', 'at', 'who', 'words']],
    ['statements', 'كشف الحساب', 'old_statements', ['vendor_id', 'day', 'kind', 'debit', 'credit', 'balance']],
    ['withdrawals', 'السحوبات', 'dokan_withdrawals', [
      'id',
      'woo_vendor_id',
      'amount',
      'status',
      'method',
      'requested_at',
    ]],
    ['twin', 'المقارنة', 'shop_twin_orders', ['order_id', 'woo_id', 'at', 'ok']],
  ];
  const tabOf = (k) => TABS.find((t) => t[0] === k) || TABS[0];

  async function load() {
    const cl = window.IBSupabase && window.IBSupabase.client;
    if (!cl) {
      st.err = 'network';
      return;
    }
    const [, , table, cols] = tabOf(st.tab);
    st.loading = true;
    st.err = '';
    draw();
    const from = (st.page - 1) * st.size;
    const { data, error, count } = await cl.from(table).select(cols.join(','), { count: 'exact' }).range(
      from,
      from + st.size - 1,
    );
    st.loading = false;
    if (error) {
      st.err = String(error.message || 'failed');
      st.rows = null;
      draw();
      return;
    }
    st.rows = data || [];
    st.total = typeof count === 'number' ? count : null;
    draw();
  }

  function view() {
    const { h, Button, InlineNote } = U();
    if (st.rows === null && !st.loading && !st.err) load();
    const [, title, , cols] = tabOf(st.tab);
    const head = h(
      'div',
      { class: 'page-head row' },
      h(
        'div',
        { class: 'title-block' },
        h('h1', { class: 't-h3' }, 'الأرشيف'),
        h(
          'p',
          { class: 't-small', 'data-archive-counts': '' },
          st.loading ? 'بيقرا…' : st.total == null ? '' : `${st.total} صف في «${title}» — قراية بس، مفيش تعديل`,
        ),
      ),
    );
    const tabs = h(
      'div',
      { class: 'tabs row', 'data-archive-tabs': '' },
      ...TABS.map(([k, name]) =>
        Button({
          type: k === st.tab ? 'primary' : 'default',
          label: name,
          attrs: { 'data-archive-tab': k },
          onClick: () => {
            st.tab = k;
            st.page = 1;
            st.rows = null;
            load();
          },
        })
      ),
    );
    const body = [];
    if (st.err) {
      body.push(
        InlineNote({ kind: 'warning', children: st.err === 'network' ? 'مفيش اتصال' : 'القراية فشلت: ' + st.err }),
      );
    } else if (st.rows === null || st.loading) body.push(InlineNote({ children: 'بيقرا…' }));
    else if (!st.rows.length) {
      body.push(
        InlineNote({ children: 'مفيش صفوف هنا — يا إما الأرشيف فاضي، يا إما مش أدمن (القاعدة بترجّع صفر صفوف)' }),
      );
    } else {
      const headRow = h('tr', {}, ...cols.map((c) => h('th', {}, c)));
      const bodyRows = st.rows.map((r) =>
        h('tr', { 'data-archive-row': '' }, ...cols.map((c) => h('td', {}, r[c] == null ? '—' : String(r[c]))))
      );
      body.push(
        h(
          'div',
          { class: 'tbl-wrap' },
          h('table', { class: 'tbl', 'data-archive-table': '' }, h('thead', {}, headRow), h('tbody', {}, ...bodyRows)),
        ),
      );
    }
    const more = st.total != null && st.rows && st.rows.length && (st.page * st.size) < st.total
      ? Button({
        type: 'default',
        label: 'اللي بعده',
        attrs: { 'data-archive-more': '' },
        onClick: () => {
          st.page += 1;
          st.rows = null;
          load();
        },
      })
      : null;
    return [head, tabs, ...body, more].filter(Boolean);
  }

  window.IBStoreArchive = { view, state: () => st, TABS };
  const P2 = window.IBPages;
  if (P2 && P2.register) {
    P2.register('archive', {
      title: 'الأرشيف',
      hash: (hs) => /^archive(\/|$)/.test(hs),
      defaultHash: () => 'archive',
      view,
    });
  }
})();
