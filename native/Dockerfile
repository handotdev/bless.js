# Build-only context. Use native/linux.sh from the project checkout.
FROM node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e AS compiler
RUN apt-get update && apt-get install -y --no-install-recommends clang-19=1:19.1.7-3~deb12u1 lld-19=1:19.1.7-3~deb12u1
ENV BLOOD_CC=/usr/bin/clang-19
WORKDIR /build
COPY .work/blood/blood-0.0.19-linux-arm64.tar.gz .work/blood/
COPY native/setup.sh native/blood.sh native/
RUN --network=none native/setup.sh && clang-19 --version
COPY native/package.blood native/build.sh native/check.mjs native/static-check.mjs native/
COPY native/src/ native/src/
RUN --network=none native/build.sh && sha256sum native/bin/bless-linux-arm64

FROM scratch
COPY --from=compiler /build/native/bin/bless-linux-arm64 /
