# Memory under repeated shop traffic

[Run the shop](../START-HERE.md) · [Paced 30-minute tests](ENDURANCE.md) · [Verification](VERIFICATION.md)

Each run follows one process and the same 32 private shopping sessions throughout. Across the runs, **3,276,800 mixed requests** included **327,680 changes to saved records**. The checks verified every list after a restart and inspected the database with a separate SQLite connection. Each run uses the identical macOS arm64 `record-shop` executable.

![Process RSS and used V8 heap as the same workers handle more requests](memory.svg)

## Process memory

The first reading follows session creation. Peak is the largest sample at a block boundary. Loaded is the reading after the final session check. Idle is the reading after the last pause with connections still open on the client. Memory values are in MiB. The queue column is the largest recorded worker queue.

| Run | Requests | First | Peak | Loaded | Idle | Descriptors | Peak used heap, one worker | Queue |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [8 workers](../evidence/vessel/retention/retained-study-01/summary.json) | 1,638,400 | 58.7 | 377.8 | 277.3 | 277.3 | 81–81 | 29.2 | 0 |
| [1 worker](../evidence/vessel/retention/retained-single-01/summary.json) | 1,638,400 | 31.8 | 84.2 | 72.8 | 72.8 | 46–46 | 15.4 | 0 |

The following medians are from successive eighths of each run. The column headings give the endpoint of each interval.

| Resident MiB | 12.5% | 25% | 37.5% | 50% | 62.5% | 75% | 87.5% | 100% |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [8 workers](../evidence/vessel/retention/retained-study-01/summary.json) | 188.8 | 319.4 | 375.4 | 376.4 | 275.8 | 276.4 | 276.9 | 277.1 |
| [1 worker](../evidence/vessel/retention/retained-single-01/summary.json) | 82.4 | 71.4 | 72.3 | 72.5 | 72.6 | 72.6 | 72.7 | 72.6 |

## Latency during the run

The first and last quarters use the median of their block p95 values. Peak p95 is the slowest block by that measure. The other columns count individual slow responses and identify the longest one by route type and block number. The 500 ms count is included in the 100 ms count. These runs exercise the app continuously within each block. Timing and heap samples alone cannot identify a garbage collection pause.

| Run | First p95 ms | Last p95 ms | Peak p95 ms | ≥100 ms | ≥500 ms | Worst ms | Route · block |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [8 workers](../evidence/vessel/retention/retained-study-01/summary.json) | 2.95 | 3.09 | 4.59 | 0 | 0 | 63.77 | pick · 133 |
| [1 worker](../evidence/vessel/retention/retained-single-01/summary.json) | 2.06 | 2.08 | 2.99 | 0 | 0 | 21.49 | pick · 111 |

## Worker memory

Internal counts include setup and checks, and can exclude static responses. The largest fall compares a sampled peak to a later sample of used JS heap in the same worker. A separate count includes adjacent readings that fell by at least one MiB. A fall in used heap need not return resident pages to the OS.

| Workers / ordinal | Served | Samples | Peak MiB | Largest fall MiB | Falls ≥1 MiB |
| --- | --- | --- | --- | --- | --- |
| 8 / 1 | 184,333 | 16 | 29.2 | 23.5 | 3 |
| 8 / 2 | 184,333 | 16 | 27.8 | 21.8 | 4 |
| 8 / 3 | 184,332 | 16 | 24.2 | 18.2 | 3 |
| 8 / 4 | 184,332 | 16 | 26.5 | 21.4 | 4 |
| 8 / 5 | 184,332 | 16 | 27.9 | 23.9 | 2 |
| 8 / 6 | 184,332 | 16 | 24.2 | 19.9 | 3 |
| 8 / 7 | 184,332 | 16 | 26.4 | 21.8 | 3 |
| 8 / 8 | 184,332 | 16 | 25.4 | 19.0 | 3 |
| 1 / 1 | 1,474,658 | 21 | 15.4 | 8.1 | 6 |

[Traffic and audit](retention.mjs) · [Chart source](memory.mjs). Resident memory includes SQLite, stacks, code and the embedded engine. Each block has 10,240 requests. The observer pauses to write the traces between blocks. Samples can miss peaks. The graph follows request progress, so two readings can have the same horizontal position during the final pause. These finite tests measure sampled behavior in these workloads and cannot establish a memory ceiling.

Reproduce the raw tests on a Mac from the repository root with two fresh run names.

```sh
node standalone/vessel/retention.mjs memory-one study 1
node standalone/vessel/retention.mjs memory-one --check
node standalone/vessel/retention.mjs memory-eight study 8
node standalone/vessel/retention.mjs memory-eight --check
```

Verify the saved traces and both outputs here with `node standalone/vessel/memory.mjs --check`.
