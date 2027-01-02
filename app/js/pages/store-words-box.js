// «الكتابة المنسّقة» (SF-023 §2): صندوق واحد بيكتب `rich` — قايمة قطع، مش HTML.
//   · اللي بيتخزن هو اللي `IBRich.of` بيرجّعه من الصندوق، فمفيش HTML بيتخزن ولا سكريبت بيعدّي.
//   · اللي بيتعرض هو `IBRich.html` بنفس `esc`/`href` بتوع الموقع، فالصندوق والموقع بيرسموا نفس الحاجة.
//   · اللصق من Word بيعدّي على `IBRich.of` برضه (اللصق بيتمنع، والكلام بيتحط كنص عند المؤشر).
// ستة أزرار بس: عنوان · غامق · قايمة · لينك · اقتباس · من غير تنسيق. مفيش HTML مكتوب بالإيد.
(function () {
  'use strict';
  const U = window.IBUI;
  const { h, Button } = U;
  const R = () => window.IBRich;

  /** الـ`rich` كما هو نصًّا في الصندوق: نفس الرسم اللي الموقع بيرسمه. */
  const toHtml = (rich) => (R()
    ? R().html(Array.isArray(rich) ? rich : [], {
      esc: (v) =>
        String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(
          /"/g,
          '&quot;',
        ),
      href: (v) => (/^(?:\/(?![\/\\])|#|https?:\/\/|tel:|mailto:)/i.test(String(v == null ? '' : v)) ? String(v) : '#'),
    })
    : '');

  /** اللي في الصندوق كما هو `rich` — واللي مالوش شكل بيتشال. */
  const toRich = (html) => (R() ? R().of(String(html || '')) : []);

  const run = (command, value = null) => {
    try {
      document.execCommand(command, false, value);
    } catch (e) { /* متصفح قديم */ }
  };

  /**
   * الصندوق: `rich` يبدأ بيه، و`onChange` بيتنادى بالـ`rich` الجديد بعد ما المستخدم يبطّل يكتب لحظة.
   * بيرجّع العنصر اللي الصفحة بتحطه في مكانه.
   */
  function box(rich, onChange, { label = 'الكلام' } = {}) {
    const el = h('div', {
      class: 'sfw-box',
      contenteditable: 'true',
      'data-rich-box': '',
      role: 'textbox',
      'aria-multiline': 'true',
      'aria-label': label,
    });
    el.innerHTML = toHtml(rich);
    let timer = null;
    const fire = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        onChange(toRich(el.innerHTML));
      }, 300);
    };
    el.addEventListener('input', fire);
    // اللصق: الكلام بس، والتحويل بيتعمل بـ`IBRich.of` بعد كده — فمفيش HTML غريب بيدخل الصندوق
    el.addEventListener('paste', (e) => {
      e.preventDefault();
      const text = (e.clipboardData || window.clipboardData).getData('text/plain');
      document.execCommand('insertText', false, text);
      fire();
    });
    const tools = [
      ['عنوان', () => run('formatBlock', '<h2>')],
      ['غامق', () => run('bold')],
      ['قايمة', () => run('insertUnorderedList')],
      ['لينك', () => {
        const to = window.prompt('اللينك (يبدأ بـ/ أو https://)');
        if (to) run('createLink', to);
      }],
      ['اقتباس', () => run('formatBlock', '<blockquote>')],
      ['من غير تنسيق', () => run('removeFormat')],
    ];
    return h(
      'div',
      { class: 'sfw' },
      h(
        'div',
        { class: 'sfw-tools' },
        ...tools.map(([text, act]) =>
          Button({
            label: text,
            attrs: { 'data-rich-tool': text },
            onClick: (e) => {
              e.preventDefault();
              act();
              el.focus();
              fire();
            },
          })
        ),
      ),
      el,
      h('p', { class: 'sfd-note' }, 'بيتخزن نص منسّق (عناوين · فقرات · قوايم · لينكات · صور)، مش HTML.'),
    );
  }

  window.IBStoreWordsBox = { box, toRich, toHtml };
})();
