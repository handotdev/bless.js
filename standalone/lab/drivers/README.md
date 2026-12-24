# Can the load client change a ranking?

A single JavaScript event loop issues all requests in the [original Linux comparison](../../evidence/bench/vessel-linux-01/summary.json) and the [Mac comparison](../../evidence/bench/vessel-production-01/summary.json). It is a good match for a developer running a local test. The fastest endpoints can leave that event loop busy enough to delay the next request. This study varies only the load generator while keeping **32 active clients**, the release executable, production apps and request checks fixed on each platform.

[Interactive charts](results.html#mac/json/rate/vessel/four) · [Paired tables and CPU costs](RESULTS.md) · [Framework scorecard](../../frameworks/SCORECARD.md)

## What we found

**13.44 million responses passed** in two separate studies. Each server ran unchanged between driver settings. A single client thread can change which server finishes first. Driver count belongs alongside server worker count and concurrency when quoting a result.

- On the Mac, one-worker Vessel went from 41,773 to 99,310 JSON responses/s. TanStack Start led the one-driver comparison at 42,634, then handled 37,295 with four drivers. The larger SVG also changed leaders. For fresh HTML, Vessel rose from 35,145 to 45,858 pages/s and led both comparisons.
- In the [Linux VM](results.html#linux/ssr/rate/vessel/four), one-worker fresh HTML throughput barely changed (42,471 to 42,473 pages/s). Median p95 completion fell from 1.165 to 0.915 ms. Two Vessel workers went from 43,916 to 69,270 pages/s. Both settings had the same total of 32 connections.
- In the [Linux SVG test](results.html#linux/static/rate/vessel/four), direct Node and React Router Node each beat Vessel in 14 of 16 one-driver pairs. Vessel beat both in every four-driver pair. The existing Blood + Node adapter also serves static files inside Blood. It beat one-worker standalone on the small SVG in 10 of 16 four-driver pairs. No React code runs on that path.

## What changes

- **One driver** uses 32 keep-alive connections. **Four drivers** each use eight connections in a separate Node worker thread. Each driver checks its own bodies, headers, status and request IDs. The parent checks IDs across drivers. A shared gate starts measurement only when all are warm. The slowest driver determines the end of the block. The parent holds serialization until every participant finishes.
- A block has 1,024 warmups and 10,000 timed requests. We run 16 adjacent pairs of rounds on Linux and 12 on macOS. Each pair includes one round of each type. Four drivers go second in the first half of the pairs and first in the second half. Server and route order rotate. Every server occupies each position twice per driver count. The same executable is restarted for each group of three routes on Linux and four on macOS.
- Client CPU is the change in [Node process CPU usage](https://nodejs.org/api/process.html#processcpuusagepreviousvalue) over the block. It includes background threads, the measurement process and the worker threads, so even the one-driver run can exceed one core. Calls include a small amount of measurement overhead near the boundaries. Server CPU comes from independent samples of the server process tree. Both share the host CPU budget. A change here can reflect client costs, scheduling, contention or server behavior under a different request pattern.
- The [original fixture](../../frameworks/README.md) supplies a fresh React document, fresh API JSON and a static SVG. Each is measured separately. The Mac trial also uses a larger SVG from the same app. The Linux two-worker configuration is opt-in. Both Vessel configurations use the same listener for the static file. The [worker notification studies](../wake/README.md) are separate experiments.

## Run and audit

Use an Apple silicon Mac with the benchmark dependencies and a native arm64 Docker VM. Follow the [preparation steps](../../frameworks/README.md) once. The timed container runs without external networking. The [Linux experiment](linux.mjs) reuses the original Linux collector and the [shared driver](../../frameworks/clients.mjs). It checks the SDK, generated worker program, production binary, process commands, source hashes and raw lane timing before accepting a run. The [Mac experiment](mac.mjs) checks the inventory of all six installed builds against a completed production run before reusing them. Use the original working directories or run the main comparison first with your own label. New trials need unused names.

```sh
npm run bench:vessel -- --prepare --linux
node standalone/lab/drivers/mac.mjs mac-pilot test vessel-production-01
node standalone/lab/drivers/mac.mjs mac-run study vessel-production-01
node standalone/lab/drivers/mac.mjs mac-run --check
node standalone/lab/drivers/linux.mjs my-pilot test
node standalone/lab/drivers/linux.mjs my-run study
node standalone/lab/drivers/linux.mjs my-run --check

# Replay the shipped study and its saved screen checks
node standalone/lab/drivers/compare.mjs --check
node standalone/lab/drivers/page.mjs --check
node standalone/lab/drivers/screen.mjs drivers-page-02 --check
```

The [Mac pilot](../../evidence/bench/drivers-mac-test-01/summary.json) and [Linux pilot](../../evidence/bench/drivers-test-02/summary.json) each verified 196,608 requests. The [first Linux pilot](../../evidence/bench/drivers-test-01/summary.json) ran before extracting the common [analysis](shared.mjs). Its [source](../../evidence/vessel/sources/drivers-test-01/) is archived. Keep pilot results separate from the full study. Each replay reads the archived data on disk and starts no server.
