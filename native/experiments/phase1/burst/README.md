# When 256 clients arrive together

## Repeat with the current preview

The [updated renderer](../headers/README.md) completed **1,908,736 of 1,908,736 attempts**. The earlier download preview also passed every attempt. On the same Mac, alpha.18 failed 2,012 requests in the first simultaneous waves and another 6,446 during warmup at 256 clients. Every timed block on all three versions passed. Counting only warmed traffic would miss all 8,458 failures.

In the [complete repeat](LIVE.md), the updated preview finished the warmed 256-client workload in 6.495 ms at p50, compared with 7.852 ms on alpha.18 and 6.615 ms on the download preview. Its p95 was 8.087 ms versus 9.436 and 7.913 ms respectively. The change between previews improved the median and slightly increased the p95 at 128 and 256 clients. Both previews use the same Blood listener and app build.

## Original queue fix

The fixed Blood listener returned correct, fresh HTML on **all 1,908,736 attempts** in two local connection experiments. The [complete results](RESULTS.md) include every warmup. On the same schedules, alpha.18 returned 8,280 errors and the previous preview returned 6,630. Every error was a 502 on a new connection. All three versions passed every timed block after warmup.

## What broke

A burst can fill the kernel queue between the Blood listener and the private React renderer. On the test Mac, `kern.ipc.somaxconn` was 128. In a separate diagnostic build, the listener mapped connect errors to distinct responses. Every failed request in the first burst was a refusal from `unix_connect_nonblocking` with macOS error 61. The other seven waves on the same clients had no errors. The [smaller controlled test](../../../backlog-check.mjs) reproduces the problem by deliberately filling a three-entry listener queue.

Blood now holds an unsent request on its existing browser connection, polls other work, and retries opening the private socket for up to 500 ms. The queue never exceeds the 256-client limit. A closed browser releases its place. If the worker has accepted any bytes of a request, Vessel never tries to send it again. See the [connection rules](../../../README.md#fresh-connections) for backoff, timeout and stale socket behavior.

The old listener failed the controlled test by rejecting in 2 ms. The rebuilt [Mac](../../../../standalone/evidence/vessel/listeners/phase1-pressure/darwin-arm64.json), [Linux ARM64](../../../../standalone/evidence/vessel/listeners/phase1-pressure/linux-arm64.json) and [translated Linux x64](../../../../standalone/evidence/vessel/listeners/phase1-pressure/linux-x64.json) listeners served a public file while the renderer was paused. They expired a blocked request, discarded a canceled one, and delivered 48 fixed-length and chunked POSTs exactly once with a second request pipelined after each.

## What was measured

These are new runs on one Apple M4 Pro with macOS ARM64. The [published alpha.18 observations](../../../../examples/docs/public/benchmarks-stress-18.json) remain a separate experiment. Both sets used Node 22.18.0 for clients, Node 26.15.1 for servers and the same 101-route catalog. This experiment rotates three Vessel builds. The alpha.18 SDK is the public package. The before and after builds are two private alpha.19 previews. Their app manifests match byte for byte. Only the three platform listeners changed inside the SDK. The [driver](../../../../bench/peers/burst.mjs) verifies the plans, scripts, lock, binaries, generated builds and every successful response before returning results.

- The first experiment started a new production server for each of 16 pairs. Each pair included one launch with 256 simultaneous clients and another with eight successive groups of 32. Both then sent seven more waves of 256 requests on the same agents. Each wave waited for every response before the next.
- The second experiment started 20 new servers per build. Four load drivers created new connections for each client count, issued 2,048 warmups and then timed 20,480 attempts. The order of the four client counts matched the published plan. A fresh 2,048-request recovery block at 32 clients followed every 256-client block. Each driver issued its next request as soon as a response finished.
- Both experiments waited 350 ms after the server accepted TCP connections. Clients requested the same live record, checked the complete response and its unique identifier, used a 15 s deadline, and made no retries. The generator and server shared the host. These observations cover local HTTP/1.1 and one catalog workload. They do not establish a production capacity or an error rate on other systems.

The fix changed admission during bursts. At 256 clients its median timed throughput was within 1% of the previous preview. At 32 clients it was about 1.3% lower. There is no clear evidence here that the queue change improved normal throughput.

## Replay

From the repository root, the first three commands check both archives with no live server. The fourth runs the queue and 256-connection regression checks against an already [packed preview](../../../../tools/npm/RELEASE-READINESS.md).

```sh
node native/experiments/phase1/burst.mjs
node native/experiments/phase1/burst.mjs --headers
node --test tests/delivery-report.test.mjs
node tests/native-supervisor.mjs --packed
```

The [compact receipt](attempts.json.gz) records the status and socket reuse of each attempt in order within each client driver. Each pair stores a status plus 1,024 on reuse, then the run length. It also records a digest of successful IDs and before and after process samples. The [checker](../burst.mjs) replays schedules, counts, successful ID totals, CPU arithmetic and process identity. Content and uniqueness checks ran during capture. Replaying the compact receipt cannot reconstruct the response bodies.

Fresh measurement also requires the original macOS stress lab, its locked catalog installation, process meter and Node binary. The archived observations and source tests are self-contained. For a new capture, set `LAB_NODE` to the pinned Node 26.15.1 binary. Pass a new output directory and the exact SDKs from alpha.18, `a012a25` and `7341dca` in order. Both preview builds use `VESSEL_NPM_VERSION=0.2.0-alpha.19 npm run pack:npm -- --preview` in their own checkouts. The driver checks all three archive hashes before collecting measurements.

```sh
node bench/peers/burst.mjs "$LAB" .work/burst "$ALPHA18" "$BEFORE" "$AFTER"
node native/experiments/phase1/burst.mjs --inspect .work/burst/burst.json.gz
```

For the [live read repeat](LIVE.md), use the driver from `6232cb3` and substitute the SDKs from `5df3df1` and `8b44cb7`. This version checks that only the renderer source changed between previews. All three SDKs must produce the expected app build ID and both previews must also agree on the entire build manifest.

```sh
node bench/peers/burst.mjs --headers "$LAB" .work/burst-live "$ALPHA18" "$RANGES" "$LIVE"
node native/experiments/phase1/burst.mjs --inspect .work/burst-live/burst.json.gz
```
