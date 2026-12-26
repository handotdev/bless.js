#!/bin/sh
set -eu
cd "$(dirname "$0")"
work="$(cd .. && pwd)/.work/blood"
case "$(uname -sm)" in
  "Darwin arm64") target=macos-arm64 ;;
  "Linux aarch64") target=linux-arm64 ;;
  "Linux x86_64") target=linux-x86_64 ;;
  *) echo "No pinned Blood compiler for this target" >&2; exit 1 ;;
esac
export HOME="$work/home"
export BLOOD_CALLS=0
mkdir -p "$HOME" bin
exec "$work/$(cat blood.version)/$target/blood" "$@"
