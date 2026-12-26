# Compressed pages under load

[Full results and recovery](RESULTS.md) · [Concurrent file reads](PRESSURE.md) · [Live HTML and forwarding proxies](../reads/README.md) · [Fresh React vs Next.js](../reads/CATALOG.md) · [Large files and memory](../archive/README.md)

On a local copy of Vessel’s website at 16 clients, the updated server completed the live homepage faster in all ten rounds on both platforms. Median completion fell **28% on macOS and 23% on Linux** compared with the previous preview. The 95th percentile fell from 10.76 to 7.57 ms and from 17.23 to 10.14 ms. Every request carried a cookie and ran through React. The public build stayed out of this measurement.

A single visit showed no consistent improvement. More parallel work costs CPU and memory. The live homepage used 608 → 625 µs of server CPU per request on the Mac and 755 → 768 µs on Linux at 16 clients. The median memory samples rose by 8 and 6 MiB respectively. These are sums of process RSS taken at block boundaries. They can double-count shared memory and miss temporary peaks.

## Earlier and updated previews on Node 22

Each cell shows **p50 / p95 in milliseconds** before and after the change. Medians weight each round equally. The fraction counts rounds with faster median completion in the new preview. Alpha.18, direct Node and standalone are also in the [full tables](RESULTS.md).

| Workload | Clients | macOS ARM64 | Linux ARM64 |
| --- | ---: | ---: | ---: |
| 8 KiB HTML | 16 | 1.295 / 2.642 → 1.252 / 2.613 (6/10) | 1.474 / 3.178 → 1.595 / 3.236 (5/10) |
| 16 KiB HTML | 16 | 1.808 / 3.367 → 1.169 / 1.897 (10/10) | 1.848 / 3.758 → 1.860 / 3.360 (6/10) |
| 64 KiB HTML | 1 | 0.321 / 0.443 → 0.329 / 0.427 (5/10) | 0.430 / 0.535 → 0.452 / 0.578 (3/10) |
| 64 KiB HTML | 16 | 3.679 / 6.760 → 1.760 / 2.626 (10/10) | 4.075 / 7.566 → 2.809 / 3.948 (10/10) |
| 192 records | 16 | 7.269 / 8.514 → 5.501 / 8.035 (10/10) | 8.085 / 12.283 → 7.186 / 10.380 (10/10) |
| 256 KiB HTML | 16 | 6.468 / 10.291 → 6.290 / 10.358 (6/10) | 9.390 / 14.347 → 8.690 / 13.319 (7/10) |
| Cached 256 KiB navigation | 16 | 0.500 / 0.934 → 0.453 / 0.938 (8/10) | 0.734 / 1.586 → 0.592 / 1.232 (9/10) |
| Public homepage | 16 | 0.215 / 0.499 → 0.237 / 0.545 (0/10) | 0.304 / 0.771 → 0.286 / 0.735 (9/10) |
| Homepage with cookie | 1 | 0.678 / 0.929 → 0.693 / 0.939 (4/10) | 0.854 / 1.224 → 0.928 / 1.310 (3/10) |
| Homepage with cookie | 2 | 0.946 / 1.593 → 0.979 / 1.682 (5/10) | 1.112 / 1.835 → 1.131 / 1.847 (5/10) |
| Homepage with cookie | 16 | 7.800 / 10.757 → 5.585 / 7.565 (10/10) | 9.411 / 17.229 → 7.217 / 10.142 (10/10) |
| Guide with cookie | 1 | 0.462 / 0.645 → 0.458 / 0.689 (4/10) | 0.644 / 0.848 → 0.643 / 0.840 (4/10) |
| Guide with cookie | 16 | 4.486 / 8.179 → 3.927 / 5.340 (10/10) | 5.542 / 10.210 → 4.849 / 6.613 (9/10) |

**Where it helped.** For the 64 KiB live response at 16 clients, throughput rose from 4,027 to 8,572 requests per second on the Mac and 3,552 to 5,420 on Linux. CPU per request rose by 11% and 17%. The same test used 113.6 → 132.3 MiB and 115.6 → 126.3 MiB of sampled process memory. Direct Node finished this case in 1.865 and 2.596 ms. Standalone finished in 3.008 and 3.042 ms.

**Where it cost more.** On Linux the 16 KiB fixture used 52% more CPU per request with almost no median improvement. The 23,463-byte guide had a 35% lower p95 there, with a 6% increase in CPU time. The two-client homepage split its rounds evenly on both systems. On macOS the public homepage took 0.022 ms longer in the median and lost all ten rounds. On Linux it was faster in nine rounds. That path uses a saved encoding and never calls the changed code. Small timing differences on this shared machine need care.

**Node 24 on the Mac.** With 16 clients, the same 64 KiB response fell from 3.835 to 1.926 ms at p50 and from 6.924 to 2.936 ms at p95. At one client both medians rounded to 0.337 ms. The 192-record page won at the median in all ten rounds, from 8.092 to 6.640 ms. Its p95 went the other way, from 9.530 to 10.416 ms.

## Can small requests still get through?

The [mixed test](PRESSURE.md) verified **793,600 responses**. A live page reading 4 KiB from disk shared the server with a stream of larger pages requiring gzip. At the same volume of 1,600 compressed responses per second, grouping them in bursts of eight exposed a difference. The small page’s p95 improved in nine out of ten rounds on both systems.

| Small page p95 in ms | macOS earlier → updated | Linux earlier → updated |
| --- | ---: | ---: |
| No other requests | 0.754 → 0.838 | 0.943 → 0.983 |
| Evenly spaced compression | 1.046 → 0.980 | 1.452 → 1.416 |
| Bursts every 5 ms | 2.593 → 1.890 | 2.895 → 2.238 |
| Same bursts, measured from actual send | 2.550 → 1.853 | 2.835 → 2.154 |

The first three rows include dispatch delay. The last checks whether the result held after removing the generator’s delay. Under bursts the compressed pages themselves had a better p95 but a **slower median**. Their median rose from 1.32 to 1.44 ms on macOS and from 1.53 to 1.79 ms on Linux. Combined server CPU per request increased by 20% and 22%. Direct Node served the small page in 1.62 and 2.15 ms at p95 under bursts. The standalone compiler embedded the file, so that executable avoided a disk read.

## Ten minutes of mixed traffic

A separate macOS run completed **95,853 operations in 600.057 seconds**, including 1,169 intentional cancellations. The client verified the request marker and decoded contents of all 58,445 private gzip responses. Halfway through the test we killed the renderer. Three public reads and detection of its replacement took 203 ms in total. Blood restarted the renderer once.

The listener used 33.4 to 34.6 MiB of resident memory and held 23 to 25 file descriptors across 60 samples. The host clocks disagreed by 6 ms over the full run. Other build, browser and compatibility checks ran on the same machine during this test. These observations check recovery and resource use under load. Use the separate controlled rounds above for latency comparisons.

## What changed

The [renderer](../../../../packages/blessjs/src/responses.mjs) can send overlapping compressions to the worker pool starting at 16 KiB of UTF-8 input. The [previous preview](../reads/README.md) waited until 128 KiB. The first eligible compression in an idle turn still runs directly. Both versions have the same 24-job and 8 MiB limits. When either limit would be exceeded, the renderer compresses directly. It never joins different private responses together.

The 8 KiB case is below both thresholds. The 256 KiB HTML case was already eligible in both. A cached navigation response reuses its encoding. Public snapshots come from the build. None of those controls should benefit directly. The [unit checks](../../../../tests/navigation-cache.test.mjs) cover the exact byte boundary and both budgets. The [request checks](../../../../tests/prerender.mjs) verify different cookies on concurrent HTML, HEAD and JSON requests.

## Comparison method

Each of ten rounds started a new server per engine. Engine order rotated through five positions, then reversed. Test order also rotated. The client checked status, encoding, cache decision and exact body hash on every timed response. The report also requires matching compressed bytes for both previews and direct Node. Standalone used its own build ID, minified the homepage animation and encoded the response separately. Its decoded homepage was 41,368 bytes, compared with 46,383 for the regular servers.

The earlier and updated SDKs share the same Blood binaries. Comparing all 94 files in the tarballs found just one changed file, `src/responses.mjs`. The [driver](../../../../bench/delivery.mjs) identified both packages by SHA-512. The three regular Vessel servers and direct Node used the same compiled fixture. The website was a local build of all 16 pages. Its requests include forwarding fields. Private tests add a session cookie to force live rendering.

The controlled HTML test repeats the same 8 KiB of text. The list of 192 records and the website exercise different React work and compression ratios. All connections used warm loopback sockets on one Apple M4 Pro. Linux ARM64 ran in a network-isolated Docker container. The two Mac runs use different Node versions. The standalone executable brings its own V8 in all runs. These results exclude real network distance, TLS, external databases and browser paint.

## Reproduce

The offline reports validate the measured builds, native binaries, workloads, per-round counts, response decisions, byte lengths, process counts, schedule and recovery data.

```sh
node native/experiments/phase1/report.mjs gzip
node native/experiments/phase1/report.mjs pressure
node --test tests/delivery-report.test.mjs
```

To repeat the live tests, use the [same setup as the previous comparison](../reads/README.md#reproduce). Build the earlier SDK at `c16a1cd98545c2d1d6a2fd3c9032f94c5148b8e8` and the updated one at `ae08596ca24194bcc30fa808fd67dded080c79ff`. Keep the first archive at `.work/earlier.tgz` and the published alpha.18 control at `.work/vessel-react-0.2.0-alpha.18.tgz` in the second checkout. Run each suite separately.

```sh
control=.work/vessel-react-0.2.0-alpha.18.tgz
export VESSEL_BENCH_ARCHIVE=.work/earlier.tgz
export VESSEL_BENCH_STANDALONE=1
export VESSEL_BENCH_COMPRESSION=1
node bench/delivery.mjs mac-zip 10 "$control"
VESSEL_BENCH_SITE=1 node bench/delivery.mjs mac-site-zip 10 "$control"
VESSEL_BENCH_DOCKER=1 node bench/delivery.mjs linux-zip 10 "$control"
VESSEL_BENCH_DOCKER=1 VESSEL_BENCH_SITE=1 node bench/delivery.mjs linux-site-zip 10 "$control"
node bench/delivery-soak.mjs gzip-recovery 600
# With Node 24.5.0 on the Mac
node bench/delivery.mjs mac-24-zip 10 "$control"
```

The fixed-rate check uses the identical SDK with the [driver](../../../../bench/delivery.mjs) at `e829c6cde77a961f80046987ba4366222ef72c23`. Use Node 22.18.0 again and keep the same package locations and environment.

```sh
VESSEL_BENCH_GZIP_PRESSURE=1 node bench/delivery.mjs mac-read 10 "$control"
VESSEL_BENCH_GZIP_PRESSURE=1 VESSEL_BENCH_DOCKER=1 node bench/delivery.mjs linux-read 10 "$control"
```

Each run writes a unique file under `.work/delivery/`. Use a fresh label for each repeat.
