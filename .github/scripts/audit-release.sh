#!/usr/bin/env bash
# Run from the workspace root after packing. Never run installer code here.
set -euo pipefail
audit=(npm audit --audit=true --package-lock-only --ignore-scripts --include=dev --include=optional --audit-level=high)
echo "Checking workspace dependencies"
"${audit[@]}"

echo "Checking the offline release compressor"
(cd tools/npm/compression && "${audit[@]}")

echo "Checking the starter inside the packed installer"
release=.work/npm-release
filename=$(node -p "require('./$release/manifest.json').generator.filename")
starter=$(mktemp -d)
trap 'rm -rf -- "$starter"' EXIT
tar -xOf "$release/$filename" package/template/package.json > "$starter/package.json"
tar -xOf "$release/$filename" package/runtime/starter-lock.json > "$starter/package-lock.json"
cd "$starter"
"${audit[@]}" --registry=https://registry.npmjs.org/
