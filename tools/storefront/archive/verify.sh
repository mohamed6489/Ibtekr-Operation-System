#!/usr/bin/env bash
# Does the archive of the old site open? (package storefront-0, output 5). On a machine that is not the site, with the files take.sh
# made: their checksums, then a trial restore — the whole database into an empty scratch MariaDB with every table's rows held
# against the count taken on the site, and a sample of the pictures taken out and compared with the list made there.
#
#   DB="mariadb -h127.0.0.1 -P3306 -uroot" bash verify.sh <folder> [how many pictures, 40]
#
# Prints counts only. The scratch database (old_site_trial) must not exist before; it and every opened file are removed at the end.
set -euo pipefail
umask 077
cd "${1:?verify: the archive\'s folder is required}"; sample="${2:-40}"; db="${DB:-mariadb}"; name=old_site_trial; made=0
if [ -z "${ARCHIVE_PASSPHRASE:-}" ]; then read -rsp "passphrase: " ARCHIVE_PASSPHRASE; echo; fi
work="$(mktemp -d)"
finish() { rc=$?; [ "$made" = 0 ] || $db -e "drop database $name" || true; rm -rf "$work"; [ "$rc" = 0 ] || echo "verify: FAILED"; exit "$rc"; }
trap finish EXIT
open() { gpg --batch --quiet --pinentry-mode loopback --passphrase-file <(printf '%s' "$ARCHIVE_PASSPHRASE") --decrypt; }

# each check on its own line: the first command of an «a && b» may fail without stopping the script
sha256sum --quiet -c SHA256SUMS
echo "verify: checksums $(wc -l < SHA256SUMS) / $(wc -l < SHA256SUMS)"
main="$(ls old-site-*.tar.gz.gpg 2>/dev/null | tail -1 || true)"
if [ -n "$main" ]; then
  open < "$main" | tar -C "$work" -xzf -
  (cd "$work"; sha256sum --quiet -c MANIFEST.sha256)
  echo "verify: files inside $(wc -l < "$work/MANIFEST.sha256") / $(wc -l < "$work/MANIFEST.sha256")"
  $db -e "create database $name character set utf8mb4"; made=1
  $db "$name" < "$work/db.sql"
  $db "$name" --skip-column-names < "$work/count.sql" > "$work/rows-back.tsv"
  # a table nobody touched has exactly the site's rows. One the open shop changed during the copy has a number between the count
  # before it and the count after it (or as far again on either side: rows come and go)
  (cd "$work"; awk -F'\t' 'FILENAME == "rows-before.tsv" { b[$1] = $2; next } FILENAME == "rows-after.tsv" { a[$1] = $2; next }
    { known = ($1 in b) && ($1 in a); lo = b[$1] + 0; hi = a[$1] + 0; if (lo > hi) { t = lo; lo = hi; hi = t } d = hi - lo; n++; rows += $2
      if (!known || $2 < lo - d || $2 > hi + d) { bad++; if (bad <= 20) print "  " $1 ": restored " $2 ", on the site " b[$1] " then " a[$1] } else if (d) moved++ }
    END { if (n != length(b) || n != length(a)) bad++
      if (bad) { print "verify: the restored tables do not match the site"; exit 1 }
      print "verify: restored " n " tables · " rows " rows — " n - moved " exactly as on the site" (moved ? ", " moved " changed by the open shop during the copy" : "") }' rows-before.tsv rows-after.tsv rows-back.tsv)
fi
list="$(ls uploads-*.sha256.gpg 2>/dev/null | tail -1 || true)"
if [ -n "$list" ]; then
  open < "$list" > "$work/all.sha256"; shuf -n "$sample" "$work/all.sha256" > "$work/some.sha256"; mkdir "$work/up"
  sed -E 's#^[0-9a-f]+ [ *]\./#uploads/#' "$work/some.sha256" > "$work/names"
  cat uploads-*.tar.gpg.[0-9]* | open | tar -C "$work/up" -xf - --verbatim-files-from -T "$work/names" # reads every part to its end
  (cd "$work/up/uploads"; sha256sum --quiet -c "$work/some.sha256")
  echo "verify: pictures $(wc -l < "$work/some.sha256") of $(wc -l < "$work/all.sha256") taken out, all the same"
fi
[ -n "$main$list" ] || { echo "verify: no archive here"; exit 1; }
