# Shared by pull-template.sh and check-template.sh.
cd "$(git -C "$(dirname -- "${BASH_SOURCE[0]}")" rev-parse --show-toplevel)"
template_url="${PB_TEMPLATE_URL:-https://github.com/buckles3636/pbengblog.git}"
template_ref=refs/template/main

# Paths this blog owns: its site folder, readme, agent notes and site/local-paths.
own_paths=(site README.md AGENTS.md CLAUDE.md)
if [[ -f site/local-paths ]]; then
  while read -r path; do
    [[ -z "$path" || "$path" = \#* ]] || own_paths+=("${path%/}")
  done < site/local-paths
fi

fetch_template() {
  git fetch --quiet --no-tags "$template_url" "+refs/heads/main:$template_ref"
}
