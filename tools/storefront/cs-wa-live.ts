// The cs-wa function, up, on the shop's own Postgres (SF-019): the real handler, the migrations, and the adapter in
// cs-wa-db.mjs standing in for supabase's client. It exists so an end-to-end test can send what the bridge sends.
//   deno run --node-modules-dir=auto --allow-all tools/storefront/cs-wa-live.ts   → prints PORT <n> and stays up
import { PGlite } from 'npm:@electric-sql/pglite@0.2';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { handler } from '../../supabase/functions/cs-wa/index.ts';
import { csWaDb } from './cs-wa-db.mjs';

const HERE = new URL('.', import.meta.url);
const ROOT = new URL('../../', HERE);
const SECRET = 'the-whole-shop-on-this-machine-cs-wa'; // cs-wa refuses a secret shorter than 32 letters
const MIGRATIONS = new URL('../../supabase/migrations/', HERE);

/** The database with the shop in it: the migrations in order, the way the repository keeps them. */
async function database() {
  const pg = await PGlite.create();
  await pg.exec(readFileSync(new URL('../../supabase/tests/_local_auth_stub.sql', HERE), 'utf8'));
  for (const one of readdirSync(MIGRATIONS).filter((file) => file.endsWith('.sql')).sort()) {
    await pg.exec(readFileSync(new URL(String(one), MIGRATIONS), 'utf8'));
    await pg.exec('discard all');
    await pg.exec('set search_path to "$user", public');
  }
  // the numbers the shop runs: a customers' one by QR, connected — the same row the shop's own tests use
  await pg.exec(`insert into public.cs_channels (id, name, kind, audience, status, number)
    values ('wa1', 'واتساب 1 · العملاء', 'qr', 'customers', 'connected', '201000000001')
    on conflict (id) do update set kind = 'qr', audience = 'customers', status = 'connected'`);
  await pg.exec(`insert into public.settings (section, data)
    values ('cs', '{"live":{"wa":true,"campaigns":false}}'::jsonb)
    on conflict (section) do update set data = excluded.data`);
  return pg;
}

/** The function's deps as its own index.ts builds them: the env, the clock, the client, and the two auth readers. */
function depsOf(pg: unknown) {
  const db = csWaDb(pg);
  return {
    env: {
      WA_BRIDGE_SECRET: SECRET,
      STORE_CODE_SECRET: SECRET + '-code',
      STORE_SEAL_SECRET: SECRET + '-seal',
      SUPABASE_URL: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
    },
    db,
    now: () => new Date().toISOString(),
    userDb: () => db,
    userId: async () => null,
  };
}

const pg = await database();
const deps = depsOf(pg);
const server = createServer(async (req, res) => {
  const parts: Uint8Array[] = [];
  for await (const part of req) parts.push(part as Uint8Array);
  const body = Buffer.concat(parts).toString('utf8');
  // a test reads the shop's own rows back: the same Postgres the function wrote
  if (req.url === '/sql') {
    try {
      const answer = await pg.query(body);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, rows: answer.rows }));
    } catch (error) {
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: String(error && (error as Error).message) }));
    }
    return;
  }
  // a test sets the shop up through its own database: the same Postgres the function reads
  if (req.url === '/seed') {
    try {
      await pg.exec(body);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('{"ok":true}');
    } catch (error) {
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: String(error && (error as Error).message) }));
    }
    return;
  }
  const request = new Request('http://localhost/cs-wa', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-bridge-secret': String(req.headers['x-bridge-secret'] || '') },
    body,
  });
  const answer = await handler(request, deps as never);
  res.writeHead(answer.status, { 'content-type': 'application/json' });
  res.end(await answer.text());
});
server.listen(0, () => {
  const address = server.address();
  console.log('PORT ' + (typeof address === 'object' && address ? address.port : 0));
});
export { pg, ROOT, SECRET };
