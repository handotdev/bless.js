# JSON from live API handlers

[Full tables](RESULTS.md) · [Live React and a separate framework comparison](../peers/README.md) · [All Phase 1 studies](../README.md)

With 32 clients, three handlers that never read the Request served **20% to 22% more requests per second on Linux**. All three completed faster at both p50 and p95 in ten of ten rounds compared with the previous preview. On macOS the throughput gain was 11% to 17%. The fourth endpoint, which reads a cookie, was essentially unchanged on Linux and slightly slower on the Mac.

Each cell below gives median completion latency in milliseconds, earlier preview → updated preview. The last column is server CPU per request on Linux, in microseconds.

| Handler at 32 clients | macOS ARM64 | Linux ARM64 | Linux CPU |
| --- | ---: | ---: | ---: |
| Small JSON | 0.680 → 0.600 | 0.829 → 0.691 | 50.0 → 42.3 |
| Async list | 0.793 → 0.716 | 0.986 → 0.844 | 60.2 → 48.4 |
| Route parameter | 0.727 → 0.690 | 0.924 → 0.774 | 54.9 → 46.4 |
| Read cookie | 0.693 → 0.720 | 0.864 → 0.863 | 54.9 → 54.9 |

For the small JSON response on Linux at 32 clients, alpha.18 took 0.885 ms at p50. The updated default completed in 0.691 ms, direct Node in 0.698 ms and standalone in 0.276 ms. Direct Node used less CPU at 27.3 µs per request and won at one client, 0.098 ms versus 0.144 ms for default Vessel. On macOS the one-client result for the updated preview was slightly slower than alpha.18 (0.086 versus 0.084 ms). The cookie route on that platform also saw p95 rise from 1.472 to 1.576 ms against the previous preview. These comparisons measure the cost of tiny responses in memory.

## When does a route need a Request?

An API still runs its TypeScript handler for every request. The [build step](../../../../packages/blessjs/src/build.mjs) checks the emitted JavaScript of GET entries up to 64 KiB. If the handler has no parameters or leaves the first argument unused, the [renderer](../../../../packages/blessjs/src/runtime.mjs) can skip creating a Web Request. It still validates the URL, supplies the context and applies the incoming request’s privacy rules to the response. A GET can therefore use `params` while never reading its first argument.

The [compiler checks](../../../../packages/blessjs/src/split.mjs) require a local function with a stable binding in the output module. Wrappers, unresolved imports, rest parameters, default or destructured first arguments, and access through `arguments` or `eval` keep the usual path. Development builds and other HTTP methods also keep their Request. For reads from an already imported API module, Vessel can avoid waiting for an empty body and a completed import through `Promise.all`. Body collection still overlaps cold imports.

[Compiler tests](../../../../tests/hybrid.test.mjs) cover indirect reads, reassignment and unsupported patterns. [Request tests](../../../../tests/prerender.mjs) verify that the same route can use a lightweight GET, read a cookie from HEAD and read both a cookie and the body from POST without caching personalized responses.

## What the comparison measures

All five configurations used the same app source. Alpha.18, the previous preview, the updated preview and direct Node served the same regular build. The previous servers ignore the new metadata. The standalone build uses embedded V8. All five returned identical JSON bytes on every workload. A module counter recorded each call in a response header. The client checked that every number appeared once in each measured block, including warmup, and verified the exact body hash and response status.

The single-client and 32-client tests share one small endpoint. The other three handlers return a larger asynchronous result, read a path parameter or read a cookie. For each platform the [driver](../../../../bench/delivery.mjs) rotates five servers for five rounds, then reverses the order for five more. Each server starts fresh each round. Workload order rotates too. The server and generator share one Apple M4 Pro with local keep-alive connections. Linux ARM64 runs inside Docker. No public network, database or browser work is included.

## Reproduce

The archived tables can be verified offline.

```sh
node native/experiments/phase1/report.mjs api
node --test tests/delivery-report.test.mjs
```

For a new measurement, follow the [packaging instructions](../gzip/README.md#reproduce) to prepare the previous preview at `ae08596ca24194bcc30fa808fd67dded080c79ff`. Use `a012a259cb9ea4ff442ca95325c4308fb26ac544` for the updated checkout and package. Save the former preview and published alpha.18 control in the latter checkout. Use Node 22.18.0 on macOS ARM64 and the Docker image selected by the driver for Linux ARM64.

```sh
export VESSEL_BENCH_API=1
export VESSEL_BENCH_ARCHIVE=.work/earlier.tgz
export VESSEL_BENCH_STANDALONE=1
control=.work/vessel-react-0.2.0-alpha.18.tgz
node bench/delivery.mjs mac-apis 10 "$control"
VESSEL_BENCH_DOCKER=1 node bench/delivery.mjs linux-apis 10 "$control"
```

Each command requires a new label. The driver records the package integrity, build identifier, native executables, metadata and all measured blocks in `.work/delivery`. The archives additionally include a pair of host clock readings from `node bench/peers/clock.mjs --stamp` immediately before and after each command.
