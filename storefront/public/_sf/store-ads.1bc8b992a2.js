export const ENDPOINT = {
  meta: (pixel) => 'https://graph.facebook.com/v21.0/' + encodeURIComponent(pixel) + '/events',
  tiktok: () => 'https://business-api.tiktok.com/open_api/v1.3/event/track/',
  ga4: () => 'https://www.google-analytics.com/mp/collect',
};

export const EVENT_NAME = { meta: 'Purchase', tiktok: 'Place_An_Order', ga4: 'purchase' };

export function payload(platform, o) {
  const user = (o && o.user) || {};
  const at = Math.floor(new Date((o && o.at) || Date.now()).getTime() / 1000);
  const value = Number((o && o.value) || 0);
  const currency = (o && o.currency) || 'EGP';
  const id = String((o && o.event_id) || '');
  const url = user.event_source_url || '';
  if (platform === 'meta') {
    return {
      data: [{
        event_name: EVENT_NAME.meta,
        event_time: at,
        event_id: id,
        action_source: 'website',
        event_source_url: url,
        user_data: {
          em: user.email ? [user.email] : undefined,
          ph: user.phone ? [user.phone] : undefined,
          fbp: user.fbp,
          fbc: user.fbc,
          client_user_agent: user.ua,
        },
        custom_data: { value, currency, order_id: String((o && o.number) || '') },
      }],
    };
  }
  if (platform === 'tiktok') {
    return {
      event_source: 'web',
      event_source_id: String((o && o.pixel) || ''),
      data: [{
        event: EVENT_NAME.tiktok,
        event_time: at,
        event_id: id,
        user: { email: user.email, phone: user.phone, ttclid: user.ttclid, ttp: user.fbp },
        properties: { value, currency, order_id: String((o && o.number) || '') },
        page: { url },
        user_agent: user.ua,
      }],
    };
  }
  if (platform === 'ga4') {

    return {
      client_id: id,
      events: [{
        name: EVENT_NAME.ga4,
        params: {
          transaction_id: String((o && o.number) || ''),
          value,
          currency,
          engagement_time_msec: 1,
        },
      }],
    };
  }
  throw new Error('unknown platform: ' + platform);
}

export const KEYS = ['email', 'phone', 'fbp', 'fbc', 'ttclid', 'ua', 'event_source_url'];

const onlyDigits = (v) => String(v == null ? '' : v).replace(/[^0-9]/g, '');

export function normPhone(raw) {
  let v = onlyDigits(raw);
  if (v.startsWith('00')) v = v.slice(2);
  if (v.startsWith('0')) v = '20' + v.slice(1);
  return v.length >= 10 && v.length <= 15 ? v : '';
}

export function normEmail(raw) {
  const v = String(raw == null ? '' : raw).trim().toLowerCase();
  return /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v) ? v : '';
}

const HEX = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function hashValue(kind, value) {
  const v = kind === 'email' ? normEmail(value) : kind === 'phone' ? normPhone(value) : '';
  if (!v) return '';
  const bytes = new TextEncoder().encode(v);
  return HEX(await crypto.subtle.digest('SHA-256', bytes));
}

export async function userData(o) {
  const order = (o && o.order) || {};
  const from = (o && o.from) || {};

  const src = {
    email: await hashValue('email', (order.to && order.to.email) || from.email),
    phone: await hashValue('phone', (order.to && order.to.phone) || from.phone),
    fbp: from.fbp,
    fbc: from.fbc,
    ttclid: from.ttclid,
    ua: from.ua,
    event_source_url: from.url,
  };
  const out = {};
  for (const k of KEYS) {
    if (!src[k]) continue;
    out[k] = k === 'ua'
      ? String(src[k]).slice(0, 300)
      : k === 'event_source_url'
      ? String(src[k]).slice(0, 500)
      : String(src[k]).slice(0, 200);
  }
  return out;
}
