// store-forms — الباب (SF-029 §4 · العقد §3.2). `verify_jwt = false`، فالتوقيع هو اللي واقف على الباب:
// من غير توقيع = 401 · توقيع غلط = 401 · توقيع قديم = 401 · **ونفس التوقيع على جسم تاني = 401** (التوقيع على الـbody).
// SF-030 زوّدت الفعل `form` (رسالة من فورم الموقع) — و`count` لسه بتاع عدّ الـ 404.
import { doorOf } from '../_shared/store-door.js';
import { countAct } from './acts/count.js';
import { formAct } from './acts/form.js';

const ACTIONS = { count: true, form: true };

/**
 * @param deps `{ secret, now, add, log }` — `add(rows)` بيكتب في الداتابيز.
 * @param req `{ headers, body }` — الهيدرز كـ`Headers` أو كائن، والجسم ككائن.
 * @returns `{ status, body }`.
 */
export async function handle(deps, req) {
  const headers = (req && req.headers) || {};
  const body = (req && req.body) || {};
  const action = String(body.action || 'count');
  const door = await doorOf({ headers }, {
    secret: deps && deps.secret,
    body: JSON.stringify(body),
    action,
    now: deps && deps.now,
    log: deps && deps.log,
  });
  if (!door.ok) return { status: door.status, body: { error: door.error } }; // قبل أي كتابة
  if (!ACTIONS[action]) return { status: 400, body: { error: 'bad_action' } };
  const out = action === 'form'
    ? await formAct({ secret: deps.secret, now: deps.now, take: deps.take }, body)
    : { status: 200, body: { ok: true, action, ...(await countAct({ add: deps.add }, body)) } };
  if (out.status !== 200) return out;
  return { status: 200, body: { ...out.body, action } };
}
