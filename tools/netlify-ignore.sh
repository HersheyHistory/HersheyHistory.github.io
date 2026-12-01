#!/usr/bin/env bash
# Netlify's "ignore" check: exit 0 to skip a build, 1 to build.
# Skip only when every changed file is the draft or a photo, since the editor
# reads those from GitHub directly. Always build when there's nothing to
# compare against (the first build, or a cleared cache).
if [ -z "$CACHED_COMMIT_REF" ] || [ "$CACHED_COMMIT_REF" = "$COMMIT_REF" ]; then
  exit 1
fi
if ! git cat-file -e "$CACHED_COMMIT_REF" 2>/dev/null; then
  exit 1
fi
git diff --quiet "$CACHED_COMMIT_REF" "$COMMIT_REF" -- . \
  ':(exclude)public/landmarks.json' ':(exclude)public/images'
