#!/bin/sh
# Build the reusable host once, independently of application packaging.
set -eu
cd "$(dirname "$0")/../.."
case "$(uname -sm)" in
  "Darwin arm64") target=darwin-arm64; blood=macos-arm64; export MACOSX_DEPLOYMENT_TARGET=15.0 BLOOD_CPU=generic ;;
  "Linux aarch64") target=linux-arm64; blood=linux-arm64; export BLOOD_CPU=generic ;;
  "Linux x86_64") target=linux-x64; blood=linux-x86_64; export BLOOD_CPU=generic ;;
  *) echo 'Unsupported host platform' >&2; exit 1 ;;
esac
if [ -z "${BLESS_IR_TARGET:-}" ]; then native/setup.sh; fi
work="$PWD/.work/standalone"
export ZERO_AR_DATE=1
dest="$PWD/packages/blessjs/bin/standalone/$target"
host="$work/host"
vm="$work/download/quickjs-0.18.0"
sqlite="$work/download/sqlite-amalgamation-3550000"
compiler="$PWD/.work/blood/$blood/blood"
export HOME="$PWD/.work/blood/home" BLOOD_CALLS=0
mkdir -p "$host/lib" "$host/src" "$dest"
cp native/src/routes.blood native/src/http.blood native/src/chunks.blood standalone/native/src/*.blood "$host/src"
cp standalone/native/package.blood "$host/"
if [ "${1:-}" = "--emit-x64" ]; then
  (cd "$host" && BLOOD_CPU=generic "$compiler" build bless.main --target x86_64-unknown-linux-gnu --emit ir -o linux-x64-ir)
  (cd "$host/linux-x64-ir" && if command -v sha256sum >/dev/null; then sha256sum *.ll MANIFEST.txt; else shasum -a 256 *.ll MANIFEST.txt; fi) > "$host/linux-x64-ir/SHA256SUMS"
  exit 0
fi
standalone/engine/deps.sh
standalone/engine/network.sh
for lib in curl mbedtls mbedx509 tfpsacrypto; do cp "$work/network/lib/lib$lib.a" "$host/lib/"; done
cp "$work/lib/libvm.a" "$host/lib/"
if [ "${1:-}" = "--check" ]; then
  (cd "$host" && "$compiler" check && "$compiler" lint && "$compiler" test --release)
  exit 0
fi
set --
for src in standalone/engine/*.c; do
  obj="$host/$(basename "$src" .c).o"
  "${CC:-clang}" -std=c11 -fvisibility=hidden -fPIC -D_GNU_SOURCE -Wall -Wextra -Werror -O3 -isystem "$work/network/include" -isystem "$vm" -isystem "$sqlite" -c "$src" -o "$obj"
  set -- "$@" "$obj"
done
ar rcs "$host/lib/next.a" "$@"
mv "$host/lib/next.a" "$host/lib/libbridge.a"
if [ -n "${BLESS_IR_TARGET:-}" ]; then
  test "$target" = "$BLESS_IR_TARGET"
  test "$target" = linux-x64
  (
    cd "$host/linux-x64-ir"
    grep -q '^target: x86_64-unknown-linux-gnu$' MANIFEST.txt
    sha256sum --check --quiet SHA256SUMS
    CFLAGS=$(sed -n 's/^cflags: //p' MANIFEST.txt)
    export CFLAGS
    objects=$(mktemp -d objects.XXXXXX)
    export objects
    awk '/^[0-9]+-.*\.ll / {print $1}' MANIFEST.txt | xargs -P 4 -I '{}' sh -c 'exec "$CC" -c $CFLAGS "$1" -o "$objects/$1.o"' _ '{}'
    "$CC" -fuse-ld=/usr/bin/ld.lld-19 -Wl,--gc-sections,-Map,../link.map -o ../bless "$objects"/*.o -L../lib -lbridge -lvm -lcurl -lmbedtls -lmbedx509 -ltfpsacrypto -lm -lpthread -lz
    nm ../bless > ../symbols.txt
    strip --strip-all ../bless
  )
else
  (cd "$host" && "$compiler" build bless.main -o bless)
fi
cp "$host/bless" "$dest/bless.next"
chmod 755 "$dest/bless.next"
mv "$dest/bless.next" "$dest/bless"
{
  echo 'QuickJS-NG 0.18.0'
  cat "$vm/LICENSE"
  echo
  echo 'SQLite 3.55.0 (public domain, https://sqlite.org/copyright.html)'
  head -n 12 "$sqlite/sqlite3.c"
  echo 'curl 8.24.0'
  cat "$work/download/curl-8.24.0/COPYING"
  echo 'Mbed TLS 4.1.2 with TF-PSA-Crypto (Apache-2.0 option)'
  cat "$work/download/mbedtls-4.1.2/LICENSE" "$work/download/mbedtls-4.1.2/tf-psa-crypto/LICENSE"
  echo 'Blood 0.0.19'
  cat native/notices/LICENSE native/notices/THIRD-PARTY-NOTICES.md native/notices/UNICODE-LICENSE.txt
} > "$dest/licenses.txt"
if command -v sha256sum >/dev/null; then hash=$(sha256sum "$dest/bless"); else hash=$(shasum -a 256 "$dest/bless"); fi
printf '{"target":"%s","sha256":"%s","blood":"0.0.19","js":"QuickJS-NG 0.18.0","sqlite":"3.55.0","curl":"8.24.0","mbedtls":"4.1.2"}\n' "$target" "${hash%% *}" > "$dest/host.json"
cat "$dest/host.json"
