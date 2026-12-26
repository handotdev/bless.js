# Compiler only. Linux test images start separately, from scratch.
ARG TOOL_STAGE=native_tool
FROM node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e AS compiler
RUN apt-get update && apt-get install -y --no-install-recommends clang-19=1:19.1.7-3~deb12u1 lld-19=1:19.1.7-3~deb12u1
RUN apt-get update && apt-get install -y --no-install-recommends zlib1g-dev=1:1.2.13.dfsg-1 unzip=6.0-28 strace=6.1-0.1 binutils=2.40-2
RUN apt-get update && apt-get install -y --no-install-recommends cmake=3.25.1-1 make=4.3-4.1 bzip2=1.0.8-5+b1
ENV BLOOD_CC=/usr/bin/clang-19 CC=/usr/bin/clang-19
WORKDIR /build
ARG BLESS_REBUILD=local
COPY .work/standalone/download/qjs-0.18.0.tar.gz .work/standalone/download/sqlite-3550000.zip .work/standalone/download/
COPY standalone/engine/deps.sh standalone/engine/
RUN --network=none standalone/engine/deps.sh
COPY .work/standalone/download/curl-8.24.0.tar.gz .work/standalone/download/mbedtls-4.1.2.tar.bz2 .work/standalone/download/
COPY standalone/engine/network.sh standalone/engine/
RUN --network=none standalone/engine/network.sh
FROM compiler AS sanitizer
RUN apt-get update && apt-get install -y --no-install-recommends libclang-rt-19-dev=1:19.1.7-3~deb12u1
COPY standalone/native/check.sh standalone/native/
RUN --network=none standalone/native/check.sh --prepare
COPY standalone/native/cycles.c standalone/native/
COPY standalone/engine standalone/engine
RUN --network=none standalone/native/check.sh --build

FROM compiler AS native_tool
ARG BLOOD_ARCH
ARG BLOOD_VERSION
COPY .work/blood/blood-${BLOOD_VERSION}-linux-${BLOOD_ARCH}.tar.gz .work/blood/
COPY native/setup.sh native/blood.version native/
RUN --network=none native/setup.sh && clang-19 --version

FROM compiler AS target_ir
COPY native/blood.version native/
ENV BLESS_IR_TARGET=linux-x64
COPY .work/standalone/host/linux-x64-ir/ .work/standalone/host/linux-x64-ir/

FROM ${TOOL_STAGE} AS builder
COPY native/src native/src
COPY native/notices native/notices
COPY standalone/engine standalone/engine
COPY standalone/native/package.blood standalone/native/build.sh standalone/native/notices.sh standalone/native/
COPY standalone/native/src standalone/native/src
RUN --network=none standalone/native/build.sh
RUN --network=none set -eu; \
    bin=$(echo packages/blessjs/bin/standalone/*/bless); \
    mkdir -p /out/runtime /out/audit /out/evidence; \
    cp -a "$(dirname "$bin")" /out/host; \
    cp /usr/bin/strace /out/audit/strace; \
    for item in "$bin" /usr/bin/strace; do \
      if [ "$item" = "$bin" ]; then dir=runtime; else dir=audit; fi; \
      ldd "$item" > /out/evidence/$dir.ldd; \
      for lib in $(ldd "$item" | awk '/=> \// {print $3} /^\s*\/|^[[:blank:]]*\// {print $1}'); do \
          cp --parents -L "$lib" "/out/$dir"; \
      done; \
    done; \
    readelf -WhldV "$bin" > /out/evidence/elf.txt; \
    nm -D "$bin" > /out/evidence/dynamic.txt; \
    if test -f .work/standalone/host/symbols.txt; then cp .work/standalone/host/symbols.txt /out/evidence/; fi; \
    { ar t .work/standalone/host/lib/libbridge.a; ar t .work/standalone/host/lib/libvm.a; for name in curl mbedtls mbedx509 tfpsacrypto; do echo "lib$name.a"; ar t ".work/standalone/host/lib/lib$name.a"; done; } > /out/evidence/link.txt; \
    { uname -sm; /usr/bin/clang-19 --version; dpkg-query -W libc6 zlib1g zlib1g-dev clang-19 unzip strace binutils cmake make bzip2; } > /out/evidence/versions.txt

FROM scratch
COPY --from=builder /out /
