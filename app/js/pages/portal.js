/* Ibtekr maker portal (owner 26 Oct «بوابة المبتكر»; phase 13 T4, decision 10): block 32 of the prototype v6 on a real API —
   sign-in, first-login password, forgot / reset by link, then the maker's own view: the six screens of the prototype «بوابة المبتكر» (portal-v2/, phase 2 of
   docs/superpowers/plans/2026-12-23-maker-portal-v2.md).
   Everything goes through window.IBPortalAPI (below): the Edge Function `portal` with the portal token in x-portal-token (sessionStorage
   only, 12 hours). The maker is not a Supabase Auth user; no supabase-js on this page. */
(function () {
  'use strict';
  const U = window.IBUI, VD = window.IbtekrVendors, L = window.IBLogo;
  const { h, Button } = U;
  // the pieces of IBKit the block used, without loading the kit (its store and prefs belong to the team app)
  let toastEl = null, toastT = 0;
  const K = {
    toast: (msg, kind) => { if (!toastEl) { toastEl = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(toastEl); } toastEl.className = 'toast show ' + (kind || ''); toastEl.textContent = msg; clearTimeout(toastT); toastT = setTimeout(() => { toastEl.className = 'toast'; }, 3200); },
  };

  // ---------- the API: the Edge Function portal ----------
  const cfg = window.IB_CONFIG || {}; const TOKEN_KEY = 'ib.portal.token';
  const token = { get: () => { try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }, set: (t) => { try { if (t) sessionStorage.setItem(TOKEN_KEY, t); else sessionStorage.removeItem(TOKEN_KEY); } catch (e) { /* private mode */ } } };
  async function call(action, args) {
    if (!cfg.supabaseUrl) return { ok: false, status: 0, error: 'not_configured' };
    const headers = { 'content-type': 'application/json', apikey: cfg.supabaseAnonKey || '' }; const t = token.get(); if (t) headers['x-portal-token'] = t;
    try {
      const res = await fetch(String(cfg.supabaseUrl).replace(/\/+$/, '') + '/functions/v1/portal', { method: 'POST', headers, body: JSON.stringify(Object.assign({ action }, args || {})) });
      let body = null; try { body = await res.json(); } catch (e) { body = null; }
      if (!res.ok) return { ok: false, status: res.status, error: (body && body.error) || 'failed', field: body && body.field, until: body && body.until, issues: body && body.issues };
      return Object.assign({ ok: true, status: res.status }, body || {});
    } catch (e) { return { ok: false, status: 0, error: 'network' }; }
  }
  const API = {
    login: (user, password) => call('login', { user, password }),
    setPassword: (password) => call('set_password', { password }),
    changePassword: (current, password) => call('change_password', { current, password }),
    resetRequest: (user) => call('reset_request', { user }),
    reset: (tok, password) => call('reset', { token: tok, password }),
    me: () => call('me'), orders: () => call('orders'), account: () => call('account'),
    bankRequest: (note) => call('bank_request', { note }),
    // phase 2 of docs/superpowers/plans/2026-12-23-maker-portal-v2.md: the six screens' reads and changes
    products: () => call('products'), requests: () => call('requests'), ledger: (from, to) => call('ledger', { from, to }),
    requestCreate: (kind, input, pics) => call('request_create', pics && pics.length ? { kind, input, pics } : { kind, input }),
    requestCancel: (id) => call('request_cancel', { id }),
    lineStatus: (id, status) => call('line_status', { id, status }),
    // P8: the maker's designs (approved and paid only — the server's rule) and «اتطبع»
    designs: () => call('designs'), designGot: (id) => call('design_got', { id }), designPrinted: (id, undo) => call('design_printed', undo ? { id, undo: true } : { id }),
    token,
  };
  window.IBPortalAPI = API;

  const ps = { view: 'login', user: '', pw: '', p1: '', p2: '', show: false, err: '', errKey: '', sentMode: '', resetToken: '', busy: false, name: '', loading: false, loadErr: '' };
  let el = null;
  function host() { if (!el) { el = h('div', { id: 'portal', dir: 'rtl', lang: 'ar' }); document.body.append(el); } return el; }
  const setHash = (hs) => { try { history.replaceState(null, '', '#' + hs); } catch (e) { /* sandbox */ } };
  const go = (view, hs) => { ps.view = view; ps.err = ''; ps.errKey = ''; if (hs) setHash(hs); draw(); };
  // the server answers «wrong» for an unknown user, a wrong password, a disabled login and a login without a password alike (no account
  // enumeration); only the lock is named
  const WHY = { wrong: 'اسم المستخدم أو الباسورد غلط — لو لسه ما استلمتش باسورد مؤقت أو حسابك موقوف، كلّم فريق إبتكر.', locked: 'الحساب اتقفل 15 دقيقة بعد 5 محاولات غلط. استرجع الباسورد من «نسيت الباسورد؟» أو كلّم إبتكر يفكّه.',
    use_change_password: 'غيّر الباسورد من «بياناتي».', not_configured: 'البوابة لسه مش جاهزة على السيرفر — كلّم فريق إبتكر.', network: 'مفيش اتصال — جرّب تاني.', failed: 'حصلت مشكلة — جرّب تاني.', must_change: 'لازم تعمل باسورد جديد الأول.', unauthorized: 'انتهت الجلسة — سجّل دخول تاني.' };
  const why = (r) => WHY[r.error] || WHY.failed; // the server never says how many tries are left (an unknown user and a wrong password look the same)

  // ---------- auth screens (same shell as the team login) ----------
  function field(id, label, key, type, extra = {}) {
    const inp = h('input', Object.assign({ id, type, value: ps[key], autocomplete: extra.ac || 'off', dir: extra.dir || null, 'aria-invalid': ps.err && ps.errKey === key ? 'true' : false }, extra.attrs || {}));
    inp.addEventListener('input', () => { ps[key] = inp.value; if (extra.live) extra.live(inp.value); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && extra.onEnter) extra.onEnter(); });
    return h('div', { class: 'field' }, h('label', { for: id }, label), h('div', { class: 'input' + (ps.err && ps.errKey === key ? ' err' : '') }, inp, extra.toggle ? h('button', { type: 'button', class: 'icb t-small', 'aria-pressed': String(ps.show), onClick: () => { ps.show = !ps.show; draw(); } }, ps.show ? 'إخفاء' : 'إظهار') : null), extra.help ? h('div', { class: 'help' }, extra.help) : null);
  }
  const rules = (pw) => { const iss = VD.passwordIssues(pw); return h('ul', { id: 'pt-rules', class: 'pw-rules', 'aria-live': 'polite' }, [['8 حروف على الأقل', '8 حروف على الأقل'], ['حرف إنجليزي', 'حرف إنجليزي'], ['رقم', 'رقم واحد على الأقل'], ['من غير مسافات', 'من غير مسافات']].map(([k, l]) => h('li', { class: iss.includes(k) ? '' : 'ok' }, l))); };
  function authScreen(title, sub, body) {
    return h('main', { class: 'login-wrap' }, h('div', { class: 'login-brand' }, L ? L.Logo({ tone: 'reversed', width: 200 }) : null, h('div', { class: 'tagline' }, 'بوابة المبتكر')),
      h('section', { class: 'login-card', 'aria-labelledby': 'pt-title' }, h('h1', { class: 't-h4', id: 'pt-title' }, title), sub ? h('p', { class: 't-small help' }, sub) : null, ...[].concat(body).filter(Boolean)),
      h('p', { class: 'login-foot t-small' }, '© 2026 إبتكر كلوب · ', h('a', { href: 'index.html' }, 'دخول فريق إبتكر')));
  }
  async function doLogin() {
    if (ps.busy) return;
    if (!ps.user.trim()) { ps.err = 'اكتب اسم المستخدم أو الإيميل'; ps.errKey = 'user'; return draw(); }
    if (!ps.pw) { ps.err = 'اكتب الباسورد'; ps.errKey = 'pw'; return draw(); }
    ps.busy = true; draw();
    const r = await API.login(ps.user, ps.pw); ps.pw = ''; ps.busy = false;
    if (r.ok) { token.set(r.token); ps.name = r.name || ''; if (r.must_change) return go('first', 'portal-first'); return enter(); }
    ps.err = why(r); ps.errKey = r.error === 'wrong' ? 'pw' : '';
    draw();
  }
  async function doSetPw() {
    if (ps.busy) return;
    const iss = VD.passwordIssues(ps.p1); if (iss.length) { ps.err = 'الباسورد لازم: ' + iss.join('، '); ps.errKey = 'p1'; return draw(); }
    if (ps.p1 !== ps.p2) { ps.err = 'الباسوردين مش زي بعض'; ps.errKey = 'p2'; return draw(); }
    ps.busy = true; draw();
    const r = ps.view === 'reset' ? await API.reset(ps.resetToken, ps.p1) : await API.setPassword(ps.p1); ps.busy = false;
    if (!r.ok) { ps.err = r.error === 'reset_invalid' ? 'اللينك ده مش صالح أو انتهى — اطلب لينك جديد من «نسيت الباسورد؟»' : r.error === 'weak_password' ? 'الباسورد لازم: ' + (r.issues || []).join('، ') : why(r); return draw(); }
    token.set(r.token); if (r.name) ps.name = r.name; ps.p1 = ps.p2 = ''; ps.resetToken = '';
    K.toast('اتحفظ الباسورد — أهلاً بيك في بوابة المبتكر', 'success'); enter();
  }
  function setPwScreen(title, sub, note) {
    return authScreen(title, sub, [ps.err ? U.InlineNote({ kind: 'error', children: ps.err }) : null, note ? U.InlineNote({ children: note }) : null,
      field('pt-p1', 'الباسورد الجديد', 'p1', ps.show ? 'text' : 'password', { ac: 'new-password', dir: 'ltr', toggle: true, errKey: 'p1', live: (v) => { const x = document.getElementById('pt-rules'); if (x) x.replaceWith(rules(v)); } }), rules(ps.p1),
      field('pt-p2', 'اكتبه تاني', 'p2', ps.show ? 'text' : 'password', { ac: 'new-password', dir: 'ltr', errKey: 'p2', onEnter: doSetPw }),
      Button({ type: 'primary', size: 'lg', label: ps.busy ? 'لحظة…' : 'احفظ وادخل', onClick: doSetPw, attrs: { class: 'btn btn-primary lg block', 'data-pt-save': '', disabled: ps.busy ? '' : false } }),
      ps.view === 'reset' ? Button({ type: 'text', label: 'رجوع لتسجيل الدخول', onClick: () => { ps.resetToken = ''; ps.p1 = ps.p2 = ''; go('login', 'portal'); } }) : null]);
  }
  async function doForgot() {
    if (ps.busy) return;
    if (!ps.user.trim()) { ps.err = 'اكتب اسم المستخدم أو الإيميل'; ps.errKey = 'user'; return draw(); }
    ps.busy = true; draw(); const r = await API.resetRequest(ps.user); ps.busy = false;
    if (!r.ok) { ps.err = why(r); return draw(); }
    ps.sentMode = r.mode || 'team'; go('sent', 'portal-sent');
  }

  // ---------- the maker's own view: the six screens of the prototype (portal-v2/app.js) on his rows only ----------
  let v2 = null;
  async function enter() {
    ps.view = 'home'; ps.loading = true; ps.loadErr = ''; draw();
    const r = await window.IBPortalData.load(API, window.IB.TODAY);
    ps.loading = false;
    if (!r.ok) { if (r.status === 401) { token.set(''); ps.err = WHY.unauthorized; return go('login', 'portal'); } ps.loadErr = why(r); return draw(); }
    ps.name = r.data.maker.name;
    if (el) { el.remove(); el = null; }
    v2 = window.IBPortalV2.start(r.data, API, { onLogout: () => { v2 = null; ps.view = 'login'; ps.err = ''; setHash('portal'); draw(); } });
  }
  function homeScreen() {
    return h('main', { class: 'login-wrap' }, h('div', { class: 'login-brand' }, L ? L.Logo({ tone: 'reversed', width: 200 }) : null, h('div', { class: 'tagline' }, 'بوابة المبتكر')),
      h('section', { class: 'login-card', 'aria-live': 'polite' }, ps.loading ? h('div', { class: 'pt-loading' }, 'بنحمّل بياناتك…')
        : [U.InlineNote({ kind: 'error', children: ps.loadErr || WHY.failed }), Button({ type: 'primary', label: 'جرّب تاني', onClick: enter, attrs: { class: 'btn btn-primary block', 'data-pt-retry': '' } }),
          Button({ type: 'text', label: 'خروج', onClick: () => { token.set(''); go('login', 'portal'); } })]));
  }

  function draw() {
    const v = ps.view; let node;
    if (v === 'home') node = homeScreen();
    else if (v === 'first') node = setPwScreen('اعمل الباسورد بتاعك', 'ده أول دخول — الباسورد المؤقت لازم يتغيّر.', null);
    else if (v === 'reset') node = setPwScreen('باسورد جديد', 'اختار باسورد جديد لحسابك', 'اللينك ده صالح 30 دقيقة ولمرة واحدة.');
    else if (v === 'forgot') node = authScreen('نسيت الباسورد', 'اكتب اسم المستخدم أو الإيميل وهنبعتلك لينك', [ps.err ? U.InlineNote({ kind: 'error', children: ps.err }) : null, field('pt-fuser', 'اسم المستخدم أو الإيميل', 'user', 'text', { dir: 'ltr', errKey: 'user', onEnter: doForgot }), Button({ type: 'primary', size: 'lg', label: ps.busy ? 'لحظة…' : 'ابعت اللينك', onClick: doForgot, attrs: { class: 'btn btn-primary lg block', 'data-pt-forgot': '', disabled: ps.busy ? '' : false } }), Button({ type: 'text', label: 'رجوع لتسجيل الدخول', onClick: () => go('login', 'portal') })]);
    else if (v === 'sent') node = authScreen('اتبعت الطلب', null, [U.InlineNote({ kind: ps.sentMode === 'email' ? 'success' : 'warning', children: ps.sentMode === 'email' ? 'لو الحساب موجود هيوصلك لينك على الإيميل المسجّل. صالح 30 دقيقة.' : 'استرجاع الباسورد بالإيميل لسه مش متفعّل — كلّم فريق إبتكر يعملك باسورد مؤقت جديد.' }), Button({ type: 'text', label: 'رجوع لتسجيل الدخول', onClick: () => go('login', 'portal') })]);
    else node = authScreen('دخول المبتكر', 'تابع أوردراتك وحسابك مع إبتكر', [ps.err ? U.InlineNote({ kind: 'error', children: ps.err }) : null,
      field('pt-user', 'اسم المستخدم أو الإيميل', 'user', 'text', { ac: 'username', dir: 'ltr', errKey: 'user', onEnter: doLogin }),
      field('pt-pw', 'الباسورد', 'pw', ps.show ? 'text' : 'password', { ac: 'current-password', dir: 'ltr', toggle: true, errKey: 'pw', onEnter: doLogin }),
      h('div', { class: 'lg-row' }, h('span'), Button({ type: 'text', size: 'sm', label: 'نسيت الباسورد؟', onClick: () => go('forgot', 'portal-forgot') })),
      Button({ type: 'primary', size: 'lg', label: ps.busy ? 'لحظة…' : 'دخول', onClick: doLogin, attrs: { class: 'btn btn-primary lg block', 'data-pt-login': '', disabled: ps.busy ? '' : false } })]);
    host().replaceChildren(node);
    setTimeout(() => { const f = el.querySelector('[aria-invalid=true]') || (v === 'home' ? null : el.querySelector('input:not([type=hidden])')); if (f && document.activeElement !== f && !ps.busy) f.focus(); });
  }

  // routes: #portal, #portal-forgot, #portal-reset/<token>; signed in, the screens' own #overview · #orders · … (need a token)
  function route(hs) {
    let m;
    if ((m = /^portal-reset\/([0-9a-f]{64})$/.exec(hs))) { ps.resetToken = m[1]; ps.view = 'reset'; ps.err = ''; setHash('portal-reset'); draw(); return; }
    if (hs === 'portal-forgot') { ps.view = 'forgot'; draw(); return; }
    if (v2) return; // signed in: the screens own the hash (#overview, #orders …)
    if (token.get()) { enter(); return; }
    // a screen's address without a session (or an old #portal-orders link) goes back to the sign-in
    if (/^(overview|orders|products|accounts|requests|profile|portal-(home|orders|account|profile))$/.test(hs)) { ps.view = 'login'; ps.err = 'سجّل دخول الأول'; setHash('portal'); draw(); return; }
    ps.view = 'login'; draw();
  }
  window.IBPortal = { route, state: ps };
  window.addEventListener('hashchange', () => { if (!v2) route(location.hash.slice(1)); }); // a reset link opened on an already open page
  route(location.hash.slice(1));
})();
