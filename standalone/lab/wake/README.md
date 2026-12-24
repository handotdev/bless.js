# How does a waiting worker wake up?

The Linux test found lower one-client throughput for the released executable than for direct Node. This local experiment changes the signal between Blood and JS. It keeps the application, V8 inputs, listener, response checks and 100-page route set fixed. Its experimental hosts stay outside the SDK.

The public listener sends work through an in-process queue. A notification makes a waiting thread runnable. The response travels through a separate queue back to the listener. In [the original queue](../../engine/queue.c), a nonblocking pipe carries a single byte on each empty-to-nonempty transition. The consumer reads that byte as it takes the last message. Request and response data stay in memory.

| Name | Change |
| --- | --- |
| `vessel` | Exact release. Nonblocking pipes in both directions. |
| `event` | Substitute [Linux event counters](https://man7.org/linux/man-pages/man2/eventfd.2.html) for the two pipes. Preserve the empty-to-nonempty signal and drain under the queue lock. |
| `idle` | A [condition variable](https://man7.org/linux/man-pages/man3/pthread_cond_signal.3.html) wakes a JS worker with no native I/O and no timeout. A busy worker checks the queue before sleeping. With timers or a curl handle, the worker retains [descriptor polling](https://curl.se/libcurl/c/curl_multi_poll.html). Responses still signal the listener with a pipe. |
| `combined` | Apply both changes. |
| `node` | Same project on the direct Node renderer for context. Many parts of this path differ. |

The [worker](idle.c) checks the queue, marks itself as waiting, then atomically releases the mutex while sleeping on the condition. The predicate is checked again on each wake. A producer arriving before the owner starts polling leaves a descriptor readable until the queue drains. Producers use the same lock for dispatch, cancellation and shutdown. No thread spins to poll for work.

## Decision

**Keep the pipe.** [Six million checked responses](RESULTS.md) across 20 rounds showed no consistent advantage from either replacement. With a single client the counter improved fresh HTML throughput by 1.0% in the median pair but p95 increased 2.6%. At 32 clients both changes together improved throughput by 3.1%, winning 13 of 20 rounds, and won on p95 in only 11 rounds. This sample does not justify another Linux-specific code path. Direct Node still led one-client HTML in 16 rounds. The [request timing breakdown](../../frameworks/PHASES.md) separates handler time from everything else.

## Reproduction

Use a separate source copy for new trials. Prepare the [native compiler](../../vessel/VERIFICATION.md) and [offline Linux inputs](../../frameworks/README.md). The build commands below have fixed host names. Give each host a fresh name in both [drivers](check.mjs) and [the comparison](run.mjs) if that host name already exists.

```sh
node standalone/lab/restore.mjs
node standalone/lab/wake/build.mjs wake-fd-01 linux-arm64 event
node standalone/lab/wake/build.mjs wake-idle-01 linux-arm64 idle
node standalone/lab/wake/build.mjs wake-both-01 linux-arm64 combined
node standalone/lab/wake/check.mjs wake-check-01
node standalone/lab/wake/run.mjs wake-test-01 test
node standalone/lab/wake/run.mjs wake-study-01 study
node standalone/lab/wake/check.mjs wake-check-01 --check
node standalone/lab/wake/run.mjs wake-study-01 --check
node standalone/lab/wake/compare.mjs --check
```

The host generator checks that only the queue and the optional wait call changed. The initial [regression check](check.mjs) reruns the archived lifecycle, cache and HTTP tests with the original stress payload, plus shutdown under traffic. The comparison rebuilds the 100-page production app in an offline Linux arm64 container. It requires the exact release executable hash from the [Linux study](../../evidence/bench/vessel-linux-01/summary.json). The [assembler](binaries.mjs) checks the alternative files byte for byte against that payload before serving any requests. The timed process is a single JS worker. Each configuration reuses the same load client, limit of 32 active connections and process accounting from the Linux study.

The 20-round run times one and 32 clients separately. Fresh HTML, JSON and a static SVG each have their own clock. A static request only needs the Blood listener. Variation on that route helps gauge noise in a result attributed to the JS worker. Absolute CPU measurements use guest CPU ticks. The closed-loop load driver shares the guest with the servers.
