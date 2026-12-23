# Where does a trip through the renderer pay off?

For small static files, serving the matching entry in Blood reduced the first-byte wait by **11–45% at concurrency one** versus sending the same request through Blood to the JavaScript renderer. This saved 18–37 μs on loopback. The effect at concurrency 32 was much less clear. This experiment isolates an implementation choice within Bless. The [framework report](../../BENCHMARKS.md) compares Blood with the direct Node adapter and Next.js.

## Keep direct static responses

The [control](forward.patch) removes the single branch that serves an eligible file before dispatch to the renderer. Both listeners still load the same route table and static bytes at startup. Both can use the same warm renderer, which also has those assets. The native test checks that static GET and HEAD still work with the renderer absent. The HTTP harness compares the returned bytes with each complete source SVG.

Median per-trial p95 first-byte time, in milliseconds, follows. Each column contains six measured blocks of 1,024 requests. The repeat rebuilt both listeners in fresh directories.

| File | Concurrency | Forwarded | Direct | Change | Repeat forwarded | Repeat direct | Repeat change |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| poster.svg · 283 B | 1 | 0.08377 | 0.04629 | −44.7% | 0.06785 | 0.04120 | −39.3% |
| poster.svg · 283 B | 32 | 1.16121 | 1.16324 | +0.2% | 1.10475 | 1.03027 | −6.7% |
| wave.svg · 10,121 B | 1 | 0.07877 | 0.05271 | −33.1% | 0.06927 | 0.04619 | −33.3% |
| wave.svg · 10,121 B | 32 | 1.37595 | 1.32444 | −3.7% | 1.33194 | 1.21123 | −9.1% |

The direct path reduced p95 in 23 of 24 paired blocks at concurrency one and 19 of 24 at concurrency 32. The listener alone used less CPU per request in all 48 static pairs. Its median CPU reduction across the individual comparisons ranged from 31% to 56%. Worker CPU is reported separately. The intervals between fastest and slowest trials overlapped at concurrency 32. The first run and repeat disagreed even on the sign of the small poster result.

Both binaries took the same code path for fresh SSR. Its p95 moved +6.7% and +1.6% at concurrency one, then −18.6% and +4.3% at concurrency 32. This variation on an unchanged path is a warning against reading small differences as a win. No SSR speedup is attributed to serving static files directly.

- [Forwarding comparison](../../evidence/first/native/experiments/direct.json) and [raw trials](../../evidence/first/native/experiments/direct.trials.json.gz)
- [Clean rebuild and repeat](../../evidence/first/native/experiments/direct-repeat.json) and [raw trials](../../evidence/first/native/experiments/direct-repeat.trials.json.gz)

## Four changes left out

Each patch starts at the same release checkpoint. Positive numbers mean a longer p95 first-byte wait. Each pair of columns reflects concurrency one and 32. The code and measurements remain available for review.

| Candidate | SSR 1 | SSR 32 | Poster 1 | Poster 32 | Wave 1 | Wave 32 | Evidence |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| [Modify the connection in place](inplace.patch) | −10.8% | −21.6% | +12.1% | +1.1% | −20.2% | −10.1% | [Summary](../../evidence/first/native/experiments/inplace.json) · [Trials](../../evidence/first/native/experiments/inplace.trials.json.gz) |
| [Use direct descriptor reads and writes](nonblocking.patch) | −8.6% | −9.9% | +2.0% | +5.9% | +0.6% | −0.7% | [Summary](../../evidence/first/native/experiments/nonblocking.json) · [Trials](../../evidence/first/native/experiments/nonblocking.trials.json.gz) |
| [Send headers and file as separate buffers](vectored.patch) | +0.2% | −4.3% | −0.5% | −0.4% | +10.0% | −7.4% | [Summary](../../evidence/first/native/experiments/vectored.json) · [Trials](../../evidence/first/native/experiments/vectored.trials.json.gz) |
| [Parse encoding from borrowed bytes](encoding.patch) | −4.9% | −21.3% | −11.0% | −5.5% | +5.7% | +2.6% | [Summary](../../evidence/first/native/experiments/encoding.json) · [Trials](../../evidence/first/native/experiments/encoding.trials.json.gz) |

In-place map updates reduced SSR p95 in only three of six pairs at concurrency one and four of six at 32. The latter baseline ranged from 1.95 to 8.97 ms. Direct descriptor calls improved four of six SSR pairs at each load and made the poster slower. The two static-only changes gave opposing results on the larger file or across loads. None of the four variants established a consistent enough benefit to justify the extra code. All remained in isolated build directories.

## Measurement and reproduction

[The harness](../profile.mjs) runs two loopback Blood listeners sharing a single warm Node 22.18.0 production renderer over one private Unix socket. Each run copies the five-page, one-API fixture. The first six used manifest ID `161c75c91ba309f8`. The machine was an Apple M4 Pro with 14 CPU cores, 48 GiB RAM and AC power, running macOS 26.6.2. Other development work was possible on this machine. The numbers are exploratory. Reproduce on a quiet machine before relying on small effects.

The [client](../../bench/http.mjs) uses identity encoding and HTTP/1.1 keep-alive. It checks a unique fresh serial, ordered track list and complete interactive HTML for each SSR response. Each cell uses 192 checked warm-up requests and 1,024 measured requests per variant in each of six rounds. Each variant goes first three times. Workload order rotates and concurrency order reverses. A ten-second deadline counts as a failure. There were zero failed responses across 516,096 measured requests in seven runs.

First byte is the client's first socket data event. Completion is the response end event. The client takes nearest-rank percentiles within each trial, then the report takes the median of those trial values. The reports include minimum and maximum trial p95, p50, p99, completion p95, successful throughput, listener and renderer CPU, binary checksums and source hashes. A single trial's p99 has only about eleven observations in its tail. Treat it as descriptive. The compressed trial files include timed samples, status, bytes, UUID, errors and process snapshots before and after each block. Snapshot columns are PID, cumulative CPU milliseconds, RSS bytes and descriptor count. Warm-up arrays are discarded after validation.

Recompute the summaries from the saved samples from the repository root with Node alone.

```sh
node native/experiments/audit.mjs
```

To repeat a comparison, use Apple Silicon with Xcode Command Line Tools, the checkout's Git history and the locked workspace dependencies installed. Run this on an idle machine.

```sh
native/experiments/compare.sh forward
```

Substitute `inplace`, `nonblocking`, `vectored` or `encoding` for the other experiments. [The script](compare.sh) checks out the native source from commit `40f57debdf8539eebdbf265ffeb326a48247f545` in a temporary directory and applies one patch. It checks and builds the two listeners separately and runs wire tests before profiling. The forwarding control needs a renderer, so it omits the standalone static check. The output for `forward` is `.work/blood/direct.json` and `.work/blood/direct.trials.json.gz`. Copy a run aside before repeating it. No package binaries or archived measurements are replaced.

The clean direct repeat used the JavaScript runtime, harness dependencies and lockfile from commit `62554eb`. The current production renderer skips the duplicate preload. A rerun using that renderer would also measure the cost of reading the file. The reproduction script therefore stages that earlier runtime, benchmark helpers and a new five-page fixture in a private directory under `.work/blood`. It uses installed workspace dependencies and warns about a changed lockfile. A [third comparison](../../evidence/first/native/experiments/direct-staged.json) exercised the staged script end to end. Its newly generated manifest ID was `473b52fa1814f607`. Both arms used the same fixture. [Raw staged trials](../../evidence/first/native/experiments/direct-staged.trials.json.gz) show smaller one-client gains and a reversal with 32 clients. Treat the original paired counts above as specific to the first two forward runs.

| Staged repeat | Clients | Forwarded p95 ms | Direct p95 ms | Change |
| --- | ---: | ---: | ---: | ---: |
| poster.svg | 1 | 0.12312 | 0.10261 | −16.7% |
| wave.svg | 1 | 0.16544 | 0.14732 | −11.0% |
| poster.svg | 32 | 1.38417 | 1.49135 | +7.7% |
| wave.svg | 32 | 1.76356 | 2.14506 | +21.6% |

Development edits to client, dev and response modules between the earlier runs are recorded in their hashes. Comparisons are paired within each run. Raw times across separate candidate runs do not establish a ranking.
