#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
case "${1:-arm64}" in
  arm64) arch=arm64; platform=arm64; target=linux-arm64 ;;
  x64) arch=x86_64; platform=amd64; target=linux-x64 ;;
  *) echo 'Use linux.sh arm64 or linux.sh x64' >&2; exit 1 ;;
esac
stage=native_tool
if [ "$arch" = x86_64 ] && [ "$(uname -m)" != x86_64 ]; then
  # The x64 compiler itself cannot start via some Rosetta versions. Ask
  # the pinned native Blood compiler for target IR and link it on Linux.
  standalone/native/build.sh --emit-x64
  stage=target_ir
else
  native/setup.sh linux-$arch --archive-only
fi
standalone/engine/deps.sh --fetch
standalone/engine/network.sh --fetch
work=".work/standalone/$target"
mkdir -p "$work" packages/blessjs/bin/standalone
docker build --platform linux/$platform --progress=plain -f standalone/native/Dockerfile \
  --build-arg "BLESS_REBUILD=${BLESS_REBUILD:-local}" \
  --build-arg "BLOOD_VERSION=$(cat native/blood.version)" --build-arg "BLOOD_ARCH=$arch" --build-arg "TOOL_STAGE=$stage" --output "type=local,dest=$work" .
test -x "$work/host/bless"
dest=packages/blessjs/bin/standalone/$target
mkdir -p "$dest"
cp "$work/host/"* "$dest/"
cat "$dest/host.json" "$work/evidence/runtime.ldd"
