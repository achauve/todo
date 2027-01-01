#!/usr/bin/env bash
# Runs a command in the image of Playwright, for example:
#   .github/scripts/run-in-playwright.sh pnpm test:e2e
#
# Only the browsers and the system come from the image. Everything else is the
# one of the job, at the same paths: user, home, checkout, Node.js and pnpm. The
# network too, so that Postgres answers at the same address.
set -euo pipefail

# The time zone of the image is the one of Los Angeles, the runner is in UTC.
# --ipc: Chromium runs out of shared memory otherwise (Playwright docs).
exec docker run --rm --init --ipc host --network host \
  --user "$(id -u):$(id -g)" \
  --volume /etc/passwd:/etc/passwd:ro \
  --volume "$HOME:$HOME" \
  --volume "$RUNNER_TOOL_CACHE:$RUNNER_TOOL_CACHE:ro" \
  --workdir "$PWD" \
  --env HOME --env PATH --env TZ=UTC \
  --env CI --env GITHUB_ACTIONS --env GITHUB_WORKSPACE \
  --env DATABASE_URL \
  "$PLAYWRIGHT_IMAGE" "$@"
