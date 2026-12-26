#!/usr/bin/env bash
# Merges the template into this blog and keeps the paths this blog owns. Never pushes.
# --adopt takes all shared files from the template instead of merging them. Use it once, for
# a blog whose own changes to shared code are already in the template.
set -euo pipefail
source "$(dirname -- "${BASH_SOURCE[0]}")/template.sh"

# The last common commit. After the template's one-time history rewrite there is none; then it
# is the newest template commit whose files equal one of our own commits.
shared_base() {
  git merge-base HEAD "$template_ref" && return
  awk 'NR == FNR { ours[$2]; next } $2 in ours && !found { print $1; found = 1 }' \
    <(git log --format='%H %T' HEAD) <(git log --format='%H %T' "$template_ref")
}

keep_own_paths() {
  local path
  for path in "${own_paths[@]}"; do
    git rm -rqf --cached --ignore-unmatch -- "$path"
    if git cat-file -e "HEAD:$path" 2> /dev/null; then
      git restore --source=HEAD --staged --worktree -- "$path"
    fi
  done
  git clean -fdq -- "${own_paths[@]}"
}

main() {
  local base conflicts version status=0
  [[ -z "$(git status --porcelain)" ]] || { echo 'Commit your changes first.' >&2; return 1; }
  fetch_template
  version="$(git rev-parse --short "$template_ref")"
  if git merge-base --is-ancestor "$template_ref" HEAD; then
    echo "Already up to date with template $version."
    return
  fi
  if [[ "${1:-}" == --adopt ]]; then
    git read-tree --reset -u "$template_ref"
  else
    base="$(shared_base)"
    [[ -n "$base" ]] || { echo 'No shared commit with the template; see --adopt.' >&2; return 1; }
    git merge-recursive "$base" -- HEAD "$template_ref" > /dev/null || status=$?
    # 1 means conflicts. Above that the merge did not run; the tree was clean, so restore it.
    if ((status > 1)); then
      git reset --quiet --hard
      echo "The merge failed (git exit $status). Nothing was changed." >&2
      return 1
    fi
  fi
  git rev-parse "$template_ref" > "$(git rev-parse --git-path MERGE_HEAD)"
  echo "Pull template $version" > "$(git rev-parse --git-path MERGE_MSG)"
  keep_own_paths
  conflicts="$(git diff --name-only --diff-filter=U)"
  if [[ -n "$conflicts" ]]; then
    echo 'Resolve these conflicts, then git add and git commit (or git merge --abort):' >&2
    echo "$conflicts" >&2
    return 1
  fi
  git commit --quiet --no-edit
  echo "Merged template $version. Review it, then push it yourself."
}

# Read completely before running: the merge may replace this file.
{ main "$@"; exit; }
