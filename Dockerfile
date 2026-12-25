# Self-hosted Runout shop. Use the local generator's exact dependency tree.
FROM node:22.24.0-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e AS base
WORKDIR /srv/bless

FROM base AS locked
COPY artifacts/*.tgz artifacts/SHA256SUMS /tmp/artifacts/
RUN --network=none (cd /tmp/artifacts && sha256sum -c SHA256SUMS) \
  && mkdir vendor \
  && cp /tmp/artifacts/blessjs-*.tgz vendor/blessjs.tgz \
  && tar -xzOf /tmp/artifacts/create-bless-*.tgz package/template/package.json > package.json \
  && tar -xzOf /tmp/artifacts/create-bless-*.tgz package/runtime/starter-lock.json > package-lock.json
RUN npm ci --ignore-scripts --no-audit --no-fund --userconfig=/dev/null

FROM locked AS build
COPY examples/shop/app/ app/
COPY examples/shop/lib/ lib/
COPY examples/shop/public/ public/
COPY examples/shop/tsconfig.json ./
RUN --network=none npm run build \
  && npm ci --offline --ignore-scripts --omit=dev --no-fund --no-audit --userconfig=/dev/null

FROM base AS release
ENV NODE_ENV=production
COPY --from=build /srv/bless/node_modules node_modules/
COPY --from=build /srv/bless/package.json ./
RUN mkdir .bless .data && chown node:node .bless .data
COPY --from=build --chown=node:node /srv/bless/.bless/build .bless/build/
USER node
EXPOSE 3000
CMD ["node","node_modules/blessjs/bin/bless.mjs","start","--host","0.0.0.0"]
