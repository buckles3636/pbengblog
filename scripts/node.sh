#!/usr/bin/env bash
# Runs a command with this repository in a Node container, for hosts without Node.
# Forwards PB_TEST_SERVER for test:db; test:e2e, media and test:py run on the host.
set -euo pipefail
project_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
container_args=()
if [[ -n "${PB_NODE_CONTAINER_NAME:-}" ]]; then
  container_args+=(--name "$PB_NODE_CONTAINER_NAME" --memory 2g --cpus 2 --pids-limit 256)
fi
if [[ -n "${PB_TEST_SERVER:-}" ]]; then
  container_args+=(-e PB_TEST_SERVER)
fi
exec docker run "${container_args[@]}" --rm --network host --user "$(id -u):$(id -g)" -e npm_config_cache=/tmp/npm-cache -v "$project_dir:/app" -w /app node:24-bookworm-slim "$@"
