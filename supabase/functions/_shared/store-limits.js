// Store limits — the numbers of contract §3.3, by name (SF-017). The rule the numbers carry: a limit asks for `human`
// first, it does not close the door. A phone network gives one address to thousands of people, so a block by address
// alone loses customers. The four degrees go in order: device, then human, then the whole site, then the thing itself;
// whatever stopped at one degree is not counted again at the next.
export const LIMITS = {
  quote: { device: { most: 600, minutes: 10 } },
  place: {
    device: { most: 3, minutes: 60 },
    human: { most: 200, minutes: 60 },
    site: { most: 600, minutes: 60, asksHuman: true },
    thing: { most: 8, minutes: 1440, by: 'phone', of: 'placed' },
  },
  code_send: {
    device: { most: 0, minutes: 60 },
    human: { most: 200, minutes: 60 },
    site: { most: 60, minutes: 60, say: 'ask_us' },
    thing: { most: 1, minutes: 1, by: 'phone', of: 'sent' },
    day: { most: 5, minutes: 1440, by: 'phone', of: 'sent', say: 'ask_us' },
  },
  code_check: {
    device: { most: 60, minutes: 60 },
    human: { most: 200, minutes: 60 },
    site: { most: 300, minutes: 60, asksHuman: true },
    ticket: { most: 5, minutes: 1440, by: 'ticket' },
    thing: { most: 10, minutes: 1440, by: 'phone', asksHuman: true, warn: true },
  },
  track: {
    device: { most: 5, minutes: 60 },
    human: { most: 60, minutes: 60 },
    site: { most: 2000, minutes: 60, asksHuman: true },
    thing: { most: 10, minutes: 60, by: 'order' },
    day: { most: 10, minutes: 1440, by: 'phone' },
  },
  quiet: { device: { most: 300, minutes: 10 } },
  photo_start: {
    device: { most: 5, minutes: 60 },
    human: { most: 40, minutes: 60 },
    site: { most: 300, minutes: 60 },
  },
  form: {
    device: { most: 1, minutes: 60 },
    human: { most: 10, minutes: 60 },
    site: { most: 200, minutes: 60, asksHuman: true },
  },
  coupon_unknown: { device: { most: 20, minutes: 60 }, site: { most: 2000, minutes: 60, warn: true } },
};

/** The degrees in the order the contract checks them: the device, then `human`, then the site, then the thing. */
export const DEGREES = ['device', 'human', 'site', 'thing', 'ticket', 'day'];

/** The actions that answer with a list of their own numbers, for the test that compares them to the contract. */
export const ACTIONS = Object.keys(LIMITS);

/** One degree of one action, or null when the action has no such degree. */
export const degreeOf = (what, degree) => (LIMITS[what] && LIMITS[what][degree]) || null;

/** The degrees one request is counted under: the device, `human` when the page asked, the site, and the thing. */
export const degreesFor = ({ ip, human, thing }) => ({
  device: 'device:' + (ip || '-'),
  human: human ? 'human:' + (ip || '-') : null,
  site: 'site',
  thing: thing || null,
  // the day's own list: one press counts once per degree, so the two windows never read each other's rows
  day: thing ? thing + ':day' : null,
});

/**
 * Whether this request may go on. `take(what, tag, most, minutes)` counts one and answers whether it was inside — the
 * database's `shop_rate_take`. A degree with `asksHuman` and no `human` answer returns `human` instead of counting.
 */
export async function allowedOf(what, degrees, take) {
  for (const degree of DEGREES) {
    const one = degreeOf(what, degree);
    if (!one) continue;
    const tag = degrees[degree];
    if (!tag) continue;
    const inside = await take(what, tag, one.most, one.minutes);
    if (inside) continue;
    // a degree that asks for a human answers `human` when its number is passed and none came; with one, the degree
    // does not count at all (contract §3.3: «للجهاز من غير human: صفر»). The rest refuse with a wait.
    if (one.asksHuman || one.most === 0) {
      if (!degrees.human) return { ok: false, why: 'human' };
      continue;
    }
    return { ok: false, why: 'too_many', say: one.say || null, wait: one.minutes * 60 };
  }
  return { ok: true, why: null };
}
