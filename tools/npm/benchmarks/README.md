# Measuring installed Vessel releases

## Server forms and automatic hydration

See [alpha.15 on a personalized record](ALPHA15.md), [both runs in the browser](https://vesseljs.com/benchmarks#delivery) and [raw observations](../../../examples/docs/public/delivery.json). The study also compares compressed SDK downloads from alpha.12 through alpha.15.

The [alpha.13 article](ALPHA13.md) and [its two complete runs](results/release-13.json) remain available.

For historical results, read the [private alpha 7 comparisons](DELIVERY.md) or the [matched Next.js App Router test](RECORD.md). Both use the same record, query and saved sessions. The reports include the slower cases and links to every recorded observation.

### Explore an offline copy

The [React page](report/page.tsx) renders the same measurements as the Markdown tables. Its static export has a zero-byte initial script budget. Seven groups of radio buttons switch between pre-rendered tables using CSS. The comparisons cover browser downloads, server reads, individual and concurrent saves, dev server updates, builds and sustained traffic. The [builder](report/build.mjs) inlines the one generated stylesheet so the report opens directly from disk.

With the workspace dependencies installed, run these commands from the repository root. The browser test uses local Chrome with network access and scripting disabled.

```sh
node --test tests/delivery-evidence.test.mjs tests/record-comparison.test.mjs
node tools/npm/benchmarks/report/build.mjs
node tests/delivery-report.mjs
```

Open `.work/vessel-report-dev.html`. To reproduce the copy from the exact SDK measured, pack the pinned preview as described in [the delivery report](DELIVERY.md#reproduce-or-audit) and add `--packed` to both the build and browser commands. This checks the SDK integrity and writes `.work/vessel-report.html`. Use `--screenshots` on the browser command to keep desktop and mobile images. The optional `--audit` flag runs axe in separate offline tabs with scripting enabled for the audit only.

## Earlier lightweight SDK

[Alpha 6 results](RESULTS.md) · [100-page study](results/matched.json) · [First install](results/first.json) · [Mixed pages](results/mixed-prepared.json) · [Package inventory](results/matched-packages.json)

The alpha 6 comparison uses the unmodified [upstream revision](results/main-packages.json) and a local build with the same version label. This holds routing, prerendering, the starter, CLI changes and release metadata constant. Identify exact bytes by tarball integrity. These preview labels do not identify public releases.

### Inspect the alpha 6 runs

The recorded studies can be checked without starting any servers or installing the SDK. From the repository root, run the following commands.

```sh
node --test tests/npm-evidence.test.mjs
node tools/npm/benchmarks/summary.mjs tools/npm/benchmarks/results/first.json
node tools/npm/benchmarks/summary.mjs tools/npm/benchmarks/results/matched.json
node tools/npm/benchmarks/summary.mjs tools/npm/benchmarks/results/mixed.json
node tools/npm/benchmarks/summary.mjs tools/npm/benchmarks/results/mixed-repeat.json
node tools/npm/benchmarks/summary.mjs tools/npm/benchmarks/results/mixed-prepared.json
```

### Reproduce alpha 6

Use the Node.js, npm and Chrome prerequisites in [Packaging Vessel](../README.md). Start with `npm ci --ignore-scripts --include=dev --include=optional` and `npm run prime:npm`. The comparison needs the upstream Git revision `02b108ea32f575a51478a3e13b8d31ce7df0233a` locally. It builds the reference in a temporary directory and checks its inventory. Reuse that directory on subsequent runs. The comparison uses only local files, browsers and loopback servers.

```sh
node tools/npm/benchmarks/main.mjs
VESSEL_NPM_VERSION=0.2.0-alpha.6 npm run pack:npm -- --preview
node tools/npm/benchmarks/run.mjs quick .work/npm-benchmarks/main-02b108e smoke
node tools/npm/benchmarks/run.mjs matched .work/npm-benchmarks/main-02b108e study
node tools/npm/benchmarks/summary.mjs .work/npm-benchmarks/matched.json
node tools/npm/benchmarks/first.mjs first-clean .work/npm-benchmarks/main-02b108e study
node tools/npm/benchmarks/summary.mjs .work/npm-benchmarks/first-clean.json
node tools/npm/benchmarks/run.mjs mixed-prepared .work/npm-benchmarks/main-02b108e mixed 48
node tools/npm/benchmarks/summary.mjs .work/npm-benchmarks/mixed-prepared.json
```

Choose unused labels for repeat runs. Each label creates a new file in `.work/npm-benchmarks`. Each block replaces the previous checkpoint atomically. Only completed runs have `finished`. The summary command checks completion and recomputes the results. Use `build`, `http`, `edit` or `wire` with `run.mjs` to investigate a single phase. Smoke mode only checks correctness.

For a low-space run on a filesystem supporting copy-on-write, `VESSEL_BENCH_HOSTS` can point to the unpacked `bin/standalone` directory of the archived alpha.2 SDK. The 100-page study records this option as `clonedHosts`. After installation and prefetch, each temporary project receives a private copy-on-write clone of each installed host. SHA-256 checks before and after the operation require the same release bytes. This saves physical storage across the two isolated installations. It does not share build outputs or change the timing boundaries. The fresh-install study always uses unmodified installations.

The same optional variable applies to `npm run test:checkout`. After validating the distribution and every unpacked SDK member, the standalone CLI test can use private clones for the three large host files. All signing, cross-build, fault and rollback tests still run. Omit the variable on machines without a matching archive or clone support.

### Restart an interrupted browser phase

If a study ends while collecting browser edits, keep its checkpoint. Use a new output label and the same packages, environment and clone setting. For a checkpoint named `matched.json`, run the following command.

```sh
node tools/npm/benchmarks/run.mjs recovered .work/npm-benchmarks/main-02b108e study --resume-browser matched
```

The runner checks both completed build and HTTP schedules, compares package integrities and the generated fixture, then rebuilds both applications. The signed executables, compiled programs, scripts and Chrome version must match. The run carries every completed build and HTTP measurement forward and restarts all browser visits. The `browserRestart` record includes the time, original checkpoint hash and previous visit count. The summary uses only the complete browser phase.

## What the numbers cover

- **First install** measures the default starter end to end. Each trial runs `npx --yes create-vessel-app@latest my-app` with a fresh home and empty npm and runtime caches. A local registry serves checked packages, including all normal dependencies. Then `npm run build -- --standalone` fetches any missing runtime. The transfer totals include the installer and all tarball responses. They exclude metadata and transport overhead. Loopback timings do not estimate internet latency.
- **Dependency comparison** uses each installer's own lockfile and replaces only the SDK URL with its checked local archive. It installs offline in a fresh app and home. Installed bytes sum the unique compressed tarballs in npm's installed tree for this platform, including React and TypeScript. They exclude registry metadata, the generator and optional targets for other platforms. A local install or prefetch time is one observation with a populated npm cache.
- **Standalone** prepares the local target once from a vendored tarball into an empty runtime cache and removes the vendored copy. The archive is the one an online build would fetch. Network delay is unknown. A cold first build also pays for this preparation.
- **Build** uses the same 100-page Listening Room app with one API route. Twelve rounds alternate arm order. Each runs a clean build without `.vessel`, `dist` or `tsconfig.tsbuildinfo`, an unchanged build, a shared component edit and a restoration. Timings include npm startup, strict type checking, bundling, packaging, signing and verification. Restoration must reproduce the clean executable. The final comparison checks identical native host, embedded server program, route table and all initial JS on the interactive page. With a common version label, the complete signed executable must also match.
- **Serve** launches the restored executable. One and 32 clients run in alternating order on loopback. Each block warms up for 1,500 requests then times 10,000 fresh SSR responses. The harness validates the unique UUID and page content. Every table cell summarizes 12 blocks. The p95 result is the median of each block's 95th percentile.
- **Mixed pages** adds one literal `/plain` page to the 100-page fixture. Each SDK builds once. Every server must show the layout and stylesheet on `/plain` with the expected presence or absence of scripts before the interactive requests start. The test requires identical JavaScript for the interactive page and a different server program. It times the same fresh SSR workload, reversing client order every two rounds and SDK order every round. The optional final argument is a positive multiple of four so each ordering occurs equally often. The earlier 12-round and 48-round runs used the same executable pair, with the [previous SDK](results/mixed-initial-packages.json) at `3eb37e0`. At that revision, omit the final argument for 12 rounds. The latest 48-round run uses the same baseline and the new template selection in the preview.
- **Edit** uses the existing browser stopwatch, from the write to the second animation frame after the DOM change. A DOM timestamp alone cannot replace this measure. Each schedule has 12 fresh dev sessions per arm with ten saves per session, preserving the same document, query, counter and search result. The fixed pause is 120 ms. The second schedule varies the pause deterministically from 95 to 145 ms. Reported medians pool 120 saves per arm per schedule. Treat p95 estimates as exploratory. The paired comparison uses one median per session.
- **Wire** replaces the fixture with a single literal `<h1>Hello</h1>` page. Chrome records encoded script bodies on a direct load of the ordinary Blood server and standalone executable. HTML bytes are uncompressed. The default starter is interactive.

Compare paired results within one run. Platform load, energy management and display scheduling can change absolute timings. The median of the per-round candidate/baseline ratios can differ from the ratio of two medians. Raw reports retain individual build timings, HTTP block statistics and browser samples.

## Historical alpha.2 comparison

The [earlier results](ALPHA2.md) and [control](results/control.json) predate the routing changes. To reproduce that build, use the source at `63511ff` with the matching dependency cache, original packages and version label. The archived packages can also be obtained from npm before going offline.

```sh
mkdir -p .work/alpha2
npm pack vessel-react@0.2.0-alpha.2 create-vessel-app@0.2.0-alpha.2 --ignore-scripts --pack-destination .work/alpha2
VESSEL_NPM_VERSION=0.2.0-alpha.6 npm run pack:npm
node tools/npm/benchmarks/run.mjs paired .work/alpha2 study
node tools/npm/benchmarks/control.mjs control .work/alpha2 .work/npm-benchmarks/paired.json
```

This rebuilds and checks both executables against their original digests. A third build uses the candidate with just its SDK version set to the baseline version inside a temporary project. That entire binary must match the baseline. The first two arms always retain their own package versions. Each process starts in the same directory with the same arguments. All six permutations of launch order occur twice, with 1,500 warmups and 10,000 fresh requests per launch. The duplicate binary estimates how much two identical servers can differ here. A single local crossover cannot establish equivalence across hardware.

## Linux checks

```sh
node tools/npm/benchmarks/targets.mjs verify
tar -czf vessel-native-x64-check.tgz -C .work/target-verify linux-x64
```

Run the following on a native glibc Linux x86-64 host with Node.js 22 for the test driver.

```sh
tar -xzf vessel-native-x64-check.tgz
node linux-x64/check.mjs
```

The check verifies a pinned executable hash and launches the server with an empty search path. It checks direct HTML, styles, 64 fresh concurrent renders, the API and graceful shutdown. For ARM64, use the generated `linux-arm64` folder on an ARM64 host. Running the x64 artifact under translation verifies compatibility only. Native throughput requires native hardware.
