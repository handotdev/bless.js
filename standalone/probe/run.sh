#!/bin/sh
set -eu
if [ "$(uname -s)" = Darwin ]; then export MACOSX_DEPLOYMENT_TARGET=15.0; fi
cd "$(dirname "$0")/../.."
standalone/engine/deps.sh
work="$PWD/.work/standalone"
probe="$work/probe"
mkdir -p "$probe/lib" "$probe/src"
cp standalone/probe/src/main.blood "$probe/src/"
cp standalone/probe/package.blood "$probe/"
cp "$work/lib/libvm.a" "$probe/lib/"
${CC:-clang} -O2 -I"$work/download/quickjs-0.18.0" -c standalone/probe/bridge.c -o "$probe/bridge.o"
ar rcs "$probe/lib/libbridge.a" "$probe/bridge.o"
export HOME="$PWD/.work/blood/home" BLOOD_CALLS=0
case "$(uname -s)" in Darwin) target=macos-arm64 ;; Linux) target=linux-$(uname -m | sed s/aarch64/arm64/) ;; esac
blood="$PWD/.work/blood/$(cat native/blood.version)/$target/blood"
(cd "$probe" && "$blood" build proof.main -o proof)
node standalone/probe/check.mjs
