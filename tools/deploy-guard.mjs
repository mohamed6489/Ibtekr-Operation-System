// The «Deploy functions» guard (.github/workflows/deploy-functions.yml, tools/deploy.md §2.7.304). A deploy runs from
// whatever ref it was dispatched on, so a deploy from main could silently drop work that went live from a branch before
// its pull request merged, and the other way round. That happened three times (notify twice on 14–15 Dec, woo-sync on
// 15 Dec 2026 — decision 33 of the shipping plan was off the live site for half an hour).
//
// · check — before deploying (FN = a function or «all», ALL_FUNCTIONS = the workflow's list). For each function the
//   newest successful deploy record (a GitHub deployment, below) is what went live through this workflow, and Supabase's
//   Management API tells what is live now (its version). The deploy stops when:
//     the live bundle is not the recorded one (another version, or deployed well after the record): someone deployed
//       it another way — a branch still on the older workflow, the Supabase MCP, a machine — so nothing says what it holds;
//     or the live commit has work the outgoing one lacks that is in the function (its folder, supabase/functions/_shared,
//       supabase/config.toml), unless the live commit's pull request was merged and its merge commit is in the outgoing
//       one (a squash merge).
//   It goes when the outgoing commit is the live one or contains it (compare → identical / ahead), and when there is no
//   record yet (the first deploy after this guard). FORCE=true turns a stop into a warning. Exit 0 = go, 1 = stopped,
//   2 = bad env or GitHub didn't answer. The versions it read are kept for `record` (GUARD_STATE).
// · record <function> <exit code of the deploy> — after the deploy command, writes the record when the live version
//   changed (so a red run that still deployed, seen on 31 Oct, is recorded too, and a deploy that failed before upload
//   is not), and when the CLI found no change (exit 0, same version — «No change found»: it compared the bundles, so
//   the live bundle is this commit's; that record lets the guard protect a function before its next real deploy, and
//   adopts after force one deployed another way — once: not when the newest record is this commit already): a GitHub
//   deployment, environment «edge-functions», task «deploy:<function>», ref = the deployed commit, payload { function,
//   branch, version }. auto_merge is off (GitHub would otherwise merge the default branch into the ref) and
//   required_contexts empty (no commit-status gate); the environment is a production one and the status sets
//   auto_inactive false, so one function's record never marks the others inactive.
//
// Env (Actions): GITHUB_TOKEN (deployments: write, pull-requests: read, contents: read), GITHUB_REPOSITORY, GITHUB_SHA,
// GITHUB_REF_NAME, RUNNER_TEMP; and SUPABASE_ACCESS_TOKEN + PROJECT_REF for the live versions (without them the
// «deployed another way» check is skipped with a warning). No dependencies — Node's own fetch.
import { readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ENV = 'edge-functions';
export const FILES_MAX = 300; // the compare API lists at most this many changed files
export const SLACK_MS = 2 * 60 * 1000; // a record is written seconds after its deploy; later than this = another deploy
export const taskOf = (fn) => `deploy:${fn}`;
export const short = (sha) => String(sha || '').slice(0, 7);
const when = (t) => (t ? new Date(t).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : '?');

/** What a function's live bundle is built from: its folder, the shared modules, the per-function config (verify_jwt). */
export const closureOf = (fn) => [`supabase/functions/${fn}/`, 'supabase/functions/_shared/', 'supabase/config.toml'];

/** The files in `names` that belong to `fn`'s bundle, sorted and unique. */
export function touching(names, fn) {
  const roots = closureOf(fn);
  const hit = (name) => roots.some((p) => (p.endsWith('/') ? name.startsWith(p) : name === p));
  return [...new Set((names || []).filter((n) => typeof n === 'string' && hit(n)))].sort();
}

/** The functions a run deploys: FN, or every one in ALL_FUNCTIONS for «all». */
export function functionsOf(fn, all) {
  const list = String(all || '').split(/\s+/).filter(Boolean);
  if (fn === 'all') return list;
  return fn && /^[a-z0-9-]+$/.test(fn) ? [fn] : [];
}

/** Was the live bundle replaced since the record, outside this workflow? `deployed` = Supabase's { version, updated_at }. */
export function untracked(live, deployed) {
  if (!live || !deployed) return false;
  if (Number.isFinite(live.version) && Number.isFinite(deployed.version)) return deployed.version !== live.version;
  const t = Date.parse(live.at);
  return Number.isFinite(t) && Number.isFinite(deployed.updated_at) && deployed.updated_at > t + SLACK_MS;
}

/**
 * The decision for one function, from what was read.
 * @param {{ head: string, live: { sha: string } | null, untracked?: boolean, contains?: boolean,
 *           merged?: { number: number } | null, missing?: string[] | null, truncated?: boolean }} v
 * @returns {{ go: boolean, why: 'first' | 'untracked' | 'same' | 'contains' | 'merged' | 'unrelated' | 'drops', pr?: number, files?: string[], truncated?: boolean }}
 */
export function verdict(v) {
  if (!v.live) return { go: true, why: 'first' };
  if (v.untracked) return { go: false, why: 'untracked' };
  if (v.live.sha === v.head) return { go: true, why: 'same' };
  if (v.contains) return { go: true, why: 'contains' };
  if (v.merged) return { go: true, why: 'merged', pr: v.merged.number };
  if (Array.isArray(v.missing) && !v.missing.length && !v.truncated) return { go: true, why: 'unrelated' };
  return { go: false, why: 'drops', files: v.missing || [], truncated: !!v.truncated };
}

const WHY = {
  first: 'no earlier deploy record — nothing to compare with',
  same: 'the live version is this same commit',
  contains: 'this commit contains the live one',
  merged: 'the live commit went in with pull request #{pr}, which this commit contains',
  unrelated: 'the live commit has other work this commit lacks, but none of it is in this function',
};

/** One log line for a function that goes. */
export function goLine(fn, live, v) {
  const from = live ? `live = ${live.branch || '?'} @ ${short(live.sha)}` : 'live = (no record)';
  return `${fn}: ${from} — ${WHY[v.why].replace('{pr}', v.pr)}`;
}

/** The message for a function the deploy would set back. */
export function stopText(fn, live, v, { head, ref, open = [], deployed = null } = {}) {
  const rec = `${live.branch || '?'} @ ${short(live.sha)}`;
  if (v.why === 'untracked') {
    const now = deployed ? `v${deployed.version} (deployed ${when(deployed.updated_at)})` : 'a newer bundle';
    const was = Number.isFinite(live.version) ? `v${live.version} ` : '';
    return `The live ${fn} is ${now}, not the ${was}this workflow recorded from ${rec} on ${when(live.at)}. `
      + 'Someone deployed it another way (a branch still on the older workflow, the Supabase MCP or a machine), so nothing says what it holds. '
      + 'Find that change first (the «Deploy functions» runs and the open pull requests), merge it, and deploy from a ref that has it. To deploy anyway, run again with force.';
  }
  const pr = open.length ? `, pull request ${open.map((n) => `#${n}`).join(', ')} still open` : '';
  const files = v.files?.length ? v.files.join(', ') : 'files outside the list the compare could show';
  const more = v.truncated ? ' (and maybe more: the comparison was too big to list)' : '';
  return `The live ${fn} came from ${rec} (deployed ${when(live.at)}${pr}). `
    + `${ref || '?'} @ ${short(head)} doesn't have it: this deploy would undo its changes to ${files}${more}. `
    + 'Merge that work first and deploy from a ref that has it (or ask the session that deployed it). To deploy anyway, run again with force.';
}

/** A tiny JSON client: (method, path, body?) → parsed JSON; a non-2xx answer throws with .status. */
function client(base, headers, fetchImpl, name) {
  return async (method, path, body) => {
    const res = await fetchImpl(base + path, {
      method,
      headers: { ...headers, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const e = new Error(`${name} ${method} ${path.split('?')[0]} → ${res.status}`);
      e.status = res.status;
      throw e;
    }
    return res.status === 204 ? null : res.json();
  };
}

/** GitHub's REST API for one repository. */
export const github = (token, repo, fetchImpl = globalThis.fetch) => client(`https://api.github.com/repos/${repo}`, {
  authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28',
}, fetchImpl, 'GitHub');

/** Supabase's Management API: the live version of a function, { version, updated_at } — null when there is none. */
export function supabase(token, project, fetchImpl = globalThis.fetch) {
  const sb = client(`https://api.supabase.com/v1/projects/${project}`, { authorization: `Bearer ${token}`, accept: 'application/json' }, fetchImpl, 'Supabase');
  return async (fn) => {
    try {
      const f = await sb('GET', `/functions/${fn}`);
      return f && Number.isFinite(f.version) ? { version: f.version, updated_at: Number(f.updated_at) } : null;
    } catch (e) { if (e.status === 404) return null; throw e; }
  };
}

/** The newest successful deploy record of a function: { sha, branch, version, at, id } or null. */
export async function liveOf(gh, fn) {
  const list = await gh('GET', `/deployments?environment=${ENV}&task=${encodeURIComponent(taskOf(fn))}&per_page=30`);
  const newest = [...(list || [])].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)) || b.id - a.id);
  for (const d of newest) {
    const st = await gh('GET', `/deployments/${d.id}/statuses?per_page=1`);
    if (st?.[0]?.state === 'success') {
      const version = Number(d.payload?.version);
      return { sha: d.sha, branch: d.payload?.branch || '', version: Number.isFinite(version) && version > 0 ? version : null, at: d.created_at, id: d.id };
    }
  }
  return null;
}

/** Does `head` contain `base` (the same commit or ahead of it)? */
export async function contains(gh, base, head) {
  const c = await gh('GET', `/compare/${base}...${head}?per_page=1`);
  return c?.status === 'ahead' || c?.status === 'identical';
}

/** The live commit's merged pull request whose merge commit `head` contains, and its pull requests still open. */
export async function pullsOf(gh, liveSha, head) {
  const prs = await gh('GET', `/commits/${liveSha}/pulls?per_page=20`);
  const open = [];
  for (const pr of prs || []) {
    if (pr.merged_at && pr.merge_commit_sha) {
      if (await contains(gh, pr.merge_commit_sha, head)) return { merged: { number: pr.number }, open };
    } else if (pr.state === 'open') open.push(pr.number);
  }
  return { merged: null, open };
}

/** The function's files the live commit has and `head` lacks (changed between their merge base and the live commit). */
export async function missingOf(gh, head, liveSha, fn) {
  const c = await gh('GET', `/compare/${head}...${liveSha}?per_page=1`);
  const files = c?.files || [];
  return { missing: touching(files.flatMap((f) => [f.filename, f.previous_filename]), fn), truncated: files.length >= FILES_MAX };
}

/** Reads and decides for one function. `deployed` = Supabase's live version (null when unknown). */
export async function checkOne(gh, fn, head, deployed = null) {
  const live = await liveOf(gh, fn);
  const base = { fn, live, open: [], deployed };
  if (!live) return { ...base, v: verdict({ head, live }) };
  if (untracked(live, deployed)) return { ...base, v: verdict({ head, live, untracked: true }) };
  if (live.sha === head) return { ...base, v: verdict({ head, live }) };
  if (await contains(gh, live.sha, head)) return { ...base, v: verdict({ head, live, contains: true }) };
  const { merged, open } = await pullsOf(gh, live.sha, head);
  if (merged) return { ...base, open, v: verdict({ head, live, merged }) };
  const { missing, truncated } = await missingOf(gh, head, live.sha, fn);
  return { ...base, open, v: verdict({ head, live, missing, truncated }) };
}

/** Writes the deploy record of a function that just went live (`same` = the CLI found no change: the live bundle is this commit's). */
export async function record(gh, fn, { sha, branch, version = null, same = false }) {
  const d = await gh('POST', '/deployments', {
    ref: sha,
    task: taskOf(fn),
    environment: ENV,
    auto_merge: false,
    required_contexts: [],
    production_environment: true,
    transient_environment: false,
    description: `${fn} from ${branch}${same ? ' (no change)' : ''}`.slice(0, 140),
    payload: { function: fn, branch, version },
  });
  const description = same ? 'no change: the live bundle is this commit' : 'deployed';
  await gh('POST', `/deployments/${d.id}/statuses`, { state: 'success', environment: ENV, auto_inactive: false, description });
  return d.id;
}

/**
 * Whether a deploy changed what is live: `before` / `now` are Supabase's versions around the deploy command (null =
 * unknown), `rc` its exit code. Changed = record; unchanged = the deploy never reached Supabase; unknown = trust rc.
 */
export function wentLive(before, now, rc) {
  if (before && now) return now.version !== before.version;
  return rc === 0;
}

const esc = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');

/** The key, in the state, of the commit each function's newest record names (a function name can't start with «_»). */
const RECORDED = '_rec';

/** The versions `check` read (and the commits the records name), kept for `record` in the same job (a JSON file under RUNNER_TEMP). */
export function fileState(path) {
  return {
    read() { try { return JSON.parse(readFileSync(path, 'utf8')) || {}; } catch { return {}; } },
    write(obj) { try { writeFileSync(path, JSON.stringify(obj)); } catch { /* record then trusts the exit code */ } },
  };
}

/** The CLI. `out` / `err` collect the lines (console in the workflow, arrays in the tests). */
export async function run(argv, env = process.env, { fetchImpl = globalThis.fetch, out = console.log, err = console.error, state = null } = {}) {
  const [cmd, arg, code] = argv;
  const token = env.GITHUB_TOKEN, repo = env.GITHUB_REPOSITORY, head = env.GITHUB_SHA, ref = env.GITHUB_REF_NAME;
  if (!token || !repo || !/^[0-9a-f]{40}$/.test(head || '')) { err('::error::deploy-guard needs GITHUB_TOKEN, GITHUB_REPOSITORY and GITHUB_SHA'); return 2; }
  const gh = github(token, repo, fetchImpl);
  const sb = env.SUPABASE_ACCESS_TOKEN && /^[a-z0-9]{20}$/.test(env.PROJECT_REF || '') ? supabase(env.SUPABASE_ACCESS_TOKEN, env.PROJECT_REF, fetchImpl) : null;
  const store = state || fileState(env.GUARD_STATE || `${env.RUNNER_TEMP || '/tmp'}/deploy-guard.json`);

  if (cmd === 'record') {
    if (!functionsOf(arg, '').length) { err(`::error::deploy-guard record: bad function «${arg}»`); return 2; }
    const rc = Number(code ?? 0);
    const saved = store.read();
    const before = saved[arg] || null;
    let now = null;
    if (sb) { try { now = await sb(arg); } catch (e) { err(`::warning::${arg}: couldn't read its live version after the deploy (${e.message})`); } }
    const changed = wentLive(before, now, rc);
    // «No change found»: exit 0 and the same version — the CLI compared the bundles, so the live one is this commit's.
    const same = !changed && rc === 0 && !!before && !!now;
    if (!changed && !same) { out(`${arg}: the live version didn't change — no deploy record`); return 0; }
    if (same && saved[RECORDED]?.[arg] === head) { out(`${arg}: no change — the live bundle is this commit's, already recorded`); return 0; }
    try {
      await record(gh, arg, { sha: head, branch: ref || '', version: now?.version ?? null, same });
      const what = same ? 'no change — the live bundle is this commit\'s; deploy record written' : 'deploy record written';
      out(`${arg}: ${what} (${ref} @ ${short(head)}${now ? `, v${now.version}` : ''})`);
      return 0;
    } catch (e) {
      err(`::warning::${arg} went live, but its deploy record wasn't written (${e.message}) — the next deploy's guard will see a bundle it has no record of`);
      return 2;
    }
  }
  if (cmd !== 'check') { err('usage: deploy-guard.mjs check | record <function> <exit code>'); return 2; }
  const fns = functionsOf(env.FN, env.ALL_FUNCTIONS);
  if (!fns.length) { err(`::error::deploy-guard: nothing to check (FN «${env.FN}»)`); return 2; }
  const force = env.FORCE === 'true';
  if (!sb) err('::warning::deploy-guard: no SUPABASE_ACCESS_TOKEN / PROJECT_REF — it can\'t tell whether the live bundle was deployed another way');
  const versions = {}, recorded = {};
  const keep = () => store.write({ ...versions, [RECORDED]: recorded });
  let stopped = 0;
  for (const fn of fns) {
    let r;
    try {
      const deployed = sb ? await sb(fn) : null;
      versions[fn] = deployed;
      r = await checkOne(gh, fn, head, deployed);
      recorded[fn] = r.live?.sha || null;
    } catch (e) {
      err(`::error title=${fn}: the deploy guard couldn't read GitHub or Supabase::${esc(`${e.message}. Run the deploy again in a minute, or with force if it can't wait.`)}`);
      if (force) continue;
      keep();
      return 2;
    }
    if (r.v.go) { out(goLine(fn, r.live, r.v)); continue; }
    const text = stopText(fn, r.live, r.v, { head, ref, open: r.open, deployed: r.deployed });
    if (force) { err(`::warning title=${fn}: deploying with force::${esc(text)}`); continue; }
    err(`::error title=${fn}: this deploy would undo live work::${esc(text)}`);
    stopped++;
  }
  keep();
  return stopped ? 1 : 0;
}

// CLI only when run directly (realpath on both sides, so a symlinked path still counts); importing makes no request.
function isMain() {
  if (!process.argv[1]) return false;
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
}
if (isMain()) process.exitCode = await run(process.argv.slice(2));
