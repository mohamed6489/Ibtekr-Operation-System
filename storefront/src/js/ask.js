// SF-036 · the four things the account's two screens ask the shop with: the words off the region, the states of an
// order, the door itself, and a day of Cairo written the page's way. One copy, so the login, the account and the
// tracking screen cannot drift apart.
/** The region's words, the shop's answers and the order's states, off its own attributes. */
export function sayOf(region) {
  const say = {};
  for (const [key, value] of Object.entries(region.dataset)) {
    if (key.startsWith('sfSay') && typeof value === 'string') {
      const name = key.slice(5);
      say[name.charAt(0).toLowerCase() + name.slice(1)] = value;
    }
  }
  const read = (key) => {
    try {
      return JSON.parse(region.dataset[key] || '{}');
    } catch (error) {
      return {};
    }
  };
  return { say, answers: read('sfAnswers'), states: read('sfStates') };
}

/** The shop's door: one action, its body, and the answer — the Worker signs it, so the page holds no secret. */
export async function ask(action, body) {
  const response = await fetch('/api', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', 'x-store-action': action },
    body: JSON.stringify(body || {}),
  });
  try {
    return await response.json();
  } catch (error) {
    return { ok: false, error: 'failed' };
  }
}

/** A day of Cairo, written the way the page's language writes a day. */
export function dayOf(stamp, lang) {
  if (!stamp) return '';
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', {
      timeZone: 'Africa/Cairo',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(stamp));
  } catch (error) {
    return String(stamp).slice(0, 10); // an old browser that cannot format still shows the day
  }
}
