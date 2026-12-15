// The chat popup's door (Safwat 15 Dec — «لو دوست علي زرار واتساب اقدر ابتد معاه شات … بدل ما يخدني برا يفتحلي بواب شات»;
// docs/superpowers/plans/2026-12-15-chat-popup.md decisions 1–3). Every WhatsApp button of a customer or a maker and every message
// alert opens the conversation in customer service's own chat, in a popup over the page (block 20 — api.chatPopup):
//   IBChatOpen.can()            — customer service is there for this member (cs.view ≠ N): else the button stays the wa.me link
//   IBChatOpen.conv(id)         — a conversation the member reads (an alert's `cs/<id>`)
//   IBChatOpen.order(orderId)   — the order's customer: his thread, else a new one on a customers' number (0261 — cs.reply)
//   IBChatOpen.vendor(vendorId) — the maker the same way on a makers' number
// Each returns true when it took the press (the caller then never follows the wa.me link). Nothing is sent from here.
(function () {
  'use strict';
  const CS = () => window.IBCS || null;
  const page = () => { const P = window.IBPages && window.IBPages.all ? window.IBPages.all().cs : null; return P && P.api && typeof P.api.chatPopup === 'function' ? P.api : null; };
  const toast = (t, k) => { const K = window.IBKit; if (K && K.toast) K.toast(t, k); };
  const perm = (k) => { const D = window.IBDirectory; return D && D.perm ? D.perm(k) : 'N'; };
  function can() { return !!(CS() && page() && perm('cs.view') !== 'N'); }
  const ready = async () => { const A = CS(); if (A && A.state && A.state() === 'idle' && A.load) { try { await A.load(); } catch (e) { /* the conversation is read on its own below */ } } };
  async function conv(id) {
    if (!can() || !id) return false;
    await ready(); const A = CS();
    let c = A.conv ? A.conv(String(id)) : null;
    if (!c && A.refreshConv) { try { c = await A.refreshConv(String(id)); } catch (e) { c = null; } }
    if (!c) { toast('المحادثة دي مش ظاهرة عندك', 'error'); return true; }
    return page().chatPopup(c.id) !== false;
  }
  async function forRef(kind, ref) {
    if (!can() || ref == null || ref === '') return false;
    const A = CS(); if (!A.can || !A.can().reply) { toast('فتح محادثة محتاج صلاحية الرد في خدمة العملاء', 'error'); return true; }
    await ready();
    const r = await A.openFor(kind, ref);
    if (!r || !r.ok) { toast((r && r.message) || (r && r.reason === 'forbidden' ? 'مش مسموح تفتح المحادثة دي' : 'ماقدرتش أفتح المحادثة — جرّب تاني'), 'error'); return true; }
    page().chatPopup(r.conv.id);
    return true;
  }
  const order = (id) => forRef('order', String(id || '').replace(/^IB-/i, '').replace(/[^\d]/g, ''));
  const vendor = (id) => forRef('vendor', String(id || ''));
  window.IBChatOpen = { can, conv, order, vendor };
})();
