#!/usr/bin/env bash
# Usage: test-db.sh                    all database tests
#        test-db.sh DATABASE FILE...   chosen tests on main_test, auth_test or publish_test
#        test-db.sh e2e [OPTION...]    browser tests against the built editor
#        test-db.sh media [NAME...]    pictures and clips of the built demo, in docs/images
# Starts a throwaway PostgreSQL container, or uses the server in PB_TEST_SERVER
# (postgresql://user:password@host:port), where it replaces the *_test databases.
set -euo pipefail
cd "$(dirname -- "${BASH_SOURCE[0]}")/.."
work="$(mktemp -d)"
container=''
editor=''
cleanup() {
  [[ -z "$editor" ]] || kill "$editor" 2> /dev/null || true
  [[ -z "$container" ]] || docker rm -f "$container" > /dev/null
  rm -rf -- "$work"
}
trap cleanup EXIT

if [[ -z "${PB_TEST_SERVER:-}" ]]; then
  command -v docker > /dev/null || {
    echo 'Docker is not available here. Install Docker or set PB_TEST_SERVER=postgresql://user:password@host:port.' >&2
    exit 1
  }
  container="$(docker run -d --rm -e POSTGRES_PASSWORD=test -p 127.0.0.1::5432 \
    --tmpfs /var/lib/postgresql/data postgres:17-alpine -c fsync=off)"
  PB_TEST_SERVER="postgresql://postgres:test@$(docker port "$container" 5432/tcp)"
  # The image restarts PostgreSQL once during setup, so wait for the TCP listener.
  deadline=$((SECONDS + 60))
  until docker exec "$container" pg_isready -qh 127.0.0.1; do
    if ((SECONDS >= deadline)); then
      echo 'PostgreSQL did not become ready within 60s.' >&2
      docker logs "$container" >&2 || true
      exit 1
    fi
    sleep 0.5
  done
fi
export DATA_DIR="$work/data" EDITOR_PROXY_SECRET=""
bin="$PWD/node_modules/.bin"

"$bin/tsx" tests/create-databases.ts "$PB_TEST_SERVER" main_test auth_test publish_test
for name in main_test auth_test publish_test; do
  DATABASE_URL="$PB_TEST_SERVER/$name" "$bin/tsx" scripts/migrate.ts > /dev/null
done

suite() {
  local database="$1"
  shift
  DATABASE_URL="$PB_TEST_SERVER/$database" "$bin/tsx" --test --test-concurrency=1 "$@"
}

mode="${1:-}"
if [[ $# -gt 0 && "$mode" != e2e && "$mode" != media ]]; then
  suite "$@"
  exit
elif [[ $# -eq 0 ]]; then
  suite main_test tests/{database,migrations}.integration.ts
  suite auth_test tests/{auth,editor-proxy}.integration.ts
  suite publish_test tests/{publications,ideas}.integration.ts
  exit
fi

export DATABASE_URL="$PB_TEST_SERVER/publish_test" PUBLISHER_ENABLED=true
port="$("$bin/tsx" tests/free-port.ts)"
export EDITOR_ORIGIN="http://localhost:$port" EDITOR_PASSWORD=e2e-test-password EDITOR_PORT="$port"
EDITOR_SESSION_SECRET="$(openssl rand -hex 32)"
export EDITOR_SESSION_SECRET
# Pass an explicit environment and empty EDITOR_PROXY_SECRET so dotenv cannot load .env overrides.
(cd apps/editor && exec env -i \
  PATH="$PATH" \
  HOME="$work" \
  TMPDIR="$work" \
  NODE_ENV=production \
  DATABASE_URL="$DATABASE_URL" \
  DATA_DIR="$DATA_DIR" \
  EDITOR_PORT="$port" \
  EDITOR_ORIGIN="$EDITOR_ORIGIN" \
  EDITOR_PASSWORD="$EDITOR_PASSWORD" \
  EDITOR_SESSION_SECRET="$EDITOR_SESSION_SECRET" \
  EDITOR_PROXY_SECRET="" \
  PUBLISHER_ENABLED=true \
  "$bin/next" start --hostname 127.0.0.1 --port "$port") > "$work/editor.log" 2>&1 &
editor=$!
deadline=$((SECONDS + 60))
while true; do
  if ! kill -0 "$editor" 2> /dev/null; then
    echo '--- editor log' >&2
    cat "$work/editor.log" >&2
    exit 1
  fi
  status="$(curl -s -o /dev/null --max-time 5 -w '%{http_code}' "$EDITOR_ORIGIN/login")" || status="curl:$?"
  [[ "$status" == 2* ]] && break
  if ((SECONDS >= deadline)); then
    echo "Editor did not become ready within 60s (last status: $status)." >&2
    echo '--- editor log' >&2
    cat "$work/editor.log" >&2
    exit 1
  fi
  sleep 0.5
done
if [[ "$mode" == media ]]; then
  "$bin/tsx" scripts/seed.ts
  run=("$bin/tsx" scripts/record-demo.ts "${@:2}")
else
  run=("$bin/playwright" test "${@:2}")
fi
"${run[@]}" || {
  status=$?
  echo '--- editor log' >&2
  cat "$work/editor.log" >&2
  exit "$status"
}
