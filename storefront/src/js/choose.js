// SF-011 · the choices on the page: a press on a value shows that variation's price, picture, SKU and stock at once,
// and says beside the control when the combination does not exist. The form still works with no script at all.
/** The variations the page carries, and the words it says, both read from the markup. */
function dataOf(one) {
  try {
    return JSON.parse(one.getAttribute('data-sf-vars') || '{}');
  } catch (error) {
    return {};
  }
}

/** What is chosen now: every ticked radio, by its group. */
function picksNow(one) {
  const picked = {};
  for (const input of one.querySelectorAll('input[type=radio]:checked')) {
    const key = String(input.name).replace(/^attribute_/, '');
    picked[key] = input.value;
  }
  return picked;
}

/** Whether a variation fits the picks: a group it does not speak about fits any value. */
function fits(variation, picked) {
  for (const [key, value] of Object.entries(picked)) {
    const held = (variation.options || {})[key];
    if (held != null && String(held) !== String(value)) return false;
  }
  return true;
}

/** The price as the shop writes it, from the page's own text: the number keeps the shop's shape. */
function moneyOf(value, like) {
  const digits = String(value).replace(/[^0-9.]/g, '');
  const shape = like && /[0-9],[0-9]{3}/.test(like);
  const [whole, part] = digits.split('.');
  const grouped = shape ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : whole;
  return part ? `${grouped}.${part}` : grouped;
}

/** Puts one variation on the page: its price, its struck price, its SKU, and whether it can be added. */
function showVariation(variation, page) {
  const price = page.querySelector('[data-sf-price] .sf-now');
  if (price && variation.price != null) price.textContent = moneyOf(variation.price, price.textContent);
  const struck = page.querySelector('[data-sf-price] .sf-was');
  if (struck) struck.hidden = variation.was == null;
  const sku = page.querySelector('[data-sf-sku]');
  if (sku && variation.sku) sku.textContent = sku.textContent.replace(/[:：].*$/, ': ' + variation.sku);
  const add = page.querySelector('[data-sf-add]');
  if (add) add.disabled = variation.stock === 'out';
  const picture = page.querySelector('[data-sf-slide="0"] img');
  if (picture && variation.image) picture.src = variation.image;
}

/** Says one thing beside the control, in the page's own words. */
function say(one, said) {
  const message = document.querySelector('[data-sf-opt-msg]');
  if (message) message.textContent = said || '';
  if (said) one.setAttribute('data-sf-said', said);
}

/** Binds one choice form: the one the page printed, or the one a sheet has just put in. */
export function bindChoose(form) {
  if (!form) return;
  const { variations = [] } = dataOf(form);
  const said = {
    nomatch: form.getAttribute('data-sf-say-nomatch') || '',
    unavailable: form.getAttribute('data-sf-say-unavailable') || '',
    first: form.getAttribute('data-sf-say-first') || '',
  };
  form.addEventListener('change', () => {
    const picked = picksNow(form);
    const fitting = variations.filter((variation) => fits(variation, picked) && variation.price != null);
    const page = document.querySelector('[data-sf-buy]') || document;
    if (!fitting.length) {
      say(form, said.nomatch);
      return;
    }
    const one = fitting.find((variation) =>
      Object.keys(picked).length ===
        Object.keys(variation.options || {}).length
    ) || fitting[0];
    showVariation(one, page);
    say(form, one.stock === 'out' ? said.unavailable : '');
  });
}

for (const form of document.querySelectorAll('[data-sf-choose]')) bindChoose(form);
