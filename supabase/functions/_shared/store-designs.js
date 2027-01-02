// The cart's design lines, priced by the design function in one call (SF-037 §2). A line carries its design as a signed token
// (`<uuid>.<signature>`); the number that belongs to it is the design function's own `prices` answer, never a price the page
// sent. The answer also carries the designs the shop will not price: `choose` (open it and confirm it) and `gone` (locked,
// ordered or deleted). A design function that does not answer is the shop failing, not the customer: the act says `failed`
// rather than pricing a cart blind.
export async function designNumbers(call, lines) {
  const list = Array.isArray(lines) ? lines : [];
  const wanted = list.filter((one) => one && typeof one.design === 'string' && one.design.includes('.'));
  if (!wanted.length) return { designs: {}, designSay: {} };
  if (typeof call !== 'function') return null;
  const answer = await call('design', 'prices', {
    site: 'new',
    lines: wanted.map((one) => ({
      design: one.design,
      product: one.id,
      variation: one.variation == null ? null : one.variation,
      qty: one.qty,
    })),
  });
  const body = answer && answer.status === 200 && answer.body && answer.body.ok !== false ? answer.body : null;
  if (!body) return null;
  const designs = {}, designSay = {};
  for (const [id, price] of Object.entries(body.prices || {})) {
    if (Number.isFinite(Number(price))) designs[id] = Number(price);
  }
  for (const id of Array.isArray(body.choose) ? body.choose : []) designSay[String(id)] = 'choose';
  for (const id of Array.isArray(body.gone) ? body.gone : []) designSay[String(id)] = 'gone';
  return { designs, designSay };
}
