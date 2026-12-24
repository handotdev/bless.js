# Where does the request time go?

[Scorecard](SCORECARD.md) · [Framework comparisons](results.html) · [Engine and build experiments](EXPERIMENTS.md)

In the Linux VM at one client, Vessel spent **10.5 µs less** in the reported handler and **19.9 µs more** outside it compared with direct Node. The full request took 9.2 µs more. With 32 clients the full request took 430.1 µs less and the server used 16.5 µs less CPU time per response.

**Read all times in microseconds.** These are 1,320,000 complete, uncached HTML requests to a real React page, drawn from the single-driver [Mac arm64 study](../evidence/bench/vessel-direct-01/summary.json) (10 rounds) and [Linux arm64 study](../evidence/bench/vessel-linux-01/summary.json) (12 rounds). Every row uses one JS worker. The app has 100 pages. The Linux guest runs on the same Mac.

## What the visitor waited for

First byte and end measure elapsed time in the client. The handler records its own duration in `Server-Timing`. **Outside** is the remaining time on each individual request, including any time queued, both sides of the connection, unmeasured native steps and work in the load client. It cannot isolate the cost of a thread switch or socket. CPU/req is the CPU time of the entire server process tree divided by responses. It excludes the load client and can overlap with other requests.

| Host | Clients | Server | Req/s | First byte | End | Handler | Outside | CPU/req |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Mac arm64 | 1 | Vessel | 12,359 | 60.5 | 69.3 | 17.0 | 51.7 | 43.7 |
| Mac arm64 | 1 | Direct Node | 11,502 | 60.8 | 70.7 | 22.0 | 47.7 | 59.2 |
| Mac arm64 | 1 | Blood + Node | 10,198 | 73.2 | 82.5 | 22.0 | 60.5 | 70.3 |
| Mac arm64 | 32 | Vessel | 32,996 | 875.0 | 882.6 | 16.0 | 865.8 | 41.2 |
| Mac arm64 | 32 | Direct Node | 26,263 | 1,068.8 | 1,077.3 | 19.0 | 1,056.9 | 52.4 |
| Mac arm64 | 32 | Blood + Node | 27,632 | 1,012.8 | 1,021.2 | 20.0 | 999.6 | 63.7 |
| Linux arm64 | 1 | Vessel | 8,266 | 99.2 | 107.2 | 19.0 | 88.3 | 61.0 |
| Linux arm64 | 1 | Direct Node | 8,756 | 88.5 | 97.9 | 29.5 | 67.9 | 75.5 |
| Linux arm64 | 1 | Blood + Node | 6,777 | 122.9 | 131.1 | 29.0 | 101.6 | 99.0 |
| Linux arm64 | 32 | Vessel | 42,130 | 684.6 | 689.5 | 15.0 | 673.9 | 37.0 |
| Linux arm64 | 32 | Direct Node | 24,595 | 1,130.1 | 1,137.3 | 21.0 | 1,114.8 | 53.0 |
| Linux arm64 | 32 | Blood + Node | 23,428 | 1,156.4 | 1,163.2 | 23.0 | 1,139.3 | 72.0 |

## Compare the same round

Each Δ subtracts the comparison server from Vessel within that round. A negative value means Vessel used less time. The count is how often Vessel had a shorter median client completion time. Take the median of those differences only after pairing each round.

| Host | Clients | Relative to | Handler Δ | Outside Δ | End Δ | End lower | CPU Δ |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Mac arm64 | 1 | Direct Node | -5.0 | 3.9 | -1.4 | 8/10 | -15.7 |
| Mac arm64 | 1 | Blood + Node | -5.0 | -9.0 | -14.1 | 10/10 | -27.3 |
| Mac arm64 | 32 | Direct Node | -3.0 | -197.5 | -200.4 | 10/10 | -10.8 |
| Mac arm64 | 32 | Blood + Node | -3.0 | -141.3 | -146.1 | 10/10 | -22.3 |
| Linux arm64 | 1 | Direct Node | -10.5 | 19.9 | 9.2 | 0/12 | -15.0 |
| Linux arm64 | 1 | Blood + Node | -9.5 | -13.3 | -23.4 | 12/12 | -38.0 |
| Linux arm64 | 32 | Direct Node | -6.0 | -423.8 | -430.1 | 12/12 | -16.5 |
| Linux arm64 | 32 | Blood + Node | -7.5 | -476.7 | -484.7 | 12/12 | -34.5 |

## What the handler measured

The [Node handler](../../packages/blessjs/src/runtime.mjs) starts before route selection. Its setup clock includes preparing a Request and loading the route modules together. When Blood forwards to Node, the listener also routes and transfers the request before that clock. The [standalone handler](../../packages/blessjs/src/standalone/renderer.mjs) starts after Blood dispatches to the worker. Its module timer starts after request construction. Setup is therefore a different span in the two implementations. Both render clocks include React and HTML assembly. Vessel can reuse a prepared document structure. Neither render clock includes sending the finished response.

| Host | Clients | Server | Setup | Load | React + HTML | Handler p95 | Outside p95 | End p95 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Mac arm64 | 1 | Vessel | 0.0 | 6.0 | 9.0 | 21.0 | 66.5 | 86.7 |
| Mac arm64 | 1 | Direct Node | 5.0 | 5.0 | 9.0 | 31.0 | 67.1 | 97.1 |
| Mac arm64 | 1 | Blood + Node | 5.0 | 5.0 | 9.0 | 33.0 | 84.1 | 117.6 |
| Mac arm64 | 32 | Vessel | 0.0 | 5.0 | 8.5 | 20.5 | 1,622.6 | 1,638.8 |
| Mac arm64 | 32 | Direct Node | 4.0 | 5.0 | 8.0 | 28.0 | 1,990.5 | 2,013.2 |
| Mac arm64 | 32 | Blood + Node | 4.0 | 5.0 | 8.0 | 30.5 | 1,959.1 | 1,981.9 |
| Linux arm64 | 1 | Vessel | 0.0 | 6.0 | 9.0 | 27.5 | 103.2 | 129.0 |
| Linux arm64 | 1 | Direct Node | 8.0 | 6.0 | 10.0 | 41.0 | 83.1 | 123.0 |
| Linux arm64 | 1 | Blood + Node | 7.0 | 6.0 | 10.0 | 42.0 | 122.4 | 162.4 |
| Linux arm64 | 32 | Vessel | 0.0 | 5.0 | 8.0 | 20.5 | 1,170.6 | 1,189.7 |
| Linux arm64 | 32 | Direct Node | 4.0 | 5.0 | 8.0 | 32.0 | 2,049.1 | 2,077.1 |
| Linux arm64 | 32 | Blood + Node | 5.0 | 5.5 | 9.0 | 34.0 | 2,188.8 | 2,214.4 |

Every percentile is calculated inside a block and then aggregated across rounds by median. Quantiles cannot be added. The handler fields are rounded to 1 µs, so a zero can represent less than half a microsecond. A busy worker, renderer, transport or client can contribute to end-to-end delay. Read throughput together with CPU consumption before attributing a difference to the JavaScript engine.

[Replay script](phases.mjs) · `node standalone/frameworks/phases.mjs --check` verifies the raw hashes, replays the per-request phases and compares this file. The full benchmark verifier checks bodies, application hashes, process accounting, fresh values and sample order.
