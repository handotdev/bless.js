# Vessel performance monitor

This is the ongoing regression check for the shipped SDK. Run it from the repository root. It compares the commit under test with another Vessel build and with pinned React frameworks using the same generated listening-room app. It never publishes packages, posts comments, writes to the landing page or updates a version on its own.

## Where to look

Open **Actions > Vessel performance**, select a run, then choose the architecture. The job summary shows latency, validated requests per second, failures, and paired changes. Download the `vessel-report-…` artifact and open `index.html` for the offline dashboard. Use the metric, workload and Vessel mode selectors. Under **Paired latency**, open **Inspect individual rounds** to compare the p50 and p95 for each round with a specific peer or Vessel reference. Markdown, JSON and the rolling history are beside the HTML. No remote assets or browser extensions are required.

| Trigger | Reference on the same runner | Coverage |
| --- | --- | --- |
| Relevant PR targeting main | Exact base commit vs the proposed merge commit | Linux x64, 4 mirrored rounds of fresh HTML |
| Relevant push to main | Locked npm release vs the pushed commit | Linux x64 and Arm64, 6 mirrored rounds each of HTML and JSON |
| Manual workflow dispatch | Locked npm release | Choose `check` for x64 or `monitor` for both architectures |
| Manual `control` | Two builds of the same commit | Linux x64 and Arm64, 4 rounds each of HTML and JSON |
| Local run | Locked npm release or a chosen Git commit | Choose any profile, including `smoke` for a single short round |

The workflow watches source, packaging, fixture, lockfile and harness changes. It uses the existing Ubuntu runner classes and commit-pinned Actions. Superseded PR runs can be cancelled. Integration runs use GitHub concurrency per branch. During a burst of pushes GitHub can replace an older pending run. Use manual dispatch on a branch at a specific revision when a missing point matters.

For an opt-in pilot before merging, push a branch under `bench/run/`. Include `[benchmark]` in the tip commit message for the full run, `[benchmark-check]` for the short run against the first parent, or `[benchmark-control]` for a same-code calibration. Follow-up commits on these branches skip measurement unless explicitly marked. There is no direct push to main in this procedure.

## Run or reproduce a comparison

Use the Node version pinned in [suite.json](suite.json), npm bundled with that runtime, Git, tar and Python 3. The production builds require registry access or cached packages. The app and load generator run on the same host on IPv4 loopback. Use an idle Linux x64, Linux Arm64 or Apple silicon machine. The runner creates a private temporary build tree, removes it after the run and requires a fresh output folder.

```sh
node bench/continuous/run.mjs smoke .work/performance/smoke-01
node bench/continuous/run.mjs check .work/performance/check-01
node bench/continuous/run.mjs monitor .work/performance/monitor-01
node bench/continuous/run.mjs control .work/performance/control-01
```

The `control` profile packages the same commit twice, checks identical archive bytes and compares them on the same runner. Treat differences between these two copies as measurement variation. This calibration never feeds the main performance history.

The SDK always comes from committed Git inputs. Uncommitted runtime edits are excluded. The fixture and measurement scripts come from the current checkout. Save them before trying to reproduce a result. To use specific trusted local revisions for a comparison, run the following command. It executes those revisions' packaging code.

```sh
BENCH_COMMIT="$(git rev-parse HEAD)" BENCH_BASE="$(git rev-parse HEAD^1)" \
  node bench/continuous/run.mjs check .work/performance/against-parent
```

For repeatable order, set `BENCH_SEED` to the seed saved in `evidence/run.json`. The CI seed uses the run ID and attempt. Append a previous `report/history.json` path to a measurement command to carry local history forward. Do not run multiple benchmarks concurrently on the same machine.

### Audit a result

With the GitHub CLI signed into the private repository, run the audit below. Replace the example run ID with a completed run. The audit verifies the GitHub SHA-256 digest of each archive, reads only evidence and summary data, and compares recomputed times with the job reports. Open `index.html` in the new audit directory. Both machine results are available in one local dashboard. Run this before raw evidence expires.

```sh
python3 -B bench/continuous/audit.py 51734503137 .work/performance/pilot-audit
```

For a manual audit, download the matching `vessel-evidence-…` artifact. Extract it and run the replay command from the tested harness checkout, with the input folder containing `build.json` and `run.json`.

```sh
node bench/continuous/run.mjs replay .work/performance/check-01/evidence .work/performance/replayed
```

Replay verifies the build receipt, generated schedule, block identity, response counts, deadlines, hashes, order and nearest-rank quantiles. It rejects an incomplete run or a changed or missing trace. The paired results are recomputed from raw request timings. Replaying does not access the registry. To reproduce history comparisons, also supply the previous history file as a final argument.

For every successful CI measurement, a separate Python implementation reads the binary traces and recalculates latency percentiles, throughput and paired changes. A disagreement fails the job. The compact report includes `blocks.csv`, with one row per timed block. The private audit also runs this check on completed measurements with zero failures. You can run it on local output with Python 3 and no installed packages.

```sh
python3 -B bench/continuous/crosscheck.py .work/performance/check-01 --csv .work/performance/blocks.csv
```

For multiple allocations, compare verified evidence on one page without pooling host metrics. This command rejects duplicate or incomplete runs, failed responses, mismatched source revisions, fixture inputs, framework versions, runtime settings or harnesses. The comparison view is separate from the historical trend.

```sh
node bench/continuous/compare.mjs .work/performance/machines.html \
  .work/performance/pilot-audit/x64/evidence .work/performance/pilot-audit/arm64/evidence
```

Each trace is a gzipped JSON header followed by 20-byte records described in [driver.mjs](driver.mjs). The oracle checks every response live. It stores validation outcomes and timing records, omitting response bodies, cookies and UUIDs. Replay cannot independently revalidate omitted HTML. Preserve the original artifact digest and workflow link when exporting evidence.

The workflow requests seven days for raw traces and build logs and 90 days for compact reports. Main loads the previous successful main report for that architecture and profile with a read-only token in a separate step. It checks the workflow, branch, source repository, artifact digest and commit. Each report carries up to 180 run snapshots. Main never imports PR artifacts. Empty or expired history starts a new series. If the download fails, the workflow warns and continues with an empty index. Archive important reports and their raw inputs before expiry.

## Adjust the competitors

Edit `targets` in [suite.json](suite.json) to include or omit registered adapters. The two Next.js routers share a lock. Each Vessel mode automatically gets its own matching reference. Keep at least one Vessel mode. The workload list, warmup, measurement duration, rounds, client count, worker count and alert thresholds are versioned in the same file.

```sh
node bench/continuous/pins.mjs list
node bench/continuous/pins.mjs list --latest
node bench/continuous/pins.mjs set next next@16.5.3
node bench/continuous/pins.mjs set vessel vessel-react@0.2.0-alpha.11
```

The last two commands preview a pin. Use the exact version you want and append `--write` to apply it. Review `git diff` and new files under `bench/continuous/pins`, then run the smoke and check profiles. The new lock lives under this monitor. The launch experiment, earlier framework locks and production package files stay untouched. The version review command reads public npm tags. CI only uses the checked-in locks.

Pin related adapter packages in a single operation, for example a React Router update.

```sh
node bench/continuous/pins.mjs set router react-router@8.5.5 @react-router/node@8.5.5 \
  @react-router/serve@8.5.5 @react-router/dev@8.5.5
```

Keep React and React DOM identical across all apps. A changed SDK dependency graph stops the comparison until there is a compatible lock. The release packer currently accepts Vessel 0.2.0 alpha versions. Changing release lines also needs the corresponding packer update.

To add another framework, register its metadata in `suite.mjs`, supply its checked-in production fixture generator and SHA-512 npm lock in `fixture.mjs` and `suite.json`, add a fixed launch specification in `server.mjs` and extend the server tests. Use the same catalog, dynamic data, UI, 100 pages, asset, JSON endpoint and production settings. Add the adapter to `targets` and verify it passes the same response oracle. Keep each framework's adapter name and runtime explicit.

## What the results mean

The release packer runs offline in a fresh Git archive. Local SDK tarballs use the reference version as packaging metadata. The commit, tree, archive integrity and installed SDK hashes distinguish builds even when version strings match. The registry reference uses its pinned tarball. npm installs the same locked application dependencies with lifecycle scripts disabled. Builds occur before measurement. Build wall times are diagnostics from a single pass, unsuitable for speed claims.

The preflight checks the homepage, rotating dynamic records, 97 individual named pages in the default fixture, two fresh API responses and an exact static asset. Fresh HTML must include a unique serial, expected record, twelve tracks in order, controls and link. The API must return the right station, track count and fresh UUID. The Vessel server headers must match the requested engine. This does not exercise browser hydration, click latency, cache hits, fixed arrival rates, database work or hosted deployment.

Each block starts a fresh production process. The driver warms it up, synchronizes four workers and keeps 32 total closed-loop clients active with HTTP/1.1 connection reuse and identity encoding. Dispatch stops at the deadline, outstanding requests drain, and all responses count. Each target and its reference are adjacent. Every second round reverses the preceding order to balance position. The first selector is the workload, then the metric and the candidate mode.

- Per-block p50, p95 and p99 use the validated request timings pooled across workers. Each reported column is the median of round summaries. A round with fewer than 1,000 successes suppresses p99 for that configuration.
- The paired change is the median of `100 × (candidate latency / comparison latency - 1)` across matching rounds. Negative favors the candidate. The time difference is also computed within round. A failed response invalidates that configuration's speed comparison, and the job fails after recording the evidence. Preflight, build and integrity failures stop immediately.
- The default review thresholds are 10% and 50 µs for p50 or 20% and 250 µs for p95 against the matching Vessel reference. Both margins must hold in the median and in at least 75% of rounds, with at least four rounds. An alert is advisory. A slow peer cannot manufacture a pass.
- The monitor flags low sample counts, excessive median absolute deviation, worker start lag, worker CPU, total driver share and Linux CPU steal. Steal is sampled over the whole block, including warmup and recording. Worker and driver CPU are measured during the timed window. Review noisy comparisons on fresh hardware.
- A trend compares the current candidate-to-comparator p50 ratio with the median of the latest three to five compatible ratios. A warning requires both relative and absolute changes in the configured fraction of rounds. The comparison key includes host class, runtime, profile, benchmark implementation, dependencies, reference build and generated sources. A new pin starts a new series.

These are diagnostics on a shared app and load-generator host. Two architectures improve coverage. They do not constitute an independent fleet study. Keep the release study separate, using a registered design, dedicated driver machines and fresh allocations. Do not pool requests or rounds as independent machines or treat CI warnings as a significance test.

## Verify changes to this monitor

```sh
node --test --test-concurrency=1 bench/continuous/*.test.mjs
python3 -B -m unittest discover -s bench/continuous
```

The test suite covers stale UUIDs across workers, bad HTML and API responses, timeouts and drain, process cleanup, launch modes, fixture parity, order, pins, invalid traces, paired thresholds, historical isolation and untrusted artifacts. Follow the tests with a full smoke run. After a driver or threshold change, run a same-code comparison to check for false warnings before using it to review product changes.
