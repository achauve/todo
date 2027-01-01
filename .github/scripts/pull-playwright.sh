#!/usr/bin/env bash
# Pulls the official image of Playwright (PLAYWRIGHT_IMAGE, see ci.yml): it holds
# the browsers and their system libraries, so that nothing comes from the Ubuntu
# mirrors, which can be very slow.
#
# Fails first when the image is not the one of the Playwright of the project:
# each version only starts its own browsers.
set -euo pipefail

version="$(pnpm exec playwright --version)" # "Version 1.2.3"
version="${version#Version }"
readonly version
readonly tag="v$version-resolute"

case "$PLAYWRIGHT_IMAGE" in
  *":$tag@sha256:"*) ;;
  *)
    echo "::error title=Playwright and its image differ::The project uses Playwright $version, the image is $PLAYWRIGHT_IMAGE. In .github/workflows/ci.yml, set PLAYWRIGHT_IMAGE to the tag $tag with its digest. To read the digest: docker buildx imagetools inspect mcr.microsoft.com/playwright:$tag"
    exit 1
    ;;
esac

docker pull --quiet "$PLAYWRIGHT_IMAGE"
