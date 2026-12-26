#!/usr/bin/env bash
# Prepares a release and deploys it. Options go to scripts/deploy.py; add --production to go live.
set -euo pipefail
cd "$(dirname -- "${BASH_SOURCE[0]}")/.."
mkdir -p .local
exec 9>.local/publish.lock
flock -n 9 || { echo 'Another release is running.' >&2; exit 1; }
export PB_RELEASE_LOCK_HELD=1
bash scripts/prepare-release.sh
python3 scripts/deploy.py "$(cat .local/prepared-release)" "$@"
