#!/usr/bin/env bash
# Writes the notes of a version, in French, on the standard output: the message
# of the tag, then the pull requests merged since the previous version. Each one
# is a commit of main whose subject is its title (squash merge).
#
#   release-notes.sh v1.2.3               the notes of an existing tag
#   release-notes.sh v1.2.3 origin/main   a preview, before the tag exists
set -euo pipefail

readonly tag="$1"
readonly target="${2:-refs/tags/$tag}"
readonly url="https://github.com/${GITHUB_REPOSITORY:-achauve/todo}"

previous="$(git describe --tags --abbrev=0 --match 'v[0-9]*' --exclude "$tag" "$target" 2>/dev/null || true)"

# A tag with a message is an object of its own; without one, it is the commit.
if [ "$(git cat-file -t "$target")" = "tag" ]; then
  git for-each-ref --format='%(contents:subject)%0a%0a%(contents:body)' "refs/tags/$tag"
fi

git log --reverse --format=%s "${previous:+$previous..}$target" | awk '
  {
    type = "other"; text = $0
    if (match($0, /^[a-z]+(\([^)]*\))?!?: /)) {
      prefix = substr($0, 1, RLENGTH); text = substr($0, RLENGTH + 1)
      if (prefix ~ /^chore: $/ && text ~ /^release /) next
      # Mockups are not in the application.
      if (prefix ~ /^feat/ && prefix !~ /\(design\)/) type = "feat"
      if (prefix ~ /^fix/) type = "fix"
    }
    # Between backticks, the name of a package (@types/node) calls nobody.
    gsub(/@[^ ]+/, "`&`", text)
    list[type] = list[type] "- " toupper(substr(text, 1, 1)) substr(text, 2) "\n"
  }
  END {
    if (list["feat"]) printf "## Nouveautés\n\n%s\n", list["feat"]
    if (list["fix"]) printf "## Corrections\n\n%s\n", list["fix"]
    if (list["other"])
      printf "<details>\n<summary>Technique</summary>\n\n%s\n</details>\n\n", list["other"]
  }'

if [ -n "$previous" ]; then
  echo "[Tous les changements depuis $previous]($url/compare/$previous...$tag)"
fi
