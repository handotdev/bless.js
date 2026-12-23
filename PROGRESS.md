# Bless · release review

Build and prove a fast local React framework in `/Users/han/Desktop/bless`. No publication. [Try it](START-HERE.md) · [Decisions](DECISIONS.md) · [Earlier work](evidence/review/checkpoints.md). The complete brief is at `../fun/BLESS-OVERNIGHT.md` with a copy at `.work/BLESS-OVERNIGHT.md`.

## 23 December 2026 · 11:16 UTC

**Runtime and starter frozen at `8a0fb90`.** [Local packages](artifacts/) · `fafdafb02594` and `df158c3b459d`. Copy in `.work/checkpoints/root-inputs`. Blood 0.0.19 on macOS arm64 and Linux arm64 glibc. Node 22.18.0, npm 10.9.3, React 19.3.1, TypeScript 6.0.3, Chrome 159.0.8154.113, Firefox 162.0.1, WebKit 27.2 and Next.js 16.5.3.

- The [previous cold checkout](evidence/clean/distribution-cold.json) reproduced both earlier packages, passed 37 groups and missed [root stylesheet and JSON saves](evidence/review/root-inputs-before.json). After [the repair](evidence/review/root-inputs-after.json), live edits, exact undo, invalid inputs and retained state passed in [both adapters](evidence/integration/packed-root-inputs.json). The one-page build now says “1 route”. The production request handler and native listeners are unchanged.
- Reinstalled both locks offline. `npm run restore`, `npm run pack:local`, checksums, `npm test`, `npm run smoke` and `node tools/packed.mjs` passed. `node tools/browser-matrix.mjs` passed 14 steps per browser and adapter. `node tools/linux-starter.mjs --record` and `npm run docker:smoke -- --https --record` passed including saved picks after replacing both containers.
- `node tools/edit-soak.mjs edit-r2-undo 500 blood --undo` passed. The [first 4,200-save run](evidence/soak/edit-r2.json) stopped at 2,950 during a trace file rename. `node --test tests/measure-files.test.mjs` passed all three regressions for the corrected disk sampler. `node tools/edit-soak.mjs edit-r2-repeat 4200 blood --gc` passed [all saves](evidence/soak/edit-r2-repeat.json). Chrome heap after collection rose from 3.10 to 43.03 MiB. A full reload returned it to 3.30 MiB. The under-5% native SSR hypothesis varied across prior runs.

- [Release timing](BENCHMARKS.md) passed all 900,000 timed responses with `npm run bench -- --samples=5000 --warmup=512 --label=alpha-1-r2`. The focused `native-r2` run passed 1,280,000. `node native/experiments/hops.mjs hop-r2 audit`, `node bench/edit-pairs.mjs edit-pairs audit` and `node bench/score.mjs` cover transport, 320 browser saves and 64 results. The 100-page build took 1.075 s against Next.js 3.283 s. Blood missed the 5% SSR overhead goal.

- `node tools/soak.mjs --label=alpha-1-r2 --seconds=600 --profile` passed 95,984 bodies and 240 aborts. [One batch](evidence/soak/README.md#inside-the-slowest-batches-on-the-local-release) waited up to 176 ms before Node started handling the dynamic requests. `node tools/pause.mjs pause-calibration calibrate` detected a deliberately induced 210 ms pause on both engines. `node tools/tour.mjs`, `node tools/crate.mjs` and `node tools/docs-test.mjs` passed the [one-file SQLite lesson](START-HERE.md#change-a-query-without-losing-your-search), type repair and all eight chapters.

**Next action** — run `node tools/pause.mjs renderer-pause collect` without the simulated pause, then audit and explain what the clocks cover. Finish `npm run verify -- --record` and `node tools/archive-check.mjs --cold`.
