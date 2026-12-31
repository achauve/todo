#!/usr/bin/env bash
# Warns about the e2e tests that failed, then passed on a retry: Playwright and
# the job are green, but docs/merge-process.md says such a test stops the merge.
#
# Reads the JSON report of Playwright (playwright.config.ts), writes one warning
# annotation per test, and their number to the `count` step output.
set -euo pipefail

readonly results="${1:-playwright-results.json}"

if [ ! -s "$results" ]; then
  echo "::warning title=No e2e results::$results is missing: tests saved by a retry cannot be detected."
  echo "count=0" >>"$GITHUB_OUTPUT"
  exit 0
fi

# Line breaks and % are neutralised, so that a title stays inside its annotation.
retried="$(jq -r '
  [ .. | objects | select(has("tests") and has("file")) | . as $spec
    | $spec.tests[] | select(.status == "flaky")
    | "\($spec.file):\($spec.line) \($spec.title) [\(.projectName)]" ]
  | unique[] | gsub("[\\r\\n]"; " ") | gsub("%"; "percent")
' "$results")"

count=0
while IFS= read -r test; do
  [ -n "$test" ] || continue
  count=$((count + 1))
  echo "::warning title=E2E test saved by a retry::$test failed, then passed on a retry. Do not merge: see docs/merge-process.md. The trace is in the artifact 'playwright-report' of this run."
done <<<"$retried"

echo "Tests saved by a retry: $count"
echo "count=$count" >>"$GITHUB_OUTPUT"
