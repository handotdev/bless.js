# What would another native renderer change?

This is a Mac-only diagnostic. The distribution still contains QuickJS-NG 0.18.0 on every platform. **The Apple test depends on macOS JavaScriptCore. It cannot count as proof of an embedded, portable runtime.** Neither test program starts a server.

The [driver](compare.mjs) first validates the [three-engine study](../../bench/README.md#isolating-render-time). It recovers the exact server script from the 100-page executable, regenerates the same input program and requires each source hash to match that study. It then gives identical bytes to two native processes. One uses the [original QuickJS host](../../bench/engine.c). The other uses the system [JavaScriptCore C API](https://developer.apple.com/documentation/javascriptcore/jsevaluatescript%28_%3A_%3A_%3A_%3A_%3A_%3A%29) and [a small host](jsc.c). The Xcode SDK headers and WebKit's [JSObjectRef.h](https://github.com/WebKit/WebKit/blob/main/Source/JavaScriptCore/API/JSObjectRef.h) describe the clock callback.

## What the numbers mean

- Twelve rounds alternate which native process runs first. Each block discards 1,200 calls and measures 2,000. Each process uses the same inputs as the corresponding block in the first study. The normalized HTML, hydration data, number of responses, generated IDs and input hashes all have to match.
- React and dispatch times come from the same [JS harness](../../bench/engine-trial.js.in) and monotonic clock. Dispatch includes the loader and HTML generation. The harness checks each response after stopping its timer. It uses pre-generated IDs and no external I/O.
- The [C wrapper](host.c) separately counts whole-process CPU from the beginning of the native trial through VM destruction. That includes script parsing, cold work, warm-up, validation, serialization, runtime threads and printing the results. The measurement excludes process launch and dynamic linking. Dividing this total by the number of hot renders would mix phases. Clock-call overhead is measured independently.
- The OS can change JavaScriptCore between releases. Its shared libraries, JIT policy, memory use, packaging, bindings, and platform support differ from the portable executable. This experiment does not select a production engine or establish an HTTP throughput gain.

## Measured on this Mac

The [saved trial](../../evidence/bench/release-apple/run.json) made 48,000 timed calls on macOS 26.6.2, M4 Pro. The [summary](../../evidence/bench/release-apple/summary.json) includes the exact library versions, compiler flags and paired ratios. All 24 blocks reported 100% aggregate CPU use on a shared machine.

| Native test process | React + HTML p50 / p95, µs | Dispatch p50, µs | Whole trial CPU per process, ms |
| --- | ---: | ---: | ---: |
| QuickJS-NG 0.18.0 | 139 / 593 | 211.5 | 906.7 |
| macOS JavaScriptCore | 78.5 / 276 | 125 | 613.4 |

These are medians across 12 blocks per engine. The paired median reduction was 43.7% for rendering and 33.3% for whole-process CPU. Rendering p50 improved in every pair. Tail behavior varied. In one pair the JavaScriptCore dispatch p99 was 1.84 times the QuickJS value. The median clock-pair observation was zero on each side at the available resolution. Timer calls still cost CPU.

An application test would need the same Blood listener, bindings, time limits, startup, memory, portability and executable checks as QuickJS. A faster render in a native process gives a reason to run that test.

## Reproduce

From the repository root on a development Mac, after the [release engine study](../../bench/README.md#isolating-render-time), use an unused label. This requires the verified local `.work/standalone/lib/libvm.a`, QuickJS headers and Apple command line tools. Do not run this alongside a timed HTTP trial.

```sh
node standalone/lab/apple/compare.mjs another-native release-engines
node standalone/lab/apple/compare.mjs another-native release-engines --check
```

The second command reads the recorded inputs and results without building or running either engine. The last component of the output directory is the chosen label under `standalone/evidence/bench/`.
