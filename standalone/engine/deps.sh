#!/bin/sh
# Build just the VM and embedded database. No QuickJS command shell, module
# loader or libc extensions. All framework host APIs are supplied separately.
set -eu
if [ "$(uname -s)" = Darwin ]; then export MACOSX_DEPLOYMENT_TARGET=15.0; fi
cd "$(dirname "$0")/../.."
work="$PWD/.work/standalone"
mkdir -p "$work/download" "$work/lib"
cd "$work/download"
check() {
  if command -v sha256sum >/dev/null; then
    echo "$1  $2" | sha256sum -c -
  else
    echo "$1  $2" | shasum -a 256 -c -
  fi
}
archive() {
  if [ ! -f "$1" ]; then
    curl -q -fsSL --retry 2 --max-time 120 "$2" -o "$1.next"
    check "$3" "$1.next"
    mv "$1.next" "$1"
  fi
  check "$3" "$1"
}
archive qjs-0.18.0.tar.gz https://codeload.github.com/quickjs-ng/quickjs/tar.gz/refs/tags/v0.18.0 28bcd89aa3683fd2a946537e5ce3f11cc46b5cbf3383c7561aaef3df5ff9f1dd
archive sqlite-3550000.zip https://www.sqlite.org/2026/sqlite-amalgamation-3550000.zip c3408626159420e3096ff78825648787eb92e3e1250ecbae1ea096cfeb1fd782
[ -f quickjs-0.18.0/quickjs.c ] || tar -xzf qjs-0.18.0.tar.gz
[ -f sqlite-amalgamation-3550000/sqlite3.c ] || unzip -q sqlite-3550000.zip
[ "${1-}" != "--fetch" ] || exit 0
cc=${CC:-clang}
lib="$work/lib"
flags="-D_GNU_SOURCE -fPIC -fvisibility=hidden -DNDEBUG -std=c11 -O3"
qjs=quickjs-0.18.0
sql=sqlite-amalgamation-3550000
if [ ! -f "$lib/libvm.a" ]; then
  "$cc" $flags -DSQLITE_THREADSAFE=1 -DSQLITE_OMIT_LOAD_EXTENSION -DSQLITE_DQS=0 -DSQLITE_DEFAULT_MEMSTATUS=0 -DSQLITE_TEMP_STORE=3 -c "$sql/sqlite3.c" -o "$lib/sqlite3.o" &
  sqlite=$!
  for name in dtoa libregexp libunicode quickjs; do
    "$cc" $flags -c "$qjs/$name.c" -o "$lib/$name.o"
  done
  wait "$sqlite"
  ar rcs "$lib/libvm.next.a" "$lib"/dtoa.o "$lib"/libregexp.o "$lib"/libunicode.o "$lib"/quickjs.o "$lib"/sqlite3.o
  mv "$lib/libvm.next.a" "$lib/libvm.a"
fi
