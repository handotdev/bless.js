#!/bin/sh
# Run offline inside the disposable Debian compiler stage.
set -eu
cd /build/probe
test "$#" -ge 1
target=$1
shift
case "$target:$(uname -m)" in
  aarch64-unknown-linux-gnu:aarch64|x86_64-unknown-linux-gnu:x86_64) ;;
  *) echo "Unexpected target $target on $(uname -m)" >&2; exit 2 ;;
esac
mkdir -p /out/runtime obj
sdk=/build/.work/standalone
cxx=clang++-19
cc=clang-19

# First check the C++ ABI, standalone initialization and Promise completion.
"$cxx" -std=c++20 -O3 -fno-rtti -fno-exceptions -isystem include "$@" pilot.cc \
  -fuse-ld=/usr/bin/ld.lld-19 -Wl,--gc-sections libv8.a libtemporal.a -lpthread -ldl -o pilot
ulimit -c 0
env -i LANG=C.UTF-8 PATH='' ./pilot > /out/pilot.txt
grep -F '15.8.62.23-rusty React ♡🚲 undefined' /out/pilot.txt

for f in *.c; do
  "$cc" -std=c11 -fvisibility=hidden -fPIC -D_GNU_SOURCE -Wall -Wextra -Werror -O3 \
    -isystem "$sdk/network/include" -isystem "$sdk/download/sqlite-amalgamation-3550000" \
    -c "$f" -o "obj/$f.o"
done
"$cxx" -std=c++20 -O3 -fno-rtti -fno-exceptions -Wall -Wextra -Werror -isystem include "$@" \
  -c chromium.cc -o obj/chromium.o
# Target-specific Blood IR. Match the release compiler's linker flags.
(
  cd ir
  grep -Fx "target: $target" MANIFEST.txt
  sha256sum --check --quiet SHA256SUMS
  CFLAGS=$(sed -n 's/^cflags: //p' MANIFEST.txt)
  export CFLAGS
  awk '/^[0-9]+-.*\.ll / {print $1}' MANIFEST.txt | xargs -P 3 -I '{}' sh -c 'exec clang-19 -c $CFLAGS "$1" -o "../obj/$1.o"' _ '{}'
)
# Use the SQLite object alone, never the release's libvm archive.
"$cxx" -fuse-ld=/usr/bin/ld.lld-19 -Wl,--gc-sections,-Map,link.map -o /out/bless \
  obj/*.o libv8.a libtemporal.a "$sdk/lib/sqlite3.o" -L"$sdk/network/lib" \
  -lcurl -lmbedtls -lmbedx509 -ltfpsacrypto -lm -lpthread -lz -ldl
if grep -E 'lib(vm|node|quickjs)\.(a|so)' link.map; then exit 3; fi
grep -m 1 'libv8.a(' link.map
grep -m 1 'libtemporal.a(' link.map
sha256sum *.a "$sdk/lib/sqlite3.o" "$sdk/network/lib/"*.a link.map > /out/links.txt
strip --strip-all /out/bless
readelf -Wd /out/bless > /out/dynamic.txt
ldd /out/bless > /out/libs.txt
for lib in $(awk '/=> \// {print $3} /^[[:blank:]]*\// {print $1}' /out/libs.txt); do
  cp --parents -L "$lib" /out/runtime
done
"$cxx" --version > /out/compiler.txt
cat /out/libs.txt
uname -sm > /out/system.txt
