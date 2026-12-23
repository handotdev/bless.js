# First Next.js control, 2026-12-23 UTC

This is an early wiring check. Other implementation work was in progress. There is no interleaved control here and the 200-request p99 has only two observations above it. Use the full suite for a comparison.

- Apple M4 Pro, 14 cores, macOS 26.6.2 arm64, 48 GiB, AC power, Node 22.18.0, npm 10.9.3. Latest public stable tag observed on npm was Next 16.5.3. The exact package graph is in [the control lockfile](../../../bench/next/package-lock.json).
- React and React DOM 19.3.1 installed. The App Router control also contains its own compiled React 19.3.0-canary-89d7b2b4-20261123. TypeScript 6.0.3. Dependency setup took 7.303 s in the original directory before the user moved the project. First production build reported 824 ms compile and 1,006 ms TypeScript. Neither is a total build measurement.
- The three interactive page routes were /, /records/[slug], /archive/[slug], plus /api/pulse. The fixture generator's first Next hash was 3f39f79c5cb8bfe7ebd58327e9e139f31c47d9eaeeb3b2c1ea0499df399668a1. A later extra static asset for the full suite changes the fixture hash.
- Serial HTTP/1.1 keep-alive, identity encoding, one warm process. The server had a few manual correctness checks before this probe. Twenty warm-up requests per cell, then 200 checked samples. A first byte is the first socket data event. Completion is the HTTP response end event. The JSON files include per-request UUIDs, status, reuse, bytes, and timings. All 1,000 measured requests passed. Dynamic TTFB p95 was 5.91829 ms and completion p95 6.13646 ms. No CPU, memory or hydration claim is made for this probe.

Repeat this shape from the project root after dependency installation. In one terminal run

```sh
node bench/fixture.mjs 3
cd bench/next
export NEXT_TELEMETRY_DISABLED=1
node node_modules/next/dist/bin/next build
node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 47567
```

In another terminal from the root run

```sh
node --input-type=module <<'JS'
import { trial } from "./bench/http.mjs"
const seen = new Set()
for (const workload of ["ssr", "json", "static", "hit", "miss"]) {
  const { samples, ...info } = await trial({
    engine: "next", port: 47567, workload, concurrency: 1,
    count: 200, warmup: 20, seen
  })
  console.log(info)
}
JS
```

Stop the control with Control-C.
