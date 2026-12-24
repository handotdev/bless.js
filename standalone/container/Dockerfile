# Test context assembled by isolate.mjs. Only the Linux dynamic loader, glibc,
# libm and libz are supplied along with the application in the serving image.
FROM scratch AS serving
COPY runtime/ /
COPY --chmod=0555 app /bin/renamed-app
WORKDIR /data
WORKDIR /elsewhere
USER 65532:65532
ENV PORT=8080 PATH=/absent
EXPOSE 8080
ENTRYPOINT ["/bin/renamed-app","--host","0.0.0.0"]

# Pre-create the empty CA mount point so docker diff can detect any writes.
FROM serving AS trust
COPY --chmod=0444 empty /data/ca.pem

# Optional additional observation run. The clean serving run never uses this.
FROM serving AS observe
COPY audit/ /
ENTRYPOINT ["/strace","-f","-qq","-o","/data/syscalls","-e","trace=%process,%file,socket,bind,listen,accept,accept4,connect,mmap","--","/bin/renamed-app","--host","0.0.0.0"]
