# Bless · earlier checkpoints

The current handoff is [PROGRESS.md](../../PROGRESS.md). The entries below describe earlier snapshots of the framework. Each next step reflects the state at that checkpoint.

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

## Matched baseline · 07:37 UTC

`npm run bench -- --label=alpha-baseline` and `node bench/audit.mjs evidence/bench/alpha-baseline` verified 180,000 timed requests (0 errors), 90,000 unique fresh values, 30 production Chrome loads, 75 stateful edits and 300 page checks. See evidence/bench/alpha-baseline/SUMMARY.md. Median clean build 1.314s vs Next 5.393s. Median Blood edit 134.77ms missed the 100ms goal. Blood SSR c1 first-byte p95 0.162ms exceeded direct Node 0.147ms by 10.2%. No broad performance claim. Native static serving helped. Separate patches and rejected alternatives live under native/experiments/.

The fresh reviewer built an independent hiking route with just the packaged artifacts. See evidence/review/first-use.md. The generator favicon, dev instructions and npm JSON piping examples have been corrected. Hash-only history regression passed on both adapters. Next action — harden compiler patterns and startup teardown, finish the new integration suite, then profile and repeat the slow edit workload.

## Faster development · 07:48 UTC

An independent [critical review](critical.md) found four edge cases in loader exports, workspace boundaries, history and early stop. The source has initial fixes. The original integration pass used the earlier source. A rerun found two different missing-import hints after the resolver change, now unified. Verification against the exact new distributions remains open.

`node bench/edit-profile.mjs` with distinct labels captured four 20-edit profiles under evidence/profiles. Caching source transforms alone was slower in wall time. Delegating relative resolution and keeping browser outputs in memory reduced the compiler median from 84.73 to 42.43 ms. `npm run bench -- --only=dev --engines=blood,node --trials=5 --label=dev-memory` measured 77.92 ms Blood and 77.96 ms direct for verified saves through repaint, 25 per engine. Original baseline preserved. `node native/experiments/audit.mjs` checked the seven native comparisons including the staged repeat. Hardware and versions unchanged.

Next action — add regressions for all four review findings, output isolation and deployment, then repack and rerun the real CLI.

## Reviewed engine and Linux deployment · 07:57 UTC

`npm test` passed 23 focused tests. `npm run test:packed` passed all four independent review regressions and full browser integration with the installed runtime 5e4b4e46e95f on both engines. The first Chrome query assertion read Playwright's URL before the navigation notification. Waiting for the URL, verifying page location and rendered results passed. New checks cover same-port early shutdown, old and new releases during a live rebuild, rejected symlinks, the handler deadline, redirects during Back, HTTPS origin settings and public file precedence. `npm run pack:local` reproduced both tarballs. Known-good copies in .work/checkpoints/reviewed.

`npm run docker:smoke` passed a clean no-cache Linux arm64 image on Docker 29.4.1. Node 22.18.0 as nonroot, state preserved through reload and API session isolation checked through real Chrome. See evidence/docker/shop.json. The isolated 600-second-per-engine mixed workload is running via `node tools/soak.mjs --label=alpha --seconds=600`, output in evidence/soak/alpha. Next action — build and test the public-API documentation site while that run finishes, then measure long edit sessions, 1,000 routes and the remaining native overhead.

## Docs and edit longevity · 08:09 UTC

`npm run docs` serves the eight guides and a live example on port 3100. `node tools/docs-test.mjs` checked strict compilation, README and example behavior, both engines with and without JavaScript, keyboard search, mobile sizes and 15 axe scans after fixing the search label. See evidence/docs/. The guide still presents the labeled baseline until the final run.

`node tools/edit-soak.mjs edit-baseline 500 blood` exposed one retained file per save. Reference-counting shared files until old requests drain kept the output at 6 files after `node tools/edit-soak.mjs edit-pruned 500 blood`. Both passes kept the same browser and search state. RSS ended near 229 MiB. 24 focused tests passed. Blood finished 47,976 checked mixed requests and 120 intentional cancellations without errors. The Node half continues. Next action — add import and JS-size differences to explain, measure 1,000 routes, finish the release gate and repeat the matched run.

## Larger fixtures and verification · 08:19 UTC

`npm run verify` passed the combined offline gate at .work/verify-xxNHdj/verification.json. `node tools/explain-proof.mjs` measured a +52,906 B compressed initial JS change, traced the growing dependency through lib/notes.ts and verified request privacy. Review the examples in evidence/explain/. The 20-minute soak completed with 95,976 checked responses and 240 deliberate cancellations. See evidence/soak/README.md.

`npm run bench -- --only=build,browser --pages=1000 --trials=3 --label=scale-1000` passed 3,000 route checks and 18 browser loads. 1.739s vs 10.758s clean, 21,414 B compressed route index. The separate seven-trial native-cost run (5,000 requests per block) passed 560,000 requests. SSR p95 was about 3% higher for one client and 6% higher for 32. Keep the 5% target open. Evidence including raw compressed traces under evidence/bench. Next action — split large unrelated route sections out of the initial index, measure both the savings and the first navigation penalty, and pursue any further justified integration fixes before freeze.

## Deferred navigation index and README · 08:33 UTC

`npm run bench -- --only=build,browser --pages=1000 --trials=3 --label=scale-index` reduced the separate index from 21,414 to 259 B after gzip. `node tools/section-check.mjs` checked 40 Blood browser sessions plus simulated metadata failures. First-visit overhead was 0.75 ms on loopback and an API still got exactly one document request when metadata failed. `npm test` passed 27 tests. Packed integration passed with deadline observations and same-size public edits. A literal README rehearsal caught a dev poll failure on Ctrl-C. The fix passed five full repeats with no leftover processes. See evidence/clean/readme-repeat.json and .work/checkpoints/sections.

`npm run bench -- --only=dev --pages=1000 --trials=3 --label=scale-dev` measured 260.98 ms edits vs Next 78.02 ms. `node bench/edit-profile.mjs original-1000 1000` measured 217.52 ms in the compiler. Next action — prototype compiling visited dev routes, verify first-use behavior and remeasure before freezing the release.

## Faster large development trees · 08:40 UTC

The first on-demand test caught a reset layout when a second page started sharing a helper. The new client reconciles React families on navigation. `npm run test:packed` passed with artifact 94102bc760d2 on both adapters and Chrome, including the new 69-route case, simultaneous first uses, nested layout changes, private imports and unvisited strict errors. See evidence/integration/packed-active.json and .work/checkpoints/active. `npm run bench -- --only=dev --pages=1000 --trials=3 --label=scale-discovery` measured 59.48 ms stateful edit vs 260.98 ms before on-demand compilation and reused discovery. Next measured 76.73 ms on the repeat. The cost shifts to first visits and the active graph grows over time. All three scale-dev runs audited. Next action — isolate the JSON and streaming API response cost, test failure behavior, then review the release candidate.

## Web Response streams · 08:46 UTC

The initial Web stream test returned 502 on a failure before the first chunk. Direct reading fixed this on both adapters with a traced 500 and preserved cancellation, HEAD and all 24 MiB. Two separate seven-trial responses runs disagreed on the unchanged SSR control. The first paired launch stopped at process verification before any samples because the native argument was 0. After using a concrete loopback port, `node bench/response-pairs.mjs` checked 655,360 unique responses across 10 alternating rounds. JSON p95 fell in all 40 pairs. Blood 32-client p95 changed from 3.498 to 1.461 ms. The SSR control moved less than 3%. Recompute with `node bench/response-pairs.mjs response-alternating audit`. Archives in .work/checkpoints/streams. Next action — finish the code and privacy review, then lock the release, reinstall and rerun distribution and performance checks.

## Feature freeze · 08:49 UTC

Current runtime cbd42feb8b96fdca, generator 143707ec58420957. Copies in .work/checkpoints/candidate. `npm test && npm run pack:local && node tools/explain-proof.mjs && npm run test:packed` passed with both adapters including real Web streams, unfamiliar identity headers and typed cold routes. Output in .work/review-gate1/. Request traces now show actual body, decoded and public JSON byte counts without content. No new features planned. Next action — reinstall two dependency locks, verify exact repacked hashes and test a fresh archive with no ignored inputs before the matched production run.

## Tracked-source release check · 08:52 UTC

At 71e9675 the two offline npm ci runs, npm run restore, npm run pack:local and byte equality checks passed in this checkout. `node tools/archive-check.mjs` also recreated the two archives exactly in a fresh Git export outside the checkout, from just tracked files and copied npm caches. It built a generated app and ran 23 verification groups successfully. See evidence/clean/source-archive.json. Next action — collect the full 100-page release comparison in isolation, check the raw trials and synchronize the results.

## Root changes and first use

An [export](../clean/distribution-cold.json) of `d8df1fe` passed 37 groups. A further check showed both adapters missing changes to root CSS and JSON imports. The fix at `8a0fb90` used both module graphs to watch the inputs. The [installed test](../../tests/root-inputs.mjs) covers malformed input and recovery. At `9253465`, the [new export](../clean/final-archive.json) passed 44 groups and reproduced both packages byte for byte.

## One archive to start

At `3646fb1` the README switched to one download, a real SQLite query and a stateful edit. The clean and offline rehearsals passed. The [full export](../clean/onboarding-interrupt.json) caught an intermittent startup race. The first fix cleaned up the directory, but the Node path could still [announce a cancelled start](interrupt-ready-before.json).

## Safe startup and shutdown

At `dc53320` the launcher took ownership of both signals before creating its directory and deferred readiness until pending signals could run. Both installed engines passed [80 attempts](../integration/startup-interrupts.json) without a leftover directory or a misleading ready URL. The new [archives](../../artifacts/SHA256SUMS) triggered a fresh performance and distribution review.
