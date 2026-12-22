#!/usr/bin/env bash
# Start an isolated 발더비 경매장 dev server for verification.
#
#   launch.sh [run-id] [port]
#
# - Copies the CURRENT working tree (uncommitted edits included) into a disposable
#   instance dir with APFS clones (cp -c), so node_modules costs no extra disk.
#   Secrets (secret-key/, .env*), .git, .next and the local .data gallery are NOT copied.
# - Runs `next dev` there with every production switch scrubbed from the environment:
#   no OPENAI_API_KEY (mock judge/painting/moderation), no Firebase accounts, no Upstash,
#   gallery stored in <instance>/app/.data/gallery.
# - Prints the run id, URL and paths when the page actually renders the lobby.
#
# State:     $VERIFY_HOME/<run-id>/   (pid, pgid, port, app/, server.log)
# Evidence:  <repo>/.verify/artifacts/<run-id>/   (survives cleanup)
#
# Real AI (costs money): VERIFY_REAL_AI=1 plus OPENAI_API_KEY in this script's environment passes
# only that key through, so the judge, painting and moderation call OpenAI. Firebase stays off.
#   VERIFY_REAL_AI=1 OPENAI_API_KEY="$(node scripts/read-secret.mjs OPENAI_API_KEY)" bash scripts/launch.sh my-run
set -euo pipefail

SKILL_DIR="$(cd "$(dirname "$0")/.." && pwd)"
REPO="$(cd "$SKILL_DIR/../../.." && pwd)"
VERIFY_HOME="${VERIFY_HOME:-${TMPDIR:-/tmp}/balderby-verify}"
mkdir -p "$VERIFY_HOME" && VERIFY_HOME="$(cd "$VERIFY_HOME" && pwd -P)"   # canonical path (/var -> /private/var)
RUN_ID="${1:-run-$(date +%Y%m%d-%H%M%S)}"
RUN_DIR="$VERIFY_HOME/$RUN_ID"
APP="$RUN_DIR/app"
ART="$REPO/.verify/artifacts/$RUN_ID"

pick_port() {
  local p
  for p in $(seq 3100 3199); do
    if ! lsof -nP -iTCP:"$p" -sTCP:LISTEN >/dev/null 2>&1; then echo "$p"; return; fi
  done
  echo "no free port in 3100-3199" >&2; exit 1
}
PORT="${2:-$(pick_port)}"

if [ -e "$RUN_DIR" ]; then echo "run dir already exists: $RUN_DIR (pick another run id or run cleanup.sh $RUN_ID)" >&2; exit 1; fi
if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then echo "port $PORT is taken; not touching whatever owns it" >&2; exit 1; fi
[ -d "$REPO/node_modules" ] || { echo "run 'npm install' in $REPO first" >&2; exit 1; }
REAL_AI="${VERIFY_REAL_AI:-0}"
if [ "$REAL_AI" = 1 ] && [ -z "${OPENAI_API_KEY:-}" ]; then echo "VERIFY_REAL_AI=1 needs OPENAI_API_KEY in the environment" >&2; exit 1; fi
AI_ENV=()
[ "$REAL_AI" = 1 ] && AI_ENV=(OPENAI_API_KEY="$OPENAI_API_KEY")

mkdir -p "$APP" "$ART"
echo "copying working tree -> $APP"
for entry in "$REPO"/* "$REPO"/.[!.]*; do
  name="$(basename "$entry")"
  case "$name" in
    .git|.claude|.next|.data|.verify|.firebase|.vercel|secret-key|mockups|.env|.env.*|tsconfig.tsbuildinfo|.DS_Store) continue ;;
  esac
  cp -cR "$entry" "$APP/" 2>/dev/null || cp -R "$entry" "$APP/"
done
# The copy is ours; never let the instance read a stray env file.
rm -f "$APP"/.env "$APP"/.env.local "$APP"/.env.development* 2>/dev/null || true

# Record exactly what was launched.
{
  echo "run_id=$RUN_ID"
  echo "repo=$REPO"
  echo "head=$(git -C "$REPO" rev-parse --short HEAD)"
  echo "dirty_files=$(git -C "$REPO" status --porcelain | wc -l | tr -d ' ')"
  echo "port=$PORT"
  echo "real_ai=$REAL_AI"
  echo "url=http://localhost:$PORT"
  echo "app=$APP"
  echo "artifacts=$ART"
  echo "started=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
} > "$RUN_DIR/run.env"

# Own process group, so cleanup can stop exactly this server and its workers.
set -m
(
  cd "$APP"
  exec env -i HOME="$HOME" PATH="$PATH" TMPDIR="${TMPDIR:-/tmp}" LANG="${LANG:-en_US.UTF-8}" \
    NODE_ENV=development NEXT_TELEMETRY_DISABLED=1 ${AI_ENV[@]+"${AI_ENV[@]}"} \
    ./node_modules/.bin/next dev --port "$PORT"
) > "$RUN_DIR/server.log" 2>&1 &
PID=$!
set +m
echo "$PID" > "$RUN_DIR/pid"
ps -o pgid= -p "$PID" | tr -d ' ' > "$RUN_DIR/pgid"

# Ready = the lobby renders (first compile done), not just an open port.
echo "waiting for http://localhost:$PORT ..."
for _ in $(seq 1 120); do
  if ! kill -0 "$PID" 2>/dev/null; then echo "server exited; last log lines:" >&2; tail -20 "$RUN_DIR/server.log" >&2; exit 1; fi
  if curl -fsS "http://localhost:$PORT/" 2>/dev/null | grep -q '화실 입장'; then
    echo "READY run_id=$RUN_ID url=http://localhost:$PORT"
    echo "state=$RUN_DIR"
    echo "artifacts=$ART"
    exit 0
  fi
  sleep 1
done
echo "not ready after 120s; see $RUN_DIR/server.log" >&2
exit 1
