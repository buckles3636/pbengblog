#!/usr/bin/env bash
# Usage: test-db.sh                    all database tests
#        test-db.sh DATABASE FILE...   chosen tests on main_test, auth_test or publish_test
#        test-db.sh e2e [OPTION...]    browser tests against the built editor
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
  container="$(docker run -d --rm -e POSTGRES_PASSWORD=test -p 127.0.0.1::5432 \
    --tmpfs /var/lib/postgresql/data postgres:17-alpine -c fsync=off)"
  PB_TEST_SERVER="postgresql://postgres:test@$(docker port "$container" 5432/tcp)"
  # The image restarts PostgreSQL once during setup, so wait for the TCP listener.
  until docker exec "$container" pg_isready -qh 127.0.0.1; do sleep 0.5; done
fi
export DATA_DIR="$work/data"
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

if [[ $# -gt 0 && "$1" != e2e ]]; then
  suite "$@"
  exit
elif [[ $# -eq 0 ]]; then
  suite main_test tests/{database,migrations}.integration.ts
  suite auth_test tests/{auth,editor-proxy}.integration.ts
  suite publish_test tests/{publications,ideas}.integration.ts
  exit
fi

export DATABASE_URL="$PB_TEST_SERVER/publish_test" PUBLISHER_ENABLED=true
export EDITOR_PORT="${EDITOR_PORT:-3911}"
export EDITOR_ORIGIN="http://localhost:$EDITOR_PORT" EDITOR_PASSWORD=e2e-test-password
EDITOR_SESSION_SECRET="$(openssl rand -hex 32)"
export EDITOR_SESSION_SECRET
(cd apps/editor && exec "$bin/next" start --hostname 127.0.0.1 --port "$EDITOR_PORT") > "$work/editor.log" &
editor=$!
for _ in {1..60}; do curl -fso /dev/null "$EDITOR_ORIGIN/login" && break || sleep 0.5; done
"$bin/playwright" test "${@:2}"
