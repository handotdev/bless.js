#!/bin/sh
# Common to the compact and V8 runtimes. Use the same inputs as the linked libraries.
set -eu
cd "$(dirname "$0")/../.."
work="$PWD/.work/standalone"
sqlite="$work/download/sqlite-amalgamation-3550000"
version=$(cat native/blood.version)
echo 'SQLite 3.55.0 (public domain, https://sqlite.org/copyright.html)'
head -n 12 "$sqlite/sqlite3.c"
echo 'curl 8.24.0'
cat "$work/download/curl-8.24.0/COPYING"
echo 'Mbed TLS 4.1.2 with TF-PSA-Crypto (Apache-2.0 option)'
cat "$work/download/mbedtls-4.1.2/LICENSE" "$work/download/mbedtls-4.1.2/tf-psa-crypto/LICENSE"
echo "Blood $version"
cat native/notices/LICENSE native/notices/THIRD-PARTY-NOTICES.md native/notices/UNICODE-LICENSE.txt
