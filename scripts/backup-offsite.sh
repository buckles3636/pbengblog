#!/usr/bin/env bash
# Runs backup.sh, copies the result to PB_BACKUP_REMOTE with rclone, verifies it, prunes old ones.
set -euo pipefail
umask 077
project_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$project_dir"
# Checked first: with 0 the pruning below would delete every backup.
keep="${PB_BACKUP_KEEP:-14}"
[[ "$keep" =~ ^[1-9][0-9]{0,3}$ ]] || { echo 'PB_BACKUP_KEEP must be 1 to 9999.' >&2; exit 1; }
mkdir -p .local
exec 9>.local/backup-offsite.lock
flock -n 9 || exit 0
remote="${PB_BACKUP_REMOTE:?Set PB_BACKUP_REMOTE to your rclone backup folder}"
backup_dir="$(bash scripts/backup.sh)"
destination="$remote/$(basename "$backup_dir")"
# Optional client-side encryption: PB_BACKUP_KEY names a passphrase file (0600).
# Only the GPG AES-256 ciphertext and its checksums leave the host.
key="${PB_BACKUP_KEY:-}"
suffix=''
if [[ -n "$key" ]]; then
  suffix=.gpg
  for name in database.dump uploads.tar.gz; do
    gpg --batch --yes --pinentry-mode loopback --passphrase-file "$key" \
      --symmetric --cipher-algo AES256 --output "$backup_dir/$name.gpg" "$backup_dir/$name"
  done
  (cd "$backup_dir" && sha256sum database.dump.gpg uploads.tar.gz.gpg > SHA256SUMS.gpg)
fi
data=(--include "database.dump$suffix" --include "uploads.tar.gz$suffix")
rclone copy "$backup_dir" "$destination" "${data[@]}"
rclone check "$backup_dir" "$destination" --one-way "${data[@]}"
if [[ -n "$key" ]]; then
  # Download again and decrypt: the offsite copy must restore to the original bytes.
  verify="$(mktemp -d)"
  trap 'rm -rf "$verify"' EXIT
  rclone copy "$destination" "$verify"
  for name in database.dump uploads.tar.gz; do
    gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$key" --decrypt "$verify/$name.gpg" \
      | cmp -s - "$backup_dir/$name" || { echo "Decrypted $name does not match" >&2; exit 1; }
  done
fi
# The checksums go last: they mark a complete, verified backup.
rclone copy "$backup_dir" "$destination" --include "SHA256SUMS$suffix"
rm -f "$backup_dir"/*.gpg
printf 'Backup verified at %s\n' "$destination"

# Keep the newest PB_BACKUP_KEEP complete backups and delete everything older, permanently:
# Google Drive's trash counts against the quota.
dated='^[0-9]{8}T[0-9]{6}-[0-9]+$'
# Each listing is read before it is used, so a failed one stops the script.
listing="$(rclone lsf -R --files-only --include '/*/SHA256SUMS*' "$remote")"
mapfile -t complete < <(cut -d/ -f1 <<< "$listing" | grep -E "$dated" | sort -u)
if (( ${#complete[@]} > keep )); then
  oldest="${complete[-keep]}"
  listing="$(rclone lsf --dirs-only "$remote")"
  mapfile -t folders < <(tr -d / <<< "$listing" | grep -E "$dated")
  for folder in "${folders[@]}"; do
    [[ "$folder" < "$oldest" ]] || continue
    rclone purge --drive-use-trash=false "$remote/$folder"
    printf 'Pruned %s\n' "$folder"
  done
fi
