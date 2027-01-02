// inventory_push — نفس `stock_push` بالظبط (SF-041 §4): المخزن والشيتات بيبعتوا الاسم ده، والقرار واحد:
// `product_stock_due()` والكتابة على `products`/`sf_variations`. ردّه بنفس الشكل، والاسم اللي جه هو اللي بيرجع.
import { stockPushAct } from './stock_push.js';

export async function inventoryPushAct(request, deps) {
  const out = await stockPushAct(request, deps);
  if (out.body && out.body.action === 'stock_push') out.body.action = 'inventory_push';
  return out;
}
