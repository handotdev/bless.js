#!/bin/sh
set -eu
cd "$(dirname "$0")"
umask 077
sha256sum --check --strict --quiet SHA256SUMS >&2
exec python3 -I -B -S verify.py "$@"
