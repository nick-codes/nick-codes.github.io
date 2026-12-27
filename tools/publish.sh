#!/usr/bin/env bash
# Makes the gh-pages checkout match the build and pushes it: tools/publish.sh <dist> <checkout>
set -euo pipefail
dist="${1:?build directory required}"
target="${2:?gh-pages checkout required}"
test -s "$dist/version.json"
test -e "$target/.git"

# The domain a repository serves never changes in a release; a mismatch means the wrong target.
if [ -f "$target/CNAME" ] && [ "$(tr -d '[:space:]' < "$target/CNAME")" != "$(tr -d '[:space:]' < "$dist/CNAME")" ]; then
  echo "::error::The build is for $(cat "$dist/CNAME") but the target serves $(cat "$target/CNAME")"
  exit 1
fi

# Keep earlier scripts and styles: a page cached before this release still asks for them.
rsync -a --checksum --delete --exclude='/.git' \
  --filter='P /assets/*.js' --filter='P /assets/*.css' "$dist/" "$target/"

git -C "$target" config user.name 'github-actions[bot]'
git -C "$target" config user.email '41898282+github-actions[bot]@users.noreply.github.com'
git -C "$target" add -A
if git -C "$target" diff --cached --quiet; then
  echo "Nothing changed"
else
  git -C "$target" commit -q -m "Publish ${GITHUB_REF_NAME:-local} (${GITHUB_SHA:-unknown})"
  git -C "$target" push origin HEAD:gh-pages
fi
