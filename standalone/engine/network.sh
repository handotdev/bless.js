#!/bin/sh
# Fetch verified release archives, then compile only the static HTTP and TLS
# libraries. Neither a command-line client nor a dynamic TLS backend is used.
set -eu
cd "$(dirname "$0")/../.."
work="$PWD/.work/standalone"
mkdir -p "$work/download"
cd "$work/download"
verify() {
  if command -v sha256sum >/dev/null; then echo "$1  $2" | sha256sum -c -
  else echo "$1  $2" | shasum -a 256 -c -; fi
}
archive() {
  if [ ! -f "$1" ]; then
    curl -q -fsSL --retry 2 --max-time 180 "$2" -o "$1.next"
    verify "$3" "$1.next"
    mv "$1.next" "$1"
  fi
  verify "$3" "$1"
}
archive curl-8.24.0.tar.gz https://curl.se/download/curl-8.24.0.tar.gz 879678355aba249bff88332d297dae28c606dbd435720faa52d166c2abf15ef4
archive mbedtls-4.1.2.tar.bz2 https://github.com/Mbed-TLS/mbedtls/releases/download/mbedtls-4.1.2/mbedtls-4.1.2.tar.bz2 392215e5e4846df04e2f4c4516079303bd73edde837d8f3e68fb4d4d7ddf0126
[ "${1:-}" != --fetch ] || exit 0
[ -d curl-8.24.0 ] || tar -xzf curl-8.24.0.tar.gz
[ -d mbedtls-4.1.2 ] || tar -xjf mbedtls-4.1.2.tar.bz2
cmake=cmake
if [ "$(uname -s)" = Darwin ]; then
  export MACOSX_DEPLOYMENT_TARGET=15.0
  archive cmake-3.31.10.whl https://files.pythonhosted.org/packages/99/3b/6ed408a99709808df4014bead522e075f0e8d1100e6d886eb5bc30fee04e/cmake-3.31.10-py3-none-macosx_10_10_universal2.whl ad697643a00d9ba85179590a383c4f7401169b55ebf4b8b2938daf28c6bdeb6d
  cmake="$PWD/cmake-3.31.10/cmake/data/bin/cmake"
  [ -x "$cmake" ] || unzip -qo cmake-3.31.10.whl 'cmake/data/*' -d cmake-3.31.10
fi
dest="$work/network"
if [ -f "$dest/complete" ]; then exit 0; fi
mkdir -p "$dest"
export CC="${CC:-clang}"
export SOURCE_DATE_EPOCH=1767225600
flags="-fPIC -fvisibility=hidden -ffunction-sections -fdata-sections -DMBEDTLS_THREADING_C -DMBEDTLS_THREADING_PTHREAD -ffile-prefix-map=$work=."
"$cmake" -S mbedtls-4.1.2 -B "$dest/tls" -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_C_FLAGS="$flags" -DCMAKE_INSTALL_PREFIX="$dest" -DCMAKE_INSTALL_LIBDIR=lib \
  -DENABLE_PROGRAMS=OFF -DENABLE_TESTING=OFF -DMBEDTLS_FATAL_WARNINGS=OFF \
  -DUSE_STATIC_MBEDTLS_LIBRARY=ON -DUSE_SHARED_MBEDTLS_LIBRARY=OFF
"$cmake" --build "$dest/tls" --target install -j 6
set --
for feature in ALTSVC COOKIES AWS DICT DOH FILE FTP GOPHER HSTS IMAP IPFS LDAP LDAPS MIME MQTT NETRC POP3 PROXY RTSP SMTP TELNET TFTP WEBSOCKETS; do
  set -- "$@" "-DCURL_DISABLE_$feature=ON"
done
"$cmake" -S curl-8.24.0 -B "$dest/http" -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_C_FLAGS="$flags" -DCMAKE_INSTALL_PREFIX="$dest" -DCMAKE_INSTALL_LIBDIR=lib \
  -DCMAKE_PREFIX_PATH="$dest" -DBUILD_CURL_EXE=OFF -DBUILD_SHARED_LIBS=OFF -DBUILD_STATIC_LIBS=ON \
  -DBUILD_TESTING=OFF -DBUILD_EXAMPLES=OFF -DBUILD_LIBCURL_DOCS=OFF -DBUILD_MISC_DOCS=OFF \
  -DCURL_USE_MBEDTLS=ON -DCURL_USE_OPENSSL=OFF -DCURL_USE_LIBSSH2=OFF -DCURL_USE_LIBPSL=OFF \
  -DCURL_USE_PKGCONFIG=OFF -DENABLE_THREADED_RESOLVER=ON -DCURL_ZLIB=ON -DCURL_BROTLI=OFF \
  -DCURL_ZSTD=OFF -DUSE_LIBIDN2=OFF -DUSE_NGHTTP2=OFF -DENABLE_UNIX_SOCKETS=OFF \
  -DCURL_CA_BUNDLE=none -DCURL_CA_PATH=none "$@"
"$cmake" --build "$dest/http" --target install -j 6
for lib in curl mbedtls mbedx509 tfpsacrypto; do test -s "$dest/lib/lib$lib.a"; done
touch "$dest/complete"
