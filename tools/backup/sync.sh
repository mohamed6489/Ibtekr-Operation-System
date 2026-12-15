#!/usr/bin/env bash
# Copies the backup's files into a checkout of the private backups repository (docs/superpowers/plans/2026-12-14-usage-architecture.md
# decision 1): that repository runs its own copy, so no code from this public repository ever runs with the database's secrets.
# This directory stays the source — the script, its decisions and their tests — and after any change here this is run again and
# the copy committed there.
#
#   bash tools/backup/sync.sh /path/to/ibtekr-backups
#
# Writes there: tools/backup/{backup.sh, plan.mjs, extras.sql, README.md, SOURCE.json}, .github/workflows/backup.yml and README.md.
# SOURCE.json says which commit of this repository the copy came from and each file's sha256.
set -euo pipefail

to="${1:?the path of the checkout of the private backups repository}"
[ -d "$to/.git" ] || { echo "sync: $to is not a git checkout" >&2; exit 2; }
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
[ "$(cd "$to" && pwd)" != "$(git -C "$here" rev-parse --show-toplevel)" ] || { echo "sync: that is this repository" >&2; exit 2; }

# source (under tools/backup) → where it lives in the private repository
pairs=(
  "backup.sh:tools/backup/backup.sh"
  "plan.mjs:tools/backup/plan.mjs"
  "extras.sql:tools/backup/extras.sql"
  "README.md:tools/backup/README.md"
  "repo/backup.yml:.github/workflows/backup.yml"
  "repo/README.md:README.md"
)
files='{}'
for p in "${pairs[@]}"; do
  src="${p%%:*}"; dst="${p#*:}"
  mode=644; [ "$src" = "backup.sh" ] && mode=755
  install -D -m "$mode" "$here/$src" "$to/$dst"
  files="$(jq -c --arg k "$dst" --arg v "$(sha256sum "$here/$src" | cut -d' ' -f1)" '. + { ($k): $v }' <<<"$files")"
done
commit="$(git -C "$here" rev-parse HEAD)"
dirty=false; [ -z "$(git -C "$here" status --porcelain -- .)" ] || dirty=true
jq -n --arg commit "$commit" --argjson dirty "$dirty" --argjson files "$files" \
  '{ source: "the system repository — tools/backup", commit: $commit, uncommitted_changes: $dirty, files: $files }' > "$to/tools/backup/SOURCE.json"
note=""; [ "$dirty" = false ] || note=" (with uncommitted changes)"
echo "sync: ${#pairs[@]} files from ${commit:0:12}$note → $to"
