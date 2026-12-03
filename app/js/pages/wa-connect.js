// Phase 6 decision 26: the WhatsApp 1 sign-in (Embedded Signup, the WhatsApp Business app option — «coexistence»). Meta answers the
// plain dialog url with a 500 for Embedded Signup (seen live 4 Nov), so this page loads Meta's JavaScript SDK and calls FB.login
// with the configuration cs-whatsapp hands it (connect_start: the public app id + config id, the extras, a state «wa_…» kept ten
// minutes). The SDK's code — and the session info Meta posts to this window (the WABA and phone number ids, a hint only) — go to
// cs-whatsapp connect_callback { sdk: true }, which exchanges the code on the server and links the number. Nothing is stored or
// logged here; the admin only (the server checks). 0214 (Safwat 3 Dec — any count of WhatsApp numbers): `?ch=wa4` links that number
// (every call carries `channel`; none = WhatsApp 1, as before), and the number already on another of ours is refused (number_taken).
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const ch = (() => { try { const v = new URLSearchParams(location.search).get('ch'); return /^wa[1-9][0-9]?$/.test(String(v || '')) && v !== 'wa3' ? v : 'wa1'; } catch (e) { return 'wa1'; } })();
  const title = $('wc-title'), text = $('wc-text'), go = $('wc-go'), back = $('wc-back'), steps = $('wc-steps');
  if (ch !== 'wa1') title.textContent = 'ربط واتساب ' + ch.slice(2); // the number the settings' card asked for
  const show = (t, msg, bad) => { title.textContent = t; text.textContent = msg; text.classList.toggle('err', !!bad); back.hidden = false; go.hidden = true; steps.hidden = true; };
  const cl = window.IBSupabase && window.IBSupabase.client;
  if (!cl) { show('السيستم مش متوصّل', 'الإعدادات ناقصة في config.js.', true); return; }
  const bodyOf = async (error) => { try { return error && error.context && typeof error.context.json === 'function' ? await error.context.json() : null; } catch (e) { return null; } };
  const why = (b) => (b && b.error === 'no_account' ? 'Meta مارجّعتش حساب WhatsApp Business — اختار «Connect your existing WhatsApp Business app» وكمّل لحد ما الموبايل يأكد.'
    : b && b.error === 'no_number' ? 'الحساب اتربط بس من غير رقم — كمّل خطوة التأكيد من الموبايل وجرّب تاني.'
    : b && b.field === 'state' ? 'انتهت صلاحية الربط (10 دقايق) — افتح الصفحة تاني.'
    : b && b.error === 'unauthorized' ? 'الأدمن بس يقدر يربط القنوات.' : b && b.error === 'not_configured' ? 'ربط واتساب لسه مش متظبط على السيرفر (META_WA_CONFIG_ID ناقص).'
    : b && b.error === 'number_taken' ? 'الرقم ده مربوط قبل كده على «' + String(b.name || b.channel || 'رقم تاني') + '» — الغي ربطه هناك الأول أو اختار رقم تاني.'
    : b && b.error === 'qr_linked' ? 'الرقم ده مربوط بالـ QR دلوقتي — افصله من «خدمة العملاء › القنوات» الأول.'
    : b && /^graph_/.test(String(b.error || '')) ? 'Meta رفضت الربط (' + b.error + ') — جرّب تاني.' : 'الربط ماكملش — جرّب تاني.');
  let start = null; const info = { waba: null, phone: null, cancel: null, error: null };
  // the session info: Meta's popup posts { type: 'WA_EMBEDDED_SIGNUP', event, data } to this window (facebook.com origins only)
  window.addEventListener('message', (e) => {
    if (!/^https:\/\/([a-z0-9-]+\.)*facebook\.com$/.test(String(e.origin || ''))) return;
    let d = null; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (x) { return; }
    if (!d || d.type !== 'WA_EMBEDDED_SIGNUP') return;
    const x = d.data || {};
    if (/^FINISH/.test(String(d.event || ''))) { if (/^\d{5,30}$/.test(String(x.waba_id || ''))) info.waba = String(x.waba_id); if (/^\d{5,30}$/.test(String(x.phone_number_id || ''))) info.phone = String(x.phone_number_id); }
    else if (d.event === 'CANCEL') info.cancel = String(x.current_step || 'cancel').slice(0, 60);
    else if (d.event === 'ERROR') info.error = String(x.error_message || 'error').slice(0, 200);
  });
  const finish = async (code) => {
    title.textContent = 'بنربط واتساب…'; text.textContent = 'لحظة واحدة.'; go.hidden = true; steps.hidden = true;
    await new Promise((r) => setTimeout(r, 1200)); // the session info usually lands right after the code
    try {
      const { data: out, error } = await cl.functions.invoke('cs-whatsapp', { body: { action: 'connect_callback', code, state: start.state, sdk: true, channel: ch, waba_id: info.waba || undefined, phone_id: info.phone || undefined } });
      if (error || !out || !out.linked) { show('الربط ماكملش', why(await bodyOf(error)), true); return; }
      show('اتربط واتساب ' + (out.number && out.number.display ? out.number.display : '') + ' ✓', 'الرسايل الجديدة وردودك من الموبايل بقت توصل صندوق الرسايل. ' + (out.sync && out.sync.history === 'requested' ? 'المحادثات القديمة (آخر 6 شهور) بتتسحب دلوقتي، وممكن تاخد شوية وقت.' : 'سحب المحادثات القديمة ماتطلبش — اطلبه من تاب «القنوات» في خلال 24 ساعة.'), false);
    } catch (e) { show('الربط ماكملش', 'في مشكلة في الاتصال — جرّب تاني.', true); }
  };
  go.addEventListener('click', () => {
    if (!start || !window.FB) return;
    if (Date.now() - start.at > 9 * 60000) { location.reload(); return; } // the state lives ten minutes
    go.disabled = true;
    window.FB.login(function (res) { // a plain function: the SDK refuses an async one
      const code = res && res.authResponse && res.authResponse.code;
      if (code) { finish(String(code)); return; }
      go.disabled = false;
      text.textContent = info.error ? 'Meta: ' + info.error : info.cancel ? 'الربط اتلغى قبل ما يكمل (' + info.cancel + ') — دوس «ابدأ الربط» تاني.' : 'النافذة اتقفلت من غير ربط — دوس «ابدأ الربط» تاني.';
      text.classList.add('err');
    }, { config_id: start.sdk.config_id, response_type: 'code', override_default_response_type: true, extras: start.sdk.extras });
  });
  // the token link (2 Dec — a number in the app's own business portfolio, which Embedded Signup refuses: #3441128): a System User
  // token alone → cs-whatsapp connect_token finds the WABA and the number; several numbers → the admin picks one here and the same
  // token goes once more with that number. The field is cleared right after the first call, whatever its answer; while a choice is
  // open the token is held in this closure only, and dropped after the pick (or a reload).
  const manual = $('wc-manual'), pick = $('wc-pick'), mgo = $('wc-manual-go');
  let held = null; // the token while the admin picks a number — never in the page, never stored
  // the answer shows right under the button too (the card's top line can be off screen with the section open — 2 Dec: «مبيظهرش حاجة»)
  const mmsg = $('wc-mmsg');
  const say = (msg, isBad) => { text.textContent = msg; text.classList.toggle('err', !!isBad); mmsg.textContent = msg; mmsg.hidden = !msg; mmsg.classList.toggle('err', !!isBad); try { mmsg.scrollIntoView({ block: 'nearest' }); } catch (e) { /* */ } };
  const bad = (msg) => say(msg, true);
  const tokenWhy = (b) => (b && b.error === 'bad_token' ? 'Meta بتقول التوكن ده مش شغّال (انتهى أو اتلغى أو من تطبيق تاني) — اعمل Generate تاني.'
    : b && b.error === 'no_account' ? 'التوكن مش واصل لأي حساب WhatsApp — من System users ← Assign assets ← WhatsApp accounts ادّي الـ System User الحساب بـ Full control، واعمل التوكن تاني بصلاحية whatsapp_business_management.'
    : b && b.error === 'no_number' ? 'مالقيناش الرقم في الحساب ده — راجع الرقمين في «متقدّم» أو سيبهم فاضيين.'
    : b && b.field === 'token' ? 'التوكن مش كامل — انسخه تاني كله.' : b && b.field ? 'الخانة «' + b.field + '» مش مظبوطة (أرقام بس، أو سيبها فاضية).' : why(b));
  const syncText = (s) => (!s ? '' : s.history === 'requested' ? ' المحادثات القديمة (آخر 6 شهور) وجهات الاتصال اتطلبوا من Meta، وممكن ياخدوا شوية وقت.'
    : ' Meta رفضت طلب المحادثات القديمة (' + s.history + ') — غالبًا عدّت الـ 24 ساعة من ربط الرقم بالتطبيق؛ الرسايل الجديدة شغّالة عادي، وتقدر تطلبه تاني من «خدمة العملاء › القنوات».');
  const drawPick = (numbers) => {
    pick.replaceChildren();
    const head = document.createElement('p'); head.className = 'hint'; head.textContent = 'التوكن واصل لأكتر من رقم — اختار الرقم اللي هيتربط هنا:'; pick.appendChild(head);
    numbers.forEach((n, i) => {
      const lab = document.createElement('label'); const r = document.createElement('input'); r.type = 'radio'; r.name = 'wc-num'; r.value = String(n.id); r.dataset.waba = String(n.waba_id || ''); r.checked = i === 0;
      const t = document.createElement('span'); t.dir = 'ltr'; t.textContent = (n.display || n.id) + (n.name ? ' · ' + n.name : '') + (n.biz_app ? ' · WhatsApp Business app' : '') + (n.taken ? ' — مربوط على «' + String(n.taken.name || n.taken.channel) + '»' : '');
      if (n.taken) { r.disabled = true; r.checked = false; }
      lab.append(r, t); pick.appendChild(lab);
    });
    const first = pick.querySelector('input[name="wc-num"]:not(:disabled)'); if (first && !pick.querySelector('input[name="wc-num"]:checked')) first.checked = true;
    pick.hidden = false; mgo.textContent = 'اربط الرقم ده';
  };
  mgo.addEventListener('click', async () => {
    const chosen = held ? pick.querySelector('input[name="wc-num"]:checked') : null;
    const token = held || $('wc-token').value.trim();
    const waba = chosen ? chosen.dataset.waba : $('wc-waba').value.replace(/\s+/g, ''), phone = chosen ? chosen.value : $('wc-phone').value.replace(/\s+/g, '');
    $('wc-token').value = '';
    if (token.length < 40) { held = null; bad('الزق التوكن كامل.'); return; }
    if ((waba && !/^\d{5,30}$/.test(waba)) || (phone && !/^\d{5,30}$/.test(phone))) {
      // the browser may auto-fill these (a saved login next to a password field): open «متقدّم» on the bad one
      held = null; $('wc-adv').open = true; const f = waba && !/^\d{5,30}$/.test(waba) ? $('wc-waba') : $('wc-phone'); try { f.focus(); } catch (e) { /* */ }
      bad('في «متقدّم» تحت مكتوب حاجة مش أرقام — امسح الخانتين وسيبهم فاضيين، والزق التوكن تاني.'); return;
    }
    mgo.disabled = true; say('بنربط بالتوكن… ثواني.', false);
    try {
      const { data: out, error } = await cl.functions.invoke('cs-whatsapp', { body: { action: 'connect_token', token, channel: ch, waba_id: waba || undefined, phone_id: phone || undefined } });
      mgo.disabled = false;
      if (!error && out && out.result === 'choose' && Array.isArray(out.numbers) && out.numbers.length && !held) { held = token; drawPick(out.numbers); say('التوكن واصل لأكتر من رقم — اختار الرقم ودوس «اربط الرقم ده».', false); return; }
      held = null; pick.hidden = true; mgo.textContent = 'اربط بالتوكن';
      if (error || !out || !out.linked) {
        const b = await bodyOf(error);
        // a System User token on «all assets» names no WABA: the WABA id alone, the number is still found by itself
        if (b && b.error === 'no_account' && !waba) { $('wc-adv').open = true; try { $('wc-waba').focus(); } catch (e) { /* */ } bad('Meta مارجّعتش حساب الواتساب من التوكن ده. في «متقدّم» تحت اكتب «Messaging account ID (WABA)» بس — من Business Settings ← Accounts ← WhatsApp accounts ← «Ibtekr Club Customer Service» (الرقم تحت الاسم) — وسيب Phone number ID فاضي، والزق التوكن تاني.'); return; }
        bad(tokenWhy(b)); return;
      }
      manual.hidden = true; mmsg.hidden = true;
      show('اتربط واتساب ' + (out.number && out.number.display ? out.number.display : '') + ' ✓', 'ابعت رسالة من موبايل تاني للرقم ده، وهتظهر في صندوق الرسايل وترد عليها من السيستم.' + syncText(out.sync), false);
    } catch (e) { held = null; pick.hidden = true; mgo.disabled = false; mgo.textContent = 'اربط بالتوكن'; bad('في مشكلة في الاتصال — جرّب تاني.'); }
  });
  cl.auth.getSession().then(async ({ data }) => {
    if (!data || !data.session) { show('سجّل دخولك الأول', 'افتح السيستم وسجّل دخولك كأدمن، وبعدها افتح الربط من «القنوات».', true); return; }
    const { data: out, error } = await cl.functions.invoke('cs-whatsapp', { body: { action: 'connect_start', channel: ch } });
    if (error || !out || !out.sdk || !out.state) {
      const b = await bodyOf(error);
      show('مش جاهز للربط', why(b), true);
      if (!(b && b.error === 'unauthorized')) manual.hidden = false; // the token link needs no Embedded Signup configuration
      return;
    }
    start = { state: String(out.state), sdk: out.sdk, at: Date.now() };
    manual.hidden = false;
    window.fbAsyncInit = function () {
      window.FB.init({ appId: String(start.sdk.app_id), autoLogAppEvents: true, xfbml: false, version: String(start.sdk.version || 'v25.0') });
      text.textContent = 'كل حاجة جاهزة.'; steps.hidden = false; go.hidden = false; go.disabled = false;
    };
    const s = document.createElement('script'); s.async = true; s.defer = true; s.crossOrigin = 'anonymous'; s.src = 'https://connect.facebook.net/en_US/sdk.js';
    s.onerror = () => show('مكتبة Meta ماتحمّلتش', 'اتأكد من النت أو إن مانع الإعلانات مش بيقفل facebook.net، وجرّب تاني.', true);
    document.head.appendChild(s);
  });
})();
