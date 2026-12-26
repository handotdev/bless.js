#!/bin/sh
# One isolated build and measurement. A pilot always uses its own output.
set -eu
case "${3-}" in
  pilot) flag=--pilot ;;
  study) flag= ;;
  *) echo "Usage: sh bench/peers/run.sh input new-results pilot|study" >&2; exit 2 ;;
esac
input=$(cd "$1" && pwd -P)
out=$2
test -f "$input/peers.json"
mkdir "$out"
cp "$input/peers.json" "$out/inputs.json"
clock="$(dirname "$0")/clock.mjs"
node "$clock" --stamp > "$out/host.ndjson"
docker run --rm --init --entrypoint /bin/sh --pull never --platform linux/arm64 \
  --network none --read-only --cap-drop ALL --security-opt no-new-privileges \
  --pids-limit 512 --user 65532:65532 \
  --tmpfs /tmp:rw,exec,nosuid,nodev,size=4613734400,mode=1777 \
  --mount "type=bind,source=$input,target=/input,readonly" \
  -e HOME=/tmp/home -e CI=1 -e NO_COLOR=1 -e LANG=C.UTF-8 \
  -e NEXT_TELEMETRY_DISABLED=1 -e NITRO_TELEMETRY_DISABLED=1 \
  -e npm_config_offline=true -e npm_config_update_notifier=false \
  -e npm_config_userconfig=/dev/null -e npm_config_cache=/tmp/home/npm \
  -e npm_config_engine_strict=true -e LD_LIBRARY_PATH=/tmp/node-v26.15.1-linux-arm64/lib \
  -e PATH=/tmp/node-v26.15.1-linux-arm64/bin:/usr/bin:/bin \
  node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e \
  -ec 'sh /input/bench/launch/build.sh >&2
       exec node /input/bench/launch/worker.mjs "$1"' runner "$3" > "$out/raw.ndjson"
node "$clock" --stamp >> "$out/host.ndjson"

node "$input/bench/launch/analyze.mjs" "$out/raw.ndjson" "$out" ${flag:+"$flag"}
node "$clock" "$out/linux.json" "$out/host.ndjson"
