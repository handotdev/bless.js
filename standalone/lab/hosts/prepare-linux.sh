#!/bin/sh
# Optional Linux development probe. Cross-compile only the Rust dependency.
# Use the host tools isolated by prepare-v8.sh. No global rustup state.
set -eu
umask 077
test "$(uname -sm)" = 'Darwin arm64'
case "${1:-}" in
  arm64)
    target=aarch64-unknown-linux-gnu
    rust=1cf7e2ef58ed1cfa6f1adea18e155cbf254c1951f39e5f5e3376879f55fd64a4
    v8=cba08428385cbcd7f62e0ebd47646a65656372d6e762356f7212cb0d5dfafbe7 ;;
  x64)
    target=x86_64-unknown-linux-gnu
    rust=3e58dff2d0b72196b5ea4e90536e174d400de88564a52694686b81e091169933
    v8=c5182b69b5530da17d086a99deb595509af439cc26cc3612713087ebd75b7894 ;;
  *) echo "Usage: sh $0 arm64|x64 inputs|build" >&2; exit 2 ;;
esac
cd "$(dirname "$0")/../../../.work/standalone/v8-evaluate"
base=$PWD
sdk=$base/sdk
out=$base/linux-$1
mkdir -p "$out"
test -x "$sdk/bin/cargo"
check() {
  printf '%s  %s\n' "$2" "$1" | shasum -a 256 -c -
}
public() {
  if ! test -f "$1"; then
    part=$(mktemp "$out/.download.XXXXXXXX")
    curl -q -fsSL --max-time 200 --retry 2 "$3" -o "$part"
    check "$part" "$2"
    mv "$part" "$1"
  fi
  check "$1" "$2"
}
check inputs/rust-199.toml ce6dddc886364f8d786514771212cebe9b731ba82d6b859951c6b0ccc516b6a2
check temporal_capi-0.2.3/Cargo.lock 03ea142dc39adb71f40fa33b91e22c254e36b65f8082867c891684f629bdafbb
name="rust-std-1.99.0-$target"
asset="librusty_v8_release_$target.a.gz"
case "${2:-}" in
  inputs)
    test "$(df -k . | awk 'END{print $4}')" -ge 2097152
    grep -A5 -Fx "[pkg.rust-std.target.$target]" inputs/rust-199.toml | grep -Fx "xz_hash = \"$rust\""
    public "inputs/$name.tar.xz" "$rust" "https://static.rust-lang.org/dist/2026-10-01/$name.tar.xz"
    public "inputs/$asset" "$v8" "https://github.com/denoland/rusty_v8/releases/download/v158.1.0/$asset"
    if ! test -f "$sdk/.$name"; then
      tar -xJf "inputs/$name.tar.xz" -C "$sdk" --strip-components 2 "$name/rust-std-$target"
      touch "$sdk/.$name"
    fi
    exit 0 ;;
  build) ;;
  *) exit 2 ;;
esac
check "inputs/$asset" "$v8"
gzip -cd "inputs/$asset" > "$out/libv8.a.part"
mv "$out/libv8.a.part" "$out/libv8.a"
cd temporal_capi-0.2.3
run() {
  env -i HOME="$base/home" CARGO_HOME="$base/cargo-home" TMPDIR="$base/tmp" \
    PATH="$sdk/bin:/usr/bin:/bin:/usr/sbin:/sbin" LANG=en_US.UTF-8 \
    CARGO_INCREMENTAL=0 CARGO_PROFILE_RELEASE_DEBUG=0 \
    CARGO_ENCODED_RUSTFLAGS="--remap-path-prefix=$base=/bless-lab" "$@"
}
run "$sdk/bin/cargo" rustc --locked --offline -j 3 --release --lib --features zoneinfo64 --target "$target"
printf '%s\n' 'pub use temporal_capi::*;' > "$out/temporal.rs"
deps="target/$target/release"
# Metadata for cross-compiled crates also refers to procedural macros.
# Those run on the build host and live in Cargo's host dependency folder.
run "$sdk/bin/rustc" --edition=2021 --target "$target" --crate-type staticlib \
  --crate-name temporal -O --remap-path-prefix="$base=/bless-lab" \
  -L "dependency=$deps/deps" -L dependency=target/release/deps \
  --extern "temporal_capi=$deps/libtemporal_capi.rlib" \
  "$out/temporal.rs" -o "$out/libtemporal.a"
cd "$out"
shasum -a 256 libv8.a libtemporal.a
