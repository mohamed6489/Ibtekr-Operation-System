#!/usr/bin/env bash
# Runs the blog bridge on a real, throwaway WordPress (SQLite, php -S) with a stand-in for WPML, and checks what it leaves on the site.
#   bash tools/wordpress/test/run.sh [another-bridge.php]     needs php (sqlite3, mbstring, xml), curl, zip, unzip, node
# Three sites, one for each way the file can be there: «mu» (the file in mu-plugins), «zip» (the plugin pack.sh makes, installed and switched
# on by WordPress itself) and «both» (the loader keeps quiet, so the site does not fall). CASE=zip runs one of them.
# It never touches the real site. It is not part of CI (it downloads WordPress): run it before a new version of the file is handed out.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
bridge=${1:-$here/../ibtekr-blog-bridge.php}
version=${WP_VERSION:-7.1.5} # the live site's, 28 Dec
port=${PORT:-8099}
cache=${WP_CACHE:-${TMPDIR:-/tmp}/ibtekr-wp-cache}
mkdir -p "$cache"
get() { [ -s "$cache/$2" ] || curl -sSf -m 180 -o "$cache/$2" "https://downloads.wordpress.org/$1"; }
get "release/wordpress-$version.zip" "wordpress-$version.zip"
get plugin/sqlite-database-integration.zip sqlite.zip

work=$(mktemp -d)
server=''
trap '[ -n "$server" ] && kill "$server" 2>/dev/null; rm -rf "$work"' EXIT
if [ -z "${CASE:-}" ]; then # the three sites side by side, then what each one said
  pids=''; n=0; bad=0
  for c in mu zip both; do CASE=$c PORT=$((port + n)) bash "$0" "$bridge" > "$work/$c.log" 2>&1 & pids="$pids $!"; n=$((n + 1)); done
  for p in $pids; do wait "$p" || bad=1; done
  for c in mu zip both; do echo "=== $c"; cat "$work/$c.log"; done
  exit $bad
fi
unzip -q "$cache/wordpress-$version.zip" -d "$work"
site=$work/wordpress
mu=$site/wp-content/mu-plugins
mkdir -p "$mu"
unzip -q "$cache/sqlite.zip" -d "$mu"
sqlite=$mu/sqlite-database-integration
sed -e "s#{SQLITE_IMPLEMENTATION_FOLDER_PATH}#$sqlite#" -e "s#{SQLITE_PLUGIN}#sqlite-database-integration/load.php#" "$sqlite/db.copy" > "$site/wp-content/db.php"
cp "$here/wpml-stand-in.php" "$mu/00-wpml-stand-in.php"
[ "$CASE" = zip ] || cp "$bridge" "$mu/ibtekr-blog-bridge.php"
[ "$CASE" = mu ] || BRIDGE=$bridge bash "$here/../pack.sh" "$work/plugin.zip" >/dev/null

cat > "$site/wp-config.php" <<PHP
<?php
foreach (['DB_NAME' => 'local', 'DB_USER' => '', 'DB_PASSWORD' => '', 'DB_HOST' => '', 'DB_CHARSET' => 'utf8mb4', 'DB_COLLATE' => ''] as \$k => \$v) define(\$k, \$v);
foreach (['AUTH_KEY', 'SECURE_AUTH_KEY', 'LOGGED_IN_KEY', 'NONCE_KEY', 'AUTH_SALT', 'SECURE_AUTH_SALT', 'LOGGED_IN_SALT', 'NONCE_SALT'] as \$k) define(\$k, 'throwaway-' . \$k);
\$table_prefix = 'wp_';
define('WP_ENVIRONMENT_TYPE', 'local'); define('WP_DEBUG', true); define('WP_DEBUG_LOG', '$work/php.log'); define('WP_DEBUG_DISPLAY', false);
define('WP_HTTP_BLOCK_EXTERNAL', true); define('DISABLE_WP_CRON', true); define('AUTOMATIC_UPDATER_DISABLED', true);
define('WP_HOME', 'http://127.0.0.1:$port'); define('WP_SITEURL', 'http://127.0.0.1:$port');
if (!defined('ABSPATH')) define('ABSPATH', __DIR__ . '/');
require_once ABSPATH . 'wp-settings.php';
PHP
cat > "$work/router.php" <<'PHP'
<?php
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if ($path !== '/' && is_file($_SERVER['DOCUMENT_ROOT'] . $path)) return false;
$_SERVER['SCRIPT_NAME'] = $_SERVER['PHP_SELF'] = '/index.php';
require $_SERVER['DOCUMENT_ROOT'] . '/index.php';
PHP
php "$here/setup.php" "$site" >/dev/null 2>&1
php "$here/setup.php" "$site" > "$work/keys.json"
[ "$CASE" = mu ] || php "$here/install.php" "$site" "$work/plugin.zip" 2>&1 >/dev/null | tail -1
php -S "127.0.0.1:$port" -t "$site" "$work/router.php" >"$work/server.log" 2>&1 &
server=$!
for _ in $(seq 40); do curl -s --noproxy '*' -o /dev/null -m 5 "http://127.0.0.1:$port/wp-json/" && break; done
KEYS="$work/keys.json" BASE="http://127.0.0.1:$port/wp-json" node "$here/bridge.mjs" || { code=$?; grep -vE "^\[.*\] *$" "$work/php.log" 2>/dev/null | grep -iE "bridge|fatal" | tail -5; exit $code; }
if grep -qE "ibtekr-blog-bridge" "$work/php.log" 2>/dev/null; then echo "PHP notices from the bridge:"; grep "ibtekr-blog-bridge" "$work/php.log" | sort | uniq -c | head; exit 1; fi
