# Bless · release review

Build a local full-stack React framework with a genuine Blood listener. Work only in `/Users/han/Desktop/bless`. No push or publication. The original brief is in `../fun/BLESS-OVERNIGHT.md` with a local copy at `.work/BLESS-OVERNIGHT.md`. See [earlier checkpoints](evidence/review/checkpoints.md) and [decisions](DECISIONS.md).

## 23 December 2026 · 09:17 UTC

**Frozen again after two review fixes.** Runtime `193166262e80` and generator `04fe4b541bba` in [artifacts](artifacts/), backup in `.work/checkpoints/review-final`. Blood 0.0.19 on macOS arm64, Node 22.18.0, npm 10.9.3, React 19.3.1, TypeScript 6.0.3, Chrome 159.0.8154.113 and Next.js 16.5.3. Linux arm64 glibc is the second target. Both prebuilt listeners are unchanged.

- The original candidate `cbd42feb8b96` passed [900,000 benchmark responses](evidence/bench/release/SUMMARY.md), a [cold install from tracked sources](evidence/clean/candidate-cold.json) and `npm run docker:smoke`. These are historical results until the new package passes its own measurements. Its `node tools/soak.mjs --label=release --seconds=600` started at 08:58:54 UTC. The native half completed 48,000 checks and 120 cancellations. Let the Node half finish before comparing.
- Final review caught a [browser import erased from executable TypeScript](evidence/review/typed-expressions-before.tap) and [React keeping a stale component on undo](evidence/review/undo-before.json). The compiler now recognizes runtime initializers. Refresh changes the registration version on exact rollback and commits a loader shape change with the new component.
- `npm test` passed 30 focused tests. `npm run test:packed` passed on both engines with the [review regression fixtures](evidence/integration/packed-blood-node.json). `node tools/edit-soak.mjs edit-undo 500 blood --undo` kept search, results and state through 500 alternating loader and view edits. Reinstalling both locks offline, `npm run restore`, `npm run pack:local` and `shasum -a 256 -c SHA256SUMS` in artifacts reproduced the exact pair.

**Next action** — when the earlier soak stops, run `npm run bench -- --only=http --engines=blood,node --workloads=ssr,static --trials=16 --samples=10000 --warmup=1024 --label=native-final`, then `npm run bench -- --samples=5000 --warmup=512 --label=release-final`. Run one at a time. Audit both and update `BENCHMARKS.md`, the website and `START-HERE.md`. Recheck sustained operation and Docker, finish `VERIFICATION.md` and the review, then run `npm run verify -- --record` and `node tools/archive-check.mjs --cold` on the final commit.
