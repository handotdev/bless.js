#!/bin/sh
# Source-only, optional macOS test. Keep all inputs under the checkout.
set -eu
umask 077
test "$(uname -sm)" = 'Darwin arm64'
case "${1:-}" in
  inputs|deps|build|test) ;;
  *) echo "Usage: sh $0 inputs|deps|build|test" >&2; exit 2 ;;
esac
here=$(cd "$(dirname "$0")" && pwd)
cd "$here/../../.."
mkdir -p .work/standalone/v8-evaluate/inputs
cd .work/standalone/v8-evaluate
release=158.1.0
asset=librusty_v8_release_aarch64-apple-darwin.a.gz
crate=v8-$release.crate
space() {
  free=$(df -k . | awk 'END{print $4}')
  if test "$free" -lt "$1"; then echo "Skipping the V8 lab step with $free KiB free" >&2; exit 9; fi
}
check() {
  printf '%s  %s\n' "$2" "$1" | shasum -a 256 -c -
}
public() {
  if ! test -f "$1"; then
    space 778240
    part=$(mktemp .download.XXXXXXXX)
    curl -q -fsSL --max-time 150 --retry 1 "$3" -o "$part"
    check "$part" "$2"
    mv "$part" "$1"
  fi
  check "$1" "$2"
}

sdk=$PWD/sdk
inputs=$PWD/inputs
mkdir -p "$sdk" "$PWD/home" "$PWD/cargo-home" "$PWD/tmp"
component() {
  name="$1-1.99.0-aarch64-apple-darwin"
  path="$inputs/$name.tar.xz"
  public "$path" "$2" "https://static.rust-lang.org/dist/2026-10-01/$name.tar.xz"
  if ! test -f "$sdk/.$1"; then
    tar -xJf "$path" -C "$sdk" --strip-components 2 "$name/$3"
    touch "$sdk/.$1"
  fi
}
if test "$1" = inputs; then
  if ! test -f "$sdk/.rustc"; then space 2162688; fi
  public "$crate" 9d75077d9df3edb43e4826380649c15c228af8f3d4b4fa1f9565341e8bff6d0f \
      "https://static.crates.io/crates/v8/$crate"
  if ! test -f "v8-$release/v8/include/v8.h"; then
    tar -xzf "$crate" "v8-$release/v8/include" "v8-$release/Cargo.toml" "v8-$release/src/binding.cc" "v8-$release/.cargo_vcs_info.json" "v8-$release/build.rs"
  fi
  public "$asset" f122dc10a7007ed2f7473c3f99abef18d728f78b12bbc110ebf3254bd5d21985 \
      "https://github.com/denoland/rusty_v8/releases/download/v$release/$asset"
  gzip -l "$asset"
  if ! test -f libv8.a; then
    space 778240
    part=$(mktemp .lib.XXXXXXXX)
    gzip -cd "$asset" > "$part"
    mv "$part" libv8.a
  fi
  public inputs/v8-LICENSE 6ab33af8774a0f396ee3aeeb761e3229057682d6f9fa7f572e390c2cb3a6e509 \
      https://raw.githubusercontent.com/denoland/v8/297f7771e10071f09a77a53b3d1955957e4ceca5/LICENSE
  public inputs/rusty_v8-LICENSE 1c6356fb751d45f0c53093ebf8a7f5e580e802f51999178e19d60f3ec39e147d \
      https://raw.githubusercontent.com/denoland/rusty_v8/v158.1.0/LICENSE
  public inputs/rust-199.toml ce6dddc886364f8d786514771212cebe9b731ba82d6b859951c6b0ccc516b6a2 \
      https://static.rust-lang.org/dist/channel-rust-1.99.0.toml
  public inputs/temporal_capi-0.2.3.crate 8a2a1f001e756a9f5f2d175a9965c4c0b3a054f09f30de3a75ab49765f2deb36 \
      https://static.crates.io/crates/temporal_capi/temporal_capi-0.2.3.crate
  test -f temporal_capi-0.2.3/Cargo.toml || tar -xzf inputs/temporal_capi-0.2.3.crate
  component cargo 76abff0ad79a10a3152dff640ea0d8b3c37637d9300bf55da41b95c3ddc069c1 cargo
  component rustc 334a66714ca316d71bbe5efe44f71762d0b276cea73be2987374693a837f7450 rustc
  component rust-std a7c6de8aa21e7c31163a7656295b321bb85f5dce55ed8ea95ac9ac561202bb5b rust-std-aarch64-apple-darwin
  "$sdk/bin/rustc" --version && "$sdk/bin/cargo" --version
fi
check libv8.a 70498bf00752fde03bf91c3f310770bd2aca108bf950ec13071b88a244430934
check temporal_capi-0.2.3/Cargo.lock 03ea142dc39adb71f40fa33b91e22c254e36b65f8082867c891684f629bdafbb
if test "$1" = test; then
  if test "$(df -k .|awk 'END{print $4}')" -lt 450560; then echo 'Low free disk space'; exit 9; fi
  clang++ -std=c++20 -O2 -fno-rtti -fno-exceptions -mmacosx-version-min=15.0 -isystem v8-158.1.0/v8/include \
    -DV8_TYPED_ARRAY_MAX_SIZE_IN_HEAP=0 -DV8_ARRAY_BUFFER_INTERNAL_FIELD_COUNT=2 -DV8_ARRAY_BUFFER_VIEW_INTERNAL_FIELD_COUNT=2 \
    "$here/pilot.cc" libv8.a libtemporal.a -Wl,-dead_strip -framework CoreFoundation -framework Security -o pilot
  otool -L pilot
  ulimit -c 0
  env -i LANG=en_US.UTF-8 PATH='' ./pilot
  exit 0
fi
case "$1" in
  inputs) exit 0 ;;
  deps) set -- fetch --locked --target aarch64-apple-darwin ;;
  build) set -- rustc --locked --offline -j 3 --release --lib --features zoneinfo64 ;;
  *) exit 2 ;;
esac
base=$PWD
cd temporal_capi-0.2.3
env -i HOME="$base/home" CARGO_HOME="$base/cargo-home" TMPDIR="$base/tmp" \
  PATH="$sdk/bin:/usr/bin:/bin:/usr/sbin:/sbin" LANG=en_US.UTF-8 MACOSX_DEPLOYMENT_TARGET=15.0 \
  CARGO_INCREMENTAL=0 CARGO_PROFILE_RELEASE_DEBUG=0 CARGO_ENCODED_RUSTFLAGS="--remap-path-prefix=$base=/bless-lab" \
  "$sdk/bin/cargo" "$@"
if test "$1" = rustc; then
  # The C API is a no_std library. Supply the standard allocator and
  # panic implementation by linking a regular Rust root crate around it.
  printf '%s\n' 'pub use temporal_capi::*;' > "$base/temporal.rs"
  env -i HOME="$base/home" TMPDIR="$base/tmp" PATH="$sdk/bin:/usr/bin:/bin" MACOSX_DEPLOYMENT_TARGET=15.0 \
    "$sdk/bin/rustc" --edition=2021 --crate-type staticlib --crate-name temporal -O --remap-path-prefix="$base=/bless-lab" \
    -L dependency=target/release/deps --extern temporal_capi=target/release/libtemporal_capi.rlib \
    "$base/temporal.rs" -o "$base/libtemporal.a"
  shasum -a 256 "$base/libtemporal.a"
fi
