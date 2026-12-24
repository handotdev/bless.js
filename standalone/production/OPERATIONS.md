# Operating a standalone Vessel app

This guide covers the local 0.2.0-alpha.2 executable. Build on a development machine with Node and npm. Deploy the resulting file, its configuration and any persistent data to a [compatible host](../COMPATIBILITY.md). A static export of the website does not run this listener.

## Start and stop

From the repository root, create a local test app in a new directory.

```sh
npm run create:shop -- record-shop
cd record-shop
npm run build -- --standalone
./dist/record-shop --inspect
```

Use an unprivileged account. Pick a private directory on a local writable volume for each instance. Keep the executable separate from the database and from the logs. For a local run from the generated directory, use

```sh
umask 077
mkdir -p "$HOME/.vessel-demo/runout"
state="$HOME/.vessel-demo/runout"
VESSEL_SHOP_DB="$state/shop.sqlite" \
VESSEL_LOG_FILE="$state/events.ndjson" \
VESSEL_METRICS_FILE="$state/workers.ndjson" \
./dist/record-shop --workers 1 --host 127.0.0.1 --port 3000
```

The listener prints `READY` and the bound port. Check a real read before admitting traffic. The shop opens SQLite lazily, so successful startup alone tells you nothing about the data directory. For this app, `curl -fsS http://127.0.0.1:3000/records/blue-hour` should return the detail page. The example's `/api/fixture` and fault routes are for local tests. Keep the demonstration apps private.

- The default host is `127.0.0.1`. The only other option is `0.0.0.0`. Use it only on an isolated network with controlled ingress. There is no inbound TLS or HTTP/2 listener. Terminate HTTPS upstream, validate the public hostname and configure `VESSEL_ORIGIN` to the canonical origin, including `https://`. The shop uses the request protocol to decide when to set the Secure cookie attribute.
- `--port` overrides `PORT`, which defaults to 3000. Port 0 asks the OS to choose a free port. `--workers` overrides `VESSEL_WORKERS`. Start at the default of one and measure CPU, memory and lock contention on your own traffic before scaling to at most 16.
- For outbound HTTPS provide the OS certificate bundle or set `VESSEL_CA_FILE`. Missing system libraries, private directories or external services are deployment dependencies even when the app fits in one file.
- Drain traffic at the proxy first. Send SIGTERM or SIGINT. The Blood listener stops accepting clients and allows up to two seconds for active work before closing remaining sockets. Allow extra time for worker cleanup and queued diagnostics. For a rollback keep the previous executable and a compatible database backup. The [upgrade checks](upgrade.mjs) cover the two shop schemas and private sessions for this release only.

## SQLite

Each worker has its own V8 heap, JavaScript modules and synchronous SQLite connections. Use a local file for shared data. `:memory:` requires one worker. Keep the SQLite file and its WAL and shared memory companions on the same volume. Use a consistent SQLite backup or stop all writers before moving the database. Separate machines need a storage design suitable for sharing data. Process-local public caches also require explicit coordination across processes.

The shop's first write creates a session and a pick in one transaction. An aborted write leaves neither row and sets no cookie. Startup checks `user_version` under a write lock before initializing an empty schema. Existing sessions use a conditional write that checks expiry in the same statement. Duplicate saves are idempotent. The [upgrade test](upgrade.mjs) covers expired sessions, concurrent duplicates and preserved catalog edits.

For your own app, keep `BEGIN` through `COMMIT` or `ROLLBACK` inside **one synchronous turn** on a single connection. Finish all asynchronous work before beginning the transaction. An unfinished transaction is rolled back at the worker boundary. Its continuation cannot safely assume that a database operation is still valid. Close connections you no longer use. The per-worker limits are 32 open databases and 16 idle statements. Only short parameterized statements are eligible for reuse. The bridge clears the bindings first and discards statements on errors and connection close.

`new DatabaseSync(path, { timeout: 1500 })` asks for a lock wait of up to 1,500 ms. The default is zero. The HTTP request also includes execution, queueing and delivery time. A leading literal `PRAGMA journal_mode = WAL` can retry a busy initialization while the connection is in autocommit mode, within the remaining wait budget. An explicit `PRAGMA busy_timeout` selects SQLite's own wait handling. Application SQL, transactions and handler callbacks are never replayed by Vessel. [Native database code](../engine/database.c) · [JavaScript binding](../../packages/blessjs/src/standalone/shims/sqlite.mjs)

An uncaught SQLite busy error in standalone produces a non-cacheable 503 with `Retry-After: 1`. Look for `sqlite_busy`, operation `run` and code 5 on a blocked write. The HTTP outcome alone says `overload`. A failed open can instead report `sqlite`, operation `open` and code 14. Check the configured filename and directory access. Retry only an operation that is safe to repeat. If a connection drops after a write, read the current state before deciding to send it again.

If the database volume fills up, the shop can return a non-cacheable 500. Look for SQLite code 13 on `wal`, `run` or `exec`. Stop admitting writes while you restore free space on the database and temporary volumes. Never delete SQLite's WAL or shared memory files to recover space. Verify an existing private read, then a controlled write and a fresh read. A failed response alone cannot tell you which changes reached disk.

Give logs and traces their own storage budget. If the event writer reports dropped events after a write failure, rotate the log and restart the process after fixing the destination. Verify that a new request ID appears. The [full-volume checks](README.md#check-recovery-when-storage-fills-up) exercise both failures using disposable storage.

### Recover a shop backup

Test the restore on an isolated path before changing the running service. The [recovery drill](backup.mjs) uses a separate client with SQLite's [online backup API](https://sqlite.org/backup.html). For a local practice run, build `local-apps` as in the [checkout instructions](README.md#reproduce-from-a-clean-checkout), then run

```sh
target=$(node -p 'process.platform + "-" + process.arch')
node standalone/production/backup.mjs ".work/p0/local-apps/$target/record-shop"
```

This creates private test files and deletes them on exit. It accepts an executable and never opens your live store. The first snapshot holds a [WAL read transaction](https://sqlite.org/isolation.html) while 32 shoppers remove a pick and eight new shoppers join. The second snapshot includes those changes. Each restored copy must return the private lists from its own point in time, accept new saves and retain them across a worker-count change.

For an actual restore, record the snapshot time and schema version. Keep backups private. They include session identifiers. Drain writers and retain the old database and its companion files together for rollback. Restore the completed backup to a **new directory** with no old WAL files. Check `PRAGMA integrity_check`, `PRAGMA foreign_key_check` and the expected `user_version`. Start the matching executable against the new path on loopback. Verify a known private list, a separate empty session and a write across a restart before moving traffic. Account for later changes that the chosen snapshot omits, including expired or revoked access.

## Diagnose a request

The public `X-Vessel-Request-Id` is a decimal 64-bit identifier. Keep it as text. It changes for each exchange, including requests that reuse one connection. It is public diagnostic data. Keep authorization and identity checks independent of it.

From the **framework checkout**, read a snapshot of the local files with Node. No Node installation is needed on the serving machine. Replace the example number with the response header value.

```sh
state="$HOME/.vessel-demo/runout"
npm run --silent report:production -- "$state/events.ndjson" \
  --id 123456789 --metrics "$state/workers.ndjson"
```

Omit `--id` for totals. To investigate latency, set `VESSEL_TRACE_FILE` to a separate private file **before** starting the app, then supply `--trace /path/to/spans.ndjson` with the ID. The command reports at most four matching records and counts any extras. Exit codes are 0 for a clean read, 1 for invalid arguments or inaccessible inputs, 2 for no match and 3 for malformed, oversized or incomplete lines. The last case takes precedence. An active writer can leave a partial final line in a snapshot. Retry after a flush.

| Signal | Interpretation |
| --- | --- |
| `http` | Wire status, outcome and elapsed microseconds. Status 0 can mean the client left before a status was sent. A completed delivery can still carry an application error. |
| `error` | Worker, failure phase, category and, where applicable, SQLite operation and numeric extended result code. For example, the [fault fixture](evidence/checks/darwin-arm64/faults.json) records 2067 for a deliberate uniqueness violation. |
| Trace | Per-request timings in milliseconds. Worker traces exclude requests handled entirely by the listener. After response commitment a stream failure can retain the original status. Check the HTTP outcome too. |
| `latestByWorker` | Heap usage, queues, active work, timers, fetches, failures, timeouts and database counters. Inspect growth over time. A queue peak covers the interval since the previous sample. |
| `latestProcess` | Current bytes reserved for uploads, worker inputs and responses, plus cumulative capacity refusals and lost diagnostic events. Every worker sees the same process counters. Count them once. |

Without an event file the runtime emits at most 16 fault notices per worker per second to stderr. With `VESSEL_LOG_FILE` it queues up to 1,024 events for a writer thread. A full queue drops events. The writer stops appending at 64 MiB or on a failed write. Monitor `droppedEvents` and stderr and rotate to a fresh file on restart. Logs are best effort and cannot serve as a durable audit trail. The event schema omits raw URLs, credentials, request bodies, SQL and exception text. Explicit application logging, debug mode and traces are separate. Keep debug mode disabled in production.

Metrics are sampled about every five seconds and at worker shutdown. Trace and metrics files have **no automatic rotation or size cap**. Keep an external disk budget, collect a bounded trace and rotate between processes. Use distinct paths per instance and per signal. New files request mode 0600. Existing files retain their permissions. Use a private parent directory and regular files. Symlink destinations are rejected. A bad event log path prevents startup. Check for warnings and actual file output for optional traces and metrics.

## Limits and failure handling

| Resource | Standalone behavior |
| --- | --- |
| Connections | Up to 256 simultaneous clients. One active dispatch per connection. Excess clients get a best-effort 503 and close. |
| Incoming request | 16 KiB header section, 8 KiB target, 1 MiB decoded body. Limit violations can produce 431, 414 or 413 before dispatch. |
| Payload memory | Separate process budgets of 64 MiB each for uploads, worker inputs and retained responses. The outgoing queue also has a 64 MiB limit. Each worker input queue admits up to 256 messages and 32 MiB. These budgets exclude V8 heaps, native allocations and OS buffers. |
| Deadlines | A 10-second stage deadline and 60-second exchange limit bound slow clients and delivery. Before commitment a stalled incoming request can get 408 and a stalled handler 504. After commitment the listener closes the stream. |
| Failures | Unexpected application exceptions produce sanitized, non-cacheable errors. An intentional API response remains under the application's control. On sustained 503s, inspect `capacityRefusals`, queue peaks, bytes reserved and `dbBusy` before changing worker counts. |

[Protocol checks](http.mjs) · [Capacity checks](capacity.mjs) · [Fault and rollback checks](faults.mjs) · [Production results](README.md)
