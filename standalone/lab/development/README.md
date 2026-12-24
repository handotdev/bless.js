# Dev server startup and rebuilds

The [100-page release study](../../evidence/bench/vessel-dev-01/summary.json) saw a wide range of times to readiness on the Mac. Five successive Vessel launches took between 598 and 604 ms. Five earlier launches after the first took between 195 and 229 ms. A median of 413 ms falls between these groups. The [1,000-page release study](../../evidence/bench/vessel-devlarge-01/summary.json) saw a 239 ms median for the same version. Those runs do not show that adding pages made startup faster.

The [instrumented repeats](RESULTS.md) recovered 191.38 ms median time to readiness at 100 pages and 233.51 ms at 1,000. They did not reproduce the five consecutive slow starts. The first Vessel launch took 839 and 896 ms, respectively. In each trial the first imports, compiler bootstrap and native listener took longer than in subsequent visits. The earlier run only measured the total. The phase clocks cannot explain that particular group of five.

## How to measure the phases

The [runner](run.mjs) installs the same local archives offline in a new temporary project and reconstructs the [prior server](../../bench/refresh-input.mjs) with the original uncommitted edits. It saves the original four files per installed server and inserts [timestamps](stamps.mjs) only in those private test installations. The current direct Node control and Blood development server use the same instrumented package. Each visit uses fresh processes, an empty development output directory and an open Chrome browser. The original checks verify a valid first page, button click, search, preserved hook state and zero full-document reloads.

- **Ready** runs from spawning Node to an announced URL and successful connection. The child measures its own stages using a monotonic clock. A residual outside the child clock also includes the probe observing that announcement and connecting. It cannot identify OS scheduling or disk activity.
- **Activation** compiles a route on demand when the browser first requests it. Both 100- and 1,000-page projects exceed the development compiler’s eager limit.
- **Rebuild** starts when the watcher asks the compiler to run. It ends when the server has adopted the new result, before sending update notifications. A callback is recorded for every rebuild, including duplicate notifications. The [separate frame study](../frames/README.md) measures the response visible to the browser.
- **Compiler** includes route discovery, context planning, any one-time bootstrap work and client and server builds in parallel. **Manifest** includes output assembly, URL tables, asset descriptions and the file write. **Install** includes the native routing table where applicable, serving the updated modules and refreshing watchers. These categories measure elapsed time. Other work such as garbage collection or OS scheduling may happen during any stage.

The added instrumentation and output have a cost. Compare within these trials and use the unmodified release study for public figures. The embedded production VM does not run during development.

## Reproduce

Start with the [benchmark preparation](../../frameworks/README.md). Choose new names for live measurements.

```sh
node standalone/lab/development/run.mjs my-pilot test
node standalone/lab/development/run.mjs my-small study
node standalone/lab/development/run.mjs my-large large
node standalone/lab/development/run.mjs my-small --check
node standalone/lab/development/run.mjs my-large --check
```

## Sharing the development JSX runtime

The [experimental change](jsx.mjs) extends the shared development bootstrap to include the automatic [development JSX transform](https://esbuild.github.io/api/#jsx-dev)’s React runtime. The compiler checks each [loaded path](https://esbuild.github.io/plugins/#on-load) against the exact resolved dependency before substituting a reference. The installed React package is still the runtime implementation. This test does not cover custom JSX factories or multiple React installations.

[The browser experiment](refresh.mjs) uses the same SDK and generated sources in two private installations. Only `src/build.mjs` and `src/dev-deps.mjs` change in one of them. The order alternates. Each visit starts with a new process and a new browser context. Chrome checks the actual dependency and module reference on the wire. The driver counts script bytes from the initial load and each edit window without response compression. It records the first logged rebuild per save and counts any extra messages. It uses the same varied pauses in both arms.

```sh
node standalone/lab/development/refresh.mjs my-jsx-pilot test
node standalone/lab/development/refresh.mjs my-jsx-study study
node standalone/lab/development/refresh.mjs my-jsx-large large
node standalone/lab/development/refresh.mjs my-jsx-study --check
node standalone/lab/development/refresh.mjs my-jsx-large --check
```

### Decision on sharing JSX

Keep the current development package. Across **1,008 verified edits**, every change triggered exactly one logged rebuild. Both graphs delivered the correct component and preserved the counter and search. The extra shared module added 361 bytes of script at startup and another 206 on every observed save, taking a typical update from 3,721 to 3,927 bytes.

| Project | Paired rounds | Release ms | Shared ms | Paired change ms | Shared faster | Rebuild change ms |
| --- | --- | --- | --- | --- | --- | --- |
| [100 pages](../../evidence/bench/jsx-study-01/summary.json) | 24 | 31.55 | 29.75 | −1.29 | 16/24 | −0.25 |
| [1,000 pages](../../evidence/bench/jsx-large-01/summary.json) | 18 | 31.59 | 31.14 | −0.61 | 10/18 | 0.00 |

Each visit includes twelve changes. Release and shared show the median of visit medians from save to the second animation callback. The change columns subtract the release value within each round before taking the median. Rebuild uses the server’s integer milliseconds. At 1,000 pages the browser difference was −1.33 ms when sharing ran first and +0.59 ms when sharing ran second. The larger project showed no consistent gain to justify an extra dependency substitution.
