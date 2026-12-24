# Vessel production readiness

This work targets the standalone server. Development still uses the Node toolchain. Tests run on loopback or in local containers. The public site, distribution channels and adoption work are separate.

## Release checks

| Area | Test | Pass condition |
| --- | --- | --- |
| SQLite | Run many fresh starts with eight workers and simultaneous private saves, then restart with the existing file. Repeat with readers, writers and a competing SQLite connection. | Every acknowledged change survives, sessions stay isolated, the database passes integrity and foreign key checks, contention has a bounded and distinguishable outcome, and injected failures leave no partial mutation. |
| HTTP | Exercise the compiled Blood listener with HTTP/1.1, keep-alive, partial reads, cancellation, slow peers, overload, timeouts and shutdown. Check SSR, API, stream, static and error replies. | Reject invalid input consistently before dispatch. Bound memory, request lifetime and work. Preserve valid framing, release resources on every exit, allow recovery and drain cleanly. |
| Error handling | Inject application, rendering, database and timeout failures. Match responses to structured diagnostics and counters. | Safe public errors, stable correlation, no request bodies, session values, query strings, private paths, SQL or exception text in default runtime diagnostics. |
| Package compatibility | Compare supported Node API calls with Node and run real pinned npm packages in an installed app with SSR and hydration. | Matching observed behavior on supported calls. Actionable diagnostics for incompatible imports. Server code stays out of browser bundles. |
| Deployment | Build the current SDK, create new apps, copy executables to isolated runtime directories and run the suite on each target. Prepare a self-contained x64 verification kit. | No Node or application tree needed for serving. Test macOS ARM64, Linux ARM64 and translated Linux x64 separately. Require an independent native Linux x64 result before claiming native coverage. |
| Regression | Re-run existing checkout and standalone tests, reproducibility checks, sustained load and matched latency runs. | Preserve functional and packaging guarantees. Record exact inputs, failures, latencies, resource trends and limits. Avoid cross-hardware comparisons. |

Historical alpha.1 results retain their original binaries and inputs. An old failed run stays visible even if a newer candidate passes. A repeated successful run alone cannot identify a past error that lacked a SQLite result code.
