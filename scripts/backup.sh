#!/usr/bin/env bash
# Writes the database and media with checksums to a new folder and prints its path.
set -euo pipefail
umask 077
project_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$project_dir"
backup_root="${PB_BACKUP_DIR:-$project_dir/.local/backups}"
backup_dir="$backup_root/$(date -u +%Y%m%dT%H%M%S)-$RANDOM"
mkdir -p "$backup_dir"
# Files are immutable and written before their database record is committed.
# Copying uploads after the consistent database dump includes all referenced media.
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner --no-acl' > "$backup_dir/database.dump.partial"
mv "$backup_dir/database.dump.partial" "$backup_dir/database.dump"
data_dir="$(bash scripts/node.sh node_modules/.bin/tsx scripts/setting.ts DATA_DIR)"
[[ "$data_dir" = /* ]] || data_dir="$project_dir/$data_dir"
mkdir -p "$data_dir"/{uploads,ascii-art}
tar -C "$data_dir" -czf "$backup_dir/uploads.tar.gz" uploads ascii-art
(cd "$backup_dir" && sha256sum database.dump uploads.tar.gz > SHA256SUMS)
echo "$backup_dir"
