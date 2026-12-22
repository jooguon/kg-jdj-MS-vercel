#!/usr/bin/env bash
# Read-only health check: is this verification instance worth driving?
#
#   doctor.sh <run-id>
#
# Exits 0 only when every check passes. Changes nothing.
set -uo pipefail

VERIFY_HOME="${VERIFY_HOME:-${TMPDIR:-/tmp}/balderby-verify}"
[ -d "$VERIFY_HOME" ] && VERIFY_HOME="$(cd "$VERIFY_HOME" && pwd -P)"
RUN_ID="${1:?usage: doctor.sh <run-id>}"
RUN_DIR="$VERIFY_HOME/$RUN_ID"
fail=0
ok()  { echo "ok    $*"; }
bad() { echo "FAIL  $*"; fail=1; }

[ -f "$RUN_DIR/run.env" ] || { echo "FAIL  no run '$RUN_ID' under $VERIFY_HOME (launch.sh prints the id)"; exit 1; }
# shellcheck disable=SC1091
source "$RUN_DIR/run.env"
PID="$(cat "$RUN_DIR/pid" 2>/dev/null)"
echo "run $run_id  head $head  dirty_files $dirty_files  url $url"

if kill -0 "$PID" 2>/dev/null; then ok "server process $PID alive"; else bad "server process $PID not running (see $RUN_DIR/server.log)"; fi

# The port must belong to our process group, not the user's own dev server.
PGID="$(cat "$RUN_DIR/pgid" 2>/dev/null)"
owner="$(lsof -nP -iTCP:"$port" -sTCP:LISTEN -t 2>/dev/null | head -1)"
if [ -n "$owner" ] && [ "$(ps -o pgid= -p "$owner" | tr -d ' ')" = "$PGID" ]; then ok "port $port owned by our process group $PGID"; else bad "port $port not owned by this run (owner pid: ${owner:-none})"; fi

# The instance must be the isolated copy, not the user's checkout.
cwd="$(lsof -a -p "$owner" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p')"
if [ "$cwd" = "$app" ]; then ok "serving from instance copy $app"; else bad "server cwd is '${cwd:-unknown}', expected $app"; fi

# Mock mode: no OpenAI key and no Firebase/Upstash switches in the server's environment.
envdump="$(ps eww -o command= -p "$owner" 2>/dev/null)"
leaks=""
allowed=""
[ "${real_ai:-0}" = 1 ] && allowed="OPENAI_API_KEY" && echo "info  real AI ON: judge, painting and moderation call OpenAI and cost money"
for v in OPENAI_API_KEY NEXT_PUBLIC_ACCOUNTS GALLERY_STORE KV_REST_API_URL UPSTASH_REDIS_REST_URL GOOGLE_APPLICATION_CREDENTIALS; do
  [ "$v" = "$allowed" ] && continue
  echo "$envdump" | grep -q "$v=" && leaks="$leaks $v"
done
if [ -z "$leaks" ]; then ok "no production switches in server env (local gallery, no Firebase)"; else bad "set in server env, would hit real services:$leaks"; fi
[ -e "$app/secret-key" ] && bad "secret-key/ was copied into the instance"

body="$(curl -fsS "$url/" 2>/dev/null)"
if echo "$body" | grep -q '화실 입장'; then ok "lobby renders at $url"; else bad "lobby did not render at $url"; fi
code="$(curl -s -o /dev/null -w '%{http_code}' "$url/gallery")"
[ "$code" = 200 ] && ok "gallery responds 200" || bad "gallery responded $code"

works="$(ls "$app/.data/gallery"/*.json 2>/dev/null | wc -l | tr -d ' ')"
echo "info  gallery store: $app/.data/gallery ($works works)"
echo "info  server log: $RUN_DIR/server.log"
exit $fail
