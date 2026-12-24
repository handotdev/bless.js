# Worker notifications on Linux arm64

[Design and commands](README.md) · [Run record](../../evidence/bench/wake-study-01/run.json) · [Full results](../../evidence/bench/wake-study-01/summary.json) · [Regression tests](../../evidence/vessel/wake/wake-check-01.json)

One native arm64 VM on the same Mac, 20 interleaved rounds, 10,000 requests per block and 6,000,000 total. Zero failed timed requests. Median guest CPU utilization during blocks was 8.8%. Host utilization averaged 19.7% over the experiment. Each program runs one rendering worker. The alternate hosts are experimental.

## How much did each change help?

These are median paired changes from the shipping executable. Higher throughput, lower p95 and lower CPU are better. The counts refer to fresh React HTML. A static request does not use the worker, so fluctuations in SVG rate show how much can change even outside the code under study. The Node comparison changes the renderer and listener together.

| Change | Clients | HTML rate | Faster | Lower p95 | p95 change | CPU/req | JSON rate | SVG rate |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Counter | 1 | +1.0% | 11/20 | 9/20 | +2.6% | 0.0% | +0.9% | -0.2% |
| Counter | 32 | +0.2% | 10/20 | 11/20 | -0.6% | -1.3% | -1.4% | -0.6% |
| Condition | 1 | +0.8% | 12/20 | 7/20 | +1.2% | -0.8% | +1.2% | +2.1% |
| Condition | 32 | -2.1% | 6/20 | 6/20 | +3.3% | 0.0% | +1.3% | +1.0% |
| Both | 1 | -1.8% | 8/20 | 6/20 | +2.0% | +0.8% | +2.9% | -1.4% |
| Both | 32 | +3.1% | 13/20 | 11/20 | -2.2% | -2.9% | -2.0% | +1.8% |
| Direct Node | 1 | +8.6% | 16/20 | 14/20 | -4.2% | +22.9% | +5.4% | -20.3% |
| Direct Node | 32 | -38.9% | 0/20 | 0/20 | +70.6% | +39.7% | -28.6% | +9.5% |

A counter changes only the notification descriptor. The second column below uses the ordinary queue. The third compares the two experiments that use a condition variable when there is no native I/O or deadline. Each number is a paired change in fresh HTML throughput.

| Change | Ordinary notification | With condition variable |
| --- | --- | --- |
| Counter vs pipe, 1 client | +1.0% | -2.2% |
| Counter vs pipe, 32 clients | +0.2% | +1.2% |

## How stable was the one-client result?

Each cell except the last is a paired change in React HTML throughput versus the release. Earlier and later use only pairs where the alternative ran before or after the release in the same round. The range recomputes the median after dropping one complete round at a time. These partitions are sensitivity checks on measurements from a single machine.

| Change | First half | Last half | Earlier | Later | Drop any one round | p99 change |
| --- | --- | --- | --- | --- | --- | --- |
| Counter | +3.2% | -2.6% | -1.8% | +1.8% | +0.5% to +1.4% | +6.0% |
| Condition | +0.5% | +1.7% | +0.8% | +1.6% | +0.8% to +0.9% | +1.2% |
| Both | -1.8% | -1.8% | -2.3% | -0.4% | -2.1% to -1.6% | +0.9% |
| Direct Node | +8.7% | +8.0% | +5.9% | +10.4% | +7.9% to +9.3% | +16.3% |

## All six workloads

Each absolute number is the median of the corresponding block statistics. Guest process accounting has a 10.0 ms tick, equivalent to 1.00 µs per request at this block size. Small CPU changes should be read accordingly.

| Work | Clients | Server | Requests/s | p50 ms | p95 ms | p99 ms | CPU µs/response | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| React HTML | 1 | Release | 8,354 | 0.106 | 0.126 | 0.147 | 60.0 | 45.7 |
| React HTML | 1 | Counter | 8,380 | 0.107 | 0.129 | 0.146 | 60.0 | 45.3 |
| React HTML | 1 | Condition | 8,487 | 0.106 | 0.126 | 0.151 | 59.5 | 46.0 |
| React HTML | 1 | Both | 8,295 | 0.106 | 0.127 | 0.152 | 60.0 | 45.8 |
| React HTML | 1 | Direct Node | 8,842 | 0.096 | 0.123 | 0.172 | 73.0 | 174.2 |
| React HTML | 32 | Release | 42,356 | 0.695 | 1.206 | 1.650 | 37.0 | 46.1 |
| React HTML | 32 | Counter | 42,096 | 0.689 | 1.188 | 1.688 | 37.0 | 46.0 |
| React HTML | 32 | Condition | 41,489 | 0.697 | 1.189 | 1.655 | 37.0 | 45.9 |
| React HTML | 32 | Both | 43,035 | 0.681 | 1.146 | 1.628 | 36.5 | 46.3 |
| React HTML | 32 | Direct Node | 24,898 | 1.103 | 2.066 | 2.898 | 51.0 | 173.7 |
| JSON | 1 | Release | 9,844 | 0.093 | 0.110 | 0.121 | 44.0 | 45.8 |
| JSON | 1 | Counter | 9,947 | 0.092 | 0.112 | 0.123 | 43.0 | 45.6 |
| JSON | 1 | Condition | 9,954 | 0.092 | 0.110 | 0.121 | 44.0 | 45.7 |
| JSON | 1 | Both | 9,974 | 0.092 | 0.109 | 0.120 | 43.0 | 45.9 |
| JSON | 1 | Direct Node | 10,503 | 0.083 | 0.103 | 0.129 | 58.0 | 175.0 |
| JSON | 32 | Release | 56,084 | 0.500 | 1.012 | 1.224 | 23.0 | 45.8 |
| JSON | 32 | Counter | 54,433 | 0.524 | 1.050 | 1.258 | 23.0 | 45.2 |
| JSON | 32 | Condition | 56,241 | 0.505 | 1.015 | 1.232 | 22.0 | 45.4 |
| JSON | 32 | Both | 54,407 | 0.520 | 1.048 | 1.269 | 22.0 | 45.5 |
| JSON | 32 | Direct Node | 40,335 | 0.642 | 1.402 | 2.140 | 36.5 | 176.1 |
| SVG | 1 | Release | 18,484 | 0.050 | 0.057 | 0.064 | 12.0 | 43.6 |
| SVG | 1 | Counter | 18,423 | 0.050 | 0.059 | 0.066 | 11.0 | 43.1 |
| SVG | 1 | Condition | 18,577 | 0.050 | 0.057 | 0.063 | 12.0 | 43.2 |
| SVG | 1 | Both | 18,339 | 0.050 | 0.059 | 0.067 | 12.0 | 43.2 |
| SVG | 1 | Direct Node | 14,609 | 0.063 | 0.072 | 0.086 | 29.0 | 166.3 |
| SVG | 32 | Release | 64,710 | 0.459 | 0.844 | 1.089 | 6.0 | 43.6 |
| SVG | 32 | Counter | 64,134 | 0.460 | 0.844 | 1.101 | 6.0 | 43.1 |
| SVG | 32 | Condition | 65,169 | 0.459 | 0.838 | 1.085 | 6.0 | 43.3 |
| SVG | 32 | Both | 64,557 | 0.463 | 0.834 | 1.059 | 6.0 | 43.2 |
| SVG | 32 | Direct Node | 70,795 | 0.413 | 0.788 | 1.030 | 14.0 | 168.9 |

The shipping executable matched the original [Linux study](../../evidence/bench/vessel-linux-01/summary.json) byte for byte. The payload hash shared by all four Blood hosts was b40b799835e2f6b5db5a2602e026f9bb6110c9c3b3ceb7998e0205ee47867952.

Run `node standalone/lab/wake/run.mjs wake-study-01 --check` to verify the samples, then `node standalone/lab/wake/compare.mjs --check` to check these tables.
