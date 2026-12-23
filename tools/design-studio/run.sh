#!/usr/bin/env bash
# run.sh <parallel> [pattern]   every picture in jobs.txt (or the lines that match), a few at a time; then: run.sh cut
set -uo pipefail
cd "$(dirname "$0")"; export STUDIO_DIR="${STUDIO_DIR:-/tmp/ibtekr-studio}" PY="${STUDIO_PY:-$STUDIO_DIR/venv/bin/python}"; mkdir -p "$STUDIO_DIR/out"
if [ "${1:-}" = cut ]; then python3 cut.py && seq 0 23 | xargs -P 4 -n 3 python3 mugcut.py && python3 mugbig.py && python3 geo.py; exit; fi
grep -E "${2:-.}" jobs.txt | xargs -P "${1:-2}" -I{} bash -c 'l="{}"; n=$(echo "$l" | tr " /#" "___"); s=$(date +%s); timeout 1800 "$PY" $l > "$STUDIO_DIR/out/$n.log" 2>&1; echo "$? $(( $(date +%s) - s ))s $l"'
