#!/bin/sh
# Build and test on native or emulated Linux arm64. No ports leave the build.
set -eu
cd "$(dirname "$0")/.."
native/setup.sh linux-arm64 --archive-only
mkdir -p native/bin
docker build --build-arg "BLOOD_VERSION=$(cat native/blood.version)" --platform linux/arm64 --progress=plain -f native/Dockerfile --output type=local,dest=native/bin .
test -x native/bin/bless-linux-arm64
