# Reading the evidence

For the short version, start with [verification](../VERIFICATION.md), [benchmarks](../BENCHMARKS.md) and [the final review](review/final.md). Every comparison here is local. A directory name is a run label. Use the recorded checksums to identify what ran.

## What to open first

| Question | Evidence |
| --- | --- |
| What ran on the release? | [Offline verification report](verification.json), [clean export](clean/onboarding-archive.json), [package contents](../artifacts/manifest.json) and [the runner](../tools/verify.mjs) |
| Did native code really receive and route a request? | [First end-to-end proof](first/README.md), [native routing probe](first/native/probe.json), [macOS](first/native/reliability-darwin-arm64.json) and [Linux](first/native/reliability-linux-arm64.json) wire tests |
| Did installation rely on a local workspace link? | [Packed clean-room run](clean/smoke.json), [installed lifecycle](integration/packed-lifecycle.json), [Linux container](docker/shop.json), [HTTPS and persistent volume](docker/proxy.json) |
| Can I stop the server before it’s ready? | [First interrupted export](clean/onboarding-interrupt.json), [leaked directory](review/interrupt-before.json), [unexpected ready message](review/interrupt-ready-before.json) and [80 installed checks](integration/startup-interrupts.json) |
| Does the guide work on installed packages? | [Small checkout](clean/small-checkout.json), [README from an empty cache](clean/readme-cold.json), [offline repeat](clean/readme.json), [shop tour](clean/tour.json) and [Firefox and WebKit](integration/browsers.json) |
| Can I change SQL without losing a filter? | [One TSX file](../examples/docs/samples/crate.tsx), [the page in Chrome](clean/crate.png), [four installed cases](clean/crate.json) and [the browser test](../tools/crate.mjs) |
| Does an edit outside the app directory update the tab? | [Before](review/root-inputs-before.json), [after](review/root-inputs-after.json), [installed regression](integration/packed-root-inputs.json) and [the shared Linux and browser test](../tools/starter-inputs.mjs) |
| Does the exact example work? | [Pinned TSX fixture](../tests/fixture/app/page.tsx), [full integration](integration/packed-blood-node.json), [large active tree](integration/packed-active.json) and [streaming](integration/packed-streaming.json) |
| What changed on a request? | [No visit yet](explain/unvisited.txt), [first visit](explain/detail.txt), [reuse](explain/hit.txt), [private visit](explain/private.txt), [large import](explain/increased.txt), [Chrome bytes](explain/browser.json) |
| Did the starter work in Linux? | [First edit](docker/starter-edit-before.json), [fixed install](docker/starter.json) and [test source](../tools/linux-starter.mjs) |
| Can I see the apps? | [Starter](clean/starter.png), [record shop and phone](shop/README.md), [docs](docs/guide.jpg), [mobile guide](docs/guide-mobile.jpg), [trial explorer](docs/trials.jpg) and [its narrow layout](docs/trials-mobile.jpg) |
| Where are the long runs? | [Sustained traffic and editing](soak/README.md). Each compressed series is JSON. The report stores the field order and digest. |
| Where did the slowest request wait? | [Slowest batches and adjacent requests](soak/README.md#inside-the-slowest-batches-on-the-local-release), [a deliberate pause](soak/pause-calibration-r3/pause.json) and [96,000 responses with the delay disabled](soak/renderer-pause-r3/pause.json) |
| Did watching root files slow down saves? | [320 browser checks](bench/edit-pairs/run.json), [the paired collector](../bench/edit-pairs.mjs) and [the comparison](../BENCHMARKS.md#did-watching-root-files-slow-down-saves) |
| Did the startup fix affect edits? | [First 320 saves](bench/startup-edits/run.json), [second 320 saves](bench/startup-edits-repeat/run.json) and [measured browser and compiler timings](../BENCHMARKS.md#does-the-startup-fix-affect-a-running-editor) |
| Was the stopwatch checked? | [Audit source](../bench/audit.mjs), [matched fixture generator](../bench/fixture.mjs), [sample format](../bench/http.mjs) and [native comparison](bench/native-r3/SUMMARY.md) |
| Which measurements use the current distribution? | [First pass](bench/alpha-1-r3/SUMMARY.md), [three-way repeat](bench/alpha-1-r3-repeat/SUMMARY.md), [power readings](bench/alpha-1-r3-repeat/power.json), [16-round native comparison](bench/native-r3/SUMMARY.md), [socket timings](bench/hop-r3/run.json) and [release score check](../bench/score.mjs) |

## Historical runs

- [The release before the launcher fix](clean/before-interrupt.json) passed [the export at `9253465`](clean/final-archive.json). Its [primary comparison](bench/alpha-1-r2/SUMMARY.md), [native trials](bench/native-r2/SUMMARY.md) and [socket probes](bench/hop-r2/run.json) include the project-root watcher.

- [The pre-fix packages](clean/distribution.json) passed [37 groups](clean/distribution-verify.json) and a [clean export](clean/distribution-cold.json). Testing edits to root imports after that run exposed the missing refresh. The earlier tarballs remain in local Git at `d8df1fe`.
- [First-use review](review/first-use.md) and [critical audit](review/critical.md) refer to earlier code. [Checkpoints](review/checkpoints.md) preserve the sequence and known issues at each step.
- `bench/alpha-baseline` was the first complete comparison. `bench/release` was the first 900,000-request candidate with runtime `cbd42feb8b96`. It predates a TypeScript and undo correction. [The original clean checkout](clean/source-archive.json) and [an empty-cache repeat](clean/candidate-cold.json) identify their exact package bytes.
- [Three-way](bench/release-final/SUMMARY.md), [native](bench/native-final/SUMMARY.md) and [socket](bench/hop-final/run.json) results labeled `*-final` were the first collection on runtime `193166262e80`. [The generator at that point](clean/pre-greeting.json) predates the single greeting change. The next [three-way](bench/alpha-1/SUMMARY.md), [native](bench/native-a1/SUMMARY.md) and [socket](bench/hop-a1/run.json) runs used that earlier runtime with the corrected greeting. Both predate root input support.
- `bench/scale-*`, `bench/section-*` and `profiles/` are separate route-count and compiler experiments. `bench/response-alternating` pairs a Web Response change with the unchanged SSR control. [Native trials](../native/experiments/README.md) include discarded patches. The short harness and preflight runs informed the tests and carry no release claim.
- Historical failures remain under their original names, including [the broken stream](integration/streaming-first-attempt.json), [reset layout](integration/active-first-attempt.json), [search label](docs/search-label-failure.json), [first Ctrl-C](clean/readme-first-attempt.json), [TypeScript initializer](review/typed-expressions-before.tap) and [undo](review/undo-before.json). Refer to the regressions in the [review](review/final.md) for the disposition of each.
