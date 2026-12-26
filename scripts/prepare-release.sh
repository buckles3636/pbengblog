#!/usr/bin/env bash
# Exports the published articles, builds the site and seals it for deployment.
set -euo pipefail
cd "$(dirname -- "${BASH_SOURCE[0]}")/.."
mkdir -p .local
if [[ "${PB_RELEASE_LOCK_HELD:-}" != 1 ]]; then
  exec 9>.local/publish.lock
  flock -n 9 || { echo 'Another release is running.' >&2; exit 1; }
fi
bash scripts/node.sh npm run publish -- "$@"
bash scripts/generate-art.sh
bash scripts/node.sh npm run build:published
bash scripts/node.sh node_modules/.bin/tsx scripts/seal-release.ts
