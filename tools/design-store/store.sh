#!/usr/bin/env bash
# متجر كامل محلي زي الموقع (ووردبريس + ووكومرس + Dokan) مربوط بقاعدة بيانات عليها كل الـ migrations وبالـ functions الحقيقية
# (woo-webhook و woo-sync و design)، عشان «اعمل تصميمك» يتجرّب من صفحة المنتج لحد السيستم من غير ما نلمس أي موقع. شوف README.md
#
#   store.sh install                 تنزيل وتركيب (مرة واحدة، root على Ubuntu)
#   store.sh up | down               تشغيل / إيقاف
#   store.sh proof [scenario ...]    متصفح حقيقي بيمشي كل الحالات
#   store.sh sync '<json>'           اللي الـ cron بيبعته لـ woo-sync
#   store.sh wp <wp-cli ...>
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; REPO="$(cd "$HERE/../.." && pwd)"
export STORE_DIR="${STORE_DIR:-/tmp/ibtekr-store}" STORE_PG="${STORE_PG:-postgresql://postgres@127.0.0.1:54329}" STORE_DB=ibt_store
S="$STORE_DIR"; HOST=ibtekr.test; FN=localtest.supabase.co; M=/var/lib/ibtekr-store; SOCK="$M/s.sock"
LOCAL="127.0.0.1,localhost,$HOST,.$HOST,$FN"; export NO_PROXY="$LOCAL" no_proxy="$LOCAL"
PSQL=(psql "$STORE_PG/$STORE_DB" -q -v ON_ERROR_STOP=1)
say() { echo "store: $*"; }
die() { echo "store: $*" >&2; exit 1; }

# الأسرار بتتولد وقت التركيب على الجهاز ده بس
load() {
  [ -f "$S/keys" ] || die "not installed yet: store.sh install"
  # shellcheck disable=SC1091
  . "$S/keys"
  local b64='openssl base64 -A' h p
  h=$(printf '{"alg":"HS256","typ":"JWT"}' | $b64 | tr '+/' '-_' | tr -d '='); p=$(printf '{"role":"service_role","iss":"local","exp":4102444800}' | $b64 | tr '+/' '-_' | tr -d '=')
  export SUPABASE_URL="https://$FN" WOO_URL="https://$HOST" WOO_WEBHOOK_SECRET="$HOOK" DESIGN_TRIAL=1 DESIGN_ORIGINS="https://design.$HOST" DESIGN_PAGE="https://design.$HOST" DENO_CERT="$S/cert/ca.pem"
  SUPABASE_SERVICE_ROLE_KEY="$h.$p.$(printf '%s.%s' "$h" "$p" | openssl dgst -sha256 -hmac "$JWT" -binary | $b64 | tr '+/' '-_' | tr -d '=')"; export SUPABASE_SERVICE_ROLE_KEY
}
wp() { php -d memory_limit=1G -d display_errors=stderr -d error_reporting=E_ERROR "$S/wp-cli.phar" --allow-root --path="$S/www" "$@"; }
start() { local n=$1; shift; if [ -f "$S/run/$n.pid" ] && kill -0 "$(cat "$S/run/$n.pid")" 2>/dev/null; then return; fi; nohup "$@" > "$S/run/$n.log" 2>&1 & echo $! > "$S/run/$n.pid"; }

mariadb_up() {
  mariadb -S "$SOCK" -uroot -e 'select 1' >/dev/null 2>&1 && return
  su mysql -s /bin/bash -c "nohup mariadbd --datadir=$M/data --socket=$SOCK --pid-file=$M/pid --port=54406 --bind-address=127.0.0.1 --innodb-flush-log-at-trx-commit=0 > $M/log 2>&1 &"
  for _ in $(seq 20); do mariadb -S "$SOCK" -uroot -e 'select 1' >/dev/null 2>&1 && return; sleep 1; done; die "MariaDB did not start: $M/log"
}

up() {
  load; mkdir -p "$S/run"; mariadb_up
  psql "$STORE_PG/postgres" -Atc 'select 1' >/dev/null 2>&1 || die "no Postgres at STORE_PG ($STORE_PG)"
  cp "$REPO/tools/wp-snippets/ibtekr-design.php" "$S/www/wp-content/themes/ibtekr-child/"
  PHP_CLI_SERVER_WORKERS=6 start php php -d memory_limit=512M -d max_execution_time=60 -S 127.0.0.1:8080 -t "$S/www" "$HERE/router.php"
  printf 'db-uri = "%s"\ndb-schemas = "public"\ndb-anon-role = "anon"\njwt-secret = "%s"\nserver-host = "127.0.0.1"\nserver-port = 9100\n' "$STORE_PG/$STORE_DB" "$JWT" > "$S/run/pgrst.conf"; chmod 600 "$S/run/pgrst.conf"
  start pgrst "$S/postgrest" "$S/run/pgrst.conf"
  local i=9101 f
  for f in woo-webhook woo-sync design; do DENO_SERVE_ADDRESS="tcp:127.0.0.1:$i" start "$f" deno run --allow-all --node-modules-dir=none --no-lock --no-check "$REPO/supabase/functions/$f/index.ts"; i=$((i + 1)); done
  DESIGN_DIR="$REPO/design" CERT_DIR="$S/cert" start gateway node "$HERE/gateway.mjs"
  sleep 3; local bad=0; for f in "$S"/run/*.pid; do kill -0 "$(cat "$f")" 2>/dev/null || { bad=1; say "$(basename "$f" .pid) is DOWN"; tail -4 "${f%.pid}.log"; }; done
  [ "$bad" = 0 ] && say "up: https://$HOST and https://design.$HOST"
}
down() { local f; for f in "$S"/run/*.pid; do [ -f "$f" ] || continue; kill "$(cat "$f")" 2>/dev/null; rm -f "$f"; done; [ -f "$M/pid" ] && kill "$(cat "$M/pid")" 2>/dev/null; say down; }
sync() { load; curl -sk --noproxy '*' -m 90 -X POST "https://$FN/functions/v1/woo-sync" -H 'Content-Type: application/json' -H "X-Sync-Secret: $SYNC" -d "$1" -w '\n[%{http_code} %{time_total}s]\n' | cut -c1-900; }

install() {
  [ "$(id -u)" = 0 ] || die 'needs root (ports 80/443, /etc/hosts, MariaDB)'
  command -v deno >/dev/null || die 'needs Deno 2 on the PATH'; command -v psql >/dev/null || die 'needs psql'
  psql "$STORE_PG/postgres" -Atc 'select 1' >/dev/null 2>&1 || die "no Postgres at STORE_PG ($STORE_PG)"
  mkdir -p "$S"/{www,cert,run,zip}; cd "$S"
  command -v mariadbd >/dev/null || { say 'MariaDB…'; apt-get update -qq; DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends mariadb-server >/dev/null; }
  php -m | grep -qi '^mysqli$' || die 'needs PHP 8 with mysqli, curl, gd, intl, mbstring, xml and zip'
  get() { [ -s "zip/$1" ] || curl -fsSL -m 300 -o "zip/$1" "$2" || die "download: $2"; }
  say 'WordPress, WooCommerce, Dokan (the live site’s versions)…'
  get wp.zip https://downloads.wordpress.org/release/wordpress-7.1.5.zip; get woo.zip https://downloads.wordpress.org/plugin/woocommerce.11.3.2.zip; get dokan.zip https://downloads.wordpress.org/plugin/dokan-lite.5.3.4.zip
  get storefront.zip https://downloads.wordpress.org/theme/storefront.latest-stable.zip; get pgrst.tar.xz https://github.com/PostgREST/postgrest/releases/download/v13.0.7/postgrest-v13.0.7-linux-static-x86-64.tar.xz
  [ -s wp-cli.phar ] || curl -fsSL -m 120 -o wp-cli.phar https://raw.githubusercontent.com/wp-cli/builds/gh-pages/phar/wp-cli.phar || die wp-cli
  tar -xJf zip/pgrst.tar.xz -C "$S" postgrest; unzip -q -o zip/wp.zip -d zip; cp -r zip/wordpress/. www/; unzip -q -o zip/woo.zip -d www/wp-content/plugins; unzip -q -o zip/dokan.zip -d www/wp-content/plugins; unzip -q -o zip/storefront.zip -d www/wp-content/themes
  [ -f keys ] || (umask 077; for k in JWT HOOK SYNC CK CS PASS; do echo "$k=$(openssl rand -hex 20)"; done > keys)
  # shellcheck disable=SC1091
  . ./keys

  say 'certificate and names…'
  [ -f cert/srv.pem ] || (cd cert && openssl req -x509 -newkey rsa:2048 -nodes -days 90 -subj '/CN=Local test CA' -keyout ca.key -out ca.pem 2>/dev/null && openssl req -newkey rsa:2048 -nodes -subj "/CN=$HOST" -keyout srv.key -out srv.csr 2>/dev/null \
    && printf 'subjectAltName=DNS:%s,DNS:*.%s,DNS:%s\nbasicConstraints=CA:FALSE\n' "$HOST" "$HOST" "$FN" > ext && openssl x509 -req -in srv.csr -CA ca.pem -CAkey ca.key -CAcreateserial -days 90 -extfile ext -out srv.pem 2>/dev/null) || die certificate
  for n in "$HOST" "design.$HOST" "$FN"; do grep -qE "^127\.0\.0\.1.*[[:space:]]$n([[:space:]]|$)" /etc/hosts || echo "127.0.0.1 $n" >> /etc/hosts; done

  say 'the store…'
  mkdir -p "$M"; chown mysql:mysql "$M"; [ -d "$M/data/mysql" ] || su mysql -s /bin/bash -c "mariadb-install-db --datadir=$M/data --auth-root-authentication-method=normal --skip-test-db" >/dev/null 2>&1
  mariadb_up; mariadb -S "$SOCK" -uroot -e "drop database if exists store; create database store character set utf8mb4; create or replace user 'store'@'127.0.0.1' identified by '$PASS'; grant all on store.* to 'store'@'127.0.0.1'" || die 'store database'
  wp config create --dbname=store --dbuser=store --dbpass="$PASS" --dbhost=127.0.0.1:54406 --skip-check --force --extra-php >/dev/null <<PHP
define( 'WP_HOME', 'https://$HOST' ); define( 'WP_SITEURL', 'https://$HOST' );
define( 'WP_DEBUG', true ); define( 'WP_DEBUG_LOG', '$S/run/wp-debug.log' ); define( 'WP_DEBUG_DISPLAY', false );
define( 'DISABLE_WP_CRON', true ); define( 'AUTOMATIC_UPDATER_DISABLED', true ); define( 'WP_HTTP_BLOCK_EXTERNAL', true );
define( 'WP_ACCESSIBLE_HOSTS', '127.0.0.1,$HOST,*.$HOST,$FN' );
PHP
  mkdir -p www/wp-content/mu-plugins www/wp-content/themes/ibtekr-child; cp "$HERE/local.php" www/wp-content/mu-plugins/; cp "$REPO/tools/wp-snippets/ibtekr-design.php" www/wp-content/themes/ibtekr-child/
  printf '/*\nTheme Name: Ibtekr child (local)\nTemplate: storefront\n*/\n' > www/wp-content/themes/ibtekr-child/style.css; printf "<?php\nrequire_once get_stylesheet_directory() . '/ibtekr-design.php';\n" > www/wp-content/themes/ibtekr-child/functions.php
  wp core install --url="https://$HOST" --title='Ibtekr local' --admin_user=admin --admin_password="$PASS" --admin_email=admin@example.test --skip-email >/dev/null || die 'WordPress'
  for n in woocommerce dokan-lite; do for _ in 1 2 3; do wp plugin is-active "$n" 2>/dev/null && break; wp plugin activate "$n" >/dev/null 2>&1; done; wp plugin is-active "$n" 2>/dev/null || die "$n did not switch on"; done
  wp theme activate ibtekr-child >/dev/null 2>&1; wp plugin list --status=active --fields=name,version --format=csv 2>/dev/null | tail -n +2 | tr '\n' ' '; echo
  CK="$CK" CS="$CS" PASS="$PASS" wp eval-file "$HERE/setup.php" 2>/dev/null | tail -1 > ids.json; grep -q mug_en ids.json || die 'the store’s products (setup.php)'
  # shellcheck disable=SC2016
  grep -q WOO_CK keys || { echo "export WOO_CK=ck_$CK WOO_CS=cs_$CS"; } >> keys

  say 'the system: every migration on a fresh database…'
  PGOPTIONS='-c client_min_messages=warning' psql "$STORE_PG/postgres" -v ON_ERROR_STOP=1 -q -c "drop database if exists $STORE_DB" -c "create database $STORE_DB" || die database
  PGOPTIONS='-c client_min_messages=warning' "${PSQL[@]}" -f "$REPO/supabase/tests/_local_auth_stub.sql" >/dev/null || die 'auth stub'
  for f in "$REPO"/supabase/migrations/*.sql; do PGOPTIONS='-c client_min_messages=warning' "${PSQL[@]}" -f "$f" >/dev/null || die "migration $f"; done
  "${PSQL[@]}" -c "create schema if not exists vault; create table if not exists vault.decrypted_secrets (id uuid primary key default gen_random_uuid(), name text unique, decrypted_secret text); insert into vault.decrypted_secrets (name, decrypted_secret) values ('sync_secret', '$SYNC')" || die vault
  down >/dev/null; up; local r; for a in products vendors register_webhooks; do r=$(sync "{\"action\":\"$a\"}" | tail -1); say "$a $r"; case "$r" in '[200'*) ;; *) die "woo-sync $a — $S/run/woo-sync.log" ;; esac; done
  id() { sed -E "s/.*\"$1\":([0-9]+).*/\1/" ids.json; }
  # الموقع الحقيقي عليه WPML. هنا التوأم العربي منتج تاني، والربط بينهم في المرآة بتاعتنا
  "${PSQL[@]}" -c "update products set lang = case id when $(id mug_ar) then 'ar' else 'en' end, translation_ids = jsonb_build_object('en', $(id mug_en), 'ar', $(id mug_ar)) where id in ($(id mug_en), $(id mug_ar)); insert into design_products (product_id, shape, active) values ($(id mug_en), 'full', true), ($(id board), 'engrave', true), ($(id tee), 'options', true)" || die 'design products'
  wp option delete ibtekr_design_list >/dev/null 2>&1; wp eval 'ibtekr_design_refresh();'; say 'installed. Next: store.sh proof'
}

case "${1:-}" in
  install) install ;;
  up) up ;;
  down) down ;;
  sync) sync "${2:?json}" ;;
  wp) shift; load; wp "$@" ;;
  proof) shift; up >/dev/null; cd "$HERE" && node proof.cjs "$@" ;;
  *) sed -n '2,10p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
