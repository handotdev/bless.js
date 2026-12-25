#!/bin/bash
# Export a fresh 30-second movie or inspect selected zero-based frame numbers.
set -eo pipefail
cd "$(dirname "$0")"
usage() {
  echo "Usage: bash render.sh wide|tall [frame numbers 0-1799]" >&2
  exit 2
}
case "${1:-}" in
  wide|tall) mode=$1 ;;
  *) usage ;;
esac
shift
intro=()
needs_join=true
body=()
for frame in "$@"; do
  if ! [[ "$frame" =~ ^[0-9]{1,4}$ ]] || (( 10#$frame >= 1800 )); then
    usage
  fi
  frame=$((10#$frame))
  if (( frame == 179 )); then needs_join=false; fi
  if (( frame < 180 )); then
    intro+=("$frame")
  else
    body+=("$frame")
  fi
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
clang++ src/flight.cpp "${opts[@]}" -o "$out/flight"
clang++ src/film.cpp "${opts[@]}" -framework CoreText -o "$out/film"
if (( $# )); then
  # Some frames at the start of the body zoom into the last intro frame.
  if (( ${#body[@]} )) && "$needs_join"; then intro+=(179); fi
  "$out/flight" "$mode" "${intro[@]}"
  if (( ${#body[@]} )); then "$out/film" "$mode" "${body[@]}"; fi
  exit 0
fi

swiftc -O -suppress-warnings src/encode.swift -o "$out/encode"
"$python" src/mix.py "$out/mix.wav"
movie="$out/Vessel-$mode.mp4"
{
  "$out/flight" "$mode" movie && "$out/film" "$mode" movie
} | "$out/encode" --aspect "$mode" --audio "$out/mix.wav" --out "$movie"
"$out/encode" --probe "$movie"
