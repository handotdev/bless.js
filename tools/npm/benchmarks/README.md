# Measuring installed Vessel releases

[Results and limits](RESULTS.md) · [Final study](results/final.json) · [Package inventory](results/packages.json)

The experiment compares the published `0.2.0-alpha.2` packages with a **local build**. Use the tarball integrities in the inventories to identify a build. The version printed on a preview can be reused while iterating. The study says nothing about performance relative to other frameworks.

## Reproduce

Use the Node.js, npm and Chrome prerequisites in [Packaging Vessel](../README.md). Run `npm ci --ignore-scripts --include=dev --include=optional` and `npm run prime:npm` first. The comparison runs locally with outbound npm access disabled. For the original packages use the archived release files if available, or obtain them once before going offline.

```sh
mkdir -p .work/alpha2
npm pack vessel-react@0.2.0-alpha.2 create-vessel-app@0.2.0-alpha.2 --ignore-scripts --pack-destination .work/alpha2
VESSEL_NPM_VERSION=0.2.0-alpha.6 npm run pack:npm
node tools/npm/benchmarks/run.mjs quick .work/alpha2 smoke
node tools/npm/benchmarks/run.mjs paired .work/alpha2 study
node tools/npm/benchmarks/summary.mjs .work/npm-benchmarks/paired.json
```

Labels must be new each time. A checkpoint is saved after each block. Only a completed run has `finished` and a verified summary. Use `build`, `http`, `edit` or `wire` in place of `study` to investigate a single phase. Smoke mode only checks correctness.

## What the numbers cover

- **Install** uses each installer's own lockfile and replaces only the SDK URL with its checked local archive. It installs offline in a fresh app and home. Installed bytes sum the unique compressed tarballs in npm's installed tree for this platform, including React and TypeScript. They exclude registry metadata, the generator and optional targets for other platforms. A local install or prefetch time is one observation with a populated npm cache.
- **Standalone** prepares the local target once from a vendored tarball into an empty runtime cache and removes the vendored copy. The archive is the one an online build would fetch. Network delay is unknown. A cold first build also pays for this preparation.
- **Build** uses the same 100-page Listening Room app with one API route. Twelve rounds alternate arm order. Each runs a clean build without `.vessel`, `dist` or `tsconfig.tsbuildinfo`, an unchanged build, a shared component edit and a restoration. Timings include npm startup, strict type checking, bundling, packaging, signing and verification. Restoration must reproduce the clean executable. The final comparison checks identical native host, embedded server program, route table and all initial JS on the interactive page. The release label and signature can change the complete file hash.
- **Serve** launches the restored executable. One and 32 clients run in alternating order on loopback. Each block warms up for 1,500 requests then times 10,000 fresh SSR responses. The harness validates the unique UUID and page content. Every table cell summarizes 12 blocks. The p95 result is the median of each block's 95th percentile.
- **Edit** uses the existing browser stopwatch, from the write to the second animation frame after the DOM change. A DOM timestamp alone cannot replace this measure. Each schedule has 12 fresh dev sessions per arm with ten saves per session, preserving the same document, query, counter and search result. The fixed pause is 120 ms. The second schedule varies the pause deterministically from 95 to 145 ms. Reported medians pool 120 saves per arm per schedule. Treat p95 estimates as exploratory. The paired comparison uses one median per session.
- **Wire** replaces the fixture with a single literal `<h1>Hello</h1>` page. Chrome records encoded script bodies on a direct load of the ordinary Blood server and standalone executable. HTML bytes are uncompressed. The default starter is interactive.

Compare paired results within one run. Platform load, energy management and display scheduling can change absolute timings. The median of the per-round candidate/baseline ratios can differ from the ratio of two medians. Raw reports retain individual build timings, HTTP block statistics and browser samples.

## Isolating one-client throughput

To reproduce the [control](results/control.json), run this immediately after the full study on the same machine with the same package inputs.

```sh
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
