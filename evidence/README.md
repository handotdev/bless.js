# Reading the evidence

For the short version, start with [verification](../VERIFICATION.md), [benchmarks](../BENCHMARKS.md) and [the final review](review/final.md). Every comparison here is local. A directory name is a run label. Use the recorded checksums to identify what ran.

## What to open first

| Question | Evidence |
| --- | --- |
| What ran on the release? | [Offline verification report](verification.json) and [the runner](../tools/verify.mjs) |
| Did native code really receive and route a request? | [First end-to-end proof](first/README.md), [native routing probe](first/native/probe.json), [macOS](first/native/reliability-darwin-arm64.json) and [Linux](first/native/reliability-linux-arm64.json) wire tests |
| Did installation rely on a local workspace link? | [Packed clean-room run](clean/smoke.json), [installed lifecycle](integration/packed-lifecycle.json), [Linux container](docker/shop.json), [HTTPS and persistent volume](docker/proxy.json) |
| Does the guide work on installed packages? | [README commands](clean/readme.json), [shop tour](clean/tour.json) and [Firefox and WebKit](integration/browsers.json) |
| Does the exact example work? | [Pinned TSX fixture](../tests/fixture/app/page.tsx), [full integration](integration/packed-blood-node.json), [large active tree](integration/packed-active.json) and [streaming](integration/packed-streaming.json) |
| What changed on a request? | [No visit yet](explain/unvisited.txt), [first visit](explain/detail.txt), [reuse](explain/hit.txt), [private visit](explain/private.txt), [large import](explain/increased.txt), [Chrome bytes](explain/browser.json) |
| Did the starter work in Linux? | [First edit](docker/starter-edit-before.json), [fixed install](docker/starter.json) and [test source](../tools/linux-starter.mjs) |
| Can I see the apps? | [Starter](clean/starter.png), [record shop and phone](shop/README.md), [docs](docs/guide.jpg), [mobile guide](docs/guide-mobile.jpg), [trial explorer](docs/trials.jpg) and [its narrow layout](docs/trials-mobile.jpg) |
| Where are the long runs? | [Sustained traffic and editing](soak/README.md). Each compressed series is JSON. The report stores the field order and digest. |
| Was the stopwatch checked? | [Audit source](../bench/audit.mjs), [matched fixture generator](../bench/fixture.mjs), [sample format](../bench/http.mjs) and [native comparison](bench/native-a1/SUMMARY.md) |
| Which measurements use the current distribution? | [Three-way comparison](bench/alpha-1/SUMMARY.md), [16-round repeat](bench/native-a1/SUMMARY.md), [instrumented round trips](bench/hop-a1/run.json) and [release score check](../bench/score.mjs) |

## Historical runs

- [First-use review](review/first-use.md) and [critical audit](review/critical.md) refer to earlier code. [Checkpoints](review/checkpoints.md) preserve the sequence and known issues at each step.
- `bench/alpha-baseline` was the first complete comparison. `bench/release` was the first 900,000-request candidate with runtime `cbd42feb8b96`. It predates a TypeScript and undo correction. [The original clean checkout](clean/source-archive.json) and [an empty-cache repeat](clean/candidate-cold.json) identify their exact package bytes.
- [Three-way](bench/release-final/SUMMARY.md), [native](bench/native-final/SUMMARY.md) and [socket](bench/hop-final/run.json) results labeled `*-final` were the first collection on the frozen runtime. [The generator at that point](clean/pre-greeting.json) predates the single greeting change. Both collections used the same benchmark sources.
- `bench/scale-*`, `bench/section-*` and `profiles/` are separate route-count and compiler experiments. `bench/response-alternating` pairs a Web Response change with the unchanged SSR control. [Native trials](../native/experiments/README.md) include discarded patches. The short harness and preflight runs informed the tests and carry no release claim.
- Historical failures remain under their original names, including [the broken stream](integration/streaming-first-attempt.json), [reset layout](integration/active-first-attempt.json), [search label](docs/search-label-failure.json), [first Ctrl-C](clean/readme-first-attempt.json), [TypeScript initializer](review/typed-expressions-before.tap) and [undo](review/undo-before.json). Refer to the regressions in the [review](review/final.md) for the disposition of each.
