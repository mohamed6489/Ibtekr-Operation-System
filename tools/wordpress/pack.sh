#!/usr/bin/env bash
# The blog bridge as a plugin WordPress takes from «إضافات › رفع إضافة»: plugin/ibtekr-blog-bridge.php (the loader) and inc/bridge.php, which
# is ibtekr-blog-bridge.php beside this script as it is. The same files always give the same zip, byte for byte.
#   bash tools/wordpress/pack.sh [out.zip]     default: dist/ibtekr-blog-bridge.zip (not in git); needs zip
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
out=${1:-$here/../../dist/ibtekr-blog-bridge.zip}
mkdir -p "$(dirname "$out")"
out=$(cd "$(dirname "$out")" && pwd)/$(basename "$out")
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
name=ibtekr-blog-bridge
mkdir -p "$work/$name/inc"
cp "$here/plugin/$name.php" "$work/$name/$name.php"
cp "${BRIDGE:-$here/$name.php}" "$work/$name/inc/bridge.php"
chmod -R u=rwX,go=rX "$work/$name"
find "$work/$name" -exec touch -d '2026-12-28T00:00:00Z' {} +
rm -f "$out"
(cd "$work" && TZ=UTC zip -X -q "$out" "$name/" "$name/$name.php" "$name/inc/" "$name/inc/bridge.php")
sha256sum "$out"
