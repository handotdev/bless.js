#!/bin/sh
# Pinned Debian toolchain. The only inputs are target IR and two local tests.
set -eu
target=$1
case "$target:$(uname -m)" in
  aarch64-unknown-linux-gnu:aarch64|x86_64-unknown-linux-gnu:x86_64) ;;
  *) echo "Unexpected listener target $target on $(uname -m)" >&2; exit 2 ;;
esac
mkdir -p /out obj
(
  cd ir
  grep -Fx "target: $target" MANIFEST.txt
  sha256sum --check --quiet SHA256SUMS
  # Blood emits plain IR. Apply the listener's size and LTO flags at the Clang step.
  CFLAGS=$(sed -n 's/^cflags: //p' MANIFEST.txt)
  export CFLAGS
  awk '/^[0-9]+-.*\.ll / {print $1}' MANIFEST.txt | xargs -P 3 -I '{}' sh -c 'exec clang-19 -c $CFLAGS -Os -flto=full "$1" -o "../obj/$1.o"' _ '{}'
)
clang-19 -Os -flto=full -fuse-ld=/usr/bin/ld.lld-19 -Wl,--gc-sections -o /out/listener obj/*.o -lm -lpthread -ldl
strip --strip-all /out/listener
readelf -Wd /out/listener >/out/libs.txt
clang-19 --version > /out/compiler.txt
uname -sm > /out/system.txt
node check.mjs /out/listener > /out/dynamic.txt
cat /out/dynamic.txt
node static-check.mjs /out/listener > /out/static.txt
cat /out/static.txt
sha256sum /out/listener
