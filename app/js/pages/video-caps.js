/* «سقف كريدت الفيديو الشهري» (Safwat 30 Nov — «سقف كريدت شهري»; docs/superpowers/plans/2026-11-30-video-tools.md decision 12). Not a
   block: block 17's «مصادر الذكاء» tab draws the card (one line). The video tools that bill in credits on their own account —
   Higgsfield, Magnific's API, Runway (phase D) and Kling (phase E — its credits are «Units») — each get a monthly cap in the settings row «ai» video_credits.<tool> (a whole number of credits;
   empty = no cap). The server reserves a clip's credits on it before the call and refuses one that would cross it
   (ai_video_credits_start — 0187); the campaign's «أداة الفيديو» card and the cost before «ولّد» show the month against it. The tools
   in USD (Veo …) stay on the monthly AI budget. The admin writes it (IBSettings.save — the row's other keys kept).
     IBVideoCaps.TOOLS               the credits tools: [id, name, word] (word = what the account calls a credit, else «كريدت»)
     IBVideoCaps.capOf(ai, tool)     the cap of a tool in a settings row «ai» (null = none) — the server's creditCap
     IBVideoCaps.parse(text)         a field's text → a cap (null = none) | false (not a whole number 0 … MAX)
     IBVideoCaps.card({ redraw })    the settings card */
(function () {
  'use strict';
  const EN = window.IB_LANG === 'en'; const tx = (ar, en) => (EN ? en : ar);
  const TOOLS = Object.freeze([['higgsfield', 'Higgsfield'], ['magnific', tx('Magnific (الـ API)', 'Magnific (API)')], ['runway', 'Runway'], ['kling', 'Kling', 'Unit']]); // + Runway (phase D) · Kling (phase E)
  const MAX = 10000000;
  const capOf = (ai, tool) => { const c = ai && typeof ai === 'object' && ai.video_credits && typeof ai.video_credits === 'object' ? ai.video_credits[tool] : null; return Number.isInteger(c) && c >= 0 ? c : null; };
  function parse(text) {
    const t = String(text == null ? '' : text).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[,\s]/g, '');
    if (!t) return null; if (!/^\d+$/.test(t)) return false; const n = Number(t); return n <= MAX ? n : false;
  }
  // the fields as typed and their errors live between the page's redraws (a redraw calls card() again); a save clears them
  const ST = { f: null, err: {} };
  function card(o) {
    const U = window.IBUI, K = window.IBKit; const { h, Button } = U; const S = window.IBSettings; const redraw = o && o.redraw;
    const ai = (S && S.section && S.section('ai')) || {}; const admin = !!(S && S.can && S.can().admin);
    if (!ST.f) { ST.f = {}; ST.err = {}; TOOLS.forEach(([id]) => { const c = capOf(ai, id); ST.f[id] = c == null ? '' : String(c); }); }
    const f = ST.f; const err = ST.err;
    const save = async () => {
      const next = {}; let bad = false;
      TOOLS.forEach(([id]) => { const v = parse(f[id]); if (v === false) { err[id] = tx('اكتب رقم صحيح من 0 لـ 10,000,000 — أو سيبها فاضية من غير سقف', 'A whole number from 0 to 10,000,000 — or leave it empty for no cap'); bad = true; } else { delete err[id]; if (v != null) next[id] = v; } });
      if (bad) { if (typeof redraw === 'function') redraw(); return; }
      const r = await S.save('ai', { video_credits: next });
      if (!r.ok) { K.toast(r.reason === 'stale' ? tx('حد تاني غيّر الإعدادات دي من شوية — اتحدّثت قدامك، جرّب تاني', 'Someone changed these settings — reloaded, try again') : tx('ماتحفظش سقف الكريدت', 'The credits cap was not saved'), 'error'); return; }
      ST.f = null; ST.err = {}; K.toast(tx('اتحفظ سقف كريدت الفيديو', 'The video credits cap is saved'), 'success'); if (typeof redraw === 'function') redraw();
    };
    const rows = TOOLS.map(([id, name, word]) => U.TextInput({ id: 'vcap-' + id, label: tx('سقف ', 'Cap of ') + name + tx(' (' + (word || 'كريدت') + ' في الشهر)', ' (' + (word || 'credits') + ' a month)'), value: f[id], inputmode: 'numeric', dir: 'ltr', disabled: !admin, placeholder: tx('من غير سقف', 'No cap'), error: err[id] || null,
      help: id === 'higgsfield' ? tx('الكريدت من Higgsfield نفسه قبل كل مقطع', 'Higgsfield quotes each clip itself') : tx('تقدير السيستم بسعر الثانية لكل موديل', 'The system\'s estimate at each model\'s rate a second'),
      onInput: (v) => { f[id] = v; } }));
    const c = K.Section(tx('سقف كريدت الفيديو الشهري', 'Monthly video credits cap'), [
      h('div', { class: 'cw-row vcap-row' }, rows),
      U.InlineNote({ children: tx('قبل «ولّد» في الكامبين السيستم بيقول الكريدت التقريبي واللي اتصرف الشهر ده، ولو المقطع هيعدّي السقف مابيتعملش. الأدوات اللي بالدولار (Google Veo وfal.ai) على سقف الـ AI الشهري.', 'Before «Generate» a campaign shows the approximate credits and this month\'s spend; a clip that would cross the cap is not made. The tools in USD (Google Veo, fal.ai) stay on the monthly AI budget.') })],
    admin ? [Button({ type: 'primary', label: tx('حفظ', 'Save'), attrs: { 'data-vcap-save': '' }, onClick: save })] : null,
    { sub: tx('لكل أداة فيديو بتتحاسب بالكريدت على حسابها — فاضي = من غير سقف', 'For each video tool billed in credits on its own account — empty = no cap'), th: false, cols: false });
    c.setAttribute('data-vcap', '');
    return c;
  }
  window.IBVideoCaps = { TOOLS, MAX, capOf, parse, card };
})();
