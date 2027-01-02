// SF-011 · the choice rule, in one place: what the product's own variations allow, which of them the choice is, and
// which choices are still missing. Pure, so the server, the page's script and the tests all read the same answer.
//   · the values drawn are the ones a sellable variation uses, never the attribute's own list: a value with no
//     variation behind it is not offered at all (the old site's 10 products that could not be bought)
//   · a variation with no key for a choice fits any value of it (the old site's 39 products short of choices)
//   · a variation with no price does not exist: it is not offered, and no price of a sibling is borrowed

/** Whether a variation can be sold at all: it has a price, and the shop has not locked it. */
const sellable = (variation) => Boolean(variation) && variation.price != null && variation.on !== false;

/** The value one variation holds for one choice, or null when the variation says nothing about it. */
const valueIn = (variation, key) => {
  const options = variation.options || {};
  return options[key] == null ? null : String(options[key]);
};

/** Whether a variation fits the picks: every pick is either what it holds or a choice it does not speak about. */
function fits(variation, picked) {
  for (const [key, value] of Object.entries(picked || {})) {
    if (value == null || value === '') continue;
    const held = valueIn(variation, key);
    if (held !== null && held !== String(value)) return false;
  }
  return true;
}

/** The choices the caller asked for: every group the data marks as a choice, in the order the data gave them. */
const choosersOf = (options) => (options || []).filter((group) => group && group.choose !== false && group.key);

/** The values one group may draw: the ones a sellable variation uses, in the data's own order. */
function drawnOf(group, sellableOnes) {
  const used = new Set();
  for (const variation of sellableOnes) {
    const held = valueIn(variation, group.key);
    if (held !== null) used.add(held);
  }
  return (group.values || []).filter((value) => value && used.has(String(value.slug)));
}

/** What one value is: the pick itself, still possible with the rest of the picks, or blocked by them. */
function stateOf(value, group, picked, sellableOnes) {
  const slug = String(value.slug);
  if (picked && picked[group.key] != null && String(picked[group.key]) === slug) return 'on';
  const without = { ...picked };
  delete without[group.key];
  const withThis = { ...without, [group.key]: slug };
  const fitsAll = sellableOnes.filter((variation) => fits(variation, withThis));
  if (!fitsAll.length) return 'out';
  // a combination that exists but is sold out is not the same fault as one that does not exist: the page says which
  if (fitsAll.every((variation) => variation.stock === 'out')) return 'out';
  return 'free';
}

/** Why a value is out: the shop has none left of it, or the rest of the choice rules it out. */
function whyOf(value, group, picked, sellableOnes) {
  const slug = String(value.slug);
  const without = { ...picked };
  delete without[group.key];
  const fitsAll = sellableOnes.filter((variation) => fits(variation, { ...without, [group.key]: slug }));
  if (!fitsAll.length) return 'pair';
  return 'stock';
}

/** The one variation the whole choice names, or null while a choice is still missing. */
function variationOf(groups, picked, sellableOnes) {
  const missing = groups.filter((group) => !(picked && picked[group.key])).map((group) => group.key);
  if (missing.length) return null;
  return sellableOnes.find((variation) => fits(variation, picked)) || null;
}

/**
 * What can still be chosen, and which variation the choice is.
 * → { options: [{ key, values: [{ slug, state: 'on' | 'free' | 'out' | 'none', why? }] }], variation, missing }
 */
export function choiceOf({ options = [], variations = [] } = {}, picked = {}) {
  const sellableOnes = (variations || []).filter(sellable);
  const groups = choosersOf(options);
  const drawn = groups.map((group) => ({ group, values: drawnOf(group, sellableOnes) }));
  // the names travel with the answer: the page prints the member's words («اللون»), never the attribute key
  // (`pa_color`), and a swatch needs its value's own name for the reader and the screen reader
  const answered = drawn.map(({ group, values }) => ({
    key: group.key,
    label: group.label,
    values: values.map((value) => {
      const state = stateOf(value, group, picked, sellableOnes);
      return state === 'out'
        ? { slug: value.slug, label: value.label, state, why: whyOf(value, group, picked, sellableOnes) }
        : { slug: value.slug, label: value.label, state };
    }),
  }));
  const missing = groups.filter((group) => !(picked && picked[group.key])).map((group) => group.key);
  return { options: answered, variation: variationOf(groups, picked, sellableOnes), missing };
}

/** The picks a variation's own options name: the product's `first`, or a variation the address asked for. */
export function pickedOf(variation) {
  const out = {};
  for (const [key, value] of Object.entries((variation && variation.options) || {})) {
    if (value != null) out[key] = String(value);
  }
  return out;
}
