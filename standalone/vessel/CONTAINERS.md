# A Vessel executable in a container

[Start with one executable](../START-HERE.md) · [Check the system libraries](../COMPATIBILITY.md#choose-a-target) · [Build context generator](container.mjs)

The Linux executable remains the deployment unit. A container is useful when the platform expects an HTTP image. For a database, use [a dedicated data volume](#keep-data-across-replacements). Keep the example on loopback and use trusted builds. The local exercises do not establish a public deployment.

**Verified locally on both Linux targets.** The arm64 containers ran natively inside Docker Desktop on the Apple silicon Mac. Linux amd64 ran through Rosetta. In each case, the exported root filesystem contained exactly the release executable, six system files and Docker’s own runtime entries. The server had a read-only root filesystem, no bind mounts and no external network access.

| Example | Checks on both targets |
| --- | --- |
| [Greeting](../evidence/vessel/containers/hello-final-01.json) | Two rendered documents, client navigation data, fresh input, Unicode and three distinct IDs |
| [Starter](../evidence/vessel/containers/starter-final-01.json) | Home page, interactive controls in the HTML and the public Vessel mark |
| [Landing page](../evidence/vessel/containers/landing-final-01.json) | Home and docs, plus the exact 56,629,309-byte starter archive with verified SHA-256 |
| [Record shop](../evidence/vessel/containers/shop-volume-01.json) | Two private lists, anonymous access, SQLite WAL recovery and server-rendered saved pages across replacements |
| [Drizzle reading list](../evidence/vessel/containers/library-volume-01.json) | Unicode titles, binary column data, additions, completion and deletion across replacements |

These image checks use an HTTP test client. For the separate browser tests, see [release verification](VERIFICATION.md).

## Build a greeting server

Use the release files in this checkout, Node on the developer machine and Docker. From the repository root, choose a new directory for the four build inputs.

```sh
node standalone/vessel/container.mjs --prepare ./vessel-greeting
docker build -t vessel-greeting:local ./vessel-greeting
docker run --rm --read-only --cap-drop=ALL --security-opt=no-new-privileges \
  -p 127.0.0.1:8080:8080 vessel-greeting:local
```

Open [a greeting](http://127.0.0.1:8080/hello/June?note=served%20locally). Change the query string, verify the HTML, click **Stars** and reload. Stop with Ctrl-C. To try the real local landing page, create a separate directory with `node standalone/vessel/container.mjs --prepare ./vessel-site landing`, then use `./vessel-site` as the Docker build context and give the image a new name. The site includes the local starter archive as a file for visitors to download.

The generator checks the exact pair of Linux release files and copies just those, the [Dockerfile](container/Dockerfile) and the [allowlist](container/.dockerignore). The [target architecture](https://docs.docker.com/build/building/variables/#multi-platform-build-arguments) determines which executable enters the image. The [build stage](https://docs.docker.com/build/building/multi-stage/) obtains its runtime libraries from the pinned Debian base. It runs the selected executable’s version command.

The final image starts from scratch. It has one app, the dynamic loader, libc, libm, libz, libgcc_s and libstdc++. It contains no shell, package manager, Node executable, project sources or separate browser files. The app runs as UID and GID 65532. Inside the container it binds the port configured by `PORT` on all interfaces, which lets a port mapping reach it. The example publishes only on the Mac’s loopback interface.

## Keep data across replacements

Give a single instance its own [local Docker volume](https://docs.docker.com/engine/storage/volumes/). Use a fresh volume name when you try this for the first time. Docker will reuse an existing volume with the same name. Start from the repository root.

```sh
node standalone/vessel/storage.mjs --prepare ./vessel-shop record-shop
docker build -t vessel-shop:local ./vessel-shop
docker volume create vessel-shop-demo
docker run --rm --read-only --cap-drop=ALL --security-opt=no-new-privileges \
  --mount type=volume,source=vessel-shop-demo,target=/data \
  -p 127.0.0.1:8080:8080 vessel-shop:local
```

Save an album in [the shop](http://127.0.0.1:8080/). Open [Saved](http://127.0.0.1:8080/saved) in a private window to check visitor isolation. Stop the server with Ctrl-C. Repeat only the `docker run` command, then reload the original window. Your cookie identifies your saved list. The named volume outlives the container.

The [context generator](storage.mjs) checks both executables, creates a private `/data` directory owned by 65532 and sets `VESSEL_SHOP_DB=/data/shop.sqlite` in the image. Use the default volume initialization so the new directory keeps its ownership. The app runs as an unprivileged user. Its only writable application directory is the mounted volume. Back up the complete SQLite state. The [write-ahead log](https://www.sqlite.org/wal.html) can hold committed changes that are missing from the main file.

For the [reading list](../examples/drizzle/README.md), stop the shop first. Use a second directory, image and volume. The image sets `VESSEL_READING_DB=/data/library.sqlite`. All visitors share this example's data.

```sh
node standalone/vessel/storage.mjs --prepare ./vessel-library reading-list
docker build -t vessel-library:local ./vessel-library
docker volume create vessel-library-demo
docker run --rm --read-only --cap-drop=ALL --security-opt=no-new-privileges \
  --mount type=volume,source=vessel-library-demo,target=/data \
  -p 127.0.0.1:8080:8080 vessel-library:local
```

### What survived

Each app ran in four successive containers on the same Docker host. The architecture alternated between arm64 and amd64. The first two runs ended with [SIGKILL](https://docs.docker.com/reference/cli/docker/container/kill/) after confirmed writes. The final two stopped normally. Each new process had to render the prior state in HTML and return it through the API before accepting changes. Both private lists stayed separate. Anonymous requests saw no saved albums. Both Linux versions read the Drizzle app's Unicode titles and boolean fields.

A [separate verifier](container/storage-client.mjs) opened a copy of each stopped database from a read-only mount. The shop's log was 70,072 bytes after the first forced stop and 86,552 after the second. Following clean shutdown the main database held the saved state by itself. All eight integrity and foreign key checks passed. Docker's [filesystem export](https://docs.docker.com/reference/cli/docker/container/export/) excludes mounted data, so the image inventory and these database checks are separate.

The tests cover acknowledged writes on one host. They do not establish durability during a machine failure, concurrent access from multiple hosts, migration between cloud regions or recovery of an unfinished request.

## Use an app you wrote

Run these commands inside an app created with the Vessel generator. Substitute the actual filename printed by each build for `my-app`. Both builds use the same output path, so copy the first file immediately.

```sh
mkdir -p image/arm64 image/amd64
npm run build -- --standalone --target linux-arm64
cp dist/my-app image/arm64/app
npm run build -- --standalone --target linux-x64
cp dist/my-app image/amd64/app
```

Copy the Dockerfile and allowlist above into `image/` and build that directory. Keep source trees, local state, secret files and credentials outside the context. Apps that call HTTPS services also need the configured certificate roots described in [the Web API guide](../WEB.md). The example provides no CA bundle.

## Hosting boundary

The [Vercel Container Runtime](https://vercel.com/docs/functions/runtimes/container) is a possible path for this HTTP service. Its documentation describes a beta that builds an image from a root Dockerfile. Use the isolated context above as the project root for a prospective staging test. Select the Container preset and configure the project variable `PORT=8080` to match the listener. The platform otherwise routes to port 80. Recheck [function limits](https://vercel.com/docs/functions/limitations) and the platform’s image limits before testing the site and starter download.

No cloud deployment, billing change or domain update is part of these local tests. A future staging trial should check platform startup, routing, streamed responses, cancellation, shutdown, payload sizes and the origin seen by the application. The SQLite shop needs persistent storage with a single owner or a shared data service with coordinated cache invalidation. A temporary filesystem on a replaceable instance cannot preserve picks across replacements.

## Verify the images

Use a new label per test. Docker may need to fetch the pinned Debian base. The separate test client uses the same cached Node image as the Linux verification suite. Both servers run with external networking disabled. The test client joins the server’s network namespace, exercises HTTP, and never enters the server filesystem.

```sh
node standalone/vessel/container.mjs --test greeting-check dynamic-hello
node standalone/vessel/container.mjs --check greeting-check
node standalone/vessel/container.mjs --test site-check landing
node standalone/vessel/container.mjs --check site-check
node standalone/vessel/container.mjs --test starter-check starter
node standalone/vessel/container.mjs --check starter-check
node standalone/vessel/storage.mjs --test shop-data-check record-shop
node standalone/vessel/storage.mjs --check shop-data-check
node standalone/vessel/storage.mjs --test library-data-check reading-list
node standalone/vessel/storage.mjs --check library-data-check
```

The verifier checks image metadata, the default and overridden ports, HTTP output and graceful termination. It [exports the runtime filesystem](https://docs.docker.com/reference/cli/docker/container/export/), compares the application hash with the release, checks the library set against the executable imports, and checks for writes. Each storage test creates a new randomly named volume and checks its unique label before cleanup. The tests remove their own volumes, containers, local image tags and temporary contexts. They leave the example volumes you created above in place.
