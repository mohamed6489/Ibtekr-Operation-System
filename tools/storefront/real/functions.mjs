// The Edge Functions behind /functions/v1/<name>. Each one is a Deno process of its own, started by its first call,
// with the settings a deploy gives it and nothing of this machine's: a setting nobody named is not there.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const ENTRY = fileURLToPath(new URL('function.ts', import.meta.url));
const OF_DENO = ['PATH', 'HOME', 'DENO_DIR', 'DENO_CERT', 'DENO_TLS_CA_STORE', 'HTTPS_PROXY', 'NO_PROXY', 'TMPDIR'];
const LIMITS = ['--allow-env', '--allow-read', '--allow-net=127.0.0.1', '--no-prompt'];
const FLAGS = ['run', '--quiet', '--no-check', '--node-modules-dir=none', '--no-lock', ...LIMITS, ENTRY];
const NOT_PASSED = new Set(['host', 'connection', 'content-length', 'transfer-encoding']);

/** The functions the platform lets in without a member's token: config.toml says so about each of them. */
const OPEN = new Set(
  [
    ...readFileSync(`${ROOT}supabase/config.toml`, 'utf8').matchAll(
      /\[functions\.([\w-]+)\]\s*\n\s*verify_jwt = false/g,
    ),
  ]
    .map(([, name]) => name),
);

const fileOf = (name) => `${ROOT}supabase/functions/${name}/index.ts`;

/** What the process is given: the deploy's settings, and only what Deno itself needs of this machine. */
function settingsOf(env) {
  const held = OF_DENO.filter((key) => process.env[key]).map((key) => [key, process.env[key]]);
  return { ...Object.fromEntries(held), DENO_NO_UPDATE_CHECK: '1', ...env };
}

/** Starts one function: its process, and the address it listens on. One that dies first says why. */
function start(name, env, log) {
  const child = spawn('deno', [...FLAGS, fileOf(name)], { env: settingsOf(env), stdio: 'pipe' });
  const url = new Promise((ready, failed) => {
    let said = '';
    const hear = (part) => {
      for (const line of String(part).split('\n').filter(Boolean)) {
        const [, port] = /^REAL_PORT (\d+)$/.exec(line) ?? [];
        if (port) ready(`http://127.0.0.1:${port}`);
        else {
          said += line + '\n';
          log({ name, line });
        }
      }
    };
    child.stdout.on('data', hear);
    child.stderr.on('data', hear);
    child.on('error', failed);
    child.on('exit', (code) => failed(new Error(`${name} stopped (${code}) before it listened:\n${said}`)));
  });
  url.catch(() => {}); // the first call is the one that hears it
  return { child, url };
}

const refused = (status, message) => ({ status, headers: {}, body: JSON.stringify({ message }) });

/** The functions of the shop. `env` is what a deploy sets; `known(authorization)` says whether a token is ours. */
export function functionsOf(env, known, log) {
  const running = new Map();
  const addressOf = (name) => {
    if (!running.has(name)) running.set(name, start(name, env, log));
    return running.get(name).url;
  };
  return {
    async answer(name, { method, url, body, headers }) {
      if (!/^[\w-]+$/.test(name) || !existsSync(fileOf(name))) return refused(404, 'Function not found');
      if (!OPEN.has(name) && !known(headers.authorization || '')) return refused(401, 'Invalid JWT');
      const passed = Object.fromEntries(Object.entries(headers).filter(([key]) => !NOT_PASSED.has(key)));
      const sent = ['GET', 'HEAD'].includes(method) ? undefined : body;
      const answer = await fetch(`${await addressOf(name)}/${url.search}`, { method, headers: passed, body: sent });
      const bytes = Buffer.from(await answer.arrayBuffer());
      return { status: answer.status, headers: Object.fromEntries(answer.headers), body: bytes };
    },
    close() {
      for (const one of running.values()) one.child.kill();
    },
  };
}
