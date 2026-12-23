# Bless · release review

Build a self-hosted React framework with a genuine Blood listener. Work only in `/Users/han/Desktop/bless`. No push or publication. The original brief is in `../fun/BLESS-OVERNIGHT.md` with a local copy at `.work/BLESS-OVERNIGHT.md`. See [earlier checkpoints](evidence/review/checkpoints.md) and [decisions](DECISIONS.md).

## 23 December 2026 · 09:33 UTC

**Runtime frozen at `21d6d4b`.** Runtime `193166262e80` and generator `04fe4b541bba` in [artifacts](artifacts/), backup in `.work/checkpoints/review-final`. Blood 0.0.19 on macOS arm64, Node 22.18.0, npm 10.9.3, React 19.3.1, TypeScript 6.0.3, Chrome 159.0.8154.113 and Next.js 16.5.3. Linux arm64 glibc passed `npm run docker:smoke`.

- `npm test` and `npm run test:packed` passed after fixing [executable TypeScript imports](evidence/review/typed-expressions-before.tap) and [refresh after undo](evidence/review/undo-before.json). Restoring both locks offline, `npm run restore` and `npm run pack:local` reproduced the tarballs exactly. `NODE_ENV=production npm run first` and `node tools/tour.mjs` passed again.
- All [900,000 responses](evidence/bench/release-final/SUMMARY.md) and [1,280,000 native control responses](evidence/bench/native-final/SUMMARY.md) passed. See [exact commands](BENCHMARKS.md#reproduce). Native single-client SSR missed the 5% target. `node native/experiments/hops.mjs hop-final collect` joined both sides of 65,536 private round trips. `node bench/score.mjs` checks all 47 rows. `node tools/docs-sync.mjs --write --run=release-final` updated the guide.
- `node tools/soak.mjs --label=release-final --seconds=600` started at 09:30:51 UTC and runs ten minutes per engine. `node tools/edit-soak.mjs edit-final 2500 blood` is checking development retention. These are reliability runs and may overlap other checks.

**Next action** — check the installed packages in local Firefox and WebKit while the reliability runs complete. Then audit their evidence, finish the [verification report](VERIFICATION.md), run `npm run verify -- --record`, commit and repeat in `node tools/archive-check.mjs --cold` with a fresh evidence directory.
