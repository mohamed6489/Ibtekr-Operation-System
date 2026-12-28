// brief-bundles-thirdparty-seller-28-dec.md §2.2: Etsy's OAuth comes back to thirdparty-callback.html with ?code=…&state=… — the redirect URI
// registered on the Etsy app. This page hands both to the server (settings-admin action etsy_callback) as the signed-in admin (the same
// Supabase session as the app, same origin — the CSP allows no inline script, hence this file). Nothing is stored or logged here, and the
// query is wiped from the address bar once read.
(function () {
  'use strict';
  const q = new URLSearchParams(location.search);
  const title = document.getElementById('cb-title'), text = document.getElementById('cb-text'), back = document.getElementById('cb-back');
  const show = (t, msg, bad) => { title.textContent = t; text.textContent = msg; text.classList.toggle('err', !!bad); back.hidden = false; try { history.replaceState(null, '', location.pathname); } catch (e) { /* fine */ } };
  const code = q.get('code') || '', state = q.get('state') || '';
  if (q.get('error')) { show('Etsy ماوافقتش', 'الرد: ' + String(q.get('error_description') || q.get('error')).slice(0, 200), true); return; }
  if (!code || !state) { show('مفيش كود ربط', 'افتح الربط من «الإعدادات › الربط بالمنصات › Etsy».', true); return; }
  const cl = window.IBSupabase && window.IBSupabase.client;
  if (!cl) { show('السيستم مش متوصّل', 'الإعدادات ناقصة في config.js.', true); return; }
  const why = (b) => (b && b.field === 'state' ? 'انتهت صلاحية الربط (10 دقايق) أو اتستخدم قبل كده — جرّب تاني من الكارت.'
    : b && b.field === 'keystring' ? 'keystring و shared secret مش محفوظين — احفظهم في الكارت الأول.'
    : b && (b.field === 'token' || b.error === 'unauthorized') ? 'Etsy رفضت الكود — جرّب الربط تاني من الأول.'
    : b && b.error === 'expired' ? 'الربط عدّى 10 دقايق — جرّب تاني.'
    : b && typeof b.error === 'string' ? 'الربط ماكملش (' + b.error + ')' : 'الربط ماكملش — جرّب تاني.');
  const bodyOf = async (error) => { try { return error && error.context && typeof error.context.json === 'function' ? await error.context.json() : null; } catch (e) { return null; } };
  cl.auth.getSession().then(async ({ data }) => {
    if (!data || !data.session) { show('سجّل دخولك الأول', 'افتح السيستم وسجّل دخولك كأدمن، وبعدها اربط Etsy تاني من «الإعدادات › الربط بالمنصات».', true); return; }
    try {
      const { data: out, error } = await cl.functions.invoke('settings-admin', { body: { action: 'etsy_callback', code, state, redirect: location.origin + '/thirdparty-callback.html' } });
      if (error || !out || !out.linked) { show('الربط ماكملش', why(await bodyOf(error) || out), true); return; }
      show('اتربط محل Etsy ✓', 'المطابقة والأسعار بيبدأوا من صفحة «الطرف التالت» — والاختبار جاهز في الكارت.', false);
    } catch (e) { show('الربط ماكملش', 'في مشكلة في الاتصال — جرّب تاني.', true); }
  });
})();
