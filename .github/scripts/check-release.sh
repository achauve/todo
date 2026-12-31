#!/usr/bin/env bash
# Refuses to release a tag that is not the version of the application, that is
# not on main, or whose commit did not pass the CI. Reads only.
#
#   check-release.sh v1.2.3
#
# Needs `gh` signed in, GITHUB_REPOSITORY, and origin/main up to date.
set -euo pipefail

readonly tag="$1"
readonly repository="${GITHUB_REPOSITORY:-achauve/todo}"
# The jobs of .github/workflows/ci.yml, run by GitHub Actions (15368).
readonly checks=("Quality checks" "E2E tests")

refuse() {
  echo "::error title=Release refused::$1"
  exit 1
}

[[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] ||
  refuse "The tag must look like v1.2.3."

commit="$(git rev-parse --verify --quiet "refs/tags/$tag^{commit}")" ||
  refuse "The tag does not exist."

git merge-base --is-ancestor "$commit" origin/main ||
  refuse "The commit of $tag is not on main."

version="$(git show "$commit:package.json" 2>/dev/null | jq -r .version || true)"
[ "v$version" = "$tag" ] ||
  refuse "package.json says ${version:-nothing} at this commit: the application would show another version than $tag."

runs="$(gh api "repos/$repository/commits/$commit/check-runs?app_id=15368&per_page=100")"
for check in "${checks[@]}"; do
  result="$(jq -r --arg name "$check" \
    '[.check_runs[] | select(.name == $name)] | max_by(.id) | .conclusion // .status // "missing"' <<<"$runs")"
  [ "$result" = "success" ] ||
    refuse "The check '$check' of this commit is not green ($result). Once it is, run this workflow again."
done

echo "$tag can be released: $commit is on main and its CI is green."
