// The shop put together the way it runs (contract §1): the browser's address is answered by the Worker as it is, the
// Worker asks a database with every migration in it through the door Supabase opens, and the functions are their own
// index.ts in Deno. Nothing in the shop knows it is here, and nothing leaves this machine.
//   node tools/storefront/real/shop.mjs      prints the address of the shop, and stays open until Ctrl+C
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

import { database, sha } from './database.mjs';
import { functionsOf } from './functions.mjs';
import { hostOf, KEYS, outsideOf, who } from './host.mjs';
import { restOf } from './rest.mjs';
import { storageOf } from './storage.mjs';

const OPS = 'http://localhost:4173'; // the address of the system: it is never opened here
const WORKER = fileURLToPath(new URL('worker.mjs', import.meta.url));

const listen = (server) =>
  new Promise((ready) => server.listen(0, '127.0.0.1', () => ready(`http://127.0.0.1:${server.address().port}`)));

/** An address nobody has: the shop's own has to be known before its Worker starts. */
async function freeSite() {
  const held = createServer();
  const url = await listen(held);
  await new Promise((done) => held.close(done));
  return url.replace('127.0.0.1', 'localhost');
}

/** The Worker, up on its own address with the settings of a deploy; what it writes goes to the log. */
function workerOf(settings, log) {
  const env = { ...process.env, REAL_WORKER: JSON.stringify(settings) };
  const child = spawn(process.execPath, [WORKER], { env, stdio: 'pipe' });
  const say = (part) => log({ name: 'worker', line: String(part) });
  return new Promise((ready, failed) => {
    child.stdout.on('data', (part) => (String(part).includes('REAL_WORKER up') ? ready(child) : say(part)));
    child.stderr.on('data', say);
    child.on('exit', (code) => failed(new Error(`the Worker stopped (${code}): see the log`)));
  });
}

/** What a person sets on the day of a deploy (contract §10): the functions' settings, and the Worker's. */
const settingsOf = (site, home) => ({
  functions: {
    REAL_HOME: home,
    SUPABASE_URL: home,
    SUPABASE_ANON_KEY: KEYS.anon,
    SUPABASE_SERVICE_ROLE_KEY: KEYS.server,
    STORE_DOOR_SECRET: KEYS.door,
    STORE_PEPPER: KEYS.pepper,
    TURNSTILE_SECRET: 'real-turnstile',
  },
  worker: {
    SITE: site,
    OPS,
    OLD_SITE: 'https://ibtekr.club',
    DESIGN_PAGE: 'https://design.real.test', // the page of «اعمل تصميمك»: a link to it is read, and nobody opens it
    SUPABASE_URL: home,
    SUPABASE_ANON_KEY: KEYS.anon,
    TURNSTILE_SITE_KEY: 'real-turnstile-site',
    STORE_DOOR_SECRET: KEYS.door,
    STORE_READ_KEY: KEYS.read,
  },
});

/** The two rows a person writes by hand: the fingerprint of the read key, and the shop: trial or open, and where. */
async function opened(pg, site, live) {
  await pg.query("insert into public.shop_keys (name, hash) values ('read', $1)", [sha(KEYS.read)]);
  await pg.query('insert into public.shop_mode (live, site, ops) values ($1, $2, $3)', [live, site, OPS]);
  return pg;
}

/**
 * A function called the way the database calls it: no member and no key, and the secret of the Vault in its header. A
 * body that is signed is given as the text that was signed, with its own headers.
 */
async function knocked(functions, name, body, headers = { 'x-sync-secret': KEYS.sync }) {
  const said = Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]); // as a server reads them
  const answer = await functions.answer(name, {
    method: 'POST',
    url: new URL('http://host'),
    body: typeof body === 'string' ? body : JSON.stringify(body),
    headers: { 'content-type': 'application/json', ...Object.fromEntries(said) },
  });
  const text = answer.body.toString();
  return { status: answer.status, body: text && JSON.parse(text) };
}

/**
 * The shop, up. `url` is where a browser opens it, `sql(text, values)` the database behind it. `calls` is every
 * question the database was asked, `outside` what would have left the machine (what the database itself sends waits in
 * `net.sent`, and `knock(name, body, headers)` carries it to its function), `log` what the Worker and the functions
 * wrote. It is a trial, the way every shop begins, unless it is asked to be `live`.
 */
export async function realShop({ live = false } = {}) {
  const site = await freeSite();
  const pg = await opened(await database(), site, live);
  const calls = [];
  const log = [];
  const outside = outsideOf(site);
  const isServer = (authorization) => who(authorization)?.role === 'service_role';
  const doors = { outside, rpc: await restOf(pg, who, calls), storage: await storageOf(pg, isServer) };
  const host = hostOf(doors);
  const home = await listen(host);
  const settings = settingsOf(site, home);
  doors.functions = functionsOf(settings.functions, (text) => Boolean(who(text)), (line) => log.push(line));
  const worker = await workerOf(settings.worker, (line) => log.push(line));
  const close = async () => {
    worker.removeAllListeners('exit');
    worker.kill();
    doors.functions.close();
    host.close();
    await pg.close();
  };
  return {
    url: site,
    calls,
    log,
    outside: outside.asked,
    sql: async (text, values = []) => (await pg.query(text, values)).rows,
    /** A member of the team calling a function of the database, the way the system's screens do. */
    member: (id, name, args = {}) => doors.rpc(name, args, { authorization: `Bearer member:${id}` }),
    knock: (name, body, headers) => knocked(doors.functions, name, body, headers),
    close,
  };
}

/** A token the human check says yes to, once, for one action; made of the letters Cloudflare makes its own of. */
export const human = (action) => `human.${action}.${randomUUID()}`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log('the shop is on ' + (await realShop()).url);
}
