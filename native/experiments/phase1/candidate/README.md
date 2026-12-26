# What changes when public pages bypass React?

Explicit public snapshots made the biggest difference. At 16 clients on Linux ARM64 the median time to finish a gzipped request for the Vessel homepage fell from 8.677 ms on alpha.18 to 0.279 ms on this preview. The public response was a build artifact. With a cookie, both versions rendered at request time and the change was 8.093 to 7.097 ms. The [full results](RESULTS.md) include direct Node, standalone, both platforms, server CPU and memory.

The same request can behave differently depending on the traffic before it. The 200-byte private page ran in two experiments at 32 clients. Each cell is median completion time in ms across eight rounds.

| Traffic before the private block | macOS alpha.18 | macOS preview | Linux alpha.18 | Linux preview |
| --- | ---: | ---: | ---: | ---: |
| Rotating mix with public HTML, navigation and file reads | 0.704 | 1.125 | 0.867 | 1.371 |
| Only the shared warmup | 1.235 | 1.149 | 1.485 | 1.389 |
| Three prior private blocks and the same warmups | 0.592 | 0.536 | 0.728 | 0.640 |

In the mixed experiment, alpha.18 had often rendered thousands of public requests in its worker before the private block. Blood handled those snapshots without running React in the preview. The private-only experiment gives both renderers the same work. The preview led on both systems in all four blocks by median. This supports a warmup effect. It does not isolate which part of the renderer benefits from that work. A site with infrequent private requests could see the mixed result.

Other tradeoffs matter too. On macOS the live homepage finished sooner at 16 clients, but median time to first byte rose from 3.910 to 5.450 ms. On Linux the same live page at one client finished in 0.766 ms against 0.720 ms on alpha.18. The 4 MiB download finished sooner on both platforms with a later first byte. The 256 KiB file showed little change. Standalone remained faster on several live pages.

## What the test did

The [driver](../../../../bench/delivery.mjs) started a fresh server for each configuration in every round. It rotated the four servers through all positions, then reversed their order for the next four rounds. It rotated the four website cases and eight controlled cases too. Each row gives equal weight to all rounds. The load generator and servers shared one Apple M4 Pro. One run used macOS directly, the other ran in Linux ARM64 under Docker. Requests used local HTTP with keep-alive. These results exclude network transit, TLS, browser work and external data services.

The website ran a temporary [copy of 16 routes](../../../../tests/site-fixture.mjs) with public pages enabled and forwarded headers on every timed request. Cookie requests followed the live path, including on the exact homepage URL. The website itself showed the same content either way. A separate controlled page returned different text on the public and private paths. The [browser and request tests](../../../../tests/prerender.mjs) additionally checked distinct users and stale versions.

Both regular listeners and the alpha.18 serving stack used one identical compiled app. Alpha.18 ran the public loaders live. Standalone compiled the same sources separately, rendered them live and minified the homepage's inline animation. The driver checked all body bytes within each build. It normalized build identifiers and omitted only that inline script for cross-build comparison. The replay also checks each decoded body against the earlier [website](../gzip/README.md) and [file](../archive/README.md) studies.

In the private-only experiment each pass started with 512 warmup requests followed by 4,096 timed requests. Four passes used the same server processes. The driver verified their identities between passes. The two private-only runs used `f13e435`, which added that option to the driver. All six runs predate the subsequent connection queue fix.

## Verify and reproduce

For offline verification from the checkout root use Node.js 22.18 or later.

```sh
node native/experiments/phase1/report.mjs candidate
node native/experiments/phase1/peers.mjs --updated
node native/experiments/phase1/report.mjs api
node --test tests/delivery-report.test.mjs
```

Each table links to a separate experiment. All three use the same local `vessel-react@0.2.0-alpha.19` tarball. Its SHA-512 integrity is `sha512-l0ney6lC3MAkPw/BwznJ21EL2S8t/aLuKjAqrAhyZFvC9/AWNXluLQXmQhkANG3i++1M8K3cvuAs615OCGoiGw==`. The [four original delivery runs](RESULTS.md) used source revision `f2a929d491daa8dfa228216e359d63276831397f`. The [catalog](../peers/README.md) and [API comparison](../api/README.md) give their own exact setup instructions.

For fresh local delivery measurements, prepare the [preview and alpha.18 control](../api/README.md#reproduce) in a clean checkout. Only those two SDKs are required. Keep the control at `.work/vessel-react-0.2.0-alpha.18.tgz`. Use Node 22.18.0 on macOS ARM64. The Linux runs also require the Docker image pinned by the driver. Start from a shell without other `VESSEL_BENCH_` settings. The results appear in `.work/delivery`. Use fresh labels on every run.

```sh
set -eu
export VESSEL_BENCH_STANDALONE=1
control=.work/vessel-react-0.2.0-alpha.18.tgz
for os in mac linux
do
  if [ "$os" = linux ]; then export VESSEL_BENCH_DOCKER=1; fi
  VESSEL_BENCH_SITE=1 VESSEL_BENCH_COMPRESSION=1 node bench/delivery.mjs "$os-site" 8 "$control" siteGzip,siteGzipPrivate,siteGzipGuidePrivate,siteOnePrivate
  node bench/delivery.mjs "$os-files" 8 "$control" file256,repeat,file4096,prebuilt,prebuiltData,private,html256,json256
done
unset VESSEL_BENCH_DOCKER
# Switch to the driver at f13e435 for the private-only series.
VESSEL_BENCH_PASSES=4 node bench/delivery.mjs mac-private 8 "$control" private
VESSEL_BENCH_DOCKER=1 VESSEL_BENCH_PASSES=4 node bench/delivery.mjs linux-private 8 "$control" private
```

The archived measurements include `node bench/peers/clock.mjs --stamp` readings immediately before and after each invocation. Read the original [Mac website](macos-site.json.gz), [Mac fixtures](macos.json.gz), [Linux website](linux-arm64-site.json.gz), [Linux fixtures](linux-arm64.json.gz), [Mac private blocks](macos-private.json.gz) and [Linux private blocks](linux-arm64-private.json.gz).
