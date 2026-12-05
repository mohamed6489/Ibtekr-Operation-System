#!/usr/bin/env bash
# wa-bridge — the one-time setup on a fresh Ubuntu server (Google Cloud e2-micro — docs/superpowers/plans/2026-11-30-wa-orders.md
# decision 6, tools/deploy.md §2.7.158). From this folder:  sudo bash setup.sh
#   1. Docker (+ compose) and a 1 GB swap file (the e2-micro has 1 GB of memory)
#   2. the first time only: the bridge's secret is made on this server, .env is written (WA_CHANNELS=wa2 — the makers' number
#      «واتساب 2», whose messages carry the makers' alerts (0213); the orders' number wa3 is gone — 0215) and the
#      secret is shown once: it goes to Supabase › Edge Functions › Secrets as WA_BRIDGE_SECRET — never in a chat or an email
#   3. the bridge is built and started; Docker starts it again by itself after a restart of the server
# Run it again any time (after copying a newer folder): .env and the linked number's session stay as they are.
set -euo pipefail
cd "$(dirname "$0")"
if [ "$(id -u)" -ne 0 ]; then echo "Run it with sudo:  sudo bash setup.sh"; exit 1; fi

echo "== 1/3 Docker + swap"
if ! command -v docker >/dev/null 2>&1; then
  apt-get update -y
  DEBIAN_FRONTEND=noninteractive apt-get install -y docker.io docker-compose-v2
  systemctl enable --now docker
fi
docker compose version >/dev/null 2>&1 || DEBIAN_FRONTEND=noninteractive apt-get install -y docker-compose-v2
if ! swapon --show | grep -q '/swapfile'; then
  if [ ! -f /swapfile ]; then fallocate -l 1G /swapfile; chmod 600 /swapfile; mkswap /swapfile >/dev/null; fi
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "== 2/3 settings (.env)"
NEW_SECRET=""
if [ ! -f .env ]; then
  NEW_SECRET="$(openssl rand -hex 24)"
  umask 077
  cat > .env <<EOF
CS_WA_URL=${CS_WA_URL:-https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/cs-wa}
WA_BRIDGE_SECRET=${NEW_SECRET}
WA_CHANNELS=wa2
LOG_LEVEL=info
EOF
  chmod 600 .env
  echo "   .env written"
else
  echo "   .env kept as it is"
  # 0213: the makers' number (WhatsApp 2) carries the makers' alerts — an older .env may run the orders' number alone
  grep -Eq '^WA_CHANNELS=.*wa2' .env || echo "   note: WA_CHANNELS has no wa2 — the makers' number (WhatsApp 2) will not run. To add it:  sudo sed -i 's/^WA_CHANNELS=.*/WA_CHANNELS=wa2/' .env  then run this again."
fi

echo "== 3/3 the bridge"
docker compose up -d --build
echo
if [ -n "$NEW_SECRET" ]; then
  echo "=================================================================="
  echo " The bridge's secret (shown this one time):"
  echo
  echo "   ${NEW_SECRET}"
  echo
  echo " Copy it into Supabase > Project Settings > Edge Functions > Secrets"
  echo " as  WA_BRIDGE_SECRET  — then link each number from the system:"
  echo " Customer service > Channels > WhatsApp 2 (makers) > Link, and"
  echo " WhatsApp orders > Link — scan each QR from its own phone."
  echo "=================================================================="
fi
echo "Done. The bridge's log:  sudo docker compose logs -f --tail 50"
