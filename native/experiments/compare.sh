#!/bin/sh
# Run from any location in this local checkout. The baseline is the first
# production listener checkpoint, so results stay reproducible after a fix.
set -eu
cd "$(dirname "$0")/../.."
case "${1:-}" in
  inplace|nonblocking|vectored|encoding|forward) selected=$1 ;;
  *) echo "Usage: native/experiments/compare.sh inplace|nonblocking|vectored|encoding|forward" >&2; exit 2 ;;
esac
if [ "$(uname -sm)" != "Darwin arm64" ]; then echo "Instrumented on macOS arm64 only" >&2; exit 2; fi
native/setup.sh
root=$PWD
work="$root/.work/blood"
base=40f57debdf8539eebdbf265ffeb326a48247f545
runtime=62554eb
compiler="$work/$(cat native/blood.version)/macos-arm64/blood"
dir=$(mktemp -d "$work/compare.XXXXXX")
export BLOOD_CALLS=0 HOME="$work/home"
# At this checkpoint both the renderer and listener have the files in memory.
# Later builds save memory by skipping the renderer's duplicate preload. Using
# those builds here would compare two different storage strategies as well.
fixture="$dir/fixture"
mkdir -p "$fixture/native" "$fixture/node_modules"
git archive "$runtime" packages/blessjs bench/bless bench/shared bench/fixture.mjs \
  bench/http.mjs bench/meter.c package-lock.json | tar -xf - -C "$fixture"
cp native/profile.mjs "$fixture/native/"
cp -R "$fixture/packages/blessjs" "$fixture/node_modules/blessjs"
if ! cmp -s package-lock.json "$fixture/package-lock.json"; then
  echo "Workspace lockfile differs from the captured run. Check tool versions before comparing." >&2
fi
(
  cd "$fixture"
  node --input-type=module -e 'import { generate } from "./bench/fixture.mjs"; generate("bless", 5)'
  cd bench/bless
  node ../../packages/blessjs/bin/bless.mjs build
)
for build in base "$selected"; do
  mkdir -p "$dir/$build"
  git archive "$base" native/package.blood native/src | tar -xf - -C "$dir/$build"
  (
    cd "$dir/$build/native"
    if [ "$build" != base ]; then
      patch -p1 < "$root/native/experiments/$selected.patch"
    fi
    "$compiler" check
    "$compiler" build bless.main -o bless
  )
  node native/check.mjs "$dir/$build/native/bless"
  if [ "$build" != forward ]; then node native/static-check.mjs "$dir/$build/native/bless"; fi
done
if [ "$selected" = forward ]; then
  # Only the release path serves static files without a renderer. The forward
  # control is expected to need the renderer and is checked with full responses.
  node "$fixture/native/profile.mjs" direct "$dir/forward/native/bless" "$dir/base/native/bless"
  selected=direct
else
  node "$fixture/native/profile.mjs" "$selected" "$dir/base/native/bless" "$dir/$selected/native/bless"
fi
cp "$fixture/.work/blood/$selected.json" "$fixture/.work/blood/$selected.trials.json.gz" "$work/"
echo "Summary and raw trials are in .work/blood/$selected.json and .work/blood/$selected.trials.json.gz"
