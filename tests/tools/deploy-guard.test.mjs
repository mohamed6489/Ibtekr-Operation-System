// The «Deploy functions» guard (tools/deploy-guard.mjs): a deploy never silently drops work that is live. The GitHub and
// Supabase APIs are fakes that answer like the real ones did on 15 Dec 2026 (compare statuses, the squash-merged pull
// request of a branch commit, a deployment list, a function's version).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import {
  closureOf, touching, functionsOf, untracked, verdict, goLine, stopText, checkOne, record, wentLive, run, taskOf, ENV,
  FILES_MAX, SLACK_MS,
} from '../../tools/deploy-guard.mjs';

const MAIN_OLD = 'a'.repeat(40);  // main before the pull request merged (af5a46fc on 15 Dec)
const BRANCH = 'b'.repeat(40);    // the branch commit that went live first (decision 33)
const MERGED = 'c'.repeat(40);    // the squash merge of that branch (b5a8b7c2)
const OTHER = 'd'.repeat(40);
const PROJECT = 'fsynculhaupcktzkfkdd';

/** A fake GitHub: `compare` maps 'base...head' to { status, files }, `pulls` maps a sha to its pull requests. */
function fakeGitHub({ deployments = [], statuses = {}, compare = {}, pulls = {}, fail = null } = {}) {
  const calls = [];
  const gh = async (method, path, body) => {
    calls.push({ method, path, body });
    if (fail && path.startsWith(fail)) { const e = new Error(`GitHub ${method} ${fail} → 502`); e.status = 502; throw e; }
    if (method === 'POST' && path === '/deployments') return { id: 900 };
    if (method === 'POST') return {};
    const p = path.split('?')[0];
    if (p === '/deployments') return deployments;
    let m = p.match(/^\/deployments\/(\d+)\/statuses$/);
    if (m) return statuses[m[1]] ? [{ state: statuses[m[1]] }] : [];
    m = p.match(/^\/compare\/(.+)$/);
    if (m) return compare[m[1]] || { status: 'diverged', files: [] };
    m = p.match(/^\/commits\/([0-9a-f]+)\/pulls$/);
    if (m) return pulls[m[1]] || [];
    throw new Error(`unexpected ${method} ${path}`);
  };
  return { gh, calls };
}

const liveRec = (sha, branch, id = 1, at = '2026-12-15T14:45:00Z', version = 131) =>
  ({ id, sha, created_at: at, payload: { function: 'woo-sync', branch, version } });

test('a function bundle is its folder, the shared modules and config.toml', () => {
  assert.deepEqual(closureOf('woo-sync'), ['supabase/functions/woo-sync/', 'supabase/functions/_shared/', 'supabase/config.toml']);
  assert.deepEqual(touching([
    'supabase/functions/_shared/bosta.js', 'supabase/functions/woo-sync/index.ts', 'app/js/adapter/tracking.js',
    'supabase/functions/woo-webhook/index.ts', 'supabase/config.toml', 'supabase/functions/woo-sync-other/x.ts',
    'supabase/functions/woo-sync/index.ts', null,
  ], 'woo-sync'), ['supabase/config.toml', 'supabase/functions/_shared/bosta.js', 'supabase/functions/woo-sync/index.ts']);
});

test('the run deploys FN, or the whole list for «all»; a bad name is nothing', () => {
  assert.deepEqual(functionsOf('woo-sync', 'a b'), ['woo-sync']);
  assert.deepEqual(functionsOf('all', ' woo-sync  notify '), ['woo-sync', 'notify']);
  assert.deepEqual(functionsOf('woo sync; rm', 'x'), []);
  assert.deepEqual(functionsOf('', 'x'), []);
});

test('deployed another way: a version the record does not name, or a bundle well after the record', () => {
  const rec = { sha: MAIN_OLD, at: '2026-12-15T15:15:40Z', version: 132 };
  assert.equal(untracked(rec, { version: 132, updated_at: Date.parse('2026-12-15T15:15:38Z') }), false);
  assert.equal(untracked(rec, { version: 133, updated_at: Date.parse('2026-12-15T15:44:41Z') }), true);
  // a record without a version: by time, past the slack
  const old = { sha: MAIN_OLD, at: '2026-12-15T15:15:40Z', version: null };
  assert.equal(untracked(old, { version: 133, updated_at: Date.parse('2026-12-15T15:15:40Z') + SLACK_MS - 1 }), false);
  assert.equal(untracked(old, { version: 133, updated_at: Date.parse('2026-12-15T15:15:40Z') + SLACK_MS + 1 }), true);
  // nothing known about what is live: can't tell
  assert.equal(untracked(rec, null), false);
  assert.equal(untracked(null, { version: 1, updated_at: 0 }), false);
});

test('verdict: go when nothing live would be dropped, stop otherwise', () => {
  assert.deepEqual(verdict({ head: OTHER, live: null }), { go: true, why: 'first' });
  assert.deepEqual(verdict({ head: BRANCH, live: { sha: BRANCH } }), { go: true, why: 'same' });
  assert.deepEqual(verdict({ head: BRANCH, live: { sha: BRANCH }, untracked: true }), { go: false, why: 'untracked' });
  assert.deepEqual(verdict({ head: OTHER, live: { sha: MAIN_OLD }, contains: true }), { go: true, why: 'contains' });
  assert.deepEqual(verdict({ head: MERGED, live: { sha: BRANCH }, merged: { number: 284 } }), { go: true, why: 'merged', pr: 284 });
  assert.deepEqual(verdict({ head: OTHER, live: { sha: MAIN_OLD }, missing: [] }), { go: true, why: 'unrelated' });
  assert.deepEqual(verdict({ head: MAIN_OLD, live: { sha: BRANCH }, missing: ['supabase/functions/_shared/bosta.js'] }),
    { go: false, why: 'drops', files: ['supabase/functions/_shared/bosta.js'], truncated: false });
  // too many files to list: the function's files might be past the cut, so it can't be called unrelated
  assert.equal(verdict({ head: OTHER, live: { sha: MAIN_OLD }, missing: [], truncated: true }).go, false);
  // nothing read about the difference = can't tell = stop
  assert.equal(verdict({ head: OTHER, live: { sha: MAIN_OLD } }).go, false);
});

test('15 Dec: a deploy from main before the pull request merged stops, naming the branch, the PR and the files', async () => {
  const { gh } = fakeGitHub({
    deployments: [liveRec(BRANCH, 'claude/sleepy-hopper-xtiega')],
    statuses: { 1: 'success' },
    compare: {
      [`${BRANCH}...${MAIN_OLD}`]: { status: 'diverged' },
      [`${MAIN_OLD}...${BRANCH}`]: { status: 'diverged', files: [
        { filename: 'app/js/adapter/tracking.js' }, { filename: 'supabase/functions/_shared/bosta.js' },
        { filename: 'supabase/functions/woo-sync/index.ts' }, { filename: 'tools/deploy.md' },
      ] },
    },
    pulls: { [BRANCH]: [{ number: 284, state: 'open', merged_at: null, merge_commit_sha: 'e'.repeat(40) }] },
  });
  const r = await checkOne(gh, 'woo-sync', MAIN_OLD, { version: 131, updated_at: Date.parse('2026-12-15T14:45:00Z') });
  assert.equal(r.v.go, false);
  assert.deepEqual(r.v.files, ['supabase/functions/_shared/bosta.js', 'supabase/functions/woo-sync/index.ts']);
  assert.deepEqual(r.open, [284]);
  const text = stopText('woo-sync', r.live, r.v, { head: MAIN_OLD, ref: 'main', open: r.open });
  for (const bit of ['claude/sleepy-hopper-xtiega @ bbbbbbb', '#284 still open', 'main @ aaaaaaa', 'supabase/functions/_shared/bosta.js', 'force']) {
    assert.ok(text.includes(bit), `${bit} in: ${text}`);
  }
});

test('after the squash merge, the deploy from main goes: the merged pull request is in it', async () => {
  const { gh } = fakeGitHub({
    deployments: [liveRec(BRANCH, 'claude/sleepy-hopper-xtiega')],
    statuses: { 1: 'success' },
    compare: { [`${BRANCH}...${MERGED}`]: { status: 'diverged' }, [`${MERGED}...${MERGED}`]: { status: 'identical' } },
    pulls: { [BRANCH]: [{ number: 284, state: 'closed', merged_at: '2026-12-15T15:22:32Z', merge_commit_sha: MERGED }] },
  });
  const r = await checkOne(gh, 'woo-sync', MERGED, { version: 131, updated_at: Date.parse('2026-12-15T14:44:58Z') });
  assert.deepEqual(r.v, { go: true, why: 'merged', pr: 284 });
  assert.match(goLine('woo-sync', r.live, r.v), /went in with pull request #284/);
});

test('a bundle deployed another way since the record stops even a deploy that contains the record', async () => {
  const { gh } = fakeGitHub({
    deployments: [liveRec(MAIN_OLD, 'main', 1, '2026-12-15T15:15:40Z', 132)],
    statuses: { 1: 'success' },
    compare: { [`${MAIN_OLD}...${OTHER}`]: { status: 'ahead' } },
  });
  const deployed = { version: 133, updated_at: Date.parse('2026-12-15T15:44:41Z') };
  const r = await checkOne(gh, 'woo-sync', OTHER, deployed);
  assert.deepEqual(r.v, { go: false, why: 'untracked' });
  const text = stopText('woo-sync', r.live, r.v, { head: OTHER, ref: 'main', deployed: r.deployed });
  for (const bit of ['v133 (deployed 2026-12-15 15:44 UTC)', 'not the v132', 'main @ aaaaaaa', 'another way', 'force']) {
    assert.ok(text.includes(bit), `${bit} in: ${text}`);
  }
});

test('main moving forward goes; a branch behind main stops only when the missing work is in the function', async () => {
  const forward = fakeGitHub({ deployments: [liveRec(MAIN_OLD, 'main')], statuses: { 1: 'success' }, compare: { [`${MAIN_OLD}...${OTHER}`]: { status: 'ahead' } } });
  assert.deepEqual((await checkOne(forward.gh, 'woo-sync', OTHER)).v, { go: true, why: 'contains' });
  const unrelated = fakeGitHub({
    deployments: [liveRec(MAIN_OLD, 'main')], statuses: { 1: 'success' },
    compare: { [`${OTHER}...${MAIN_OLD}`]: { status: 'diverged', files: [{ filename: 'supabase/functions/notify/index.ts' }, { filename: 'app/index.html' }] } },
  });
  assert.deepEqual((await checkOne(unrelated.gh, 'woo-sync', OTHER)).v, { go: true, why: 'unrelated' });
  const renamed = fakeGitHub({
    deployments: [liveRec(MAIN_OLD, 'main')], statuses: { 1: 'success' },
    compare: { [`${OTHER}...${MAIN_OLD}`]: { status: 'diverged', files: [{ filename: 'supabase/functions/_shared/new.js', previous_filename: 'x.js' }] } },
  });
  assert.equal((await checkOne(renamed.gh, 'woo-sync', OTHER)).v.go, false);
  const big = fakeGitHub({
    deployments: [liveRec(MAIN_OLD, 'main')], statuses: { 1: 'success' },
    compare: { [`${OTHER}...${MAIN_OLD}`]: { status: 'diverged', files: Array.from({ length: FILES_MAX }, (_, i) => ({ filename: `app/f${i}.js` })) } },
  });
  assert.equal((await checkOne(big.gh, 'woo-sync', OTHER)).v.go, false);
});

test('what is live = the newest record whose status is success; none = the first deploy', async () => {
  const { gh } = fakeGitHub({
    deployments: [liveRec(OTHER, 'x', 3, '2026-12-15T15:00:00Z'), liveRec(MAIN_OLD, 'main', 2, '2026-12-15T14:00:00Z'), liveRec(BRANCH, 'y', 4, '2026-12-15T13:00:00Z')],
    statuses: { 2: 'success', 3: 'failure', 4: 'success' },
    compare: { [`${MAIN_OLD}...${MERGED}`]: { status: 'ahead' } },
  });
  const r = await checkOne(gh, 'woo-sync', MERGED);
  assert.equal(r.live.sha, MAIN_OLD);
  assert.equal(r.v.why, 'contains');
  const none = fakeGitHub({ deployments: [] });
  assert.deepEqual((await checkOne(none.gh, 'woo-sync', MERGED, { version: 9, updated_at: 0 })).v, { go: true, why: 'first' });
  // the list query names the shared environment and the function's own task
  assert.ok(none.calls[0].path.includes(`environment=${ENV}`) && none.calls[0].path.includes(encodeURIComponent(taskOf('woo-sync'))));
});

test('the record: the deployed commit and version, no auto-merge, no required checks, a status that leaves other records alone', async () => {
  const { gh, calls } = fakeGitHub();
  await record(gh, 'woo-sync', { sha: MERGED, branch: 'main', version: 134 });
  const [create, status] = calls;
  assert.equal(create.path, '/deployments');
  assert.deepEqual(create.body, {
    ref: MERGED, task: 'deploy:woo-sync', environment: ENV, auto_merge: false, required_contexts: [],
    production_environment: true, transient_environment: false, description: 'woo-sync from main',
    payload: { function: 'woo-sync', branch: 'main', version: 134 },
  });
  assert.equal(status.path, '/deployments/900/statuses');
  assert.deepEqual(status.body, { state: 'success', environment: ENV, auto_inactive: false, description: 'deployed' });
});

test('went live: a new version records (even after a red run), the same version does not, unknown trusts the exit code', () => {
  assert.equal(wentLive({ version: 133 }, { version: 134 }, 0), true);
  assert.equal(wentLive({ version: 133 }, { version: 134 }, 1), true);   // 31 Oct: red run, deployed all the same
  assert.equal(wentLive({ version: 133 }, { version: 133 }, 1), false);  // failed before the upload
  assert.equal(wentLive({ version: 133 }, { version: 133 }, 0), false);
  assert.equal(wentLive(null, { version: 1 }, 0), true);
  assert.equal(wentLive(null, null, 0), true);
  assert.equal(wentLive(null, null, 1), false);
});

/** The CLI through a fake fetch: GitHub from a fakeGitHub, Supabase from `functions` ({ name: { version, updated_at } }). */
function cli(world) {
  const { gh, calls } = fakeGitHub(world);
  const sbCalls = [];
  const fetchImpl = async (url, init) => {
    if (url.startsWith(`https://api.supabase.com/v1/projects/${PROJECT}/functions/`)) {
      sbCalls.push({ url, auth: init.headers.authorization });
      if (world.sbFail) return { ok: false, status: 503, json: async () => ({}) };
      const f = world.functions?.[url.split('/').pop()];
      return f ? { ok: true, status: 200, json: async () => ({ slug: 'x', ...f }) } : { ok: false, status: 404, json: async () => ({}) };
    }
    const path = url.replace('https://api.github.com/repos/o/r', '');
    try {
      const body = await gh(init.method, path, init.body ? JSON.parse(init.body) : undefined);
      return { ok: true, status: 200, json: async () => body };
    } catch (e) { return { ok: false, status: e.status || 500, json: async () => ({}) }; }
  };
  const out = [], err = [];
  let saved = {};
  const state = { read: () => saved, write: (o) => { saved = o; } };
  const env = (extra) => ({
    GITHUB_TOKEN: 't', GITHUB_REPOSITORY: 'o/r', GITHUB_SHA: MAIN_OLD, GITHUB_REF_NAME: 'main', ALL_FUNCTIONS: 'woo-sync notify',
    SUPABASE_ACCESS_TOKEN: 'sbp_x', PROJECT_REF: PROJECT, ...extra,
  });
  return {
    calls, sbCalls, out, err, saved: () => saved,
    go: (argv, extra) => run(argv, env(extra), { fetchImpl, out: (l) => out.push(l), err: (l) => err.push(l), state }),
  };
}

const DROPS = {
  deployments: [liveRec(BRANCH, 'claude/sleepy-hopper-xtiega')],
  statuses: { 1: 'success' },
  compare: { [`${MAIN_OLD}...${BRANCH}`]: { status: 'diverged', files: [{ filename: 'supabase/functions/woo-sync/index.ts' }] } },
  pulls: { [BRANCH]: [{ number: 284, state: 'open', merged_at: null }] },
  functions: { 'woo-sync': { version: 131, updated_at: Date.parse('2026-12-15T14:44:58Z') }, notify: { version: 86, updated_at: 0 } },
};

test('check: a stop fails the run with an error annotation; force deploys with a warning', async () => {
  const c = cli(DROPS);
  assert.equal(await c.go(['check'], { FN: 'woo-sync' }), 1);
  assert.match(c.err.join('\n'), /^::error title=woo-sync: this deploy would undo live work::The live woo-sync came from claude\/sleepy-hopper-xtiega/m);
  assert.equal(c.sbCalls[0].auth, 'Bearer sbp_x');
  const f = cli(DROPS);
  assert.equal(await f.go(['check'], { FN: 'woo-sync', FORCE: 'true' }), 0);
  assert.match(f.err.join('\n'), /^::warning title=woo-sync: deploying with force::/m);
});

test('check «all» reads every function and keeps their versions for record; one stop fails the run before anything deploys', async () => {
  const c = cli(DROPS);
  assert.equal(await c.go(['check'], { FN: 'all' }), 1);
  const lists = c.calls.filter((x) => x.path.startsWith('/deployments?'));
  assert.deepEqual(lists.map((x) => decodeURIComponent(x.path.match(/task=([^&]+)/)[1])), ['deploy:woo-sync', 'deploy:notify']);
  // the versions it read, and the commit each function's newest record names (the fake lists one record for both)
  assert.deepEqual(c.saved(), { ...DROPS.functions, _rec: { 'woo-sync': BRANCH, notify: BRANCH } });
});

test('check: GitHub or Supabase not answering stops the deploy (exit 2), unless forced; no Supabase token = a warning', async () => {
  const c = cli({ ...DROPS, fail: '/deployments' });
  assert.equal(await c.go(['check'], { FN: 'woo-sync' }), 2);
  assert.match(c.err.join('\n'), /couldn't read GitHub or Supabase/);
  const f = cli({ ...DROPS, fail: '/deployments' });
  assert.equal(await f.go(['check'], { FN: 'woo-sync', FORCE: 'true' }), 0);
  const s = cli({ ...DROPS, sbFail: true });
  assert.equal(await s.go(['check'], { FN: 'woo-sync' }), 2);
  const n = cli({ deployments: [] });
  assert.equal(await n.go(['check'], { FN: 'woo-sync', SUPABASE_ACCESS_TOKEN: '' }), 0);
  assert.match(n.err.join('\n'), /can't tell whether the live bundle was deployed another way/);
});

test('record from the CLI: a deploy that failed before the upload is not recorded', async () => {
  const c = cli({ deployments: [], functions: { 'woo-sync': { version: 133, updated_at: 1 } } });
  assert.equal(await c.go(['check'], { FN: 'woo-sync' }), 0);
  // the deploy failed before the upload: the version is the same and the exit code isn't 0 → no record
  assert.equal(await c.go(['record', 'woo-sync', '1']), 0);
  assert.match(c.out.at(-1), /didn't change — no deploy record/);
  assert.equal(c.calls.filter((x) => x.method === 'POST').length, 0);
});

test('record from the CLI: «No change found» records the commit — the live bundle is its — once', async () => {
  // 15 Dec 16:36: woo-sync from main was the live code already; the CLI said «No change found» and left v134
  const c = cli({ deployments: [], functions: { 'woo-sync': { version: 134, updated_at: 1 } } });
  assert.equal(await c.go(['check'], { FN: 'woo-sync' }), 0);
  assert.equal(await c.go(['record', 'woo-sync', '0']), 0);
  assert.match(c.out.at(-1), /^woo-sync: no change — the live bundle is this commit's; deploy record written \(main @ a{7}, v134\)$/);
  const post = c.calls.find((x) => x.method === 'POST' && x.path === '/deployments');
  assert.equal(post.body.ref, MAIN_OLD);
  assert.equal(post.body.description, 'woo-sync from main (no change)');
  assert.deepEqual(post.body.payload, { function: 'woo-sync', branch: 'main', version: 134 });
  const status = c.calls.find((x) => x.method === 'POST' && x.path === '/deployments/900/statuses');
  assert.equal(status.body.description, 'no change: the live bundle is this commit');
  // the record it wrote keeps the guard's «deployed another way» check quiet: same version
  assert.equal(untracked(liveRec(MAIN_OLD, 'main', 900, '2026-12-15T16:37:00Z', 134), { version: 134, updated_at: 1 }), false);

  // the newest record already names this commit: nothing more to write
  const again = cli({
    deployments: [liveRec(MAIN_OLD, 'main', 7, '2026-12-15T16:37:00Z', 134)], statuses: { 7: 'success' },
    functions: { 'woo-sync': { version: 134, updated_at: 1 } },
  });
  assert.equal(await again.go(['check'], { FN: 'woo-sync' }), 0);
  assert.equal(await again.go(['record', 'woo-sync', '0']), 0);
  assert.match(again.out.at(-1), /no change — the live bundle is this commit's, already recorded/);
  assert.equal(again.calls.filter((x) => x.method === 'POST').length, 0);

  // without Supabase's versions «no change» can't be told from «deployed»: the exit code decides, as before
  const blind = cli({ deployments: [] });
  assert.equal(await blind.go(['check'], { FN: 'woo-sync', SUPABASE_ACCESS_TOKEN: '' }), 0);
  assert.equal(await blind.go(['record', 'woo-sync', '0'], { SUPABASE_ACCESS_TOKEN: '' }), 0);
  assert.match(blind.out.at(-1), /^woo-sync: deploy record written \(main @ a{7}\)$/);
});

test('record from the CLI: a new version writes the commit, branch and version of the run', async () => {
  const world = { deployments: [], functions: { 'woo-sync': { version: 133, updated_at: 1 } } };
  const c = cli(world);
  assert.equal(await c.go(['check'], { FN: 'woo-sync' }), 0);
  world.functions['woo-sync'] = { version: 134, updated_at: 2 };
  assert.equal(await c.go(['record', 'woo-sync', '0'], { GITHUB_REF_NAME: 'claude/x' }), 0);
  const post = c.calls.find((x) => x.method === 'POST' && x.path === '/deployments');
  assert.equal(post.body.ref, MAIN_OLD);
  assert.deepEqual(post.body.payload, { function: 'woo-sync', branch: 'claude/x', version: 134 });
  // a failed write is a warning, never a crash
  const bad = cli({ fail: '/deployments', functions: { 'woo-sync': { version: 5, updated_at: 1 } } });
  assert.equal(await bad.go(['record', 'woo-sync', '0']), 2);
  assert.match(bad.err.join('\n'), /^::warning::woo-sync went live, but its deploy record wasn't written/m);
  assert.equal(await cli({}).go(['record', '../etc', '0']), 2);
  assert.equal(await cli({}).go(['check'], { GITHUB_SHA: 'nope', FN: 'woo-sync' }), 2);
});

test('the workflow: guard before the deploy, a record after each function, and the list matches the function folders', () => {
  const yml = readFileSync(new URL('../../.github/workflows/deploy-functions.yml', import.meta.url), 'utf8');
  const options = yml.match(/options: \[([^\]]+)\]/)[1].split(',').map((s) => s.trim());
  const all = yml.match(/ALL_FUNCTIONS: ([^\n]+)/)[1].trim().split(/\s+/);
  assert.deepEqual([...all, 'all'], options);
  for (const fn of all) assert.ok(existsSync(new URL(`../../supabase/functions/${fn}/index.ts`, import.meta.url)), fn);
  assert.match(yml, /deployments: write/);
  assert.match(yml, /pull-requests: read/);
  assert.match(yml, /force:\n\s+description:/);
  assert.match(yml, new RegExp(`PROJECT_REF: ${PROJECT}`));
  const guard = yml.indexOf('node tools/deploy-guard.mjs check');
  const guardEnv = yml.slice(guard, yml.indexOf('- uses: supabase/setup-cli'));
  assert.match(guardEnv, /SUPABASE_ACCESS_TOKEN: \$\{\{ secrets\.SUPABASE_ACCESS_TOKEN \}\}/);
  const deploy = yml.indexOf('supabase functions deploy "$f" --project-ref "$PROJECT_REF" --yes || rc=$?');
  const rec = yml.indexOf('node tools/deploy-guard.mjs record "$f" "$rc"');
  assert.ok(guard > 0 && deploy > guard && rec > deploy, 'check → deploy → record');
});
