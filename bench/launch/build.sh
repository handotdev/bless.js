#!/bin/sh
set -eu
cd /tmp
mkdir -p /tmp/home
tar -xzf /input/node.tgz
cp /input/libatomic.so.1 /tmp/node-v26.15.1-linux-arm64/lib/
cp -R /input/cache /tmp/home/npm
cp -R /input/apps /tmp/apps
cd /tmp/apps
for app in vessel next pages router start; do
  cd /tmp/apps/$app
  echo "Installing $app"
  npm ci --ignore-scripts --offline --no-fund --no-audit --loglevel=error
  echo "Building $app"
  if [ "$app" = vessel ]; then
    npm run build
    cp -R /tmp/apps/vessel /tmp/apps/standalone
    cd /tmp/apps/standalone
    npm run build -- --standalone
    ls -lh dist/
  else
    npm run build > /tmp/$app-build.log 2>&1 || { tail -55 /tmp/$app-build.log; exit 1; }
  fi
done
df -h /tmp
echo "Builds complete"
