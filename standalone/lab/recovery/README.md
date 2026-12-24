# Changing adapters with saved data

This test asks whether the same shop can keep its private lists while moving between direct Node, Blood with Node and the standalone executable. It uses one server at a time, one fresh SQLite database per target and 32 distinct cookie jars.

The [Mac sequence](../../vessel/handover.mjs) records every ordered list after each stage. Two stages stop the standalone child with SIGKILL immediately after the server acknowledges a batch of changes. The next adapter has to reopen the data while the write-ahead log is still present. The test includes guest reads, API results, HTML snapshots and SQLite integrity and foreign-key checks. It does not simulate power loss or damage to the database.

The [Linux runner](run.mjs) uses the same sequence and compares the count and digest of every list at each stage. The disposable image contains Node for installation and the other two adapters. This is separate from [one-file deployment isolation](../../vessel/VERIFICATION.md#file-and-process-evidence). The root filesystem and input mount are read-only. The unprivileged test user can create builds, caches and test data under a temporary directory. The guest has only loopback networking.

## Recorded results

| Target | Stops with SIGKILL | Reads | Writes | Visitors | Final picks | Foreign key violations |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Mac arm64](../../evidence/vessel/database/handover-mac-01.json) | 2 | 792 | 336 | 32 | 144 | 0 |
| [Linux arm64](../../evidence/vessel/database/handover-linux-01/linux-arm64.json) | 2 | 792 | 336 | 32 | 144 | 0 |
| [Linux x64 via Rosetta](../../evidence/vessel/database/handover-linux-01/linux-x64.json) | 2 | 792 | 336 | 32 | 144 | 0 |

Direct Node recovered from a forced stop of the eight-worker executable. Blood with Node recovered from the one-worker executable. All eight stages per target matched the expected list contents and order. The test preserved the database, write-ahead log and shared memory files in the same directory.

Check the saved runs without starting a server.

```sh
node standalone/vessel/handover.mjs handover-mac-01 --check
node standalone/lab/recovery/run.mjs handover-linux-01 all --check
```

## Repeat

From the checkout root, print the generated test without running Docker.

```sh
node standalone/lab/recovery/run.mjs --source
```

To repeat on the development Mac, first run the [Linux developer installation checks](../../vessel/VERIFICATION.md#repeat-the-live-tests) to populate the pinned package cache. Use a fresh label.

```sh
node standalone/lab/recovery/run.mjs trial-recovery all
node standalone/lab/recovery/run.mjs trial-recovery all --check
```
