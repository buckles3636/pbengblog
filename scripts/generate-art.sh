#!/usr/bin/env bash
# Draws ASCII art for new projects in a container. Optional: without a key it does nothing,
# and a failure never stops the release. Options go to scripts/art/generate.ts.
set -uo pipefail
project_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
key_file="${PB_OPENAI_KEY_FILE:-$project_dir/.local/openai-api-key}"
if [[ ! -r "$key_file" ]]; then
  echo 'ASCII art generation skipped: no API key.'
  exit 0
fi
name_args=()
[[ -z "${PB_NODE_CONTAINER_NAME:-}" ]] || name_args=(--name "$PB_NODE_CONTAINER_NAME-art")
timeout 600 docker run "${name_args[@]}" --rm --network host \
  --memory 1g --cpus 1 --pids-limit 128 --user "$(id -u):$(id -g)" \
  -e npm_config_cache=/tmp/npm-cache -e PB_ART_MODEL -e PB_ART_MAX_NEW \
  -v "$(readlink -f "$key_file"):/run/secrets/openai_api_key:ro" \
  -v "$project_dir:/app" -w /app node:24-bookworm-slim \
  node_modules/.bin/tsx scripts/art/generate.ts "$@" \
  || echo "ASCII art generation failed (exit $?); using the title plates." >&2
exit 0
