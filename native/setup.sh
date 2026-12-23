#!/bin/sh
# Fetch the immutable release into the project, with no global links or installer.
set -eu
cd "$(dirname "$0")"
version=0.0.19
work="$(cd .. && pwd)/.work/blood"
case "${1:-$(uname -sm)}" in
  "Darwin arm64"|macos-arm64) target=macos-arm64; hash=7cbb55dae59d7224e2d1fb1c6a204a4d360105c258f7a8a0e463637ced922128 ;;
  "Linux aarch64"|linux-arm64) target=linux-arm64; hash=248d179c4d42c238a05ab8508b5de2c9ee32782290532274e8056393e46d1e90 ;;
  "Linux x86_64"|linux-x86_64) target=linux-x86_64; hash=1ed9c1a22f26a5de04901a0cd2ac4e5dc86fc74dc1151231d30cc01f88a1b9c8 ;;
  *) echo "No pinned Blood toolchain for this host" >&2; exit 1 ;;
esac
mkdir -p "$work/home"
file="blood-$version-$target.tar.gz"
verify_archive() {
  if command -v sha256sum >/dev/null; then
    echo "$hash  $1" | sha256sum -c -
  else
    echo "$hash  $1" | shasum -a 256 -c -
  fi
}
cd "$work"
if [ ! -f "$file" ]; then
  curl -q -fsSL --retry 2 "https://github.com/anomalyco/blood/releases/download/v$version/$file" -o "$file.partial"
  verify_archive "$file.partial"
  mv "$file.partial" "$file"
else
  verify_archive "$file"
fi
if [ "${2:-}" = "--archive-only" ]; then exit 0; fi
if [ ! -f "$target/std-store/sysroot.k2" ] || [ ! -x "$target/blood" ]; then
  stage=$(mktemp -d "$target.XXXXXX")
  tar -xzf "$file" -C "$stage"
  test -x "$stage/blood"
  test -f "$stage/std-store/sysroot.k2"
  if [ -e "$target" ]; then
    echo "Incomplete $target toolchain. Move it aside and retry." >&2
    exit 1
  fi
  mv "$stage" "$target"
fi
HOME="$work/home" BLOOD_CALLS=0 "$work/$target/blood" --version
