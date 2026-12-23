# Bless · local alpha

[Start here](START-HERE.md) · [Verification](VERIFICATION.md) · [Performance](BENCHMARKS.md) · [Decisions](DECISIONS.md) · [Earlier checkpoints](evidence/review/checkpoints.md)

## 23 December 2026 · 19:16 UTC

**Ready for local evaluation.** [Create an app from one file](README.md#create-an-app) or [start the shop](START-HERE.md). Bless and the generator are local packages. Neither has been published to npm.

- **Onboarding** · `node tools/readme.mjs --cold` passed with the [generator alone](evidence/clean/readme-cold.json) in a fresh folder with spaces. `node tools/readme.mjs` passed [offline](evidence/clean/readme.json). The first draft of the updated test wrote a language label into the API file. Both runs now copy all three code blocks literally and check the production HTML with JavaScript disabled. `node tools/tour.mjs`, `node tools/crate.mjs`, `node tools/docs-test.mjs`, `node tools/check-release.mjs` and `node bench/score.mjs` passed.

- **Packages** · `8a0fb90` froze the [runtime and generator](artifacts/) at `fafdafb02594` and `df158c3b459d`. The previous cold checkout passed but missed [root CSS and loader JSON edits](evidence/review/root-inputs-before.json). Both installed adapters now pass the [live regression](evidence/integration/packed-root-inputs.json).
- **Host** · macOS arm64, Blood 0.0.19, Node 22.18.0, npm 10.9.3, React 19.3.1, TypeScript 6.0.3, Next.js 16.5.3. Chrome 159.0.8154.113. `node tools/browser-matrix.mjs` also passed Firefox 162.0.1 and WebKit 27.2. `node tools/linux-starter.mjs --record` and `npm run docker:smoke -- --https --record` passed Linux arm64 glibc and the local HTTPS proxy with saved picks intact.
- **Release** · `npm run verify -- --record` passed [44 groups](evidence/verification.json), including 41 unit and measurement tests, 61 installed integration checks, 42 accessibility scans and [the SQLite walkthrough](evidence/clean/crate.json). `node tools/archive-check.mjs --cold` rebuilt the [same two packages](artifacts/SHA256SUMS) from [tracked files at `9253465`](evidence/clean/final-archive.json) and passed all 44 groups again.
- **Speed** · `npm run bench -- --samples=5000 --warmup=512 --label=my-release` repeats the comparison. 1.075 s versus 3.283 s for 100 pages. All 2.18 million timed responses passed in the main and focused tests. Blood served small files more cheaply and missed the 5% SSR overhead goal. `node bench/score.mjs` checks 64 rows including [320 alternating saves](BENCHMARKS.md#did-watching-root-files-slow-down-saves).
- **Reliability** · `node tools/audit-soak.mjs` checks the [mixed runs and 4,200 saves](evidence/soak/README.md). A disk sampler race interrupted the first edit test. A full repeat with the repaired sampler passed. Collected Chrome heap rose from 3.10 to 43.03 MiB and returned to 3.30 MiB after reload. One batch waited about 175 ms on the way into Node. `node tools/pause.mjs renderer-pause audit` confirms a [96,008-response repeat](evidence/soak/renderer-pause/pause.json) without a 100 ms delay. Cause unresolved.

**Next action** — Independently review the native HTTP parser and proxy interface before an external pilot. Keep the listener on loopback. See [open findings](evidence/review/final.md#open-findings-in-priority-order).
