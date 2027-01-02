// فورم الصفحة في المتصفح (SF-030): بياخد اللي الزائر كتبه والتوكن اللي السيرفر سكّه وبيبعتهم.
// مفيش قرار هنا: مفيش «عدّى 3 ثواني» ولا «الفخ فاضي» — دي كلها في الدالة. اللي هنا بيوري الرد بكلام.
(() => {
  const SAY = {
    ar: {
      empty: 'لازم تكتب الرسالة',
      long: 'الكلام أطول من الحد',
      email: 'الإيميل مش مظبوط',
      phone: 'التليفون مش مظبوط',
      link: 'اللينك لازم يبدأ بـhttps://',
      choice: 'اختار من الاختيارات',
      extra: 'في خانة مش من الفورم',
      fast: 'استنى لحظة وجرب تاني',
      old: 'الصفحة قديمة — حدّثها وجرب تاني',
      sig: 'الصفحة قديمة — حدّثها وجرب تاني',
      human: 'لازم نتأكد إنك مش روبوت — جرب تاني بعد شوية',
      busy: 'السيرفر مشغول — جرب بعد شوية',
      sent: 'شكرًا، رسالتك وصلتنا',
      fail: 'الرسالة مابعتتش — جرب تاني',
    },
    en: {
      empty: 'Write your message first',
      long: 'That is longer than the limit',
      email: 'That email is not right',
      phone: 'That phone is not right',
      link: 'The link must start with https://',
      choice: 'Pick one of the choices',
      extra: 'There is a field that is not part of this form',
      fast: 'One moment, then try again',
      old: 'This page is old — refresh it and try again',
      sig: 'This page is old — refresh it and try again',
      human: 'We need to check you are not a robot — try again in a moment',
      busy: 'The server is busy — try again shortly',
      sent: 'Thank you, your message reached us',
      fail: 'The message did not go — try again',
    },
  };

  const valuesOf = (form) => {
    const out = {};
    for (const el of form.querySelectorAll('[name]')) {
      const n = el.getAttribute('name');
      if (!n || n === 'f-web' || n === 'f-token' || n === 'f-name') continue;
      if (el.type === 'checkbox') {
        if (el.checked) (out[n] = out[n] || []).push(el.value);
        continue;
      }
      if (el.type === 'radio') {
        if (el.checked) out[n] = el.value;
        continue;
      }
      out[n] = el.value;
    }
    return out;
  };

  const say = (form, lang, text) => {
    let line = form.querySelector('[data-form-say]');
    if (!line) {
      line = document.createElement('p');
      line.setAttribute('data-form-say', '');
      form.appendChild(line);
    }
    line.textContent = text;
  };

  const done = (form, lang) => {
    const box = document.createElement('p');
    box.className = 'sf-f-done';
    box.setAttribute('tabindex', '-1');
    box.textContent = SAY[lang].sent;
    form.replaceWith(box);
    box.focus();
  };

  // مستمع واحد على المستند: الفورم بيتزرّع مهما كان ترتيب التحميل، ومهما اترسم تاني
  // (تنقّل من غير تحميل صفحة، أو بلوك بيترسم بعد السكربت) — مفيش ربط لعنصر مش موجود.
  document.addEventListener('submit', async (event) => {
    const form = event.target;
    if (!form || !form.matches || !form.matches('form[data-form-lang]')) return;
    event.preventDefault();
    const lang = form.getAttribute('data-form-lang') === 'ar' ? 'ar' : 'en';
    // التوكن بيتقرا `t|nonce|sig` وبيتبعت ككائن — الدالة بتقرا الحقول مش النص
    const raw = (form.querySelector('[data-form-token]') || {}).value || '';
    const [t, nonce, sig] = raw.split('|');
    const token = { t: Number(t), nonce: nonce || '', sig: sig || '' };
    const name = (form.querySelector('[name="f-name"]') || {}).value || form.getAttribute('data-form-kind') || '';
    const trap = (form.querySelector('[name="f-web"]') || {}).value || '';
    const button = form.querySelector('button[type="submit"]');
    if (button) button.disabled = true;
    try {
      const res = await fetch('/api/form', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'form',
          name,
          lang,
          fields: valuesOf(form),
          trap,
          token,
          path: location.pathname,
        }),
      });
      const out = await res.json().catch(() => ({}));
      if (res.ok && out.ok) {
        done(form, lang);
        return;
      }
      const code = out.why || out.error || 'fail';
      say(form, lang, SAY[lang][code] || SAY[lang].fail);
    } catch {
      say(form, lang, SAY[lang].fail);
    } finally {
      if (button) button.disabled = false;
    }
  });
  // علامة إن السكربت اشتغل: «اتحمّل ومانفّذش» غير «نفّذ وماسمعش على حاجة»
  document.documentElement.setAttribute('data-form-live', '1');
})();
