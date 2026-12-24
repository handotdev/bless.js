# Routing when most pages have parameters

The [large release benchmark](../../evidence/bench/vessel-large-01/summary.json) has 1,000 pages, including 997 literal set pages, an archive, a record page and the index. Literal paths already use a hash table. Here we ask what happens when the **same number of pages** contains **999 dynamic routes**.

**Decision** — Keep the Blood index experimental. In [two runs](RESULTS.md) it made one-client HTML 12–13% faster than shipping Vessel and cut server CPU 14–15% at 32 clients. Under load the throughput change was about −1% and p95 got slightly worse. Both trials deliberately favor a single segment that divides the rules well. The small and less separable cases remain open.

## Choosing a route

[The original Blood matcher](../../../native/src/routes.blood) decodes the path once, checks literals and reserved paths, then visits dynamic rules in manifest order. The first complete match wins. The last route in a large table may require examining hundreds of unrelated patterns.

[The experiment](index.blood) adds an index only when there are at least 12 dynamic patterns. The threshold keeps the small-table path simple. We have yet to measure the break-even point.

1. Group rules by their number of path segments. Different lengths cannot match.
2. For each group, try each position as a lookup key. Count the most frequent fixed value and add the number of wildcards at that position. Choose the position with the lowest total. For `/sets/[region]/r0420/[slug]` this can partition by `r0420` despite the dynamic parent.
3. Create one ordered list for each fixed value at that position, plus a list of wildcards. Use an array of one-based positions in the original vector. Zero marks the end of a list. Each pattern occupies one slot.
4. On a request, merge just its literal and wildcard lists in original order. Test the full pattern for every candidate. A wildcard may precede a matching literal segment. Sorting all literal candidates ahead of all wildcards would change the result.

The new path keeps the original manifest, decoding rules, priority and JS parameter check. It allocates its tables once on startup. Expected construction work is proportional to the total number of segments and their text, assuming ordinary map lookup costs. The scan can still be linear when literal segments fail to separate the rules. Nothing assumes real apps will share the distribution below.

## Correctness before timing

[The verifier](check.mjs) runs the released scan and the proposed index side by side, against independently selected route IDs from the [browser matcher](../../../packages/blessjs/src/match.mjs). The [input generator](vectors.mjs) includes Unicode, encoded delimiters, trailing slashes, duplicates, overlapping templates, reserved paths, misses and deep paths. Some intentionally ambiguous tables test precedence beyond what the compiler emits. Only the HTTP test uses the file router to author the app.

The [second check](../../evidence/vessel/routes/index-proof-02.json) passed five native tests, the Blood checker, the linter and 25,400 decisions across eight tables. The [first check](../../evidence/vessel/routes/index-proof-01.json) had one lint suggestion about copying the empty test-only type. [Its verifier sources](../../evidence/vessel/sources/index-proof-01/) are retained. Only the test double gained the Copy annotation.

## Full application

The [fixture](fixture.mjs) starts with the packaged generator. It adds 997 real TypeScript pages in place of the literal sets. Each loader returns a string computed from the two incoming parameters and a fixed identifier unique to its own source file. A mismatched shelf, region or slug changes the expected record and track order. Each HTML request must also carry a unique ID from a new loader call. The app still renders and hydrates React.

The [Mac index host](../../evidence/vessel/hosts/index-host-01/darwin-arm64.json) differs from the [release host](../../evidence/vessel/hosts/release-01/darwin-arm64.json) only in generated `routes.blood` among the generated native sources. Its executable template is 16,448 bytes larger. Each trial compares the exact SDK output with the same application payload on that second host, as well as direct Node and the Blood listener with a Node renderer. The two JS adapters use the same installed project. All run one rendering worker.

The [driver](traffic.mjs) visits each set equally often per block. The four 32-client load lanes use eight connections each. Each cycles over all 997 sets in a different phase. The one-client run uses one load thread. Each test checks every page before timing. Chrome uses the common home, detail and navigation flow. The literal JSON endpoint gives a control for changes outside the dynamic lookup. The two original record and archive pages are excluded from the timed rotation.

## A stronger JavaScript comparison

The installed [JS matcher](../../../packages/blessjs/src/match.mjs) splits strings while scanning dynamic rules. That penalizes the direct Node server especially heavily on this fixture. The second run uses [compiled JS](compiled.mjs) that splits patterns once and builds its own position index. [Equivalence checks](../../evidence/vessel/routes/index-js-proof-01.json) cover 22,831 normalized paths and 33,538 parameter values. The JS function expects the caller to perform URL decoding first.

[The control](node-control.mjs) edits a private copy of one installed module after the full build. The shipping SDK and framework source stay intact. The alternate module receives the same route objects and returns the same parameters. The two standalone executables and their payloads are identical across runs. This is a server matcher comparison. Browser code still uses the packaged matcher.

## Reproduction

Use the repository root, the pinned Blood toolchain and the [Mac host inputs](../../vessel/VERIFICATION.md#rebuild-the-native-hosts). The release host must be available as `release-01`. Run the [offline benchmark preparation](../../frameworks/README.md) once. Choose unused run labels.

```sh
node standalone/lab/restore.mjs
node standalone/lab/routes/check.mjs local-decisions
node standalone/lab/routes/build.mjs local-index darwin-arm64
node standalone/lab/routes/run.mjs local-pilot test local-index
node standalone/lab/routes/run.mjs local-trial study local-index
node standalone/lab/routes/run.mjs local-trial --check
node standalone/lab/routes/check-js.mjs local-js-decisions
node standalone/lab/routes/node-control.mjs local-js-trial local-trial local-js-decisions
node standalone/lab/routes/node-control.mjs local-js-trial --check
```

An experimental template has its own host digest. It stays outside the packaged SDK, the release scorecard and the one-file quickstart.
