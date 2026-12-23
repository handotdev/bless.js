# Bless · release review

Build a local full-stack React framework with a genuine Blood listener. Work only in `/Users/han/Desktop/bless`. No push or publication. The original brief is in `../fun/BLESS-OVERNIGHT.md` with a local copy at `.work/BLESS-OVERNIGHT.md`. See the [development checkpoints](evidence/review/checkpoints.md) and [decisions](DECISIONS.md).

## 23 December 2026 · 09:00 UTC

Frozen runtime `cbd42feb8b96` and generator `143707ec5842` from `71e9675`. Both prebuilt listeners and the npm lock are in the [local distributions](artifacts/), with a backup in `.work/checkpoints/candidate`. Blood 0.0.19 on macOS arm64, Node 22.18.0, npm 10.9.3, React 19.3.1, TypeScript 6.0.3, Chrome 159.0.8154.113 and Next.js 16.5.3. The Linux arm64 glibc release image passed on Docker 29.4.1.

- `npm run smoke` passed in a clean directory with both engines and no app source in production. `npm run docker:smoke` passed with Chrome, separate sessions and UID 1000. [Earlier tracked-source proof](evidence/clean/source-archive.json) rebuilt identical archives and ran 23 groups.
- `npm run bench -- --samples=5000 --warmup=512 --label=release`, `node bench/audit.mjs evidence/bench/release`, `node bench/score.mjs --write` and `node tools/docs-sync.mjs --write --run=release` passed. [All 900,000 responses](BENCHMARKS.md) checked. Build and SSR beat Next here. Next won the 100-page edit test. The native overhead changes sign depending on the summary.
- `node tools/soak.mjs --label=release --seconds=600` and `node tools/edit-soak.mjs edit-release 500 blood` are checking sustained operation. See `evidence/soak`. Keep competing benchmarks stopped during the mixed load.
- No known build blocker. The Markdown check still needs the verification guide. A final native repeat, complete verification and clean archive rehearsal remain.

**Next action** — rehearse the first three minutes with both front-door commands and record the results before signing off.
