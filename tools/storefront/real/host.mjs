// The Supabase of this machine: the doors the shop knocks on, behind one address — the database's (rest.mjs), the
// storage's (storage.mjs), the functions' (functions.mjs) — and the world outside, which is written down and answered.
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';

/** The keys a request can carry. They open this machine's shop and nothing else. */
export const KEYS = {
  anon: 'real-anon-key',
  server: 'real-server-key',
  read: 'real-read-key',
  door: 'real-door-secret',
  sync: 'real-sync-secret', // the database's own, in the Vault of knock.sql
  pepper: 'cmVhbC1wZXBwZXItb2YtdGhpcy1tYWNoaW5lLW9ubHk=',
};

const MEMBER = /^member:([0-9a-f-]{36})$/; // a member of the team, as the harness writes their token
const DOORS = /^\/(rest\/v1\/rpc|functions\/v1|storage|outside)\/?(.*)$/;
const CLOUDFLARE = 'https://challenges.cloudflare.com/';
/** The pictures the old site still has: the Worker may ask for one until all of them have been moved (contract §10). */
export const OLD_PICTURES = 'https://ibtekr.club/wp-content/uploads/';
const DOT = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='; // a PNG

/** Whose key a request carries: the page's, the server's, or a member's; nobody for a key that was never given. */
export function who(authorization) {
  const key = authorization.replace(/^Bearer /, '');
  if (key === KEYS.anon) return { role: 'anon', claims: { role: 'anon' } };
  if (key === KEYS.server) return { role: 'service_role', claims: { role: 'service_role' } };
  const [, sub] = MEMBER.exec(key) ?? [];
  return sub ? { role: 'authenticated', claims: { role: 'authenticated', sub, aal: 'aal2' } } : null;
}

const eventsIn = (body) => JSON.parse(body).data?.length ?? 0;
/** How each service says yes, by the start of its address: a reader that takes any answer for a yes is found out. */
const YES = [
  [/^https:\/\/graph\.facebook\.com\/[^?]*\/events\b/, (body) => ({
    events_received: eventsIn(body),
    messages: [],
    fbtrace_id: 'real',
  })],
  [/^https:\/\/graph\.facebook\.com\/[^?]*\/messages\b/, () => ({
    messaging_product: 'whatsapp',
    messages: [{ id: `wamid.${randomUUID()}` }],
  })],
  [/^https:\/\/business-api\.tiktok\.com\//, () => ({ code: 0, message: 'OK', request_id: randomUUID(), data: {} })],
  [/^https:\/\/api\.resend\.com\/emails\b/, () => ({ id: randomUUID() })],
];

/**
 * The world outside: Cloudflare's human check by its own rules (a token is good once, for its own action and host), the
 * platforms and the mail with their own yes, and a plain one for everybody else. `asked` is everything that would have
 * left the machine.
 */
export function outsideOf(site) {
  const asked = [];
  const spent = new Set();
  return {
    asked,
    answer(url, method, body) {
      asked.push({ url, method, body });
      if (!url.startsWith(CLOUDFLARE)) return YES.find(([address]) => address.test(url))?.[1](body) ?? { ok: true };
      const token = new URLSearchParams(body).get('response') || '';
      const [, action] = /^human\.(\w+)\./.exec(token) ?? [];
      const good = Boolean(action) && !spent.has(token);
      spent.add(token);
      if (!good) return { success: false, 'error-codes': ['timeout-or-duplicate'] };
      return { success: true, action, hostname: new URL(site).hostname };
    },
  };
}

const json = ({ status, body }) => ({
  status,
  headers: { 'content-type': 'application/json' },
  body: status === 204 ? '' : JSON.stringify(body),
});

const bytesOf = async (request) => {
  const parts = [];
  for await (const part of request) parts.push(part);
  return Buffer.concat(parts);
};

/** One way in for each door, by its path. */
const WAYS = {
  'rest/v1/rpc': async (ask, { rpc }) =>
    json(await rpc(ask.rest, JSON.parse(ask.body.toString() || '{}'), ask.headers)),
  'functions/v1': (ask, { functions }) => functions.answer(ask.rest, ask),
  storage: (ask, { storage }) => storage.answer(ask),
  outside: ({ headers, body }, { outside }) => {
    const said = outside.answer(headers['x-outside'], headers['x-outside-method'], body.toString());
    if (!headers['x-outside'].startsWith(OLD_PICTURES)) return json({ status: 200, body: said });
    return { status: 200, headers: { 'content-type': 'image/png' }, body: Buffer.from(DOT, 'base64') };
  },
};

const CLOSED = 'nobody opens this here: a function reaches the database by rpc() alone (rule G22)';

/** The server over its doors. They are filled in after it listens: a function has to be told where the host is. */
export function hostOf(doors) {
  return createServer(async (request, response) => {
    const url = new URL(request.url, 'http://host');
    const [, door, rest] = DOORS.exec(url.pathname) ?? [];
    const ask = { method: request.method, url, rest, headers: request.headers, body: await bytesOf(request) };
    const answer = door
      ? await WAYS[door](ask, doors)
      : json({ status: 404, body: { message: `${url.pathname}: ${CLOSED}` } });
    response.writeHead(answer.status, { ...answer.headers, 'access-control-allow-origin': '*' }).end(answer.body);
  });
}
