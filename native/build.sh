#!/bin/sh
# Build an application-independent binary. Leave a prior good binary in place
# until the new one passes both the compiler gates and the live HTTP fixtures.
set -eu
cd "$(dirname "$0")"
case "$(uname -sm)" in
  "Darwin arm64") target=darwin-arm64 ;;
  "Linux aarch64") target=linux-arm64; export BLOOD_CPU=generic ;;
  "Linux x86_64") target=linux-x64 ;;
  *) echo "No pinned Blood toolchain for this host" >&2; exit 1 ;;
esac
./setup.sh
./blood.sh check
./blood.sh lint
./blood.sh test --release
./blood.sh build bless.main -o "bin/bless-$target.next"
node check.mjs "./bin/bless-$target.next"
node static-check.mjs "./bin/bless-$target.next"
node backlog-check.mjs "./bin/bless-$target.next"
mv "bin/bless-$target.next" "bin/bless-$target"
echo "Verified native/bin/bless-$target"
