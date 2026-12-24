# Following a request across the V8 worker

On [Linux with one client](../../frameworks/PHASES.md), the released server spent less time inside the JavaScript handler than direct Node, yet the response got to the client later. This experiment asks how much time the embedded server spends between the Blood listener and the V8 worker.

[Measurements](RESULTS.md) · [Release vs Node](../../frameworks/PHASES.md) · [Wake mechanisms](../wake/RESULTS.md)

## Where the time went

At one client, the two handoffs averaged **30.29 µs per HTML request** (15.11 in and 15.18 out), compared with 19.56 µs in the handler. The release trailed direct Node by 4.9% in paired median throughput. The timed host differed from the release by −0.7% in the same comparison. These measurements suggest that the handoffs are worth investigating. The whole 30.29 µs cannot be counted as available savings. It includes scheduling and queue management and the design lets the listener do other work.

At 32 clients, the mean time before a worker took an HTML request grew to 346.06 µs. The worker was serving other requests. The released single worker still beat direct Node in all 18 rounds. The extra clocks moved median paired HTML throughput by +3.2%. Use the original release rows for rankings. A different client changes [how much traffic reaches the server](../drivers/README.md).

## What changes

[The builder](build.mjs) produces a separate Linux arm64 executable host. It verifies that every generated Blood and native source file except `queue.c` matches the release. [The added clocks](stages.c) use the existing process monotonic clock. [The assembler](../wake/binaries.mjs) reads back the embedded bytes and compares them to the release build. The same React app also runs on the regular direct Node adapter. The unmodified Vessel executable supplies a control for measurement overhead.

The [experiment](run.mjs) runs inside the framework study’s unprivileged arm64 Linux container with loopback networking. The app has 100 pages. Each server first verifies fresh documents and API responses, the cache contract, static files and all the additional routes. Timed requests are for an uncached document and a JSON endpoint, at one and 32 clients, with one validating driver. Each response must include a fresh ID. The driver changes server order and workload order between rounds.

## Reading the clocks

| Interval | Starts | Ends |
| --- | --- | --- |
| Parse | Complete HTTP header available in Blood | Request head parsed, route selected |
| In | Blood submits to the native queue | Worker returns from taking that message |
| Worker | Worker has the incoming message | Worker is about to enqueue a reply |
| Out | Worker is about to enqueue a reply | Blood takes the completion |
| Write | Blood has taken the completion | The nonblocking write returns after accepting the whole response |

The first two intervals are separated by body handling and dispatch. **In** includes copying the request and any time the worker is running earlier requests. **Worker** includes waiting for application promises and the time the VM spends on other requests while one is pending. **Out** can include other network events in the listener. **Write** includes looking up the connection in Blood. A successful write means the kernel has accepted those bytes. Actual delivery and client validation can finish later.

The probe runs on the single-worker configuration. Each thread writes its own preallocated vector. Only after the worker joins does the instrumented process write both vectors to an exclusive file on the temporary filesystem. No request paths, headers, query strings, bodies or application IDs enter that file. The driver compresses and exports it alongside the usual sample files.

The [decoder](decode.mjs) reads two vectors of four little-endian 64-bit integers per record. Each begins with the internal connection number. The next three values in the first vector are parse duration, submit time and worker receive time. In the second they are reply time, listener receive time and write completion. Values are in nanoseconds. The underlying monotonic clock and conversion from floating point milliseconds can be less precise than this representation.

The verifier joins records by connection and occurrence. It checks chronology, disallows an unpaired or missing write and excludes whole warmup groups. Timing blocks require the expected number of persistent connections. At one client, every handler interval must fit inside the corresponding worker interval up to rounding. At 32 clients, the response order can differ, so only block totals are compared with client timings. [Unit tests](decode.test.mjs) include reordered responses, connection reuse and invalid records.

## Commands

Use the [Linux preparation](../../frameworks/README.md) and [native build inputs](../../vessel/VERIFICATION.md#rebuild-the-native-hosts) on the development machine. Use new labels to collect another trial.

```sh
node --test standalone/lab/latency/decode.test.mjs
node standalone/lab/restore.mjs
node standalone/lab/latency/build.mjs my-timing-host
node standalone/lab/latency/run.mjs my-timing-pilot test my-timing-host
node standalone/lab/latency/run.mjs my-timing-study study my-timing-host
node standalone/lab/latency/run.mjs my-timing-study --check

# Audit the included results on a machine with the repository dependencies
node standalone/lab/latency/run.mjs latency-study-01 --check
node standalone/lab/latency/compare.mjs --check
```

The last command reads the saved evidence and generated source hashes without starting services. A new measurement needs the separate host. The probe is absent from the distributable SDK.
