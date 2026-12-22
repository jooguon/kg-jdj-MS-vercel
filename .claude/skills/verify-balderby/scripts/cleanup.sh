#!/usr/bin/env bash
# Stop the server this run started and delete its instance copy. Evidence is kept.
#
#   cleanup.sh <run-id>
#
# Kills only the process group recorded at launch (never by name), then removes
# $VERIFY_HOME/<run-id>. <repo>/.verify/artifacts/<run-id>/ is left untouched.
set -uo pipefail

VERIFY_HOME="${VERIFY_HOME:-${TMPDIR:-/tmp}/balderby-verify}"
[ -d "$VERIFY_HOME" ] && VERIFY_HOME="$(cd "$VERIFY_HOME" && pwd -P)"
RUN_ID="${1:?usage: cleanup.sh <run-id>}"
RUN_DIR="$VERIFY_HOME/$RUN_ID"
[ -d "$RUN_DIR" ] || { echo "nothing to clean: $RUN_DIR does not exist"; exit 0; }
# shellcheck disable=SC1091
source "$RUN_DIR/run.env" 2>/dev/null || true

PGID="$(cat "$RUN_DIR/pgid" 2>/dev/null || true)"
if [ -n "$PGID" ] && ps -o pgid= -A | tr -d ' ' | grep -qx "$PGID"; then
  kill -TERM -- "-$PGID" 2>/dev/null
  for _ in $(seq 1 20); do ps -o pgid= -A | tr -d ' ' | grep -qx "$PGID" || break; sleep 0.5; done
  ps -o pgid= -A | tr -d ' ' | grep -qx "$PGID" && kill -KILL -- "-$PGID" 2>/dev/null
  echo "stopped process group $PGID"
fi
if [ -n "${port:-}" ] && lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "warning: port $port is still listening; it is not ours, left alone" >&2
fi

# Keep the server log with the evidence before deleting the instance.
if [ -n "${artifacts:-}" ] && [ -f "$RUN_DIR/server.log" ]; then
  mkdir -p "$artifacts" && cp "$RUN_DIR/server.log" "$artifacts/server.log"
fi
rm -rf "$RUN_DIR"
echo "removed $RUN_DIR"
[ -n "${artifacts:-}" ] && echo "evidence kept at $artifacts"
exit 0
