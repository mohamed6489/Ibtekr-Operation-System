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
