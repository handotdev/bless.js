# Reading the evidence

For the short version, start with [verification](../VERIFICATION.md), [benchmarks](../BENCHMARKS.md) and [the final review](review/final.md). Every comparison here is local. A directory name is a run label. Use the recorded checksums to identify what ran.

## What to open first

| Question | Evidence |
| --- | --- |
| Did native code really receive and route a request? | [First end-to-end proof](first/README.md), [native routing probe](first/native/probe.json), [macOS](first/native/reliability-darwin-arm64.json) and [Linux](first/native/reliability-linux-arm64.json) wire tests |
| Did installation rely on a local workspace link? | [Packed clean-room run](clean/smoke.json), [installed lifecycle](integration/packed-lifecycle.json), [Linux container](docker/shop.json), [HTTPS and persistent volume](docker/proxy.json) |
| Does the guide work on installed packages? | [README commands](clean/readme.json), [shop tour](clean/tour.json) and [Firefox and WebKit](integration/browsers.json) |
| Does the exact example work? | [Pinned TSX fixture](../tests/fixture/app/page.tsx), [full integration](integration/packed-blood-node.json), [large active tree](integration/packed-active.json) and [streaming](integration/packed-streaming.json) |
| What changed on a request? | [No visit yet](explain/unvisited.txt), [first visit](explain/detail.txt), [reuse](explain/hit.txt), [private visit](explain/private.txt), [large import](explain/increased.txt) |
| Can I see the apps? | [Starter](clean/starter.png), [record shop and phone](shop/README.md), [docs](docs/guide.jpg), [mobile guide](docs/guide-mobile.jpg) |
| Where are the long runs? | [Sustained traffic and editing](soak/README.md). Each compressed series is JSON. The report stores the field order and digest. |
| Was the stopwatch checked? | [Audit source](../bench/audit.mjs), [matched fixture generator](../bench/fixture.mjs), [sample format](../bench/http.mjs) and [native comparison](bench/native-final/SUMMARY.md) |
| Which measurements use the current runtime? | [Three-way comparison](bench/release-final/SUMMARY.md), [16-round repeat](bench/native-final/SUMMARY.md), [instrumented round trips](bench/hop-final/run.json) and [release score check](../bench/score.mjs) |

## Historical runs

- [First-use review](review/first-use.md) and [critical audit](review/critical.md) refer to earlier code. [Checkpoints](review/checkpoints.md) preserve the sequence and known issues at each step.
- `bench/alpha-baseline` was the first complete comparison. `bench/release` was the first 900,000-request candidate with runtime `cbd42feb8b96`. It predates a TypeScript and undo correction. [The original clean checkout](clean/source-archive.json) and [an empty-cache repeat](clean/candidate-cold.json) identify their exact package bytes.
- `bench/scale-*`, `bench/section-*` and `profiles/` are separate route-count and compiler experiments. `bench/response-alternating` pairs a Web Response change with the unchanged SSR control. [Native trials](../native/experiments/README.md) include discarded patches. The short harness and preflight runs informed the tests and carry no release claim.
- Historical failures remain under their original names, including [the broken stream](integration/streaming-first-attempt.json), [reset layout](integration/active-first-attempt.json), [search label](docs/search-label-failure.json), [first Ctrl-C](clean/readme-first-attempt.json), [TypeScript initializer](review/typed-expressions-before.tap) and [undo](review/undo-before.json). Refer to the regressions in the [review](review/final.md) for the disposition of each.
