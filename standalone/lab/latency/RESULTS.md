# Where does the Linux request spend its time?

[Method and commands](README.md) · [Summary](../../evidence/bench/latency-study-01/summary.json) · [Raw blocks](../../evidence/bench/latency-study-01/run.json) · [Handler comparison](../../frameworks/PHASES.md)

**2,160,000 timed responses** with zero errors, timeouts or disconnects. 720,000 requests have complete timing records on both sides of the worker. Production builds ran inside the same offline arm64 Linux VM on Apple silicon, with 18 interleaved rounds, 10,000 measured requests and 1,024 warmups per block. Median CPU utilization in the guest was 10.7%. Host CPU utilization averaged 24.6% during the test.

## Observer cost

| Page | Clients | Server | Requests/s | p50 µs | p95 µs | CPU µs/request |
| --- | --- | --- | --- | --- | --- | --- |
| HTML | 1 | Release | 8,411 | 105.58 | 124.73 | 59.50 |
| HTML | 1 | Timed queues | 8,458 | 106.19 | 126.79 | 59.50 |
| HTML | 1 | Direct Node | 8,883 | 98.42 | 126.85 | 75.00 |
| HTML | 32 | Release | 41,346 | 714.33 | 1,165.83 | 36.00 |
| HTML | 32 | Timed queues | 42,505 | 703.58 | 1,146.61 | 36.00 |
| HTML | 32 | Direct Node | 24,657 | 1,120.81 | 2,108.14 | 53.00 |
| JSON | 1 | Release | 9,971 | 92.41 | 109.65 | 43.00 |
| JSON | 1 | Timed queues | 10,018 | 91.75 | 110.08 | 43.00 |
| JSON | 1 | Direct Node | 10,655 | 82.27 | 104.19 | 58.00 |
| JSON | 32 | Release | 57,489 | 489.67 | 986.16 | 22.00 |
| JSON | 32 | Timed queues | 57,683 | 490.11 | 991.59 | 22.00 |
| JSON | 32 | Direct Node | 41,420 | 635.29 | 1,399.21 | 37.00 |

Each value above is the median of the corresponding block statistics. The table below compares matching rounds before taking medians. The first comparison measures the effect of adding the clocks to Vessel. The last comparison uses the unchanged Vessel executable and direct Node. Faster counts rounds with higher throughput.

| Page | Clients | Timed vs release | Faster | p95 change | CPU change | Release vs Node | Faster |
| --- | --- | --- | --- | --- | --- | --- | --- |
| HTML | 1 | -0.7% | 8/18 | +0.7% | +0.0% | -4.9% | 1/18 |
| HTML | 32 | +3.2% | 12/18 | -4.0% | -2.5% | +62.5% | 18/18 |
| JSON | 1 | +0.6% | 10/18 | +0.6% | +0.0% | -7.0% | 0/18 |
| JSON | 32 | -1.2% | 9/18 | +0.7% | +0.0% | +35.1% | 18/18 |

## Inside the instrumented executable

**p50, microseconds.** Parse covers HTTP headers and route selection. In ends when the JS thread takes a request. Worker includes the handler, bindings and response preparation. Out ends when the listener takes that response. Write ends after the full nonblocking write returns. Submit to write excludes Parse. The last two columns combine stages for each request before calculating percentiles.

| Page | Clients | Parse | In | Worker | Out | Write | In + out | Submit to write |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HTML | 1 | 0.63 | 15.46 | 22.42 | 15.52 | 5.33 | 31.00 | 58.88 |
| HTML | 32 | 0.50 | 323.56 | 17.63 | 13.63 | 2.38 | 335.58 | 357.69 |
| JSON | 1 | 0.48 | 15.38 | 10.04 | 15.27 | 5.10 | 30.67 | 45.48 |
| JSON | 32 | 0.29 | 13.10 | 6.79 | 8.15 | 1.71 | 21.94 | 32.77 |

**p95, microseconds.** Values in this table are medians of block percentiles. The slowest events in two columns can come from different requests.

| Page | Clients | Parse | In | Worker | Out | Write | In + out | Submit to write |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HTML | 1 | 0.79 | 17.71 | 32.37 | 18.04 | 6.42 | 35.37 | 72.25 |
| HTML | 32 | 0.75 | 690.44 | 24.44 | 18.83 | 3.77 | 704.04 | 727.60 |
| JSON | 1 | 0.58 | 17.69 | 15.60 | 17.92 | 6.08 | 35.38 | 56.19 |
| JSON | 32 | 0.58 | 27.83 | 13.71 | 17.69 | 3.58 | 37.48 | 50.27 |

## Mean time in microseconds

This breakdown adds up to the client’s mean completion time, allowing for rounding. All blocks have equal sample counts. The handler comes from each response’s Server-Timing field. Worker rest includes all remaining time between taking the request and queuing the response. The remainder includes client and kernel work, reading and writing the connection outside the recorded spans, scheduling and gaps between clocks. The client can start reading before the server’s write call returns.

| Page | Clients | Parse | In | Handler | Worker rest | Out | Write | Remainder | End |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HTML | 1 | 0.64 | 15.11 | 19.56 | 4.55 | 15.18 | 5.40 | 48.52 | 108.96 |
| HTML | 32 | 0.50 | 346.06 | 15.95 | 3.17 | 12.33 | 2.48 | 382.53 | 763.02 |
| JSON | 1 | 0.48 | 15.04 | 6.18 | 4.74 | 15.01 | 5.16 | 45.93 | 92.53 |
| JSON | 32 | 0.35 | 14.79 | 4.54 | 3.45 | 8.48 | 2.07 | 521.10 | 554.80 |

An occupied worker makes the incoming queue longer. Multiple simultaneous responses can spend time waiting for the same listener to write. Queue intervals include scheduling, lock and memory costs. They do not establish the cost of a context switch or a language speed difference. The control and traced executable use [identical application data](../../evidence/bench/latency-study-01/summary.json).
