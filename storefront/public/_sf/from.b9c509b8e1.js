export const AD_KEYS = ['fbclid', 'gclid', 'gbraid', 'wbraid', 'ttclid', 'msclkid'];

export const KEEP = 30 * 24 * 60 * 60 * 1000;

export function read(search) {
  const q = new URLSearchParams(String(search == null ? '' : search).replace(/^\?/, ''));
  const click = {};
  for (const k of AD_KEYS) if (q.get(k)) click[k] = q.get(k);
  const utm = {};
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
    if (q.get(k)) utm[k] = q.get(k);
  }
  const platform = click.fbclid
    ? 'meta'
    : click.gclid || click.gbraid || click.wbraid
    ? 'google'
    : click.ttclid
    ? 'tiktok'
    : click.msclkid
    ? 'microsoft'
    : '';
  return { ad: Object.keys(click).length > 0, platform, click, utm };
}

export function merge(old, next, now = Date.now()) {
  const live = old && old.at && now - old.at < KEEP ? old : null;
  if (next && next.ad) return { ...next, at: now };
  if (live) return null; // زيارة عادية: الإعلان القديم بيفضل
  if (next && (next.utm && Object.keys(next.utm).length)) return { ...next, at: now };
  return null;
}

export function remember(o) {
  const store = o && o.store;
  if (!store) return null;
  let old = null;
  try {
    old = JSON.parse(store.getItem('sf:from') || 'null');
  } catch (e) {
    old = null;
  }
  const next = merge(old, read(o.search), (o && o.now) || Date.now());
  if (next) {
    try {
      store.setItem('sf:from', JSON.stringify(next));
    } catch (e) { /* نافذة خاصة */ }
  }
  return next || (old && old.at ? old : null);
}
