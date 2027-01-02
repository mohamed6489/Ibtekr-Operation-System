// The campaign plan the media buyer and the marketing officer hand the page (AM-002 — brief-AM-v3.md / answer-AM-v1.md §5، خطة
// 2026-12-29-marketing-assistants.md). Pure: no I/O, no model call, nothing written. The assistant answers a campaign request with this
// shape and the page draws it under the answer; the member presses «احفظ الخطة» and it goes to mkt_plans (0400) through the server's
// own function. Nothing here spends, publishes or touches Meta: the plan is a piece of paper until the member acts on it.
//
// The same limits as the table: name ≤ 120 · idea ≤ 2000 · why ≤ 600 · budget 0…1,000,000 · audience ≤ 600 · regions = the site's
// governorates (EG-xx, checked against woo_states by mkt_plan_put) · products = ids the system holds · days from ≤ to · six sources.
// the site's own governorates (woo_states, the country EG — not the ISO letters, and EG-27 does not exist): the model is given them and
// a code outside them is dropped, so one wrong code never refuses the whole plan at the save
export const PLAN_REGIONS = { 'EG-01': 'Cairo', 'EG-02': 'Alexandria', 'EG-03': 'North Coast', 'EG-04': 'Behira', 'EG-05': 'Dakahlia', 'EG-06': 'El Kalioubia', 'EG-07': 'Gharbia', 'EG-08': 'Kafr Alsheikh', 'EG-09': 'Monufia', 'EG-10': 'Sharqia', 'EG-11': 'Ismailia', 'EG-12': 'Suez', 'EG-13': 'Port Said', 'EG-14': 'Damietta', 'EG-15': 'Fayoum', 'EG-16': 'Bani Suif', 'EG-17': 'Assuit', 'EG-18': 'Sohag', 'EG-19': 'Menya', 'EG-20': 'Qena', 'EG-21': 'Aswan', 'EG-22': 'Luxor', 'EG-23': 'Red Sea', 'EG-24': 'New Valley', 'EG-25': 'Giza', 'EG-26': 'South Sinai', 'EG-28': 'Matrouh' };
export const PLAN_KINDS = ['campaign', 'blog', 'vlog', 'event', 'print'];
export const PLAN_NAME_MAX = 120;
export const PLAN_IDEA_MAX = 2000;
export const PLAN_WHY_MAX = 600;
export const PLAN_AUD_MAX = 600;
export const PLAN_BUDGET_MAX = 1000000;
export const PLAN_SOURCES_MAX = 6;
export const PLAN_PRODUCTS_MAX = 20;
export const PLAN_REGIONS_MAX = 27;
export const PLAN_PIECES_MAX = 10; // of each kind (the composer's MAX)
export const PLAN_STEPS_MAX = 12; // plan-work.js PLAN_MAX_STEPS

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const one = (v, n) => String(v == null ? '' : v).replace(/[<>\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const int = (v, lo, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null; };
const day = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z')) ? v : null);
const https = (v) => (typeof v === 'string' && /^https:\/\/[^\s<>"]+$/.test(v) && v.length <= 500 ? v : null);

/** The model's plan → what mkt_plan_put takes, or null when it names nothing to plan. Unknown keys are dropped, never passed on. */
export function cleanPlan(v) {
  if (!isObj(v)) return null;
  const name = one(v.name, PLAN_NAME_MAX);
  const idea = one(v.idea, PLAN_IDEA_MAX);
  if (!name && !idea) return null;
  const kind = PLAN_KINDS.includes(v.kind) ? v.kind : 'campaign';
  const out = { kind, name: name || one(idea, PLAN_NAME_MAX), idea: idea || null };
  const why = one(v.why, PLAN_WHY_MAX); if (why) out.why = why;
  if (['منتج جديد', 'مجموعة جديدة', 'وعي بخدمة', 'عرض / خصم'].includes(v.goal)) out.goal = v.goal;
  // a budget outside the range is dropped, never cut: the cap is not a suggestion (answer-AM-002-v2 §1 — Claude 2 Jan: «تتساب فاضية»)
  const b = v.budget == null || v.budget === '' ? null : Number(v.budget);
  if (b != null && Number.isFinite(b) && b > 0 && b <= PLAN_BUDGET_MAX) out.budget = b;
  const aud = one(v.audience, PLAN_AUD_MAX); if (aud) out.audience = aud;
  const regions = (Array.isArray(v.regions) ? v.regions : []).map((r) => one(r, 8)).filter((r) => Object.hasOwn(PLAN_REGIONS, r));
  out.regions = Array.from(new Set(regions)).slice(0, PLAN_REGIONS_MAX);
  const products = (Array.isArray(v.products) ? v.products : []).map((p) => (isObj(p) ? p.id : p)).map(Number).filter((n) => Number.isInteger(n) && n > 0);
  out.products = Array.from(new Set(products)).slice(0, PLAN_PRODUCTS_MAX);
  const from = day(v.from_day); const to = day(v.to_day);
  out.from_day = from; out.to_day = to && from && to < from ? from : to;
  const pieces = isObj(v.pieces) ? v.pieces : null;
  if (pieces) {
    const p = {};
    ['post', 'carousel', 'video', 'blog', 'print'].forEach((k) => { const n = int(pieces[k], 0, PLAN_PIECES_MAX); if (n) p[k] = n; });
    if (Object.keys(p).length) out.pieces = p;
  }
  const sources = (Array.isArray(v.sources) ? v.sources : []).map((s) => (isObj(s) ? { title: one(s.title, 120), url: https(s.url) } : null))
    .filter((s) => s && s.title && s.url).slice(0, PLAN_SOURCES_MAX);
  if (sources.length) out.sources = sources;
  const steps = (Array.isArray(v.steps) ? v.steps : []).map((s) => (isObj(s) ? { n: int(s.n, 1, PLAN_STEPS_MAX), title: one(s.title, 80), agent: one(s.agent, 30) || null } : null))
    .filter((s) => s && s.title).slice(0, PLAN_STEPS_MAX);
  if (steps.length) out.steps = steps;
  return out;
}

/** The JSON schema of a plan (the answer's `campaignPlan`). Nothing executable in it: no action, no spend, no Meta id. */
export const PLAN_SCHEMA = () => ({ type: 'object', additionalProperties: false,
  required: ['kind', 'name', 'idea', 'why', 'goal', 'budget', 'audience', 'regions', 'products', 'from_day', 'to_day', 'pieces', 'sources', 'steps'],
  properties: {
    kind: { type: 'string' }, name: { type: 'string' }, idea: { type: 'string' }, why: { type: 'string' }, goal: { type: 'string' },
    budget: { type: 'number' }, audience: { type: 'string' }, regions: { type: 'array', items: { type: 'string' } },
    products: { type: 'array', items: { type: 'integer' } }, from_day: { type: 'string' }, to_day: { type: 'string' },
    pieces: { type: 'object', additionalProperties: false, required: ['post', 'carousel', 'video', 'blog', 'print'],
      properties: { post: { type: 'integer' }, carousel: { type: 'integer' }, video: { type: 'integer' }, blog: { type: 'integer' }, print: { type: 'integer' } } },
    sources: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['title', 'url'], properties: { title: { type: 'string' }, url: { type: 'string' } } } },
    steps: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['n', 'title', 'agent'], properties: { n: { type: 'integer' }, title: { type: 'string' }, agent: { type: 'string' } } } } } });

/** The assistants' rule for the plan (English — the model's instructions). It plans; the system's own numbers are read, never guessed. */
export const PLAN_RULE = `
- When the member asks for a campaign (or a month's plan, or "where do I spend this"), fill campaignPlan — a complete campaign plan they can keep:
  kind (campaign / blog / vlog / event / print), name, idea (Egyptian Arabic: what is made, for whom, the message), why (the trend, the
  festival or the number it stands on), goal (exactly one of "منتج جديد", "مجموعة جديدة", "وعي بخدمة", "عرض / خصم"), budget (EGP, a planning number —
  never more than the daily cap × the days you plan; 0 when you cannot say), audience (free text), regions (codes of the list
  below only; empty = all of Egypt), products (the product numbers the member wrote or you were given — never invent one; none = empty), from_day / to_day, pieces (how many posts,
  carousels, videos, articles, prints) and sources (the links the plan stands on, https only).
- The expected orders are NOT yours: the system counts them from the shop's real cost per order and shows them with the plan. Never write
  an expected number, a price, a discount or a date you were not given.
- A plan is not an execution: nothing is generated, spent or published. Say in one line that the plan is under your answer for the member
  to save or open as a campaign. When the member changes one number ("خليها 5000"), fill the whole plan again with the change — the page
  keeps it as the same plan of the same chat.
- The governorates: ${Object.entries(PLAN_REGIONS).map(([k, v]) => k + ' ' + v).join(' · ')}.`;
