# Running the compact executable in a container

**This example packages the earlier QuickJS build.** The [current Vessel container guide](../vessel/CONTAINERS.md) covers the V8 release, its additional system libraries and the landing page.

The [prepared example](../artifacts/container-example/) contains the two Linux hello executables, a Dockerfile and its allowlist. The image selects one executable for the target architecture. At runtime it contains that file, the Linux dynamic loader, glibc, libm and zlib. It runs as user 65532 and reads `PORT`. The host or container platform handles public TLS.

## Try the same example locally

Run from the Vessel root. Docker needs the pinned Debian base image in its cache or access to fetch it. The application's two responses should contain different UUIDs.

```sh
docker build -t bless-hello:local standalone/artifacts/container-example
docker run --rm --read-only --cap-drop=ALL --security-opt=no-new-privileges \
  -p 127.0.0.1:8080:8080 bless-hello:local
```

Open [a fresh greeting](http://127.0.0.1:8080/hello/June?note=from%20a%20container), click **Stars** and refresh. Stop the container with Ctrl-C. To create another local example, pass a new directory to `node standalone/deploy/prepare.mjs ./another-example`. To verify both architectures, run `node standalone/deploy/test.mjs final container-recheck` with a fresh evidence label. The verifier uses network-disabled containers, a separate test client, two port settings, the exported root filesystem and shutdown status. See the [recorded test](../evidence/container-final.json).

## Would it run on Vercel?

[Vercel's Container Runtime](https://vercel.com/docs/functions/runtimes/container) is the relevant beta. The prepared directory is the project root for a prospective trial. Use the Container preset, Fluid compute with Active CPU pricing, and the project environment variable `PORT=8080` so that Vercel routes to the same nonprivileged port the process listens on. [Vercel's service documentation](https://vercel.com/docs/services) covers combining a container with other services. A native listener needs the HTTP container contract. Dropping it into a JavaScript function directory would not start it.

**Only the local Docker behavior was verified.** Nothing here created a cloud project or changed the live landing page. Platform routing, cold starts, duration and payload limits, request cancellation and streaming still need a staging trial. Instances can scale down or run concurrently. The demo keeps no durable records. The shop relies on a writable SQLite file and process-local cache invalidation. For that app use a persistent volume with a single owner or adapt it to an external database with coordinated invalidation before testing a multi-instance host. A file under `/tmp` would lose picks across replacements.

## Package another app

Build on the development machine with `npm run build -- --standalone --target linux-arm64`, then again with `--target linux-x64`. Move the first output before the second build as both commands write the same path. In a new empty directory, use [Dockerfile](Dockerfile) and [.dockerignore](.dockerignore), name the respective files `arm64/app` and `amd64/app`, and build that directory. Use trusted outputs only. The build stage runs the file to check compatibility. Do not copy your checkout, npm credentials, secrets or database into the context.

This compact example has no CA bundle. If your application performs HTTPS fetches, provide the trust store described in the [runtime API guide](../WEB.md). Check native packaging, the licenses of your application dependencies and the redistribution terms of any OS libraries before publishing an image.
