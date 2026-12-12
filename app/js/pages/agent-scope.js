/* اختصاص كل مساعد — «ده مش اختصاصي» (Safwat 28 Nov — «ممكن تقسم الطلبات بحسب اختصاص كل مساعد يعني لو طلبت تصميم من المبرمج … يقولي
   ده مش اختصصي ويسالني افتح تيكت للديزاينر البشري او روح للديزانر الذكي … و الديزاينر يقولي "انا عرفت طلبك" … و يبتدي يديني
   الاختيارات علي حسب الطلب»; docs/superpowers/plans/2026-11-28-agent-specialties.md). Not a block.
   An add / edit / delete a chat runs (a chat flow's steps, a request picked, a popup the system's engine filled) is an element's work,
   and each element has its assistants (OWNERS — each one's five in «إجراءات ذكية» say what its work is). Asked of an assistant whose work
   it is not, the chat answers «ده مش اختصاصي» with the owner: «روح لـ‹المساعد›» (he greets «أنا عرفت طلبك» and starts the same steps at
   once) and «افتح طلب لفريق ‹…›» (the team's «طلب جديد», its team picked). Not gated: «المدير العام» (it routes everything), «المعلم
   الذكي», an assistant the admin added, a team request and the member's own HR request (anyone files his own) — and no report or number
   (a number of another assistant's already goes to him: IBAgentBrain).
     IBAgentScope.OWNERS                      → element (or «verb.element» / «element.sub») → its assistants, the main one first
     IBAgentScope.ownersOf(item)              → pure: a request item { verb, element, sub } → [agent ids]
     IBAgentScope.ofFlow(id) / ofForm(name)   → the request a chat flow (IBSmartActions.fromFlow) / an open_form popup is
     IBAgentScope.mine(agent, item)           → pure: is it this assistant's work? (true when it is not gated)
     IBAgentScope.pick(owners, avail)         → pure: the first owner the member can open
     IBAgentScope.TEAM_OF                     → each assistant's team (its role id — 0128)
     IBAgentScope.teamFor(item)               → pure: the human team (a role id) when it is not the owner's — the settings: the admin */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IBAgentScope = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const w = root || {};
  const str = (v) => String(v == null ? '' : v);
  // the main one first — the one «ده مش اختصاصي» sends to (the next when the member cannot open it)
  const OWNERS = Object.freeze({
    product: ['stock', 'content'], category: ['stock', 'content'], lot: ['stock'],
    maker: ['makers', 'stock'], brand: ['makers', 'stock'],
    order: ['stock', 'cs'], 'add.order': ['cs', 'stock'], // a new order is made from the customer's chat
    sub: ['stock', 'makers'],
    shipment: ['stock', 'cs'], // a shipment to the customer (2026-12-07-shipping-tracking.md, task 8): the ops assistant's, then customer service
    customer: ['cs'],
    money: ['accountant'], 'money.makerMove': ['accountant', 'makers'],
    member: ['hr'],
    design: ['designer', 'buyer', 'content'],
    // the settings (2026-11-29-settings-chat.md — Safwat 28 Nov: «"التنبيهات" … وده يكون من اختصاص المبرمج الذكي» · «المبرمج يعدل في
    // الاعدادات»): a platform's link, a role and its permissions, an alert
    integration: ['dev'], role: ['dev'], alert: ['dev'],
    // phase 2: the lists of «القوائم والحالات», the AI's settings, the quick actions
    list: ['dev'], ai: ['dev'], quick: ['dev'],
    // phase 3: the rest of the settings («إعداد» — the company, the brand, HR, the makers, the stock, the payments, the security, the data, the papers)
    setting: ['dev'],
    // hr (a leave · an advance · a day off-site): the member's own request — anyone files it, from any assistant
  });
  // the human team «افتح طلب لفريق …» goes to when it is not the owner's own: the settings are the admin's (the developers' team has no
  // right on them) — the role id (0128), its name read today
  const HUMAN_TEAM = Object.freeze({ integration: 'admin', role: 'admin', alert: 'admin', list: 'admin', ai: 'admin', quick: 'admin', setting: 'admin' });
  // the built-in assistants with a work of their own
  const GATED = Object.freeze(['stock', 'cs', 'makers', 'accountant', 'hr', 'designer', 'dev', 'buyer', 'content']);
  const TEAM_OF = Object.freeze({ stock: 'ops', cs: 'cs', makers: 'vendors_followup', accountant: 'accounts', hr: 'hr', designer: 'designer', buyer: 'media_buyer', dev: 'developer', content: 'content' });
  // the popups the system's engine fills from words (block 28's open_form) — the request each one is
  const rq = (verb, element, sub) => Object.freeze({ kind: 'request', verb, element, sub: sub || '' });
  const FORM_ITEM = Object.freeze({ vendor_add: rq('add', 'maker'), member_add: rq('add', 'member'), customer_add: rq('add', 'customer'), order_update: rq('edit', 'order'),
    expense_add: rq('add', 'money', 'expense'), account_move: rq('add', 'money', 'expense'), vendor_move: rq('add', 'money', 'makerMove'), vendor_settle: rq('add', 'money', 'makerMove') });
  const ofFlow = (id) => { const S = w.IBSmartActions; return S && S.fromFlow ? S.fromFlow(str(id)) : null; };
  const ofForm = (name) => FORM_ITEM[str(name)] || null;
  /** The assistants whose work the request is — the most specific key first («add.order», «money.makerMove», then the element). */
  function ownersOf(item) {
    if (!item || typeof item !== 'object' || (item.kind && item.kind !== 'request')) return [];
    const v = str(item.verb); const e = str(item.element); const s = str(item.sub);
    return (OWNERS[v + '.' + e] || (s && OWNERS[e + '.' + s]) || OWNERS[e] || []).slice();
  }
  /** Is it this assistant's work? Yes for one that is not gated and for a request with no owner (a team request, one's own HR request). */
  const mine = (agent, item) => { if (!GATED.includes(str(agent))) return true; const o = ownersOf(item); return !o.length || o.includes(str(agent)); };
  /** The owner to send to: the first of them the member can open (`avail` = the ids of his assistants). */
  const pick = (owners, avail) => { const set = new Set((avail || []).map(str)); return (owners || []).find((a) => set.has(a)) || ''; };
  /** The human team's role id for the item when it is not its owner's team (the settings → the admin), else ''. */
  const teamFor = (item) => (item && typeof item === 'object' && (!item.kind || item.kind === 'request') ? HUMAN_TEAM[str(item.element)] || '' : '');
  return Object.freeze({ OWNERS, GATED, TEAM_OF, HUMAN_TEAM, FORM_ITEM, ofFlow, ofForm, ownersOf, mine, pick, teamFor });
});
