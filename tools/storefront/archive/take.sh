#!/usr/bin/env bash
# The archive of the old site (package storefront-0, output 5 — docs/superpowers/plans/2026-12-28-storefront-0.md; appendix ز of
# the brief). Run over SSH by whoever holds the hosting, inside the WordPress folder. It only reads the site, and writes into the
# folder it is given — a private one, outside public_html:
#
#   bash take.sh lists   <folder>   a few seconds: the lists S0 waits for (plugins, WPCode snippets by name, the child theme's files, Rank
#                                   Math's redirects, the product feeds' addresses, who uses the legacy REST, Dokan's money settings). No code,
#                                   key, password or customer
#   bash take.sh archive <folder>   the lists + the whole database + themes, mu-plugins and the snippets' code, encrypted
#   bash take.sh uploads <folder>   wp-content/uploads, encrypted, in parts of 1.9 GB (needs as much free space as the pictures take)
#
# Then on another machine: verify.sh (the checksums, and a trial restore of the database and of a sample of the files).
set -euo pipefail
umask 077
what="${1:-}"; out="${2:-}"
case "$what" in lists|archive|uploads) ;; *) echo "take: lists | archive | uploads, then a private folder"; exit 2 ;; esac
[ -f wp-config.php ] || { echo "take: run it inside the WordPress folder (wp-config.php is not here)"; exit 2; }
mkdir -p "${out:?take: a private folder is required}"; out="$(cd "$out" && pwd -P)"; here="$(pwd -P)"
case "$out/" in "$here"/*) echo "take: $out is inside the site: anyone could download it. Choose a folder outside public_html"; exit 2 ;; esac
wp="${WP_CLI:-wp}"; run() { $wp --skip-plugins --skip-themes "$@"; } # no plugin's code runs while we read
renice -n 10 -p $$ > /dev/null 2>&1 || true # the shop's visitors come first
# from what the site already knows (no update check, which would write); an older WP-CLI does not know that flag
known() { run "$1" list "--fields=$2" --format=csv --skip-update-check 2> /dev/null || run "$1" list "--fields=$2" --format=csv; }
p="$(run db prefix)"; day="$(date +%Y-%m-%d)"
# tab-separated, a header first, line ends inside a value as \n
table() { run db query "$2" > "$out/lists/$1"; echo "take: $1 — $(($(wc -l < "$out/lists/$1") > 0 ? $(wc -l < "$out/lists/$1") - 1 : 0)) rows"; }
has() { [ -n "$(run db query "show tables like '$p$1'" --skip-column-names)" ]; }

lists() {
  mkdir -p "$out/lists"
  known plugin name,title,status,version,update_version > "$out/lists/plugins.csv"
  { echo "wordpress,$(run core version)"; known theme name,status,version; } > "$out/lists/themes.csv"
  echo "take: plugins.csv — $(($(wc -l < "$out/lists/plugins.csv") - 1)) plugins"
  # names and places only: the code itself goes in the encrypted archive
  table snippets.tsv "select p.ID id, p.post_status status, p.post_title title, p.post_modified changed, length(p.post_content) code_bytes, group_concat(concat(x.taxonomy, '=', t.slug) separator ' ') place from ${p}posts p left join ${p}term_relationships r on r.object_id = p.ID left join ${p}term_taxonomy x on x.term_taxonomy_id = r.term_taxonomy_id left join ${p}terms t on t.term_id = x.term_id where p.post_type = 'wpcode' group by p.ID"
  if has rank_math_redirections; then table redirects.tsv "select id, sources, url_to, header_code, hits, status, updated, last_accessed from ${p}rank_math_redirections"; else echo "take: no redirects table (Rank Math's redirections are off)"; fi
  if has woocommerce_api_keys; then table api-keys.tsv "select key_id, description, permissions, last_access from ${p}woocommerce_api_keys"; fi
  if has wc_webhooks; then table webhooks.tsv "select webhook_id, status, name, topic, api_version, date_modified from ${p}wc_webhooks"; fi
  for o in dokan_selling dokan_withdraw; do run option get "$o" --format=json > "$out/lists/$o.json" 2>/dev/null || rm -f "$out/lists/$o.json"; done
  # the product feeds Google, Meta and TikTok fetch by address: the new site must answer on the same ones
  if [ -d wp-content/uploads/woo-feed ]; then (cd wp-content/uploads && find woo-feed -type f ! -name 'index.*' -printf '%p\t%s\t%TY-%Tm-%Td\n' | sort) > "$out/lists/feeds.tsv"; echo "take: feeds.tsv — $(wc -l < "$out/lists/feeds.tsv") files"; fi
  child="$(run option get stylesheet)"; (cd wp-content/themes/"$child" && find . -type f -size -2M -exec sha256sum {} + | sort -k2) > "$out/lists/child-theme.sha256"
  echo "take: child theme «$child» — $(wc -l < "$out/lists/child-theme.sha256") files"
}
pass() { # typed, never in the command line or the shell's history
  local typed="" again
  command -v gpg > /dev/null || { echo "take: gpg is not on this server, and nothing leaves it unencrypted"; exit 2; }
  if [ -z "${ARCHIVE_PASSPHRASE:-}" ]; then typed=1; read -rsp "passphrase (16 characters or more): " ARCHIVE_PASSPHRASE; echo; fi
  [ "${#ARCHIVE_PASSPHRASE}" -ge 16 ] || { echo "take: the passphrase is shorter than 16 characters"; exit 2; }
  # twice, because it is not shown: a slip of the finger — or the next command of a paste, taken for the answer — would lock the
  # archive with a word nobody knows
  if [ -n "$typed" ]; then read -rsp "the same passphrase again: " again; echo
    [ "$ARCHIVE_PASSPHRASE" = "$again" ] || { echo "take: the two are not the same, so nothing was taken. Run the command again, alone"; exit 2; }; fi
}
lock() { gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-file <(printf '%s' "$ARCHIVE_PASSPHRASE") --symmetric --cipher-algo AES256 --s2k-mode 3 --s2k-digest-algo SHA512 --s2k-count 65011712 --compress-algo none -o "$1"; }
sums() { (cd "$out" && sha256sum ./*.gpg* > SHA256SUMS && cat SHA256SUMS); }

# asked first; the long part then goes on by itself, even if the connection drops: <folder>/take.log tells how it went
[ "$what" = lists ] || { pass; trap '' HUP; exec > >(tee -a "$out/take.log") 2>&1; }
lists
case "$what" in
  archive)
    work="$(mktemp -d "$out/work-XXXXXX")"; trap 'rm -rf "$work"' EXIT
    # what a restore is held against: every table with its rows (counted, not estimated), just before the copy and just after it —
    # the shop stays open meanwhile, and an order or a visit changes some of them
    run db query "select concat('select ''', table_name, ''', count(*) from \`', table_name, '\`;') from information_schema.tables where table_schema = database() and table_type = 'BASE TABLE' order by table_name" --skip-column-names > "$work/count.sql"
    rows() { run db query --skip-column-names < "$work/count.sql" > "$work/rows-$1.tsv"; }
    rows before; run db export "$work/db.sql" --single-transaction --quick --quiet; rows after
    run db query "select ID, post_title, post_status, post_content from ${p}posts where post_type in ('wpcode', 'custom_css')" > "$work/snippets-code.tsv"
    cp -R "$out/lists" "$work/lists"
    mkdir "$work/code"; for d in themes mu-plugins; do [ ! -d "wp-content/$d" ] || cp -R "wp-content/$d" "$work/code/$d"; done
    (cd "$work" && find . -type f ! -name MANIFEST.sha256 -exec sha256sum {} + | sort -k2 > MANIFEST.sha256)
    tar -C "$work" -czf - . | lock "$out/old-site-$day.tar.gz.gpg"
    echo "take: $(wc -l < "$work/rows-after.tsv") tables · $(awk -F'\t' '{s+=$2} END {print s+0}' "$work/rows-after.tsv") rows"; sums ;;
  uploads)
    (cd wp-content/uploads && find . -type f -exec sha256sum {} + | sort -k2) > "$out/uploads.sha256"
    lock "$out/uploads-$day.sha256.gpg" < "$out/uploads.sha256"; echo "take: $(wc -l < "$out/uploads.sha256") files"; rm "$out/uploads.sha256"
    tar -C wp-content -cf - uploads | lock - | split -b "${PART:-1900m}" -d -a 3 - "$out/uploads-$day.tar.gpg."; sums ;;
esac
