#!/bin/bash
# Export a fresh 38-second movie or inspect selected zero-based frame numbers.
set -eo pipefail
cd "$(dirname "$0")"
usage() {
  echo "Usage: bash render.sh wide|tall|square [frame numbers from 0, max 2279 or 1139 for square]" >&2
  echo "       bash render.sh all  (render all formats with comparison and rehearsal players)" >&2
  exit 2
}
case "${1:-}" in
  wide|tall|square) mode=$1 ;;
  all) [[ $# == 1 ]] || usage; mode=all ;;
  *) usage ;;
esac
shift
count=2280
if [[ "$mode" == square ]]; then count=1140; fi
frames=()
for frame in "$@"; do
  if ! [[ "$frame" =~ ^[0-9]{1,4}$ ]] || (( 10#$frame >= count )); then
    usage
  fi
  frames+=("$((10#$frame))")
done
if (( $# == 0 )); then
  python=${PYTHON:-python3}
  if ! "$python" -c "import numpy" 2>/dev/null; then
    echo "Set PYTHON to a Python 3 interpreter with NumPy installed. See river/README.md." >&2
    exit 1
  fi
fi

mkdir -p ../out
out=$(mktemp -d "$PWD/../out/river-$mode-XXXXXX")
export RIVER_OUT="$out"
echo "Writing $mode to $out" >&2
opts=(-std=c++20 -mcpu=native -ffast-math -O3 -framework CoreGraphics -framework ImageIO -framework CoreFoundation)
clang++ src/film.cpp "${opts[@]}" -framework CoreText -o "$out/film"
if (( $# )); then
  "$out/film" "$mode" "${frames[@]}"
  exit 0
fi

swiftc -O -suppress-warnings src/encode.swift -o "$out/encode"
"$python" -B src/needle_mix.py "$out/mix.wav"
export_film() {
  local aspect=$1 movie="$out/$2"
  "$out/film" "$aspect" movie | "$out/encode" --aspect "$aspect" --audio "$out/mix.wav" --out "$movie"
  "$out/encode" --probe "$movie"
}

if [[ $mode == all ]]; then
  export_film square "Vessel Square.mp4"
  export_film wide "Vessel.mp4"
  export_film tall "Vessel Vertical.mp4"
  "$python" -B src/needle_mix.py "$out/Under narration.wav" --under
  mkdir "$out/assets"
  cp media/type/{Sora500,Mono}.ttf ../../../docs/vessel-logo.svg \
    ../../../examples/docs/public/type/{sora,paper-mono}-LICENSE.txt "$out/assets/"
  cp review/{Compare,Rehearse}.html "$out/"
  echo "Open $out/Compare.html or $out/Rehearse.html"
else
  export_film "$mode" "Vessel-$mode.mp4"
fi
