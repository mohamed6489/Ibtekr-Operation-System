#!/usr/bin/env bash
# The nightly backup of the system's database (docs/superpowers/plans/2026-12-14-usage-architecture.md decisions 1–6 — Safwat 14 Dec:
# the Free plan keeps no backups at all). Run by the workflow of the private backups repository (its secrets, its releases) from
# that repository's own copy of this file; the source and its tests stay here with the system's code (tools/backup/sync.sh copies).
#
#   dump (supabase db dump: roles · schema · data with auth and storage) → what it leaves out (extras.sql) → check the dump
#   against the live row counts → one archive → encrypt (gpg, AES-256) → open it back and compare → a release in the private
#   repository → delete the releases past their keep → a beat in sync_state «db_backup» (the developer's daily check reads it).
#
# A step that fails stops everything before the upload, and writes «fail_at» / «fail_step» beside the last good beat.
#
# Needs: DATABASE_URL (the Session-pooler connection string), BACKUP_PASSPHRASE (16 characters or more), BACKUP_REPO (owner/name of
# the private repository), GH_TOKEN (may write its releases); BACKUP_KIND (daily | weekly | monthly) and BACKUP_SKIP_DONE (1 = do
# nothing when today's backup is already made — the system's own nightly request and the scheduled slots) are optional. On the PATH:
# supabase, psql, gpg, gh, jq, tar, node. Neither the URL nor the passphrase is ever written to the log or passed as an argument of
# gpg (under GitHub Actions the rewritten link reaches the runner once, as «::add-mask::» lines — the way to have it masked).
set -euo pipefail
umask 077

: "${DATABASE_URL:?DATABASE_URL (the Session-pooler connection string) is required}"
: "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE is required}"
: "${BACKUP_REPO:?BACKUP_REPO (owner/name of the private backups repository) is required}"
: "${GH_TOKEN:?GH_TOKEN is required}"
export GH_TOKEN
say() { echo "backup: $*"; }
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
plan() { node "$here/plan.mjs" "$@"; }
# The link as its owner typed it → one every tool below reads the same way (plan.mjs dbUrl): a password with # / ? or % in it, typed
# over Supabase's «[YOUR-PASSWORD]», breaks the link for the Supabase CLI («failed to parse connection string»). The runner masks a
# secret only as it was typed, so under GitHub Actions the rewritten link and the password are handed to it as values to mask.
DATABASE_URL="$(plan db-url)"; export DATABASE_URL
[ "${GITHUB_ACTIONS:-}" != true ] || plan db-masks
case "$DATABASE_URL" in postgres://*|postgresql://*) ;; *) say "DATABASE_URL is not a postgres:// connection string"; exit 2 ;; esac
[ "${#BACKUP_PASSPHRASE}" -ge 16 ] || { say "BACKUP_PASSPHRASE is shorter than 16 characters"; exit 2; }
[[ "$BACKUP_REPO" =~ ^[A-Za-z0-9._-]+/[A-Za-z0-9._-]+$ ]] || { say "BACKUP_REPO is not owner/name"; exit 2; }
# Supabase shows three connection strings side by side. pg_dump prepares its session (an empty search_path, the timeouts off)
# before the transaction it dumps in, and a pooler in transaction mode (port 6543 — the shared one's or the dedicated one's) keeps
# no session: such a dump could come out with every row in place — the check below would pass it — and names a restore cannot
# resolve. Refused, not tried. The direct connection is IPv6 only on this plan: tried, with a line that says so first.
at="${DATABASE_URL##*@}"; at="${at%%/*}"; at="${at%%\?*}"
case "$at" in
  *.supabase.com:6543|*.supabase.co:6543) say "DATABASE_URL is a transaction-mode pooler's (port 6543) — a dump needs the Session pooler's (port 5432)"; exit 2 ;;
  db.*.supabase.co|db.*.supabase.co:5432) say "note: DATABASE_URL is the direct connection (IPv6 only without the IPv4 add-on) — if «dump» cannot connect, use the Session pooler's" ;;
esac

work="$(mktemp -d -t ib-backup-work-XXXXXX)"; export GNUPGHOME="$work/gnupg"; mkdir -m 700 "$GNUPGHOME"
step="start"; done_ok=0

# the beat the system reads; a failure keeps the last good one and adds where it stopped (never the error's text)
beat_fail() {
  printf '%s\n' "insert into public.sync_state (key, value, updated_at) values ('db_backup', jsonb_build_object('fail_at', now(), 'fail_step', :'step'), now())" \
    "on conflict (key) do update set value = public.sync_state.value || excluded.value, updated_at = now();" > "$work/beat.sql"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -v step="$step" -f "$work/beat.sql" >/dev/null 2>&1 || true
}
finish() {
  rc=$?
  if [ "$done_ok" != 1 ]; then say "FAILED at «$step»"; beat_fail; [ "$rc" != 0 ] || rc=1; fi
  if command -v gpgconf >/dev/null 2>&1; then gpgconf --kill gpg-agent >/dev/null 2>&1 || true; fi
  rm -rf "$work"
  exit "$rc"
}
trap finish EXIT

day="$(plan day)"; kind="$(plan kind "$day" "${BACKUP_KIND:-}")"; tag="$kind-$day"; exclude="$(plan exclude)"
say "$tag"

# GitHub's scheduler started none of the workflow's slots (15 Dec 2026), so the operation system asks for the night's run itself and
# asks again when no backup came of it (supabase/functions/_shared/backup-start.js); the slots stay as a second door. Each of them
# is handed BACKUP_SKIP_DONE=1: a run that finds today's backup in the releases AND the system's beat saying so does nothing.
# Either answer missing — or unreadable — and the backup is made (again): one too many, never one too few. «Run workflow» by hand
# never sets it: a run asked for by a person always makes a fresh backup.
if [ "${BACKUP_SKIP_DONE:-}" = 1 ]; then
  have="$(gh release view "$tag" --repo "$BACKUP_REPO" --json assets --jq '[.assets[] | select(.state == "uploaded" and .size > 0)] | length' 2>/dev/null || true)"
  case "$have" in ''|*[!0-9]*) have=0 ;; esac
  printf '%s\n' "select coalesce((select (value ->> 'tag') = :'tag' and (value ->> 'ok') = 'true' from public.sync_state where key = 'db_backup'), false);" > "$work/done.sql"
  told="$(psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -qAt -v tag="$tag" -f "$work/done.sql" 2>/dev/null || true)"
  if [ "$have" -ge 1 ] && [ "$told" = t ]; then done_ok=1; say "$tag is already made (in the releases, and the system's beat says so) — nothing to do"; exit 0; fi
fi

step="dump"
supabase db dump --db-url "$DATABASE_URL" -f "$work/roles.sql" --role-only
supabase db dump --db-url "$DATABASE_URL" -f "$work/schema.sql"
supabase db dump --db-url "$DATABASE_URL" -f "$work/data.sql" --data-only --use-copy -x "$exclude"
raw=0 # the bytes the dump pulled out of the database = what this run cost of the plan's egress (the usage meter adds it to its estimate)
for f in roles.sql schema.sql data.sql; do [ -s "$work/$f" ] || { say "$f came back empty"; exit 1; }; raw=$((raw + $(stat -c %s "$work/$f"))); done
grep -qi 'create table' "$work/schema.sql" || { say "schema.sql holds no table"; exit 1; }

step="extras" # not fatal: the repository's migrations create these too
extras=true
psql "$DATABASE_URL" -qAt -f "$here/extras.sql" > "$work/extras.sql" 2>/dev/null || extras=false
grep -q '^create policy' "$work/extras.sql" || extras=false

step="check"
plan counts-sql > "$work/counts.sql"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -qAt -f "$work/counts.sql" > "$work/counts.json"
plan check "$work/data.sql" "$work/counts.json" > "$work/check.json"

step="pack"
# which commit of the system's repository this copy of the script came from (sync.sh wrote it), else the checkout it runs in
commit="$(jq -r '.commit // empty' "$here/SOURCE.json" 2>/dev/null || true)"
[ -n "$commit" ] || commit="$(git -C "$here" rev-parse HEAD 2>/dev/null || echo unknown)"
cli="$(supabase --version 2>/dev/null | head -1 || echo unknown)"
sum() { sha256sum "$1" | cut -d' ' -f1; }
jq -n --arg at "$(date -u +%Y-%m-%dT%H:%M:%SZ)" --arg kind "$kind" --arg tag "$tag" --arg day "$day" --arg commit "$commit" --arg cli "$cli" \
  --arg exclude "$exclude" --argjson extras "$extras" --argjson raw "$raw" --slurpfile check "$work/check.json" \
  --arg roles "$(sum "$work/roles.sql")" --arg schema "$(sum "$work/schema.sql")" --arg data "$(sum "$work/data.sql")" --arg ex "$(sum "$work/extras.sql")" \
  '{ at: $at, kind: $kind, tag: $tag, day: $day, system_commit: $commit, supabase_cli: $cli, rows_left_out_of: ($exclude | split(",")), extras: $extras,
     raw_bytes: $raw, tables: $check[0].tables, rows_total: $check[0].total, rows: $check[0].rows,
     sha256: { "roles.sql": $roles, "schema.sql": $schema, "data.sql": $data, "extras.sql": $ex } }' > "$work/MANIFEST.json"
plain="$work/ibtekr-db-$tag.tar.gz"; enc="$plain.gpg"
tar -C "$work" -czf "$plain" roles.sql schema.sql data.sql extras.sql MANIFEST.json
sha="$(sum "$plain")"

step="encrypt" # the passphrase reaches gpg on a pipe — never in its arguments
gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-file <(printf '%s' "$BACKUP_PASSPHRASE") \
  --symmetric --cipher-algo AES256 --s2k-mode 3 --s2k-digest-algo SHA512 --s2k-count 65011712 --compress-algo none -o "$enc" "$plain"
step="verify" # a backup nobody can open is no backup: the encrypted file is opened back and compared
back="$(gpg --batch --quiet --pinentry-mode loopback --passphrase-file <(printf '%s' "$BACKUP_PASSPHRASE") --decrypt "$enc" | sha256sum | cut -d' ' -f1)"
[ "$back" = "$sha" ] || { say "the encrypted file does not open back to the same archive"; exit 1; }
bytes="$(stat -c %s "$enc")"; tables="$(jq -r .tables "$work/check.json")"; rows="$(jq -r .total "$work/check.json")"

step="upload"
notes="$(printf '%s\n' "النسخة الاحتياطية — $day ($kind)" "" "- الحجم: $bytes بايت (متشفّرة)" "- الجداول: $tables · الصفوف: $rows" "- sha256 قبل التشفير: $sha" "- كود السيستم: $commit" "" "الاسترجاع: tools/backup/README.md في ريبو السيستم.")"
if gh release view "$tag" --repo "$BACKUP_REPO" >/dev/null 2>&1; then
  gh release upload "$tag" "$enc" --repo "$BACKUP_REPO" --clobber
  gh release edit "$tag" --repo "$BACKUP_REPO" --notes "$notes" >/dev/null
else
  gh release create "$tag" "$enc" --repo "$BACKUP_REPO" --title "$tag" --notes "$notes"
fi

step="prune" # not fatal: the new backup is already safe
if old="$(gh release list --repo "$BACKUP_REPO" --limit 400 --json tagName --jq '.[].tagName' | plan prune)"; then
  for t in $old; do gh release delete "$t" --repo "$BACKUP_REPO" --cleanup-tag --yes >/dev/null 2>&1 && say "removed $t" || say "could not remove $t"; done
else say "the old releases were not read — none removed"; fi

step="beat"
jq -n --arg kind "$kind" --arg tag "$tag" --arg sha "$sha" --arg script "${commit:0:12}" --argjson bytes "$bytes" --argjson raw "$raw" --argjson tables "$tables" --argjson rows "$rows" --argjson extras "$extras" \
  '{ ok: true, kind: $kind, tag: $tag, bytes: $bytes, raw_bytes: $raw, tables: $tables, rows: $rows, extras: $extras, sha256: $sha, script: $script, fail_at: null, fail_step: null }' > "$work/beat.json"
printf '%s\n' "insert into public.sync_state (key, value, updated_at) values ('db_backup', jsonb_build_object('at', now()) || :'beat'::jsonb, now())" \
  "on conflict (key) do update set value = excluded.value, updated_at = now();" > "$work/beat.sql"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -v beat="$(cat "$work/beat.json")" -f "$work/beat.sql" >/dev/null

done_ok=1
say "$tag · $bytes bytes encrypted ($raw pulled from the database) · $tables tables · $rows rows · uploaded"
