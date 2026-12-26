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
# Uploads get their dated name after the check, so pruning never counts an incomplete one.
incoming="$remote/incoming"
rclone purge "$incoming" 2> /dev/null || true # Left by an interrupted run.
# Optional client-side encryption: PB_BACKUP_KEY names a passphrase file (0600).
# Only the GPG AES-256 ciphertext and its checksums leave the host.
key="${PB_BACKUP_KEY:-}"
if [[ -n "$key" ]]; then
  for name in database.dump uploads.tar.gz; do
    gpg --batch --yes --pinentry-mode loopback --passphrase-file "$key" \
      --symmetric --cipher-algo AES256 --output "$backup_dir/$name.gpg" "$backup_dir/$name"
  done
  (cd "$backup_dir" && sha256sum database.dump.gpg uploads.tar.gz.gpg > SHA256SUMS.gpg)
  rclone copy "$backup_dir" "$incoming" --include database.dump.gpg --include uploads.tar.gz.gpg --include SHA256SUMS.gpg
  rclone check "$backup_dir" "$incoming" --one-way --include '*.gpg'
  # Download again and decrypt: the offsite copy must restore to the original bytes.
  verify="$(mktemp -d)"
  trap 'rm -rf "$verify"' EXIT
  rclone copy "$incoming" "$verify"
  (cd "$verify" && sha256sum -c --quiet SHA256SUMS.gpg)
  for name in database.dump uploads.tar.gz; do
    gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$key" --decrypt "$verify/$name.gpg" \
      | cmp -s - "$backup_dir/$name" || { echo "Decrypted $name does not match" >&2; exit 1; }
  done
  rm -f "$backup_dir"/*.gpg "$backup_dir/SHA256SUMS.gpg"
else
  rclone copy "$backup_dir" "$incoming" --include database.dump --include uploads.tar.gz --include SHA256SUMS
  rclone check "$backup_dir" "$incoming" --one-way
fi
rclone moveto "$incoming" "$destination"
printf 'Backup verified at %s\n' "$destination"

# Keep the newest PB_BACKUP_KEEP timestamped backups; older ones are deleted
# permanently, not moved to Google Drive's trash, which counts against the quota.
mapfile -t backups < <(rclone lsf --dirs-only "$remote" | grep -E '^[0-9]{8}T[0-9]{6}-[0-9]+/$' | sort)
if (( ${#backups[@]} > keep )); then
  for old in "${backups[@]:0:${#backups[@]}-keep}"; do
    rclone purge --drive-use-trash=false "$remote/${old%/}"
  done
  printf 'Pruned %d old backup(s); kept newest %d\n' "$(( ${#backups[@]} - keep ))" "$keep"
fi
