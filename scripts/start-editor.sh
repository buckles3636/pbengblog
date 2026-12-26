#!/usr/bin/env bash
# (Re)starts the built editor in a read-only container on loopback.
set -euo pipefail
project_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$project_dir"
container_name="${PB_EDITOR_CONTAINER:-pbengblog-editor}"
[[ -f .env && -d apps/editor/.next ]] || { echo 'Configure .env and build the editor first.' >&2; exit 1; }
data_dir="$(bash scripts/node.sh node_modules/.bin/tsx scripts/setting.ts DATA_DIR)"
[[ "$data_dir" = /* ]] || data_dir="$project_dir/$data_dir"
port="$(bash scripts/node.sh node_modules/.bin/tsx scripts/setting.ts EDITOR_PORT)"
mkdir -p "$data_dir/uploads"
docker rm -f "$container_name" > /dev/null 2>&1 || true
docker run -d --name "$container_name" --restart unless-stopped \
  --network host --user "$(id -u):$(id -g)" --workdir /app \
  --read-only --tmpfs /tmp:rw,nosuid,size=64m \
  --cap-drop ALL --security-opt no-new-privileges:true \
  --memory 768m --cpus 1 --pids-limit 128 \
  --log-driver json-file --log-opt max-size=10m --log-opt max-file=3 \
  -e DATA_DIR=/data -e EDITOR_PORT="$port" -e npm_config_cache=/tmp/npm-cache \
  --mount "type=bind,src=$project_dir/node_modules,dst=/app/node_modules,readonly" \
  --mount "type=bind,src=$project_dir/package.json,dst=/app/package.json,readonly" \
  --mount "type=bind,src=$project_dir/apps/editor,dst=/app/apps/editor,readonly" \
  --mount "type=bind,src=$project_dir/.env,dst=/app/.env,readonly" \
  --mount "type=bind,src=$data_dir/uploads,dst=/data/uploads" \
  --health-cmd 'node apps/editor/healthcheck.mjs' \
  --health-interval 30s --health-timeout 10s --health-start-period 15s --health-retries 3 \
  node:24-bookworm-slim npm run start --workspace @pbengblog/editor
