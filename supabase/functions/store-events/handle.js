// store-events: الباب — السر قبل أي قراية (27.6)، وبعدها الأفعال.
// الحارس: من غير `X-Sync-Secret` أو بسر غلط = 401، **والداتابيز ماتسألتش ولا سؤال**.

const ACTIONS = { mail: true, ads: true };

/**
 * @param {object} deps `{ secret, db, mail, ads }` — `db` هو اللي بيسأل الداتابيز، `mail` هو `mailAct`، و`ads` هو `adsAct`.
 * @returns {Promise<{status: number, body: object}>}
 */
export async function handle(deps, req) {
  const headers = (req && req.headers) || {};
  const secret = String(headers['x-sync-secret'] || headers['X-Sync-Secret'] || '');
  if (!deps || !deps.secret || secret !== deps.secret) return { status: 401, body: { error: 'unauthorized' } }; // قبل أي قراية
  const body = (req && req.body) || {};
  const action = String(body.action || '');
  if (!ACTIONS[action]) return { status: 400, body: { error: 'bad_action' } };
  const act = action === 'ads' ? deps.ads : deps.mail;
  const out = await act({ what: body.what, most: body.most });
  return { status: 200, body: { ok: true, action, ...out } };
}
