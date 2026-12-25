#!/bin/sh
# Double-click to serve this demo from its own directory on a free local port.
set -eu
cd "$(dirname "$0")"
umask 077
mkdir -p .data
log="$(mktemp -t vessel-shelf)"
SHELF_DB="$PWD/.data/shelf.sqlite" ./listening-shelf --port 0 --workers 4 >"$log" &
server=$!
close_demo() {
  kill -TERM "$server" 2>/dev/null || true
  wait "$server" 2>/dev/null || true
  /bin/rm -f "$log"
}
trap close_demo EXIT
trap 'exit 0' INT TERM HUP
for i in $(seq 1 150)
do
  port="$(awk '/^READY [0-9]+$/ {print $2; exit}' "$log")"
  if [ -n "$port" ]; then
    url="http://127.0.0.1:$port/"
    printf 'Side A is running at %s\nPress Control-C to stop.\n' "$url"
    if [ "${VESSEL_DEMO_NO_OPEN:-}" != 1 ]; then /usr/bin/open "$url" || true; fi
    wait "$server"
    exit 0
  fi
  kill -0 "$server" 2>/dev/null || break
  sleep 0.1
done
printf 'The demo could not start. Check the server message above.\n' >&2
exit 1
