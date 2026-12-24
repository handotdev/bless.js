# Let a worker start a small HTTP response

The [queue probe](../latency/RESULTS.md) measured about 15 µs on each side of the JavaScript worker for a single Linux client. The listener also has to serve static files and expire requests when the JavaScript worker is busy. Running both loops on one thread would block those operations during a synchronous render.

This experiment asks whether a worker can deliver a complete, short response one wakeup earlier. It leaves the listener, HTTP parser, route choice, application and JavaScript engine in place. The [released SDK](../../artifacts/vessel/packages/) keeps the original transport.

**[Results from 6,480,000 timed requests](RESULTS.md).** A single Linux client received 16.1% more fresh pages per second and its p95 fell 10.7%. The Mac gain was 1.0% and changed sign by run order. With 32 clients, throughput fell in every paired HTML round, by 17.0% on macOS and 19.5% on Linux at the median. JSON throughput fell by 25.3% and 27.8% respectively. Giving the worker a syscall can save a wakeup at light load but delays the next render when requests are queued. See the [queue-aware follow-up](../backlog/README.md).

## Lifetime of a socket

1. Blood submits a request to the worker. Its connection key is unique until shutdown. For the duration of one request the [queue](permit.c) can associate that key with a borrowed socket descriptor. One connection can have only one outstanding dispatch. If another connection holds the slot, both continue with their own keys and the new request uses the usual path.
2. A worker may try **one** nonblocking write for a completed response of at most 64 KiB including headers. It must hold the matching slot. A busy slot, a stream, a large reply or a transient error leaves all bytes for the listener. The worker never closes the descriptor, chooses a second request or changes the poller.
3. The queue still wakes Blood. On success the message has no remaining bytes. A short write records the exact offset so Blood can retain the unsent suffix and wait for a writable socket. A broken connection is dropped. The [checked source edits](apply.mjs) preserve the existing byte limits and cancellation path.
4. Blood revokes the grant before closing a client, handling a timeout or advancing to the next request. Revocation and the syscall use the same mutex. A timeout after a committed prefix cannot send a second HTTP status. The worker uses a try-lock. Revocation on the listener can briefly wait for the worker’s nonblocking syscall and any scheduling delay in that critical section.

## Checks

The [native test](permit.test.c) includes the generated queue itself. It uses local socket pairs and limits a write to four bytes, returns transient errors and a broken pipe, exercises a stream, fills the request queue, collides two connection keys and races 12,000 completions with revocation. It also suspends a write under the slot mutex, attempts a second grant on the same slot and verifies that revocation sees the committed bytes before reusing the socket number. The check includes the queue and excludes V8.

The [three completed sanitizer runs](../../evidence/vessel/early-write/early-native-03.json) each recorded 12,272 grants and 12,272 withdrawals. Each encountered one short write and one broken pipe by design. The overlap loop sent 4,000 replies and canceled 8,000. macOS arm64 used [UndefinedBehaviorSanitizer](https://clang.llvm.org/docs/UndefinedBehaviorSanitizer.html). Linux arm64 used [AddressSanitizer](https://clang.llvm.org/docs/AddressSanitizer.html) with UndefinedBehaviorSanitizer, then [ThreadSanitizer](https://clang.llvm.org/docs/ThreadSanitizer.html) separately.

[The initial Mac attempt](../../evidence/vessel/early-write/early-native-01.json) hit its timeout initializing AddressSanitizer. A stack sample was inside the system loader while the sanitizer checked memory mappings. An empty program reproduced the stall. Mac ThreadSanitizer also failed to return normally on that control. The [first split run](../../evidence/vessel/early-write/early-native-02.json) passed before the extra blocked-write check was added.

The [wire test](flow.mjs) runs both the shipped stress application and a copy with only the native host changed. It opens 1,024 connections carrying eight pipelined requests each, interleaved with another 1,024 intentional disconnects. The first response in each pipeline awaits a timer. Every successful reply must have its own cookie, unique ID and the correct byte length in order. The test repeats with one and eight workers, sends binary echoes up to 1 MiB and checks recovery. Only these checks enable the write counters.

[Lifecycle, cache, transport and shutdown](check.mjs) cover the integrated experimental executable. The Linux test image contains Node for the test driver. For deployment isolation see the [separate release tests](../../vessel/VERIFICATION.md).

The [Mac](../../evidence/vessel/early-write/early-check-01/darwin-arm64.json) and [Linux](../../evidence/vessel/early-write/early-check-01/linux-arm64.json) checks each passed 26 regression cases and 12 shutdown trials. In both worker configurations the experimental server completed 8,227 early writes per platform, with no stored grants left after shutdown. The [Blood compiler](../../evidence/vessel/hosts/early-host-01/darwin-arm64.json) ran all seven native unit tests, checked types and reported no lint findings.

## Repeat

From the checkout root on the development Mac, restore the [native build environment](../../vessel/VERIFICATION.md#rebuild-the-native-hosts) and [comparison inputs](../../frameworks/README.md#run-a-new-comparison). Live runs need the local SDK, production and Linux studies, and the matching Node and build images. The [native sanitizer recipe](../../native/Dockerfile) should already be built under the local tag `bless-local-asan:0.1` as in the [compact build verification](../../VERIFICATION.md). Keep the client, server and CPU meter on the same machine for both sides. Give every new run an unused label.

```sh
ew=standalone/lab/early-write
for target in darwin-arm64 linux-arm64
do
  node "$ew/build.mjs" trial-host "$target"
done
node "$ew/native-test.mjs" trial-native trial-host
for target in darwin-arm64 linux-arm64
do
  node "$ew/check.mjs" trial-check "$target" trial-host
done
node "$ew/mac.mjs" trial-mac study trial-check vessel-production-01
node "$ew/linux.mjs" trial-linux study trial-check
```

Use `test` in place of `study` for a short pilot. The full study pairs the experimental host with the released host and direct Node. Every server runs one application worker. For the two native hosts the test also checks that both executables contain identical app payloads, including the gzip bytes. Requests cover uncached React HTML, JSON and a static SVG. The SVG path stays in Blood and provides a measure of variation when delivery is unchanged.
