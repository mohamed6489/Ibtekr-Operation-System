// The system starts its own nightly backup (docs/superpowers/plans/2026-12-14-usage-architecture.md decisions 15–16 — 15 Dec 2026).
// The backup runs in the private backups repository's workflow (tools/backup). Its `schedule:` lines never started a run there: six
// slots the first night — three of the backup's, three of a no-secrets probe pushed to tell — while the workflow was active and every
// run asked for through the API started at once. So the schedule is not what the backup waits for: every night, inside Cairo's quiet
// hours, notify asks GitHub to start the workflow (the same «Run workflow» request), with the key and the repository the admin saved
// in «الإعدادات › الربط بالمنصات › GitHub». A night whose backup is already made is left alone; a request that did not end in a
// backup is repeated after a gap, a few times; what each try came to is kept in sync_state «backup_start» as a word — the
// developer's morning check tells the owner what to do about it (dev-check.js). Pure: no I/O.
//
// The key needs one permission on that one repository — «Actions: Read and write» (a fine-grained token). It cannot read the
// repository's secrets or its releases, so the database, which holds it, cannot open its own backups with it.

export const START = Object.freeze({ from: '02:15', to: '08:00', gap_min: 50, tries: 4 }); // Cairo's clock; at most `tries` a night, `gap_min` apart (a run may take 30)
export const START_STATE = 'backup_start'; // sync_state: { day, tries, last_at, status, http? }
export const START_SECRET = 'github'; // the saved link: { key, repo }
export const START_WORKFLOW = 'backup.yml';
export const START_REF = 'main'; // the workflow's own copy on the default branch — never a ref somebody typed
// GitHub's REST API version, read from GitHub itself on 15 Dec 2026: «2026-03-10» (most recent) and «2022-11-28» (deprecated since
// 10 Mar 2026, sunset 10 Mar 2028). A version GitHub no longer serves is refused with 400 — kept as «failed», told the next morning
export const START_API = '2026-03-10';
// what a try came to: «asking» is written before the request (a try that died there still counts), the rest after it
export const START_WORDS = Object.freeze(['asking', 'started', 'no_key', 'no_repo', 'bad_key', 'forbidden', 'not_found', 'refused', 'failed']);

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;
const TOKEN = /^github_pat_[A-Za-z0-9_]{20,255}$/; // settings-link.js SECRET_FIELDS.github.key: a fine-grained token — and nothing that could break a header
const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const NAME = /^[A-Za-z0-9_.-]{1,100}$/;

/** Is this Cairo time ('HH:MM') inside the hours the backup may be started in? */
export const inWindow = (time) => TIME.test(String(time)) && String(time) >= START.from && String(time) < START.to;

/** Does the backup's beat (sync_state «db_backup») say that `day`'s backup is made? The script's own rule: a good beat whose tag is that day's. */
export function madeOn(beat, day) {
  return isObj(beat) && beat.ok === true && DAY.test(String(day)) && typeof beat.tag === 'string' && /^(daily|weekly|monthly)-\d{4}-\d{2}-\d{2}$/.test(beat.tag) && beat.tag.endsWith('-' + day);
}

/**
 * Should this tick ask GitHub to start the backup? cairo: { day, time }; nowMs; beat: sync_state «db_backup»; kept: sync_state
 * «backup_start». → { go, why }: 'window' (not the hours) · 'made' · 'tried' (the night's tries are spent) · 'waiting' (the last try
 * is younger than the gap) · 'due'.
 */
export function startPlan(cairo, nowMs, beat, kept) {
  const day = String((cairo && cairo.day) || ''); const time = String((cairo && cairo.time) || '');
  if (!DAY.test(day) || !inWindow(time)) return { go: false, why: 'window' };
  if (madeOn(beat, day)) return { go: false, why: 'made' };
  if (isObj(kept) && kept.day === day) {
    if ((Number(kept.tries) || 0) >= START.tries) return { go: false, why: 'tried' };
    const last = Date.parse(String(kept.last_at || ''));
    if (Number.isFinite(last) && Number(nowMs) - last < START.gap_min * 60000) return { go: false, why: 'waiting' };
  }
  return { go: true, why: 'due' };
}

/** The saved link → { key, repo }, or { error: 'no_key' | 'no_repo' } (nothing saved, or not a GitHub key / not owner/name). */
export function linkOf(secret) {
  const key = isObj(secret) && typeof secret.key === 'string' ? secret.key.trim() : '';
  if (!TOKEN.test(key)) return { error: 'no_key' };
  const parts = (isObj(secret) && typeof secret.repo === 'string' ? secret.repo.trim() : '').split('/');
  if (parts.length !== 2 || !OWNER.test(parts[0]) || !NAME.test(parts[1]) || /^\.+$/.test(parts[1])) return { error: 'no_repo' };
  return { key, repo: parts[0] + '/' + parts[1] };
}

/** The one request: GitHub's «create a workflow dispatch event» for the backup's workflow on the default branch, marked as the system's own (auto = skip a backup already made). The key goes in its header and nowhere else. */
export function startRequest(link) {
  return {
    url: 'https://api.github.com/repos/' + link.repo + '/actions/workflows/' + START_WORKFLOW + '/dispatches',
    method: 'POST',
    headers: { Authorization: 'Bearer ' + link.key, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': START_API, 'User-Agent': 'ops-system-backup', 'Content-Type': 'application/json' },
    body: JSON.stringify({ ref: START_REF, inputs: { auto: 'true' } }),
  };
}

/** GitHub's HTTP status → the word kept: any 2xx = it took the request. */
export function startResult(status) {
  const s = Number(status);
  return s >= 200 && s < 300 ? 'started' : s === 401 ? 'bad_key' : s === 403 ? 'forbidden' : s === 404 ? 'not_found' : s === 422 ? 'refused' : 'failed';
}

/** A try begins: what sync_state «backup_start» holds before the request goes out — the try is counted here (a new day starts the count again). */
export function startBegin(kept, day, now) {
  const tries = isObj(kept) && kept.day === day ? Math.max(0, Math.floor(Number(kept.tries) || 0)) : 0;
  return { day, tries: tries + 1, last_at: now, status: 'asking' };
}

/** The same try with what it came to (and GitHub's HTTP status when there was one) — a word of START_WORDS, never a text. */
export function startEnd(begun, status, http) {
  return { day: begun.day, tries: begun.tries, last_at: begun.last_at, status: START_WORDS.includes(status) && status !== 'asking' ? status : 'failed', ...(Number.isInteger(http) ? { http } : {}) };
}
