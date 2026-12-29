#!/usr/bin/env bash
# متجر كامل محلي زي الموقع (ووردبريس + ووكومرس + Dokan) مربوط بقاعدة بيانات عليها كل الـ migrations وبالـ functions الحقيقية
# (woo-webhook و woo-sync و design)، عشان «اعمل تصميمك» يتجرّب من صفحة المنتج لحد السيستم من غير ما نلمس أي موقع. شوف README.md
#
#   store.sh install                 تنزيل وتركيب (مرة واحدة، بـ sudo من حسابك)
#   store.sh up | down               تشغيل / إيقاف (بـ sudo)
#   store.sh proof [scenario ...]    متصفح حقيقي بيمشي كل الحالات (بـ sudo)
#   store.sh sync '<json>'           اللي الـ cron بيبعته لـ woo-sync
#   store.sh wp <wp-cli ...>
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; REPO="$(cd "$HERE/../.." && pwd)"
say() { echo "store: $*"; }
die() { echo "store: $*" >&2; exit 1; }
# صاحب المتجر: اللي شغّل الأمر (مش root) — سيرفر PHP بيمشي بيه، والأسرار بتتقرا من فولدره
OWNER="${SUDO_USER:-$(id -un)}"; OWNER_HOME="$(getent passwd "$OWNER" | cut -d: -f6)"
# up وdown وproof لازم root: البوابة على 443 وMariaDB. الباقي كله (PHP وpostgrest والـ functions) بمستخدم صاحب المتجر
require_root() {
  [ "$(id -u)" = 0 ] || die "$1 needs root — run: sudo $HERE/store.sh $1"
  [ "$OWNER" != root ] || die "run it with sudo from your own account, not from a root shell: sudo $HERE/store.sh $1"
}
export STORE_DIR="${STORE_DIR:-${XDG_CACHE_HOME:-$OWNER_HOME/.cache}/ibtekr-store}" STORE_PG="${STORE_PG:-postgresql://postgres@127.0.0.1:54329}" STORE_DB=ibt_store
S="$STORE_DIR"; HOST=ibtekr.test; FN=localtest.supabase.co; M=/var/lib/ibtekr-store; SOCK="$M/s.sock"
LOCAL="127.0.0.1,localhost,$HOST,.$HOST,$FN"; export NO_PROXY="$LOCAL" no_proxy="$LOCAL"
PSQL=(psql "$STORE_PG/$STORE_DB" -q -v ON_ERROR_STOP=1)

# فولدر الشغل: برّه /tmp، بصلاحية 700، ومش لينك — الأسرار والشهادات واللوجز بتسكن فيه
store_dir() {
  case "$S" in /tmp|/tmp/*|/var/tmp|/var/tmp/*|/dev/shm|/dev/shm/*) die "STORE_DIR must be outside /tmp: $S" ;; esac
  if [ -L "$S" ]; then die "STORE_DIR is a symlink — point it at a real folder: $S"; fi
  mkdir -p "$S" || die "cannot create STORE_DIR: $S"
  if [ "$(id -u)" != 0 ] && [ ! -O "$S" ]; then die "STORE_DIR is not yours: $S"; fi
  chmod 700 "$S" || die "cannot make STORE_DIR 700: $S"
}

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
# start <name> <root|owner> <command...> — البوابة بس هي اللي بتفضل root؛ الباقي كله بـ runuser على صاحب المتجر،
# وHOME وPATH بتاعته هو (deno بيحط مكتباته في HOME بتاعه، مش بتاع root)
start() {
  local n=$1 who=$2; shift 2
  if [ -f "$S/run/$n.pid" ] && kill -0 "$(cat "$S/run/$n.pid")" 2>/dev/null; then return; fi
  if [ "$who" = root ]; then nohup "$@" > "$S/run/$n.log" 2>&1 &
  else nohup runuser -u "$OWNER" -- env HOME="$OWNER_HOME" PATH="$PATH" "$@" > "$S/run/$n.log" 2>&1 & fi
  echo $! > "$S/run/$n.pid"
}
# الشجرة كلها: runuser بيسيب العمليات اللي جوّاه، فبنقفل الولد قبل الأب
kill_tree() { local p=$1 c; for c in $(pgrep -P "$p" 2>/dev/null); do kill_tree "$c"; done; kill -TERM "$p" 2>/dev/null; }

mariadb_up() {
  # root بيدخل بالـ socket (unix_socket)؛ غير root بيسأل بقاعدة المتجر نفسها
  if [ "$(id -u)" != 0 ]; then MYSQL_PWD="$DB_PASS" mariadb -h 127.0.0.1 -P 54406 -u store -e 'select 1' >/dev/null 2>&1 && return; die "MariaDB is not running — start it as root: sudo $HERE/store.sh up"; fi
  mariadb -S "$SOCK" -uroot -e 'select 1' >/dev/null 2>&1 && return
  su mysql -s /bin/bash -c "nohup mariadbd --datadir=$M/data --socket=$SOCK --pid-file=$M/pid --port=54406 --bind-address=127.0.0.1 --innodb-flush-log-at-trx-commit=0 > $M/log 2>&1 &"
  for _ in $(seq 20); do mariadb -S "$SOCK" -uroot -e 'select 1' >/dev/null 2>&1 && return; sleep 1; done; die "MariaDB did not start: $M/log"
}

# root بيدخل بالـ socket بس، ومفيش root على الشبكة من غير باسورد. فولدر داتا من تركيب قديم ممكن يكون فيه root
# بباسورد فاضي أو root@127.0.0.1 — بنصلّح ده في كل install، وبنوقف لو ماقدرناش
root_socket_only() {
  mariadb -S "$SOCK" -uroot -e 'select 1' >/dev/null 2>&1 || die "MariaDB root does not get in over $SOCK — fix it by hand: mariadb -S $SOCK -uroot"
  mariadb -S "$SOCK" -uroot >/dev/null <<'SQL' || die 'securing MariaDB root (socket only)'
create user if not exists 'root'@'localhost' identified via unix_socket;
alter user 'root'@'localhost' identified via unix_socket;
grant all privileges on *.* to 'root'@'localhost' with grant option;
SQL
  local hosts h
  hosts=$(mariadb -S "$SOCK" -uroot -N -B -e "select group_concat(concat(quote(user), '@', quote(host)) separator ',') from mysql.user where user = 'root' and host <> 'localhost'") || die 'reading the MariaDB users'
  if [ -n "$hosts" ] && [ "$hosts" != NULL ]; then
    local stmt=''
    for h in ${hosts//,/ }; do stmt="$stmt drop user $h;"; done
    mariadb -S "$SOCK" -uroot -e "$stmt" >/dev/null || die 'dropping the network root accounts'
  fi
  mariadb -S "$SOCK" -uroot -e 'select 1' >/dev/null 2>&1 || die "MariaDB root stopped getting in over $SOCK after the fix"
  if mariadb -h 127.0.0.1 -P 54406 -uroot -e 'select 1' >/dev/null 2>&1; then
    die "MariaDB root still gets in from 127.0.0.1 with no password — look: mariadb -S $SOCK -uroot -e \"select user,host,plugin from mysql.user where user='root'\""
  fi
  say 'MariaDB root: socket only, nothing over the network'
}

up() {
  require_root up
  store_dir; load; mkdir -p "$S/run"; mariadb_up
  # اللي root بيكتبه في run/ لازم صاحبه يقراه: postgrest بيقرا pgrst.conf بمستخدمه، وPHP بيكتب wp-debug.log
  chown "$OWNER" "$S/run" && chmod 700 "$S/run" || die "cannot hand $S/run to $OWNER"
  psql "$STORE_PG/postgres" -Atc 'select 1' >/dev/null 2>&1 || die "no Postgres at STORE_PG ($STORE_PG)"
  cp "$REPO/tools/wp-snippets/ibtekr-design.php" "$S/www/wp-content/themes/ibtekr-child/" || die 'cannot copy ibtekr-design.php into the theme'
  chown "$OWNER" "$S/www/wp-content/themes/ibtekr-child/ibtekr-design.php"
  # المتجر المحلي نسخة تجريبية: ملف السكوت بيتنسخ مع كل تشغيل زي ملف الموقع
  cp "$REPO/tools/wp-snippets/ibtekr-staging-quiet.php" "$S/www/wp-content/mu-plugins/" || die 'cannot copy ibtekr-staging-quiet.php into the mu-plugins'
  chown "$OWNER" "$S/www/wp-content/mu-plugins/ibtekr-staging-quiet.php"
  PHP_CLI_SERVER_WORKERS=6 start php owner php -d memory_limit=512M -d max_execution_time=60 -S 127.0.0.1:8080 -t "$S/www" "$HERE/router.php"
  printf 'db-uri = "%s"\ndb-schemas = "public"\ndb-anon-role = "anon"\njwt-secret = "%s"\nserver-host = "127.0.0.1"\nserver-port = 9100\n' "$STORE_PG/$STORE_DB" "$JWT" > "$S/run/pgrst.conf"; chown "$OWNER" "$S/run/pgrst.conf"; chmod 600 "$S/run/pgrst.conf"
  start pgrst owner "$S/postgrest" "$S/run/pgrst.conf"
  local i=9101 f
  for f in woo-webhook woo-sync design; do DENO_SERVE_ADDRESS="tcp:127.0.0.1:$i" start "$f" owner deno run --allow-all --node-modules-dir=none --no-lock --no-check "$REPO/supabase/functions/$f/index.ts"; i=$((i + 1)); done
  DESIGN_DIR="$REPO/design" CERT_DIR="$S/cert" start gateway root node "$HERE/gateway.mjs"
  sleep 3; local bad=0; for f in "$S"/run/*.pid; do kill -0 "$(cat "$f")" 2>/dev/null || { bad=1; say "$(basename "$f" .pid) is DOWN"; tail -4 "${f%.pid}.log"; }; done
  [ "$bad" = 0 ] && say "up: https://$HOST and https://design.$HOST"
}
down() {
  require_root down
  local f pid still=1
  for f in "$S"/run/*.pid; do
    [ -f "$f" ] || continue
    pid=$(cat "$f" 2>/dev/null); [ -n "$pid" ] || { rm -f "$f"; continue; }
    kill_tree "$pid"; rm -f "$f"
  done
  # MariaDB بتاعتنا (اللي على الـ socket بتاعنا) بتتقفل بالـ pid، وبعدين نتأكد إنها قامت فعلًا
  [ -f "$M/pid" ] && { pid=$(cat "$M/pid" 2>/dev/null); [ -n "$pid" ] && kill -TERM "$pid" 2>/dev/null; }
  for _ in $(seq 15); do
    mariadb -S "$SOCK" -uroot -e 'select 1' >/dev/null 2>&1 || { still=0; break; }
    sleep 1
  done
  if [ "$still" != 0 ]; then
    say "down: the rest is down, but MariaDB is still running on $SOCK — stop it: sudo kill $(cat "$M/pid" 2>/dev/null || echo '<pid>') ($M/log)"
    return 1
  fi
  say down
}
sync() { load; curl -sk --noproxy '*' -m 90 -X POST "https://$FN/functions/v1/woo-sync" -H 'Content-Type: application/json' -H "X-Sync-Secret: $SYNC" -d "$1" -w '\n[%{http_code} %{time_total}s]\n' | cut -c1-900; }

install() {
  [ "$(id -u)" = 0 ] || die 'needs root (ports 80/443, /etc/hosts, MariaDB)'
  [ "$OWNER" != root ] || die 'run it with sudo from your own account — the PHP server must not run as root (STORE_DIR and SUDO_USER name the owner)'
  command -v deno >/dev/null || die 'needs Deno 2 on the PATH'; command -v psql >/dev/null || die 'needs psql'
  psql "$STORE_PG/postgres" -Atc 'select 1' >/dev/null 2>&1 || die "no Postgres at STORE_PG ($STORE_PG)"
  store_dir; mkdir -p "$S"/{www,cert,run,zip}; cd "$S"
  command -v mariadbd >/dev/null || { say 'MariaDB…'; apt-get update -qq; DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends mariadb-server >/dev/null; }
  php -m | grep -qi '^mysqli$' || die 'needs PHP 8 with mysqli, curl, gd, intl, mbstring, xml and zip'
  # أي ملف بينزل بيتأكد قبل ما يتستخدم: البصمة في SHA256SUMS، واللي مش مسجّل فيها مرفوض
  sum() { local want; want=$(awk -v f="$1" '$1 !~ /^#/ && $2 == f { print $1 }' "$HERE/SHA256SUMS"); [ -n "$want" ] || die "no checksum for $1 in tools/design-store/SHA256SUMS"; [ "$(sha256sum "zip/$1" | cut -d' ' -f1)" = "$want" ] || die "checksum: zip/$1 is not the file SHA256SUMS pins — refusing it"; }
  get() { if [ -s "zip/$1" ]; then sum "$1"; return; fi; curl -fsSL -m 300 -o "zip/$1.part" "$2" || die "download: $2"; mv "zip/$1.part" "zip/$1"; sum "$1"; }
  say 'WordPress, WooCommerce, Dokan (the live site’s versions)…'
  get wp.zip https://downloads.wordpress.org/release/wordpress-7.1.5.zip; get woo.zip https://downloads.wordpress.org/plugin/woocommerce.11.3.2.zip; get dokan.zip https://downloads.wordpress.org/plugin/dokan-lite.5.3.4.zip
  get storefront.zip https://downloads.wordpress.org/theme/storefront.4.6.2.zip; get pgrst.tar.xz https://github.com/PostgREST/postgrest/releases/download/v13.0.7/postgrest-v13.0.7-linux-static-x86-64.tar.xz
  # wp-cli بينشر بصمته بنفسه (sha512): اللي بينزل بيتقارن بيها قبل ما يتشغّل
  if ! [ -s wp-cli.phar ] || [ "$(sha512sum wp-cli.phar | cut -d' ' -f1)" != "$(tr -d ' \n' < wp-cli.phar.sha512 2>/dev/null)" ]; then
    curl -fsSL -m 120 -o wp-cli.phar.part https://raw.githubusercontent.com/wp-cli/builds/gh-pages/phar/wp-cli.phar || die wp-cli
    curl -fsSL -m 60 -o wp-cli.phar.sha512 https://raw.githubusercontent.com/wp-cli/builds/gh-pages/phar/wp-cli.phar.sha512 || die wp-cli.sha512
    [ "$(sha512sum wp-cli.phar.part | cut -d' ' -f1)" = "$(tr -d ' \n' < wp-cli.phar.sha512)" ] || die 'checksum: wp-cli.phar does not match the published sha512 — refusing it'
    mv wp-cli.phar.part wp-cli.phar
  fi
  tar -xJf zip/pgrst.tar.xz -C "$S" postgrest; unzip -q -o zip/wp.zip -d zip; cp -r zip/wordpress/. www/; unzip -q -o zip/woo.zip -d www/wp-content/plugins; unzip -q -o zip/dokan.zip -d www/wp-content/plugins; unzip -q -o zip/storefront.zip -d www/wp-content/themes
  # سر لوحده لكل واحد: قاعدة البيانات، الأدمن، والمبتكرين — مش سر واحد للتلاتة
  [ -f keys ] || (umask 077; for k in JWT HOOK SYNC CK CS DB_PASS ADMIN_PASS MAKER_PASS; do echo "$k=$(openssl rand -hex 20)"; done > keys)
  chmod 600 keys
  # shellcheck disable=SC1091
  . ./keys

  say 'certificate and names…'
  [ -f cert/srv.pem ] || (cd cert && openssl req -x509 -newkey rsa:2048 -nodes -days 90 -subj '/CN=Local test CA' -keyout ca.key -out ca.pem 2>/dev/null && openssl req -newkey rsa:2048 -nodes -subj "/CN=$HOST" -keyout srv.key -out srv.csr 2>/dev/null \
    && printf 'subjectAltName=DNS:%s,DNS:*.%s,DNS:%s\nbasicConstraints=CA:FALSE\n' "$HOST" "$HOST" "$FN" > ext && openssl x509 -req -in srv.csr -CA ca.pem -CAkey ca.key -CAcreateserial -days 90 -extfile ext -out srv.pem 2>/dev/null) || die certificate
  for n in "$HOST" "design.$HOST" "$FN"; do grep -qE "^127\.0\.0\.1.*[[:space:]]$n([[:space:]]|$)" /etc/hosts || echo "127.0.0.1 $n" >> /etc/hosts; done

  say 'the store…'
  mkdir -p "$M"; chown mysql:mysql "$M"
  # root بيدخل بالـ socket بس (unix_socket) — مش root بباسورد فاضي على الشبكة
  [ -d "$M/data/mysql" ] || su mysql -s /bin/bash -c "mariadb-install-db --datadir=$M/data --auth-root-authentication-method=socket --skip-test-db" >/dev/null 2>&1
  mariadb_up
  root_socket_only
  # الباسورد بيدخل على stdin، مش argument بيتشاف في ps
  mariadb -S "$SOCK" -uroot <<SQL || die 'store database'
drop database if exists store;
create database store character set utf8mb4;
create or replace user 'store'@'127.0.0.1' identified by '$DB_PASS';
grant all on store.* to 'store'@'127.0.0.1';
SQL
  # wp-config: الباسورد بيتكتب من البيئة بعد الإنشاء — ما بيعدّيش في argument
  wp config create --dbname=store --dbuser=store --dbpass=placeholder --dbhost=127.0.0.1:54406 --skip-check --force --extra-php >/dev/null <<PHP
define( 'WP_HOME', 'https://$HOST' ); define( 'WP_SITEURL', 'https://$HOST' );
define( 'WP_DEBUG', true ); define( 'WP_DEBUG_LOG', '$S/run/wp-debug.log' ); define( 'WP_DEBUG_DISPLAY', false );
define( 'DISABLE_WP_CRON', true ); define( 'AUTOMATIC_UPDATER_DISABLED', true ); define( 'WP_HTTP_BLOCK_EXTERNAL', true );
define( 'WP_ACCESSIBLE_HOSTS', '127.0.0.1,$HOST,*.$HOST,$FN' );
define( 'IBTEKR_QUIET_ALLOWED', '$FN' ); // ملف السكوت: السيرفر التجريبي المسموح الوحيد
PHP
  DB_PASS="$DB_PASS" python3 - "$S/www/wp-config.php" <<'WPCONF'
import os, pathlib, sys
p = pathlib.Path(sys.argv[1]); s = p.read_text(encoding='utf-8')
assert "'placeholder'" in s, 'wp-config: the placeholder is not there'
p.write_text(s.replace("'placeholder'", "'" + os.environ['DB_PASS'] + "'", 1), encoding='utf-8')
WPCONF
  chmod 600 "$S/www/wp-config.php"
  mkdir -p www/wp-content/mu-plugins www/wp-content/themes/ibtekr-child; cp "$HERE/local.php" www/wp-content/mu-plugins/; cp "$REPO/tools/wp-snippets/ibtekr-design.php" www/wp-content/themes/ibtekr-child/; cp "$REPO/tools/wp-snippets/ibtekr-staging-quiet.php" www/wp-content/mu-plugins/
  printf '/*\nTheme Name: Ibtekr child (local)\nTemplate: storefront\n*/\n' > www/wp-content/themes/ibtekr-child/style.css; printf "<?php\nrequire_once get_stylesheet_directory() . '/ibtekr-design.php';\n" > www/wp-content/themes/ibtekr-child/functions.php
  # باسورد الأدمن من البيئة كمان: التثبيت بيعمل واحد عشوائي (بيترمى في /dev/null) وبعدها بنحط باسوردنا
  wp core install --url="https://$HOST" --title='Ibtekr local' --admin_user=admin --admin_email=admin@example.test --skip-email >/dev/null || die 'WordPress'
  ADMIN_PASS="$ADMIN_PASS" wp eval 'wp_set_password( getenv( "ADMIN_PASS" ), 1 );' >/dev/null || die 'the admin password'
  for n in woocommerce dokan-lite; do for _ in 1 2 3; do wp plugin is-active "$n" 2>/dev/null && break; wp plugin activate "$n" >/dev/null 2>&1; done; wp plugin is-active "$n" 2>/dev/null || die "$n did not switch on"; done
  wp theme activate ibtekr-child >/dev/null 2>&1; wp plugin list --status=active --fields=name,version --format=csv 2>/dev/null | tail -n +2 | tr '\n' ' '; echo
  CK="$CK" CS="$CS" PASS="$MAKER_PASS" wp eval-file "$HERE/setup.php" 2>/dev/null | tail -1 > ids.json; grep -q mug_en ids.json || die 'the store’s products (setup.php)'
  # shellcheck disable=SC2016
  grep -q WOO_CK keys || { echo "export WOO_CK=ck_$CK WOO_CS=cs_$CS"; } >> keys

  say 'the system: every migration on a fresh database…'
  PGOPTIONS='-c client_min_messages=warning' psql "$STORE_PG/postgres" -v ON_ERROR_STOP=1 -q -c "drop database if exists $STORE_DB" -c "create database $STORE_DB" || die database
  PGOPTIONS='-c client_min_messages=warning' "${PSQL[@]}" -f "$REPO/supabase/tests/_local_auth_stub.sql" >/dev/null || die 'auth stub'
  for f in "$REPO"/supabase/migrations/*.sql; do PGOPTIONS='-c client_min_messages=warning' "${PSQL[@]}" -f "$f" >/dev/null || die "migration $f"; done
  "${PSQL[@]}" -c "create schema if not exists vault; create table if not exists vault.decrypted_secrets (id uuid primary key default gen_random_uuid(), name text unique, decrypted_secret text); insert into vault.decrypted_secrets (name, decrypted_secret) values ('sync_secret', '$SYNC')" || die vault
  # الفولدر بتاع صاحبه: سيرفر PHP بيشتغل بيه مش بـ root
  chown -R "$OWNER" "$S"
  down >/dev/null; mariadb_up
  up
  local r; for a in products vendors register_webhooks; do r=$(sync "{\"action\":\"$a\"}" | tail -1); say "$a $r"; case "$r" in '[200'*) ;; *) die "woo-sync $a — $S/run/woo-sync.log" ;; esac; done
  id() { sed -E "s/.*\"$1\":([0-9]+).*/\1/" ids.json; }
  # الموقع الحقيقي عليه WPML. هنا التوأم العربي منتج تاني، والربط بينهم في المرآة بتاعتنا
  "${PSQL[@]}" -c "update products set lang = case id when $(id mug_ar) then 'ar' else 'en' end, translation_ids = jsonb_build_object('en', $(id mug_en), 'ar', $(id mug_ar)) where id in ($(id mug_en), $(id mug_ar)); insert into design_products (product_id, shape, active) values ($(id mug_en), 'full', true), ($(id board), 'engrave', true), ($(id tee), 'options', true)" || die 'design products'
  # المج ومقاسه وقوالبه من الـ seed (tools/design-seed): الصف الوحيد اللي بيتفتح للعميل في P2. و«--open» بيفتحه في المتجر المحلي بس،
  # لأن ملف الـ seed سايبه مقفول لحد ما مقاسه الحقيقي يتحدد، والمتجر المحلي هو اللي proof بيمشي عليه (REVIEW بند 16)
  # ولوح الخشب بتاع المبتكر التاني بياخد مكان حفر مستطيل في المتجر المحلي بس، عشان الأوردر اللي فيه مبتكرين تصميمه يوصل لكل واحد
  # (REVIEW بند 11) — ملف الـ seed و products.json سايبين زي ما هما
  node "$REPO/tools/design-seed/seed-sql.mjs" "$(id mug_en)" --open --board="$(id board)" > "$S/run/design-seed.sql" || die 'design seed sql'
  PGOPTIONS='-c client_min_messages=warning' "${PSQL[@]}" -f "$S/run/design-seed.sql" >/dev/null || die 'design seed'
  wp option delete ibtekr_design_list >/dev/null 2>&1; wp eval 'ibtekr_design_refresh();'; say 'installed. Next: store.sh proof'
}

case "${1:-}" in
  install) install ;;
  up) up ;;
  down) down ;;
  sync) sync "${2:?json}" ;;
  wp) shift; load; wp "$@" ;;
  proof) require_root proof; shift; up >/dev/null; cd "$HERE" && node proof.cjs "$@" ;;
  *) sed -n '2,10p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
