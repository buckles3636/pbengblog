#!/usr/bin/env bash
# Fails and lists the files when shared code differs from the template.
set -euo pipefail
source "$(dirname -- "${BASH_SOURCE[0]}")/template.sh"

fetch_template
excluded=()
for path in "${own_paths[@]}"; do excluded+=(":(exclude)$path"); done
changed="$({
  git diff --name-only "$template_ref" -- . "${excluded[@]}"
  git ls-files --others --exclude-standard -- . "${excluded[@]}"
} | sort -u)"
if [[ -n "$changed" ]]; then
  printf 'Shared files differ from the template. Change them there first, then pull:\n%s\n' \
    "$changed" >&2
  exit 1
fi
echo 'Shared code matches the template.'
