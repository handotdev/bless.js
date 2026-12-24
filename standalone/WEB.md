# Writing server code for Vessel standalone

App code still uses React components, `load`, and API route exports. The compiler bundles server imports and the React DOM server renderer into the executable. At runtime Blood selects a route and calls a warm V8 context. The browser uses the usual Vessel client and hydration snapshot.

Use ordinary `vessel build` and `vessel start --engine node` when an application needs Node-specific capabilities beyond the adapters listed here.

## Request lifecycle

The embedded renderer verifies the pattern Blood selected, imports the matching layouts and page or API once, and creates a fresh `Request` for each call. Page rendering uses the same page tree, data validation, escaping, HTML document, recovery page and data cache as the Node renderer. `Accept: application/vnd.vessel+json` (or the legacy `application/vnd.bless+json`) returns the snapshot for navigation without rendering a document. The React renderer uses `renderToString`. API responses can stream.

Keep visitor data out of module variables. One warm context serves requests by default. With `--workers 8` there are eight independent JS heaps. Module variables persist within a worker and are invisible to other workers. Anonymous cache entries and invalidation are shared across the process. A cached loader gets a headerless request and may use the URL, parameters and signal. Requests with cookies, authorization, nonstandard headers or a no-cache instruction bypass shared entries. A loader that sets headers cannot populate the cache. Concurrent anonymous readers can share a pending public load. Canceling one reader leaves the others running. The standard Vessel invalidation hook clears entries and prevents outstanding loads from repopulating them after a mutation.

A disconnect aborts `request.signal`. A nine-second application deadline returns a 504 before response headers are sent or terminates an active stream. Pass the signal into asynchronous work so it can stop promptly. An ordinary global timer requires `clearTimeout`. A timer or operation that ignores cancellation may continue after its request has ended. Synchronous application code and SQLite statements occupy the JS worker while they run.

```ts
import { setTimeout as pause } from "node:timers/promises"

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? ""
  await pause(5, undefined, { signal: request.signal })
  return Response.json({ id, nonce: crypto.randomUUID() })
}
```

Use `VESSEL_ORIGIN` at runtime to set a trusted public origin behind a proxy. Otherwise the request URL uses HTTP and the validated Host header. Forwarded headers do not determine the origin.

## Web API coverage

This preview implements a subset of the Web platform. The table describes the supported server-side contract. Browser APIs keep their browser behavior.

| Surface | Available in the embedded renderer | Limits |
| --- | --- | --- |
| `URL` | Absolute HTTP and HTTPS URLs, ordinary relative references with a base, ASCII domain names, dotted IPv4, hexadecimal IPv6, port normalization, mutable path, query and hash | No credentials, IDNA conversion, shortened numeric IP forms or writable origin components |
| `URLSearchParams` | Form decoding, repeated keys, `getAll`, mutation, sorting, iteration and updates to the parent URL | No claim of full URL Standard conformance |
| `Headers` | Case-insensitive names, iteration, append, set, delete, `getSetCookie()` and separate Set-Cookie response lines | Invalid names and control bytes are rejected. The host owns framing and `x-bless-*` headers. |
| `Request`, `Response` | Strings, URL-encoded forms via `URLSearchParams`, typed arrays, array buffers, single-use `text()`, `json()`, `bytes()`, `arrayBuffer()`, buffered `clone()`, `Response.json` and `Response.redirect` | Inbound bodies are buffered up to 1 MiB. No multipart form parsing, Blob, File or cloning of streams. |
| `fetch` | Async HTTPS with peer and hostname checks, plain HTTP to `127.0.0.1` or `localhost`, buffered requests and replies, headers and explicit cancellation | HTTP/1.1 only. No proxy, cookie jar, automatic redirects or streamed uploads. Redirects are returned to the caller by default. Pass `redirect: "error"` to reject one. |
| `ReadableStream` | Default reader, `pull`, `start`, `cancel`, async iteration, chunk-count high water mark, controller methods and `desiredSize` | Send `Uint8Array` chunks for HTTP. No BYOB, `tee`, transforms or custom sizing. Push sources must observe `desiredSize`. |
| Text | UTF-8 `TextEncoder`, `encodeInto`, `TextDecoder`, split code points, BOM handling and fatal decoding | UTF-8 only |
| Time and cancellation | `performance.now()`, `setTimeout`, `clearTimeout`, `queueMicrotask`, `AbortController`, `AbortSignal.abort`, `AbortSignal.timeout`, abort listeners and `throwIfAborted` | No interval scheduler or general DOM EventTarget implementation |
| Randomness | `crypto.randomUUID()` and integer typed arrays via `crypto.getRandomValues`, using native random bytes | 65,536 bytes per call. No `crypto.subtle`. |
| Runtime values | Read-only `process.env.KEY` lookup, `process.pid`, `Buffer.byteLength` for UTF-8 and bytes, basic `console` logging | No environment enumeration, Node Buffer type, process management or Node event loop. `NODE_ENV` is production. |

For outbound HTTPS the client reads `/etc/ssl/cert.pem` on macOS or `/etc/ssl/certs/ca-certificates.crt` on Linux. Set `VESSEL_CA_FILE` to use a different trusted PEM bundle. The scratch image needs a certificate mount to use HTTPS. Tests used an isolated local server and temporary CA, including wrong-host and missing-trust failures. Restrict destination URLs in application code. The runtime does not apply your organization’s network policy.

Each worker allows 64 simultaneous fetches. Connect time is bounded at four seconds and the entire operation at eight seconds. A request or response body has a 16 MiB limit. Incoming upstream headers have a separate 64 KiB limit. A worker budgets 64 MiB across buffered fetches. The timer pool has 4,096 slots, including request deadlines. Single host response messages are limited to 16 MiB including headers. Use multiple stream writes for larger API responses. The renderer holds the status until a stream yields the first nonempty chunk. It waits for the transport to drain each write before reading again. A pull source can prepare one extra chunk at the default high water mark. Failure before the first write produces an error page. A later failure truncates the stream.

## Supported Node imports

Use named ESM imports. The compiler selects narrow implementations bundled with Vessel. No external JS modules are loaded by these adapters at serve time.

| Import | Supported calls and restrictions |
| --- | --- |
| `node:crypto` | `randomUUID()` and synchronous `randomBytes(n)` up to 65,536 bytes. The returned typed array supports hex and UTF-8 string conversion. |
| `node:timers/promises` | `setTimeout(ms, value, { signal })` |
| `node:path` | POSIX `dirname(path)` |
| `node:fs` | `mkdirSync(path, { recursive: true, mode })` for an application data directory |
| `node:fs/promises` | `readFile("lib/records.json", "utf8")` and equivalent approved literal UTF-8 text inputs under `app`, `lib`, `public`, `content` or `data`. The compiler checks regular files up to 4 MiB. Dynamic filenames and symlinked or hidden inputs fail the build. |
| `node:sqlite` | Synchronous `DatabaseSync(path, { timeout })`, `exec`, `prepare` with positional `get`, `all` and `run` calls, and `close`. The database lives at the application-selected path. Use `:memory:` only with one worker. Multiple workers need a file and open independent connections. No extension loading or Node addon is required. |

Packaged text is part of the executable. Anyone who owns the file can inspect it. Supply secrets through runtime configuration. The server bundle is trusted application code and can use its authorized filesystem and environment access. Do not load untrusted applications in the same process.

## Observability and verification

`Server-Timing` reports measured stages in milliseconds. `modules` includes waiting for route imports, `load` covers a loader or API handler, `render` covers the React document, and `handler` runs through response setup. Time spent waiting for the network after commitment is outside these measurements. `X-Bless-Cache` reports `none`, `fresh`, `miss`, `coalesced`, `hit` or `bypass`. Optional native tracing receives the internal request identifier, response category, status, measured stage durations and cache decision. Unmeasured durations use `-1`. Framework errors omit exception messages, stack traces, SQL, visitor values and private paths. Application console calls remain the application's responsibility.

From the repository root, run `node --test standalone/tests/web.mjs`. These deterministic tests bundle real React DOM and the embedded renderer into a fresh Node VM realm without Node's Web globals. They use a controlled native bridge to check data isolation, cache invalidation, SSR and navigation, method negotiation, cookies, error recovery, trace privacy, UTF-8, URL handling, adapter arguments, cancellation, deadlines, slow writes and failed streams. This suite checks the JS contract. Use the executable and browser verification separately to test Blood dispatch, V8, real sockets, OS randomness, persistent SQLite and hydration.
