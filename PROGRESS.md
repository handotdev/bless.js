# Bless · distribution review

Build a self-hosted React framework with a genuine Blood listener. All work in `/Users/han/Desktop/bless`. No push or publication. The brief is `../fun/BLESS-OVERNIGHT.md` with a copy at `.work/BLESS-OVERNIGHT.md`. [Earlier checkpoints](evidence/review/checkpoints.md) · [decisions](DECISIONS.md)

## 23 December 2026 · 10:32 UTC

**Frozen runtime `21d6d4b` and starter `4865b30`.** [Distribution](artifacts/) · `193166262e80` and `3d6093ef6c48`. Backup in `.work/checkpoints/distribution`. Blood 0.0.19 on macOS arm64 and Linux arm64 glibc. Node 22.18.0, npm 10.9.3, React 19.3.1, TypeScript 6.0.3, Chrome 159.0.8154.113, Firefox 162.0.1, WebKit 27.2 and Next.js 16.5.3.

- Both locks installed offline. `npm run restore`, `npm run pack:local`, checksums and `npm test` passed. The [first Linux edit](evidence/docker/starter-edit-before.json) changed the tab alone. A single `greeting` now changes the heading and title. The [revised starter](evidence/docker/starter.json), [browser matrix](evidence/integration/browsers.json), [shop walkthrough](evidence/clean/tour.json) and [HTTPS container replacement](evidence/docker/proxy.json) passed.
- `npm run bench -- --samples=5000 --warmup=512 --label=alpha-1` passed 900,000 responses. `npm run bench -- --only=http --engines=blood,node --workloads=ssr,static --trials=16 --samples=10000 --warmup=1024 --label=native-a1` passed 1,280,000. `node native/experiments/hops.mjs hop-a1 collect` joined 65,536 timed private requests. `node bench/score.mjs` verifies [62 rows](BENCHMARKS.md). `node tools/docs-test.mjs` passed 18 scans and checked the interactive figures on both engines.
- Native SSR overhead varied across runs. `node tools/edit-soak.mjs edit-retained 4200 blood --gc` showed rising heap and stable DOM counters. The [first soak on this runtime](evidence/soak/release-final/run.json) passed 95,632 responses and 240 cancellations. It overlapped other checks and a Node batch took 1.8 s.

`node tools/soak.mjs --label=alpha-1 --seconds=600 --profile` passed another 95,992 bodies and 240 cancellations, with other project traffic stopped. Publishing the two new rows with `node tools/audit-soak.mjs --write` resolved the stale-table check. `node tools/audit-soak.mjs` verifies [21 rows](evidence/soak/README.md). The earlier long batch did not repeat.

`npm run verify -- --record` passed [all 37 groups](evidence/verification.json) on the two local packages in 118 seconds, including 38 focused tests and 55 checks using the installed framework.

`node tools/archive-check.mjs --cold` passed [the same 37 groups](evidence/clean/distribution-cold.json) in an export of `d8df1fe`. It reproduced [both exact packages](evidence/clean/distribution.json) with empty npm caches. A subsequent [edit outside app/](evidence/review/root-inputs-before.json) exposed a watcher omission. Project-root CSS and JSON edits appeared only after saving the page too. The one-page build also printed “1 routes”.

**Revised local packages** — `fafdafb02594` and `df158c3b459d` in `artifacts/`, copied to `.work/checkpoints/root-inputs`. Both build graphs now supply root input names to the watcher. [The same rehearsal passed](evidence/review/root-inputs-after.json) on the revised packages. The new test also checks two build labels, CSS module undo, atomic saves and repair of an invalid input. `npm test` passed 30 checks, `npm run smoke` and `node tools/packed.mjs` passed after repacking from both offline locks. `node tools/browser-matrix.mjs` passed 14 steps in each of four combinations. `node tools/linux-starter.mjs --record` and `npm run docker:smoke -- --https --record` passed. The request path, browser runtime, native bytes and app API are unchanged.

**Next action** — complete `node tools/edit-soak.mjs edit-r2-undo 500 blood --undo` and `node tools/edit-soak.mjs edit-r2 4200 blood --gc`. Repeat the comparison, mixed traffic, verification and cold export on these package bytes.
