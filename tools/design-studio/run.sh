#!/usr/bin/env bash
# run.sh <parallel> [pattern]   every picture in jobs.txt (or the lines that match), a few at a time; then: run.sh cut
set -uo pipefail
cd "$(dirname "$0")"
STUDIO_DIR="${STUDIO_DIR:-${XDG_CACHE_HOME:-$HOME/.cache}/ibtekr-studio}"; export STUDIO_DIR PY="${STUDIO_PY:-$STUDIO_DIR/venv/bin/python}"
# the studio's own folder: the user's only, not a symlink, and nobody else reads it (the renders and the logs live there)
[ -L "$STUDIO_DIR" ] && { echo "run.sh: STUDIO_DIR is a symlink: $STUDIO_DIR" >&2; exit 1; }
mkdir -p "$STUDIO_DIR" || exit 1
[ -O "$STUDIO_DIR" ] || { echo "run.sh: STUDIO_DIR is not yours: $STUDIO_DIR" >&2; exit 1; }
chmod 700 "$STUDIO_DIR" || exit 1
mkdir -p "$STUDIO_DIR/out" || exit 1
if [ "${1:-}" = cut ]; then python3 cut.py && seq 0 23 | xargs -P 4 -n 3 python3 mugcut.py && python3 mugbig.py && python3 geo.py; exit; fi
# the line goes in as $1, never inside the command, and -d '\n' keeps a line's quotes and backslashes as data
grep -E "${2:-.}" jobs.txt | xargs -d '\n' -P "${1:-2}" -n 1 bash -c 'l="$1"; n=$(printf "%s" "$l" | tr " /#" "___"); s=$(date +%s); timeout 1800 "$PY" $l > "$STUDIO_DIR/out/$n.log" 2>&1; echo "$? $(( $(date +%s) - s ))s $l"' _
