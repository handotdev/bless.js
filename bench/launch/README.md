# Vessel launch benchmark checks

This study separates historical claim verification from a fresh test of the npm framework. Keep both histories labeled. A replay checks calculations and retained samples. A rerun measures a new build on a particular machine.

## Inspect the evidence

Open `Report.html` in the delivered folder. The report can switch between the default server and the standalone binary, pick a peer and show each round. The adjacent `evidence` folder contains machine-readable files.

- `published.json` is the public benchmark data. It matched the local source byte for byte with SHA-256 `04d8056beb43e319581046a1eed1c39189ea3f4f6253640dc2ddeb2c37a2906c`.
- `historical-pairs.json` compares each retained public workload with the peers from that study. Positive gains favor Vessel. Development edits are grouped by launch for the paired analysis.
- `linux.ndjson` contains the new deployment details, process snapshots and compressed timings. `input-receipt.json` covers the generated apps, package locks, build scripts and toolchain.
- `linux.json` contains the verified summaries. `blocks.csv` contains one row per measured workload and `processes.csv` one row per server launch. Round and position numbers start at zero. The process clock runs from spawn to completion of the first probe, including up to one polling interval.
- `browser.json` includes the separate browser visit records, build identities, method and paired click results. Browser key `vessel` means standalone and `blood` means default. Linux uses `standalone` and `vessel`, respectively.
- `pilot.ndjson` contains the final pilot, including the two-second test path. The worker also verifies 97 numbered routes per configuration in the pilot. The pilot is excluded from all study statistics.

## Recompute the fresh results

Use Node 22.18 or later from the delivered folder. The recorded Linux data can be analyzed offline with no npm install.

```sh
node --test scripts/analyze.test.mjs
node scripts/analyze.mjs evidence/linux.ndjson recomputed
cmp evidence/linux.json recomputed/linux.json
cmp evidence/blocks.csv recomputed/blocks.csv
node scripts/analyze.mjs evidence/pilot.ndjson recomputed-pilot --pilot
cp evidence/linux.ndjson recomputed/
node scripts/pace.mjs recomputed
cmp evidence/paced.json recomputed/paced.json
```

The analyzer checks the series, process identities, complete blocks, app versions, shared loader, run order, expected sample sizes, CPU ticks, RSS snapshots, request timing, response size, connection reuse and trace digest. The worker fails on any wrong response, repeated fresh UUID within a process, timeout or status error. A failed study cannot generate a complete report. The timed rows preserve five little-endian unsigned 32-bit integers each, in order of issuance. They hold start offset, time to first byte and time to completion in microseconds, body bytes and a reused-socket flag. Full bodies, headers and UUIDs are validated during the run and omitted from the compact per-request records. The first process probe retains its headers.

## Replay the public charts

From the Vessel repository root, use the scripts in `bench/launch` or the copy under `scripts` in this delivery. The fixture sources used here came from checkout `214e6061f45e51e74a7b84e9a653868338dac1de`. The repository contains the archived run files. The original individual trace files are local and excluded by Git.

```sh
node bench/launch/verify-claims.mjs --pairs > historical-pairs.json
node bench/launch/verify-raw.mjs --require-traces
node --test standalone/production/store.test.mjs
```

Set `BENCHMARK_JSON` to the path to the saved public file to check an earlier snapshot. `BENCHMARK_TRACE_DIR` points to the directory containing the original `vessel-*-01/samples` folders. The default is `standalone/evidence/bench`. `P0_TRACE_DIR` points at the original `p0-store-overlap-01` directory. Use `--allow-missing` only to inventory an incomplete archive. A full replay needs all 968 traces.

## Run another production comparison

The Linux workflow targets native ARM64, the pinned Docker image, a Linux VM with about 8 GiB memory, a local copy of the lab's Node 26.15.1 Linux ARM64 archive and its libatomic dependency. It uses the existing framework lab toolchain directory. The default lab path below can be replaced with a prepared lab in another checkout. See `standalone/frameworks/README.md` for preparing them. The stage script validates package content by integrity, only permits downloads from the public npm registry when given `--fetch` and only stages Linux ARM64 inputs. No package lifecycle scripts run during dependency installation. Production builds run inside a read-only container with a memory-backed scratch area and no external network. Use a fresh folder and unique container name. Run only one benchmark at a time.

```sh
set -eu
LAB="$PWD/.work/standalone/frameworks"
OUT=$(mktemp -d "$PWD/.work/launch.XXXXXX")
NAME="vessel-audit-$$"
node bench/launch/stage.mjs "$OUT/input" "$LAB" "$PWD/.work/npm" "$OUT/release" --fetch
node bench/launch/receipt.mjs "$OUT/input" "$OUT/inputs.json"
sh bench/launch/boot.sh "$OUT/input" "$NAME"
trap 'docker stop "$NAME" >/dev/null' EXIT
docker exec "$NAME" node /input/bench/launch/worker.mjs pilot > "$OUT/pilot.ndjson"
node bench/launch/analyze.mjs "$OUT/pilot.ndjson" "$OUT/check" --pilot
docker exec "$NAME" node /input/bench/launch/worker.mjs study > "$OUT/linux.ndjson"
node bench/launch/analyze.mjs "$OUT/linux.ndjson" "$OUT/analysis"
```

The starter lock comes from `create-vessel-app@0.2.0-alpha.5`. The only framework pin substituted is the npm-verified `vessel-react@0.2.0-alpha.6`. Its compiled standalone host identifies itself as alpha.2. This tests the framework as installed with that exact version. It does not test the generator's defaults or a later package. Both Vessel configurations were built separately. The shared fixture supplied 100 pages with 97 numbered static routes, a homepage and two parameterized pages plus an API. The Pages Router comparison uses getServerSideProps on the timed detail page. The archive route was outside this comparison. All servers were started in production mode.

The macOS browser test uses the separate original Mac lab and installed Chrome. It needs the retained production output trees, integrity records and pinned Node distribution. `VESSEL_BENCH_ROOT` points at the checkout containing those archived builds. `VESSEL_INPUT` points at the study workspace with `input/apps/vessel` and the verified release in `alpha6/vessel-react.tgz` plus `alpha6/vessel-react.json` containing the exact pin in the input receipt. The browser test verifies the release, controls, React dependencies and common catalog before running.

```sh
node bench/launch/browser.mjs "$OUT/browser-pilot.json" --pilot
node bench/launch/browser.mjs "$OUT/browser.json"
```

## Analysis choices

- Every server takes each of the six launch positions twice. Each block order is the same across servers in a round. Each workload takes each position twice. One build per server, 12 fresh production process launches and 12 measured blocks per workload. Server startup and warmup are excluded from the HTTP clock.
- The 32-client detail page uses 10,000 requests per round following 1,024 warmups. The single-client run uses 2,000 after 256. JSON and SVG each use 5,000 after 512. The two-second work test cycles 1,000 slug values with 32 clients after 1,024 warmups and drains pending requests. Its throughput includes that drain. The paced run schedules 1,200 requests at 500 per second with at most 32 sockets after 256 warmups. Delay is actual dispatch minus its intended time. The completion measurement adds this delay to each observed response time before computing the percentile.
- The nearest rank within a block gives p50, p95 or p99. The median across 12 blocks weights each round equally. The headline compares two medians. The paired analysis instead reports the median of 12 within-round changes. For a time or resource, a gain is 100 × (1 − Vessel / peer). For throughput it is 100 × (Vessel / peer − 1). The third and tenth ordered paired changes form a 96.14% sign interval under independent exchangeable rounds. One host, shared driver CPU, serial drift, response sizes, fixed build artifacts and many comparisons limit the inference. The intervals are descriptive, without a multiple-comparison correction. No rounds were discarded.
- Timings are milliseconds in the CSV. CPU is process-tree microseconds per request. RSS is MiB at the larger of two endpoint snapshots and can double count shared pages. The Linux kernel reports CPU in 10 ms ticks on this host. CPU resolution varies with the number of requests. For the paced workload, rate is a schedule check. Compare scheduled latency and deadline misses instead of ranking throughput.

## Reading the release comparison

The live public data and the homepage snapshot were checked independently. The first check verified 61 values from 13 metrics. The homepage code can also combine the two React Router variants under one label. In that view the server and browser values come from the Node adapter. Keep the adapter name in technical comparisons.

The npm package moved to alpha.7 during the review. Both archives matched their registry integrity values. Of 81 regular files in each package, 79 were identical. The two differences were the package version and the rendering of the terminal logo. See `evidence/npm-comparison.json`. Keep the tested version in launch copy even where the runtime files match.

The included `Benchmark-clarifications.patch` is a proposed copy and metadata correction for the archived study. It does not replace the historical series, and it has not been published. Apply only after reviewing other work on the website. The patch was checked against the local checkout and run through the chart verifier using its updated data file.

The HTML report is specific to this run. To rebuild this report, run `node scripts/publish-report.mjs .` from the delivered folder. New measurement files require a new interpretation. The digest guard prevents old prose from carrying over to an unrelated run.
