# Bless · release review

Build and prove a fast local React framework in `/Users/han/Desktop/bless`. No publication. [Try it](START-HERE.md) · [Decisions](DECISIONS.md) · [Earlier work](evidence/review/checkpoints.md). The complete brief is at `../fun/BLESS-OVERNIGHT.md` with a copy at `.work/BLESS-OVERNIGHT.md`.

## 23 December 2026 · 10:37 UTC

**Runtime and starter frozen at `8a0fb90`.** [Local packages](artifacts/) · `fafdafb02594` and `df158c3b459d`. Copy in `.work/checkpoints/root-inputs`. Blood 0.0.19 on macOS arm64 and Linux arm64 glibc. Node 22.18.0, npm 10.9.3, React 19.3.1, TypeScript 6.0.3, Chrome 159.0.8154.113, Firefox 162.0.1, WebKit 27.2 and Next.js 16.5.3.

- The [previous cold checkout](evidence/clean/distribution-cold.json) reproduced both earlier packages, passed 37 groups and missed [root stylesheet and JSON saves](evidence/review/root-inputs-before.json). After [the repair](evidence/review/root-inputs-after.json), live edits, exact undo, invalid inputs and retained state passed in [both adapters](evidence/integration/packed-root-inputs.json). The one-page build now says “1 route”. The production request handler and native listeners are unchanged.
- Reinstalled both locks offline. `npm run restore`, `npm run pack:local`, checksums, `npm test`, `npm run smoke` and `node tools/packed.mjs` passed. `node tools/browser-matrix.mjs` passed 14 steps per browser and adapter. `node tools/linux-starter.mjs --record` and `npm run docker:smoke -- --https --record` passed including saved picks after replacing both containers.
- `node tools/edit-soak.mjs edit-r2-undo 500 blood --undo` passed. The [first 4,200-save run](evidence/soak/edit-r2.json) stopped at 2,950 during a trace file rename. `node --test tests/measure-files.test.mjs` passed all three regressions for the corrected disk sampler. `node tools/edit-soak.mjs edit-r2-repeat 4200 blood --gc` is running. The earlier [timings](BENCHMARKS.md) and [verification](VERIFICATION.md) are being refreshed against the new hashes. Long sessions retain modules. The under-5% native SSR hypothesis varied across prior runs.

**Next action** — after editing finishes run `npm run bench -- --samples=5000 --warmup=512 --label=alpha-1-r2`, the 16-round `native-r2` repeat and `hop-r2`. Follow with `node tools/soak.mjs --label=alpha-1-r2 --seconds=600 --profile`, review, `npm run verify -- --record` and a cold checkout.
