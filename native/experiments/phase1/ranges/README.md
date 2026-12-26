# Resuming public downloads

A client asking for 64 KiB inside a 4 MiB video can now receive just those bytes. The default server and direct Node adapter return **98.4% fewer body bytes** than the prior preview on that request. The same SDK serves complete files, handles revalidation and checks the pinned file before opening a disk transfer. See [download behavior](../../../README.md#resumable-downloads).

## Median time to finish, ms

The [full results](RESULTS.md) cover 1,907,200 timed reads, with the earlier and updated SDKs measured in the same rotation. The five servers ran separately on one M4 Pro, first on macOS ARM64 and then in Docker on Linux ARM64. Each cell gives equal weight to ten round medians. Each download test used eight clients on loopback.

| Platform and request | alpha.18 | Queue fix | With ranges | Direct Node | Standalone |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mac, 64 KiB of 2 MiB | 2.008 | 2.092 | 0.169 | 0.168 | 2.461 |
| Linux, 64 KiB of 2 MiB | 2.446 | 2.080 | 0.198 | 0.200 | 2.543 |
| Mac, 64 KiB of 4 MiB | 22.333 | 4.187 | 0.321 | 0.893 | 4.966 |
| Linux, 64 KiB of 4 MiB | 7.576 | 4.744 | 0.197 | 0.840 | 4.698 |
| Mac, whole 4 MiB | 22.939 | 4.176 | 4.038 | 6.316 | 4.648 |
| Linux, whole 4 MiB | 7.692 | 4.793 | 4.823 | 5.975 | 4.919 |

The [driver](../../../../bench/delivery.mjs) asked for the same interval on all five servers, starting at an unaligned byte offset. Both updated adapters returned 206. The other servers ignored the range and returned a complete 200. A 2 MiB file fits the preload budget. A 4 MiB file exercises the disk path, which can benefit from a warm operating system cache. Blood transferred the requested 64 KiB from that larger file sooner than direct Node in every round on both platforms. The two updated adapters were close for the resident file.

Whole-file performance varied. For example, the 2 MiB file on Linux took 2.235 ms versus 2.076 ms on the preceding preview. Against alpha.18 the 4 MiB file started later on both platforms and finished sooner in all 20 rounds. Server CPU for that transfer fell from 6.69 to 0.50 ms on macOS and from 3.59 to 0.20 ms on Linux. Linux has coarse process ticks. Small CPU differences can be one sample.

**Public and private traffic.** At 32 clients, built HTML finished in 0.282 ms on macOS and 0.286 ms on Linux. A cookie on the same URL forced a live render. That small private page took 1.092 and 1.263 ms, compared with 0.669 and 0.842 ms on alpha.18. In this mix the older server had often run React thousands of times for the public pages. The [controlled warmup study](../candidate/README.md) measures this effect separately. Small live HTML and whole 256 KiB files showed little benefit from the change.

## Reproduce

Run `node native/experiments/phase1/report.mjs ranges` and `node --test tests/delivery-report.test.mjs` for offline verification. The [Mac](macos.json.gz) and [Linux](linux-arm64.json.gz) archives include each block, process measurements, package digests and host clocks. The reader checks the schedule, full source and selected bytes, status and range headers. The separate [HTTP test](../../../../tests/prerender-archive.mjs) reassembles interrupted downloads and tests malformed and duplicate fields. The [rollout test](../../../../tests/rollout.mjs) checks that an old ETag cannot resume a different file of the same size.

For new measurements follow the [package instructions](../../../../tools/npm/README.md) to build `0.2.0-alpha.19` previews from `7341dca` and `5df3df1` in separate checkouts. Keep the older SDK at `.work/before-ranges.tgz` alongside the published alpha.18 archive at `.work/alpha18.tgz` in the second checkout. The driver checks both archive hashes.

```sh
export VESSEL_BENCH_RANGES=1 VESSEL_BENCH_STANDALONE=1
export VESSEL_BENCH_ARCHIVE=.work/before-ranges.tgz
node bench/delivery.mjs local-ranges 10 .work/alpha18.tgz
VESSEL_BENCH_DOCKER=1 node bench/delivery.mjs docker-ranges 10 .work/alpha18.tgz
```

The pinned image must be available locally. Run each study alone and keep the host awake. The measured runs also recorded host stamps with `node bench/peers/clock.mjs --stamp` before and after each command. The [method](../README.md#measurement) describes timing boundaries, worker checks and limitations.
