#!/usr/bin/env bash
# Installs and starts a systemd user service from ops/: publisher, backup or preview.
set -euo pipefail
umask 077
project_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$project_dir"
units="$HOME/.config/systemd/user"

require() {
  [[ -f "$1" ]] || { echo "Create $1 first; see docs/OPERATIONS.md." >&2; exit 1; }
}

setting() {
  bash scripts/node.sh node_modules/.bin/tsx scripts/setting.ts "$1"
}

install_unit() {
  local escaped template
  escaped="${project_dir//\\/\\\\}"
  escaped="${escaped//\"/\\\"}"
  escaped="${escaped//%/%%}"
  template="$(<"ops/$1")"
  template="${template//@WEB_PORT@/"${web_port:-}"}"
  mkdir -p "$units"
  printf '%s\n' "${template//@PROJECT_DIR@/"$escaped"}" > "$units/$1"
}

prepare_publisher() {
  require .local/deploy-config.json
  python3 -m venv .local/publisher-venv
  .local/publisher-venv/bin/pip install --disable-pip-version-check -r scripts/publisher-requirements.txt
  local url
  url="$(setting DATABASE_URL)"
  DATABASE_URL="$url" .local/publisher-venv/bin/python scripts/publisher.py --write-config
}

case "${1:-}" in
  publisher)
    prepare_publisher
    install_unit pbengblog-publisher.service
    start=pbengblog-publisher.service
    ;;
  backup)
    require .local/backup.env
    install_unit pbengblog-backup.service
    install_unit pbengblog-backup.timer
    start=pbengblog-backup.timer
    ;;
  preview)
    web_port="$(setting WEB_PORT)"
    install_unit pbengblog-preview.service
    start=pbengblog-preview.service
    ;;
  *)
    echo 'Usage: bash scripts/install-service.sh publisher|backup|preview' >&2
    exit 1
    ;;
esac
systemctl --user daemon-reload
systemctl --user enable --now "$start"
