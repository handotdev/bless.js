# Use trusted, locally built Vessel executables. No application source,
# package manager, Node runtime or project files enter the final image.
FROM debian:bookworm-slim@sha256:8fc23199a66929a35c183c2592c022cd5a99f07fd512fc0e1b9cee4b7329fe2c AS system
ARG TARGETARCH
COPY --chmod=0555 $TARGETARCH/app /app
RUN --network=none set -eu; mkdir /rootfs; cp /app /rootfs/app; \
    ldd /app > /deps; \
    if grep -q 'not found' /deps; then cat /deps; exit 1; fi; \
    for lib in $(awk '/=> \// {print $3} /^[[:space:]]*\// {print $1}' /deps); do \
      cp --parents -L "$lib" /rootfs; \
    done; \
    /app --version

FROM scratch
COPY --from=system /rootfs/ /
USER 65532:65532
ENV PORT=8080
EXPOSE 8080
ENTRYPOINT ["/app", "--host", "0.0.0.0"]
