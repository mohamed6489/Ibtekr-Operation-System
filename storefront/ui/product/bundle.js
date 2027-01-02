// SF-037 §3 · the kit's block on the product page: its pieces with their own pictures and prices, the kit's price, and what the
// customer saves. The money is `IBBundleRules.customerOf` — the same file the cart and the order are priced with — so the page can
// never show a number the shop will not charge. A piece that is out says «مش متاح مؤقتًا» and the kit stays on the page.
import '../../lib/bundle-rules.js';
import { esc } from '../escape.js';
import { money, priceOf } from '../price.js';

/** The pieces as the rules take them: their own selling price, the list price beside it, how many the kit holds, and their stock. */
const piecesOf = (bundle) =>
  (Array.isArray(bundle && bundle.pieces) ? bundle.pieces : [])
    .map((one) => ({
      productId: one.product,
      makerId: one.vendor,
      name: one.name || '',
      pic: one.pic || '',
      sale: Number(one.price) || 0,
      listPrice: one.was == null ? Number(one.price) || 0 : Number(one.was) || 0,
      qty: Math.max(1, Number(one.qty) || 1),
      rate: one.rate == null ? null : Number(one.rate),
      fee: Number(one.fee) || 0,
      stock: one.out ? 0 : (one.stock == null ? null : Number(one.stock)),
    }));

/** One piece's row: its picture when the shop gave one, its name and how many, its price and whether it is there. */
function pieceHtml(one, words, currency) {
  const price = priceOf(one.sale * one.qty, currency);
  // the piece's own list price, struck, when it is higher: the saving under the block is measured against these, so they are on the
  // card. A piece whose list price is its price has nothing to strike.
  const list = one.listPrice * one.qty;
  // struck without the currency: the piece's price beside it carries it once, and «4,999 EGP 5,999 EGP» reads as two prices
  const was = list > one.sale * one.qty ? `<del class="sf-kit-was" data-sf-kit-was>${esc(money(list))}</del>` : '';
  const out = one.stock === 0;
  const picture = one.pic
    ? `<img class="sf-kit-pic" src="${esc(one.pic)}" alt="" loading="lazy">`
    : '<span class="sf-kit-pic"></span>';
  return `<li class="sf-kit-piece" data-sf-kit-piece${
    out ? ' data-sf-kit-out' : ''
  }>${picture}<span class="sf-kit-name">${esc(one.name || '')}${
    one.qty > 1 ? ` ×${one.qty}` : ''
  }</span><span class="sf-kit-money">${was}${esc(price)}</span>${
    out ? `<span class="sf-kit-soon">${esc(words.kitOut)}</span>` : ''
  }</li>`;
}

/**
 * The block, or nothing when the product is not a kit or the shop's rules cannot price it. `bundle` is 0403's answer: the pieces
 * with their prices and makers. The kit's price and the saving are the customer's side of `bundle-rules.js`, never a stored number.
 */
export function kitHtml(product, words) {
  const bundle = product && product.bundle;
  if (!bundle || !Array.isArray(bundle.pieces) || !bundle.pieces.length) return '';
  const rules = globalThis.IBBundleRules;
  if (!rules || typeof rules.customerOf !== 'function') return '';
  const pieces = piecesOf(bundle);
  const customer = rules.customerOf(pieces, Number(bundle.discount) || 0);
  if (customer.unknown || customer.price == null) return '';
  const currency = words.currency;
  const kitPrice = priceOf(customer.price, currency);
  // the list total is on the block for one reason: the saving is measured against it, and a reader must be able to do the sum the
  // card did — list − kit = saving, to the pound
  const saving = customer.customerSaving > 0
    ? `<p class="sf-kit-save" data-sf-kit-save data-sf-kit-list="${esc(String(customer.listTotal))}">${
      esc(words.kitSaved(priceOf(customer.customerSaving, currency)))
    }</p>`
    : '';
  return `<section class="sf-kit" data-sf-kit aria-label="${esc(words.kitLabel)}">
<h2 class="sf-kit-head">${esc(words.kitPieces)}</h2>
<ul class="sf-kit-list">${pieces.map((one) => pieceHtml(one, words, currency)).join('')}</ul>
<p class="sf-kit-price" data-sf-kit-price>${esc(kitPrice)}</p>${saving}
</section>`;
}
