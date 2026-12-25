#!/bin/sh
set -eu
input=$(cd "$1" && pwd)
name=$2
docker run -d --rm --entrypoint /bin/sh --pull never --platform linux/arm64 --read-only --network none \
 --tmpfs /tmp:rw,exec,nosuid,nodev,size=4613734400,mode=1777 --cap-drop ALL \
 --security-opt no-new-privileges --pids-limit 512 --user 65532:65532 \
 --mount "type=bind,source=$input,target=/input,readonly" --name "$name" \
 -e HOME=/tmp/home -e CI=1 -e NO_COLOR=1 -e LANG=C.UTF-8 -e NEXT_TELEMETRY_DISABLED=1 \
 -e NITRO_TELEMETRY_DISABLED=1 -e npm_config_offline=true -e npm_config_update_notifier=false \
 -e npm_config_userconfig=/dev/null -e npm_config_cache=/tmp/home/npm -e npm_config_engine_strict=true \
 -e PATH=/tmp/node-v26.15.1-linux-arm64/bin:/usr/bin:/bin -e LD_LIBRARY_PATH=/tmp/node-v26.15.1-linux-arm64/lib \
 node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e \
 -c 'sleep 7200'
docker exec "$name" sh /input/bench/launch/build.sh
