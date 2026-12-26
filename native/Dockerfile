# Build-only context. Use native/linux.sh from the project checkout.
FROM node:22.24.0-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e AS compiler
RUN apt-get update && apt-get install -y --no-install-recommends clang-19=1:19.1.7-3~deb12u1 lld-19=1:19.1.7-3~deb12u1
ENV BLOOD_CC=/usr/bin/clang-19
WORKDIR /build
ARG BLOOD_VERSION
COPY native/setup.sh native/blood.sh native/blood.version native/
COPY native/package.blood native/build.sh native/check.mjs native/static-check.mjs native/backlog-check.mjs native/
COPY native/src/ native/src/
# Keep the compiler and its generated store out of persistent image layers.
RUN --network=none \
    --mount=type=bind,source=.work/blood/blood-${BLOOD_VERSION}-linux-arm64.tar.gz,target=/tmp/blood.tar.gz \
    --mount=type=tmpfs,target=/build/.work \
    mkdir -p .work/blood && cp /tmp/blood.tar.gz ".work/blood/blood-${BLOOD_VERSION}-linux-arm64.tar.gz" && \
    clang-19 --version && native/build.sh && sha256sum native/bin/bless-linux-arm64

FROM scratch
COPY --from=compiler /build/native/bin/bless-linux-arm64 /
