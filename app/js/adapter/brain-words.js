/* Ibtekr — the words the assistants learn (Safwat 15 Dec — «اي كلام جديد يتسجل بحيث ذكائهم يزيد»;
   docs/superpowers/plans/2026-12-15-assistants-consent-learning.md decisions 3–5). The only way the page reads or writes `ai_phrases`.
     IBBrainWords.load(force)        → { phrases: [{ phrase, meaning }], dict: [[main, ar, en]] } (ai_brain_words — every active member);
                                       read once a visit (force: again); {} on failure, never thrown
     IBBrainWords.data()             → the last read ({ phrases: [], dict: [] } before it)
     IBBrainWords.teach(phrase, meaning) → 'learned' | 'review' | 'dismissed' | null — a member picked «قصدك: …» (ai_phrase_teach)
     IBBrainWords.miss(phrase)       → nobody picked one: the admin's list (ai_phrase_miss)
     IBBrainWords.list()             → the admin's rows (status, meaning, others, picks, aud) — learned, review and dismissed
     IBBrainWords.decide(id, status, meaning) → { ok, reason } — the admin (ai_phrase_decide)
   The phrase is never logged; activity_log `assistant.phrase.*` carries ids and statuses only. */
(function () {
  'use strict';
  const c = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const st = { data: { phrases: [], dict: [] }, at: 0, busy: null };
  const clean = (d) => ({
    phrases: (Array.isArray(d && d.phrases) ? d.phrases : []).filter((x) => x && typeof x.phrase === 'string' && typeof x.meaning === 'string'),
    dict: (Array.isArray(d && d.dict) ? d.dict : []).filter(Array.isArray).map((r) => [String(r[0] || ''), String(r[1] || ''), String(r[2] || '')]) });
  async function load(force) {
    const cl = c(); if (!cl) return st.data;
    if (!force && st.at) return st.data;
    if (st.busy) return st.busy;
    st.busy = (async () => {
      try { const { data, error } = await cl.rpc('ai_brain_words'); if (!error && data) { st.data = clean(data); st.at = Date.now(); } } catch (e) { /* the learning is a convenience */ }
      st.busy = null; return st.data;
    })();
    return st.busy;
  }
  const log = (action, value) => { try { if (window.IBActivity && window.IBActivity.log) window.IBActivity.log(action, value); } catch (e) { /* never in the way */ } };
  async function teach(phrase, meaning) {
    if (!short(phrase)) return null; const cl = c(); if (!cl) return null;
    try { const { data, error } = await cl.rpc('ai_phrase_teach', { p_phrase: String(phrase || ''), p_meaning: String(meaning || '') }); if (error) return null;
      log('assistant.phrase.teach', String(data || '')); st.at = 0; load(true); return data || null; } catch (e) { return null; }
  }
  // only a short command is ever kept (≤5 words, no email / link / digits — the server checks the same: ai_phrase_norm)
  const short = (t) => { const s = String(t || '').trim(); return !!s && !/[@/0-9٠-٩]|https?|www\./i.test(s) && s.split(/\s+/).length <= 5; };
  async function miss(phrase) { if (!short(phrase)) return; const cl = c(); if (!cl) return; try { await cl.rpc('ai_phrase_miss', { p_phrase: String(phrase || '') }); } catch (e) { /* the admin's list only */ } }
  async function list() {
    const cl = c(); if (!cl) return [];
    try { const { data, error } = await cl.from('ai_phrases').select('id, aud, phrase, meaning, status, others, picks, created_at, updated_at').order('updated_at', { ascending: false }).limit(500); return error ? [] : data || []; } catch (e) { return []; }
  }
  async function decide(id, status, meaning) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    try { const { error } = await cl.rpc('ai_phrase_decide', { p_id: id, p_status: status, p_meaning: meaning == null ? null : String(meaning) });
      if (error) return { ok: false, reason: /forbidden|42501/.test(String(error.message || error.code)) ? 'forbidden' : 'invalid', message: 'ماقدرتش أحفظ القرار — جرّب تاني' };
      log('assistant.phrase.decide', String(id) + ' · ' + status); st.at = 0; load(true); return { ok: true }; } catch (e) { return { ok: false, reason: 'network', message: 'مفيش اتصال — جرّب تاني' }; }
  }
  window.IBBrainWords = { load, data: () => st.data, teach, miss, list, decide };
  window.addEventListener('ib:settings', () => { load(); }); // read once the member is in (ib:settings follows the sign-in)
})();
