// SF-019 · 19.2 and 19.6, the WhatsApp side of the login, end to end: the real cs-wa handler, on the shop's own
// Postgres (tools/storefront/cs-wa-live.ts), sent what the bridge sends. Nothing here reimplements `inbound`.
import { expect, test } from '@playwright/test';
import { spawn } from 'node:child_process';
import { messageOf, wordHashOf } from '../../supabase/functions/_shared/store-code.js';

const SECRET = 'the-whole-shop-on-this-machine-cs-wa';
const CODE_SECRET = SECRET + '-code';
const ROW = '11111111-1111-1111-1111-111111111111';
const SAME = '201012345678@s.whatsapp.net';
const OTHER = '201099999999@s.whatsapp.net';
test.describe.configure({ timeout: 120000 });
let live;
let base;

test.beforeAll(async () => {
  const path = process.env.PATH + ':' + process.env.HOME + '/.deno/bin';
  live = spawn('deno', [
    'run',
    '--node-modules-dir=auto',
    '--allow-all',
    '--no-check',
    'tools/storefront/cs-wa-live.ts',
  ], { cwd: process.cwd(), env: { ...process.env, PATH: path } });
  const port = await new Promise((ok, no) => {
    let seen = '';
    live.stdout.on('data', (chunk) => {
      seen += String(chunk);
      const found = /PORT (\d+)/.exec(seen);
      if (found) ok(Number(found[1]));
    });
    live.stderr.on('data', (chunk) => {
      seen += String(chunk);
    });
    live.on('exit', (code) => no(new Error('cs-wa-live exited ' + code + ': ' + seen.slice(-400))));
  });
  base = 'http://localhost:' + port;
});
test.afterAll(() => {
  live?.kill();
});

/** The shop's own rows, read or written through the same Postgres the function uses. */
async function sql(statement) {
  const answer = await fetch(base + '/sql', { method: 'POST', body: statement });
  return (await answer.json()).rows;
}
async function seed(statement) {
  const answer = await fetch(base + '/seed', { method: 'POST', body: statement });
  expect((await answer.json()).ok, 'the seed ran').toBe(true);
}
async function inbound({ jid = SAME, id = '3EB0A1', text, fromMe = false }) {
  const answer = await fetch(base + '/', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-bridge-secret': SECRET },
    body: JSON.stringify({ action: 'inbound', channel: 'wa1', jid, id, fromMe, text, at: 1762000000 }),
  });
  return { status: answer.status, body: await answer.json() };
}

test('19.2 · the word: a code for its own number, and nothing for another', async () => {
  const word = 'ABCDEFGH';
  const hash = await wordHashOf(CODE_SECRET, word);
  await seed(`insert into public.shop_codes (id, ticket_hash, word_hash, phone, phone_tag, code_hash, sealed, lang,
    state, ends_at) values ('${ROW}', 'tk-19-2', '${hash}', '01012345678', 'tag', 'ch', 'sealed', 'ar', 'asked',
    now() + interval '10 minutes') on conflict (ticket_hash) do update set state = 'asked'`);
  const other = await inbound({ jid: OTHER, id: '3EB0B1', text: 'دخول ' + word });
  expect(other.body.reason, 'a forwarded word makes no code for whoever forwarded it').toBe('other_phone');
  const rows = await sql("select state, code_hash from public.shop_codes where ticket_hash = 'tk-19-2'");
  expect(rows[0].state, 'the row is untouched by the other phone').toBe('asked');
  const mine = await inbound({ id: '3EB0B2', text: 'دخول ' + word });
  expect(mine.body).toEqual({ result: 'ok', reason: 'word' });
  const after = await sql("select state, code_hash, sealed from public.shop_codes where ticket_hash = 'tk-19-2'");
  expect(after[0].state, 'the word put a new code on the row').toBe('waiting');
  expect(after[0].code_hash).toMatch(/^[0-9a-f]{64}$/);
  expect(after[0].sealed).not.toBe('sealed');
  // one reply per word: the same word again finds no asked row
  const again = await inbound({ id: '3EB0B3', text: 'دخول ' + word });
  expect(again.body.reason).toBe('no_word');
  // and nothing of the login reached the inbox or the customers
  const inbox = await sql('select count(*)::int as n from public.cs_messages');
  const people = await sql('select count(*)::int as n from public.cs_customers');
  expect([inbox[0].n, people[0].n], 'a login is not a conversation').toEqual([0, 0]);
});

test('19.6 · our own code coming back is not a message: no thread, no inbox row, in either language', async () => {
  for (const lang of ['ar', 'en']) {
    const echo = await inbound({ id: '3EB0C' + lang, fromMe: true, text: messageOf(lang, '482913') });
    expect(echo.body, lang).toEqual({ result: 'ignored', reason: 'code_echo' });
  }
  const inbox = await sql('select count(*)::int as n from public.cs_messages');
  const threads = await sql('select count(*)::int as n from public.cs_conversations');
  expect([inbox[0].n, threads[0].n], 'the echo opened nothing').toEqual([0, 0]);
  // a person talking about the code is still a message
  const talk = await inbound({ id: '3EB0D1', text: 'وصلني كود الدخول لابتكر: 482913' });
  expect(talk.body.kind, 'a sentence that mentions the code is a real message').toBe('in');
});
