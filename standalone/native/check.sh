#!/bin/sh
# Focused C boundary test. The normal shipped binary has no sanitizer runtime.
set -eu
cd "$(dirname "$0")/../.."
work="$PWD/.work/standalone"
vm="$work/download/quickjs-0.18.0"
sql="$work/download/sqlite-amalgamation-3550000"
net="$work/network"
mode=${BLESS_INSTRUMENT:-address,undefined}
out="$work/sanitizer-$mode"
vmflags=""
if [ "$mode" = "address,undefined" ]; then vmflags="-fsanitize=address"; fi
mkdir -p "$out"
cc=${CC:-clang}
if [ ! -s "$out/libquickjs.a" ]; then
  for name in dtoa libregexp libunicode quickjs; do
    "$cc" -std=c11 -D_GNU_SOURCE -g -O1 -fno-omit-frame-pointer $vmflags -c "$vm/$name.c" -o "$out/$name.o"
  done
  ar rcs "$out/libquickjs.a" "$out/dtoa.o" "$out/libregexp.o" "$out/libunicode.o" "$out/quickjs.o"
fi
[ "${1-}" != --prepare ] || exit 0
file=${1:?Pass the path of the stress executable}
set --
for source in standalone/engine/*.c; do
  case "$source" in */payload.c) ;; *) set -- "$@" "$source";; esac
done
if [ "$(uname -s)" = Darwin ]; then set -- "$@" -framework CoreFoundation -framework SystemConfiguration; fi
"$cc" -std=c11 -D_GNU_SOURCE -g -O1 -fno-omit-frame-pointer -fsanitize="$mode" -fno-sanitize-recover=all \
  -isystem "$vm" -isystem "$net/include" -isystem "$sql" -I standalone/engine \
  standalone/native/cycles.c "$@" "$out/libquickjs.a" "$work/lib/sqlite3.o" -L"$net/lib" \
  -lcurl -lmbedtls -lmbedx509 -ltfpsacrypto -lpthread -lm -lz -o "$out/cycles"
[ "$file" != --build ] || exit 0
node standalone/native/cycles.mjs "$file" "$out/cycles"
