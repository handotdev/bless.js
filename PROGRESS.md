# Bless · working handoff

Goal — build a self-hosted, small React framework with a genuine Blood listener, ordinary hooks and measured tradeoffs. Use /Users/han/Desktop/bless (the user's existing Git repo). Full brief copied to .work/BLESS-OVERNIGHT.md from ../fun/BLESS-OVERNIGHT.md. Local work only, no push. 

## Checkpoint 1 · 2026-12-23 07:09 UTC

Joined Blood 0.0.19 on macOS 26.6.2 arm64 with Node 22.18.0, esbuild 0.28.2, React 19.3.1 and the exact page in tests/fixture. M4 Pro, AC power, npm 10.9.3, TypeScript 6.0.3, Chrome via Playwright 1.66.1. A local public dependency install and both smoke tests passed. Reproduce from the project root after compiler setup.

```sh
npm ci --ignore-scripts --userconfig=/dev/null
native/blood.sh build bless.probe.main -o bin/probe
node native/probe.mjs
NODE_ENV=production npm run first
```

Evidence in evidence/first/{observed.json,native/probe.json}, preserved executable and split output in .work/checkpoints/first. One loader on hydration, JS-off records, filtered result, server marker absent, 120 distinct checked dynamic values. Early p50 completion 0.835 ms via Blood vs 0.746 ms via Node with new connections. No comparative claim. Next 16.5.3 control built with matching versions and passed a first freshness check. Production and packaging gates remain open.

Initial sandbox blocked DNS and Docker, both work with reviewed public network and local daemon access. Mintlify Index `context` missing in tool inventory and plugin directory. Official release sources used. No native production blocker known.

Next action — integrate deterministic routing, split production builds and dev refresh with the reusable listener. In parallel, native worker owns native/, benchmark worker owns bench/, shop worker owns examples/shop/. Main worker owns integration, public API, distribution and final tests.

## Remaining checkpoints

- Usable alpha — CLI, navigation, types, errors, APIs, editable shop, real starter, isolated packages, START-HERE.md.
- Competitive alpha — explain, caching, resilience, docs, Docker, matched benchmarks, measured optimizations and independent review.
- Final — freeze, install from locks, test exact artifacts, audit evidence and hand off.

### Native transport checkpoint · 07:24 UTC

The reusable Blood 0.0.19 binary now selects manifest routes, serves negotiated static files, and proxies the rest over a private Unix socket. macOS arm64 and Docker Linux arm64 native tests passed. First integration failed with a relative Unix socket, now fixed and covered. See evidence/first/native/ and .work/checkpoints/native/{bless-*,SHA256SUMS}. Rebuild with native/build.sh on this Mac or native/linux.sh for the Docker target. Run node native/check.mjs, node native/static-check.mjs and node native/reliability.mjs. Never substitute a Node result.

In Chrome, production Blood ran the 12-record shop. Search, save, Back with list view, Forward and heading focus passed. A three-engine rehearsal with 2,304 checked HTTP samples passed, unrelated machine activity excludes comparative claims. Next action — package both binaries with a locked starter and exercise clean-room installation.

## Usable alpha · 07:29 UTC

`npm run pack:local && npm run smoke` passed from /Users/han/Desktop/bless with real Chrome 159.0.8154.113 and a fresh offline app outside the repo. Packed Blood dev preserved two stars, accepted a new README route and shut down cleanly. Both production adapters ran without source. The first smoke caught a poll after graceful stop. Fixed the dev close message and kept the failure under evidence/clean. Exact first passing tarballs and SHA256s are in .work/checkpoints/alpha, with public working copies in artifacts/. `npm run shop`, `npm run inspect -- /records/blue-hour` and `npm run create -- my-app --offline` are documented in START-HERE.md and shared with the user. A deeper hash-only history edge case is being retested.

Fresh first-use review underway. The benchmark harness is ready. Next action — close the isolation, type and cache gates and exercise the combined CLI under repeated failures before final measurements.
