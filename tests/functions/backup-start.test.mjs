// The system starts its own nightly backup (docs/superpowers/plans/2026-12-14-usage-architecture.md decisions 15–16 — 15 Dec 2026):
// GitHub's scheduler started none of the backup's runs in the private repository, so notify asks for the night's backup itself —
// inside Cairo's quiet hours, only while that day's backup is not made, a few times a gap apart, with the key and the repository
// the admin saved. What a try came to is kept as a word. These are the decisions; the request itself is notify's (its Deno tests).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { START, START_API, START_REF, START_SECRET, START_STATE, START_WORDS, START_WORKFLOW, inWindow, linkOf, madeOn, startBegin, startEnd, startPlan, startRequest, startResult } from '../../supabase/functions/_shared/backup-start.js';
import { SECRET_FIELDS } from '../../supabase/functions/_shared/settings-link.js';
import { cairoParts } from '../../supabase/functions/_shared/mkt-publish.js';

const DAY = '2026-12-16';
const beat = (tag, more = {}) => ({ at: DAY + 'T00:19:00Z', ok: true, kind: tag.split('-')[0], tag, bytes: 4000000, raw_bytes: 34000000, fail_at: null, fail_step: null, ...more });
const at = (time, day = DAY) => ({ day, time });
const ms = (iso) => Date.parse(iso);
const KEY = 'github_pat_' + 'A1b2C3d4E5f6G7h8I9j0_K1l2M3n4';

test('the hours: from 02:15 to 08:00 on Cairo\'s clock — the night\'s quiet hours, off the top of the hour, done before the team\'s day', () => {
  assert.deepEqual({ from: START.from, to: START.to }, { from: '02:15', to: '08:00' });
  for (const t of ['02:15', '02:30', '05:00', '07:45', '07:59']) assert.equal(inWindow(t), true, t);
  for (const t of ['00:00', '02:00', '02:14', '08:00', '08:15', '13:00', '23:59']) assert.equal(inWindow(t), false, t);
  for (const t of ['', null, undefined, '2:15', '0215', '02:15:00', 'abc', 215]) assert.equal(inWindow(t), false, String(t));
  // notify's 15-minute ticks: 23 of the day's 96 fall inside
  let n = 0; for (let m = 0; m < 1440; m += 15) if (inWindow(String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'))) n++;
  assert.equal(n, 23);
});

test('the hours are Cairo\'s in winter and in summer time: 00:15 UTC in December and 23:15 UTC the evening before in July are both 02:15 of the backup\'s day', () => {
  const winter = cairoParts(ms('2026-12-16T00:15:00Z')); assert.deepEqual(winter, { day: '2026-12-16', time: '02:15' }); assert.equal(inWindow(winter.time), true);
  const summer = cairoParts(ms('2026-07-14T23:15:00Z')); assert.deepEqual(summer, { day: '2026-07-15', time: '02:15' }); assert.equal(inWindow(summer.time), true);
  assert.equal(inWindow(cairoParts(ms('2026-12-16T06:00:00Z')).time), false, '08:00 Cairo: the hours are over');
  assert.equal(inWindow(cairoParts(ms('2026-12-15T22:15:00Z')).time), false, '00:15 Cairo: not yet');
});

test('made: the backup\'s own rule — a good beat whose tag is that day\'s (daily, weekly or monthly); yesterday\'s, a beat without ok, or anything of another shape is not', () => {
  for (const kind of ['daily', 'weekly', 'monthly']) assert.equal(madeOn(beat(kind + '-' + DAY), DAY), true, kind);
  assert.equal(madeOn(beat('daily-2026-12-15'), DAY), false, 'yesterday\'s');
  assert.equal(madeOn(beat('daily-' + DAY, { ok: false }), DAY), false);
  assert.equal(madeOn(beat('daily-' + DAY, { ok: 'true' }), DAY), false, 'ok is the boolean the script writes');
  // a failed run keeps the last good beat and adds where it stopped: yesterday's tag stays yesterday's
  assert.equal(madeOn(beat('daily-2026-12-15', { fail_at: DAY + 'T00:20:00Z', fail_step: 'dump' }), DAY), false);
  for (const odd of [null, undefined, {}, [], 'daily-' + DAY, { ok: true }, { ok: true, tag: DAY }, { ok: true, tag: 'x-' + DAY }, { ok: true, tag: 'daily-' + DAY + '-2' }, { ok: true, tag: 7 }]) assert.equal(madeOn(odd, DAY), false, JSON.stringify(odd));
  assert.equal(madeOn(beat('daily-' + DAY), ''), false); assert.equal(madeOn(beat('daily-' + DAY), '16-12-2026'), false);
});

test('the plan: outside the hours nothing; made = nothing; the first tick inside the hours with no backup = ask', () => {
  const now = ms(DAY + 'T00:15:00Z');
  assert.deepEqual(startPlan(at('02:00'), now, null, null), { go: false, why: 'window' });
  assert.deepEqual(startPlan(at('08:00'), now, null, null), { go: false, why: 'window' });
  assert.deepEqual(startPlan(at('02:15', ''), now, null, null), { go: false, why: 'window' }, 'no day = no plan');
  assert.deepEqual(startPlan(null, now, null, null), { go: false, why: 'window' });
  assert.deepEqual(startPlan(at('02:15'), now, beat('daily-' + DAY), null), { go: false, why: 'made' });
  assert.deepEqual(startPlan(at('02:15'), now, beat('daily-2026-12-15'), null), { go: true, why: 'due' }, 'yesterday\'s backup is not tonight\'s');
  assert.deepEqual(startPlan(at('02:15'), now, null, null), { go: true, why: 'due' }, 'no beat at all');
  // made wins over everything kept: a backup somebody ran by hand, or GitHub's own schedule if it ever fires
  assert.deepEqual(startPlan(at('03:15'), now, beat('weekly-' + DAY), { day: DAY, tries: 1, last_at: DAY + 'T00:15:00Z', status: 'bad_key' }), { go: false, why: 'made' });
});

test('the plan: a try that did not end in a backup is repeated after the gap, and the night has four tries; yesterday\'s count is not tonight\'s', () => {
  assert.deepEqual({ gap: START.gap_min, tries: START.tries }, { gap: 50, tries: 4 });
  const kept = (tries, last, status = 'started', day = DAY) => ({ day, tries, last_at: last, status });
  const t0 = DAY + 'T00:15:00.000Z';
  assert.deepEqual(startPlan(at('02:30'), ms(DAY + 'T00:30:00Z'), null, kept(1, t0)), { go: false, why: 'waiting' }, '15 minutes later: the run is still going');
  assert.deepEqual(startPlan(at('03:00'), ms(DAY + 'T01:00:00Z'), null, kept(1, t0)), { go: false, why: 'waiting' }, '45 minutes: not yet');
  assert.deepEqual(startPlan(at('03:15'), ms(DAY + 'T01:15:00Z'), null, kept(1, t0)), { go: true, why: 'due' }, 'an hour later and still no backup');
  assert.deepEqual(startPlan(at('03:15'), ms(DAY + 'T01:05:00Z'), null, kept(1, t0)), { go: true, why: 'due' }, 'exactly the gap');
  assert.deepEqual(startPlan(at('06:15'), ms(DAY + 'T04:15:00Z'), null, kept(4, DAY + 'T03:15:00Z')), { go: false, why: 'tried' });
  assert.deepEqual(startPlan(at('06:15'), ms(DAY + 'T04:15:00Z'), null, kept(9, DAY + 'T03:15:00Z')), { go: false, why: 'tried' });
  // a word that is not «started» waits the same gap: an unlinked key is not asked for at every tick
  for (const w of ['no_key', 'no_repo', 'bad_key', 'forbidden', 'not_found', 'refused', 'failed', 'asking']) assert.equal(startPlan(at('02:30'), ms(DAY + 'T00:30:00Z'), null, kept(1, t0, w)).why, 'waiting', w);
  // a new day starts again, whatever last night came to
  assert.deepEqual(startPlan(at('02:15'), ms(DAY + 'T00:15:00Z'), null, kept(4, '2026-12-15T03:15:00Z', 'bad_key', '2026-12-15')), { go: true, why: 'due' });
  // a kept time that cannot be read does not hold the night back; one in the future (a clock moved) waits
  assert.equal(startPlan(at('02:30'), ms(DAY + 'T00:30:00Z'), null, kept(1, 'yesterday')).go, true);
  assert.equal(startPlan(at('02:30'), ms(DAY + 'T00:30:00Z'), null, kept(1, DAY + 'T05:00:00Z')).why, 'waiting');
  // the whole night with GitHub taking every request and no backup coming: 02:15, 03:15, 04:15, 05:15 — and no more
  let state = null; const asked = [];
  for (let m = 135; m < 480; m += 15) {
    const time = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); const now = ms(DAY + 'T00:00:00Z') + (m - 120) * 60000;
    if (startPlan(at(time), now, beat('daily-2026-12-15'), state).go) { state = startEnd(startBegin(state, DAY, new Date(now).toISOString()), 'started', 204); asked.push(time); }
  }
  assert.deepEqual(asked, ['02:15', '03:15', '04:15', '05:15']); assert.equal(state.tries, 4);
});

test('the link: the key and the repository the admin saved in «الربط بالمنصات › GitHub» — a missing or odd key is no_key, a missing or odd repository no_repo', () => {
  assert.equal(START_SECRET, 'github');
  assert.deepEqual(linkOf({ key: KEY, repo: 'some-owner/ops-backups' }), { key: KEY, repo: 'some-owner/ops-backups' });
  assert.deepEqual(linkOf({ key: '  ' + KEY + ' ', repo: ' some-owner/ops.backups_2 ' }), { key: KEY, repo: 'some-owner/ops.backups_2' });
  for (const s of [null, undefined, 'x', [], {}, { repo: 'o/r' }, { key: '', repo: 'o/r' }, { key: 'sk-ant-' + 'a'.repeat(30), repo: 'o/r' }, { key: 'ghp_' + 'a'.repeat(36), repo: 'o/r' }, { key: KEY + '\r\nX-Evil: 1', repo: 'o/r' }, { key: KEY + ' x', repo: 'o/r' }, { key: 7, repo: 'o/r' }])
    assert.deepEqual(linkOf(s), { error: 'no_key' }, JSON.stringify(s));
  for (const repo of [undefined, '', 'ops-backups', 'o/r/x', '/r', 'o/', 'o/..', 'o/.', '-o/r', 'o o/r', 'o/r r', 'o/r?x=1', 'o/r#x', 'https://github.com/o/r', '../o/r', 'o%2Fr', 'o/r\nx', 'o\n/r', 7, 'a'.repeat(40) + '/r'])
    assert.deepEqual(linkOf({ key: KEY, repo }), { error: 'no_repo' }, JSON.stringify(repo));
  // the key the settings page accepts is the key this accepts (one rule, two places)
  assert.equal(SECRET_FIELDS.github.key.re.test(KEY), true); assert.equal(SECRET_FIELDS.github.key.re.test('sk-ant-' + 'a'.repeat(30)), false);
  // a fine-grained token only: a classic one cannot be held to the one repository and the one permission
  assert.equal(SECRET_FIELDS.github.key.re.test('ghp_' + 'a'.repeat(36)), false);
  assert.equal(SECRET_FIELDS.github.repo.re.test('some-owner/ops-backups'), true);
});

test('the request: GitHub\'s workflow dispatch for the backup\'s workflow on the default branch, marked as the system\'s — the key in its header only, the host never the saved text\'s', () => {
  const r = startRequest(linkOf({ key: KEY, repo: 'some-owner/ops-backups' }));
  assert.equal(r.url, 'https://api.github.com/repos/some-owner/ops-backups/actions/workflows/backup.yml/dispatches');
  assert.equal(r.method, 'POST');
  assert.deepEqual(JSON.parse(r.body), { ref: 'main', inputs: { auto: 'true' } });
  assert.equal(r.headers.Authorization, 'Bearer ' + KEY); assert.equal(r.headers.Accept, 'application/vnd.github+json'); assert.ok(r.headers['User-Agent']);
  // the API version GitHub named «most recent» on 15 Dec 2026 (the one before it is deprecated, sunset 10 Mar 2028)
  assert.equal(r.headers['X-GitHub-Api-Version'], START_API); assert.equal(START_API, '2026-03-10');
  assert.equal(r.url.includes(KEY), false); assert.equal(r.body.includes(KEY), false);
  assert.deepEqual([START_WORKFLOW, START_REF, START_STATE], ['backup.yml', 'main', 'backup_start']);
  // whatever passes linkOf leaves the address on api.github.com under /repos/<owner>/<name>/
  for (const repo of ['a/b', 'A-1/b.c_d-e', 'x/' + 'y'.repeat(100)]) { const u = new URL(startRequest(linkOf({ key: KEY, repo })).url); assert.equal(u.origin, 'https://api.github.com'); assert.equal(u.pathname, '/repos/' + repo + '/actions/workflows/backup.yml/dispatches'); assert.equal(u.search + u.hash, ''); }
});

test('the answer: 204 (any 2xx) = GitHub took the request; 401 the key is refused, 403 it may not, 404 the repository or the workflow is not there for it, 422 refused, anything else failed', () => {
  assert.deepEqual([204, 200, 201].map(startResult), ['started', 'started', 'started']);
  assert.deepEqual([401, 403, 404, 422].map(startResult), ['bad_key', 'forbidden', 'not_found', 'refused']);
  for (const s of [0, 100, 301, 400, 409, 429, 500, 502, 503, NaN, undefined, null, '204x']) assert.equal(startResult(s), 'failed', String(s));
  for (const w of [204, 401, 403, 404, 422, 500].map(startResult).concat(['asking', 'no_key', 'no_repo'])) assert.ok(START_WORDS.includes(w), w);
});

test('what is kept: a try is counted when it begins («asking», before the request) and then holds what it came to — a word and GitHub\'s status, never a text or the key', () => {
  const now = DAY + 'T00:15:02.000Z';
  const b1 = startBegin(null, DAY, now); assert.deepEqual(b1, { day: DAY, tries: 1, last_at: now, status: 'asking' });
  assert.deepEqual(startEnd(b1, 'started', 204), { day: DAY, tries: 1, last_at: now, status: 'started', http: 204 });
  assert.deepEqual(startEnd(b1, 'no_key'), { day: DAY, tries: 1, last_at: now, status: 'no_key' }, 'no request went out: no status');
  const b2 = startBegin(startEnd(b1, 'bad_key', 401), DAY, DAY + 'T01:15:00.000Z'); assert.equal(b2.tries, 2); assert.equal(b2.status, 'asking');
  assert.equal(startBegin({ day: '2026-12-15', tries: 4, last_at: '2026-12-15T03:15:00Z', status: 'failed' }, DAY, now).tries, 1, 'a new day');
  for (const odd of [undefined, 'x', [], { day: DAY }, { day: DAY, tries: 'x' }, { day: DAY, tries: -3 }]) assert.equal(startBegin(odd, DAY, now).tries, 1, JSON.stringify(odd));
  assert.equal(startBegin({ day: DAY, tries: 2.9 }, DAY, now).tries, 3);
  // an outcome is one of the words: an error's text handed in by mistake is never kept, nor «asking» as an end
  assert.equal(startEnd(b1, 'TypeError: fetch failed github_pat_x').status, 'failed'); assert.equal(startEnd(b1, 'asking').status, 'failed');
  assert.deepEqual(Object.keys(startEnd(b1, 'failed', 'oops')), ['day', 'tries', 'last_at', 'status']);
  assert.equal(JSON.stringify(startEnd(startBegin(null, DAY, now), startResult(401), 401)).includes('github_pat_'), false);
});

test('the settings page\'s GitHub card says what the key is for and how to make it: a fine-grained token on the backups repository alone, with «Actions: Read and write»', () => {
  const block = readFileSync(new URL('../../app/js/blocks/17-page-settings.js', import.meta.url), 'utf8');
  assert.match(block, /github: 'النسخة الاحتياطية اليومية — السيستم بيشغّلها كل ليلة بالمفتاح ده'/, 'the card\'s line');
  const how = /\n {4}github: '([^']+)',?\n/.exec(block); // the last entry of KEY_HOWTO ends in «};» or in a comma when a card follows assert.ok(how, 'the card\'s how-to (KEY_HOWTO.github)');
  for (const part of ['Fine-grained tokens', 'Only select repositories', 'Repository permissions', '«Actions» على «Read and write»', 'بيظهر مرة واحدة', 'اسم مخزن النسخ']) assert.ok(how[1].includes(part), part);
  assert.ok(!/classic|repo scope/i.test(how[1]), 'never a token wider than the one repository');
  assert.match(block, /github: \{ key: 'مفتاح GitHub \(Fine-grained token\)', repo: 'مخزن النسخ الاحتياطية \(الحساب\/اسم-المخزن\)' \}/, 'the two fields\' names');
});

