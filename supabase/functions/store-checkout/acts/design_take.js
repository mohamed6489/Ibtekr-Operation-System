// `design_take` — the customer comes back from the design page with a number that works once (SF-037 §2). The work is the
// design function's own `cart_take`: this act is the shop's server calling it, signed with the store door's line, and handing
// the cart the lines it answers with. A number that is spent, old or not this shop's is the same `link` the design function
// answers, so a page cannot tell one wrong number from another.
export async function designTakeAct(request, deps) {
  const body = request.body || {};
  const token = typeof body.token === 'string' ? body.token : '';
  if (!token) return { status: 400, error: 'bad_request', field: 'token' };
  const answer = await deps.call('design', 'cart_take', { token, site: 'new' });
  // the design function not answering is not the customer's mistake: the shop says it failed, and the page can try again
  if (!answer) return { status: 502, error: 'failed' };
  if (answer.status === 404) return { status: 404, error: 'link' };
  if (answer.status !== 200 || !answer.body || answer.body.ok === false) return { status: 502, error: 'failed' };
  return { status: 200, body: { ok: true, lines: Array.isArray(answer.body.lines) ? answer.body.lines : [] } };
}
