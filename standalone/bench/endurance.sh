#!/bin/sh
# This is an endurance check. Its four concurrent jobs never contribute to
# the server throughput comparisons. Each process uses its own database.
set -eu
cd "$(dirname "$0")/../.."
label=${1:-final}
release=${2:-final}
seconds=${3:-1830}
case "$label$release$seconds" in *[!a-zA-Z0-9-]*) exit 2 ;; esac
apps="standalone/artifacts/$release"
dest=standalone/evidence/soak
linux=standalone/evidence/linux
logs=".work/standalone/$label-endurance"
mkdir -p "$dest" "$linux" .work/standalone
mkdir "$logs"
for target in darwin-arm64 linux-arm64 linux-x64; do
  test -x "$apps/$target/record-shop"
  node --input-type=module -e '
    import fs from "node:fs"
    import {createHash} from "node:crypto"
    import assert from "node:assert/strict"
    const [app,report]=process.argv.slice(1)
    assert.equal(createHash("sha256").update(fs.readFileSync(app)).digest("hex"),JSON.parse(fs.readFileSync(report)).sha256)
  ' "$apps/$target/record-shop" "standalone/evidence/release-$release/$target-record-shop.json"
done
for output in "$dest/$label-darwin-arm64-1.json" "$dest/$label-darwin-arm64-8.json" "$linux/$label-arm64-mixed.json" "$linux/$label-x64-mixed.json"; do
  if [ -e "$output" ]; then echo "Use a new output label" >&2; exit 1; fi
done
pids=""
for n in 1 8; do
  node standalone/bench/soak.mjs --binary="$apps/darwin-arm64/record-shop" --workers="$n" --seconds="$seconds" \
    --out="$dest/$label-darwin-arm64-$n.json" > "$logs/mac-$n.txt" 2>&1 &
  pids="$pids $!"
done
for arch in arm64 x64; do
  node standalone/container/isolate.mjs --binary="$apps/linux-$arch/record-shop" --target="linux-$arch" --app=record-shop \
    --quick --workers=8 --soak="$seconds" --out="$linux/$label-$arch-mixed.json" > "$logs/linux-$arch.txt" 2>&1 &
  pids="$pids $!"
done
ok=0
for pid in $pids; do wait "$pid" || ok=1; done
for file in "$logs"/*.txt; do
  echo "$file"
  tail -6 "$file"
  sed "s|$PWD|<repo>|g" "$file" > "$dest/$label-$(basename "$file")"
done
if [ "$ok" = 0 ] && [ "$seconds" -ge 1800 ]; then
  node standalone/bench/check-soak.mjs "$label" "$release" > "$dest/$label-summary.json"
fi
exit "$ok"
