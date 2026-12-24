# Supply arm64/app and amd64/app from a trusted Bless build.
FROM debian:bookworm-slim@sha256:8fc23199a66929a35c183c2592c022cd5a99f07fd512fc0e1b9cee4b7329fe2c AS base
ARG TARGETARCH
COPY --chmod=0555 $TARGETARCH/app /app
RUN set -eu; mkdir /rootfs; cp /app /rootfs/app; \
    ldd /app > /deps; \
    for lib in $(awk '/=> \// {print $3} /^[[:space:]]*\// {print $1}' /deps); do \
      cp --parents -L "$lib" /rootfs; \
    done; \
    /app --version

FROM scratch
COPY --from=base /rootfs/ /
USER 65532:65532
ENV PORT=8080
EXPOSE 8080
ENTRYPOINT ["/app", "--host", "0.0.0.0"]
