# What changes when Blood keeps the listener and swaps the VM?

**Source-only engine experiments.** No alternate engine is in the Vessel distribution. The main [one-file proof](../../VERIFICATION.md) uses QuickJS-NG on all targets. These local processes accept loopback connections only. Use the trusted benchmark and test apps from this repository.

The [script timing experiment](../apple/README.md) found that a different engine could render the React tree faster. HTTP adds an important question. How much of the gain survives the native interface, the real loader, process startup and a complete response?

## What stays the same

The [private builder](build.mjs) copies the production Blood code and C services into a fresh directory. It changes the version string and restricts the host argument to loopback. Blood owns the socket, parser, route table, readiness loop, timeouts and response delivery. The app still calls into the real SQLite library, OS random source, HTTP client, timers and public cache. No change to the release package or extracted app is required.

The builder reads the 100-page release executable. It checks the descriptor, item boundaries and checksum. It uses the production signing and assembly functions from a temporary module. After packaging, it compares every item of the new executable byte by byte. Only the notices and inspection metadata may differ. The script, routes, compressed and uncompressed public files, React renderer, and client code must match. Production files are never overwritten.

The [adapter](adapter.h) is an internal source interface for the functions this application uses. It does not load QuickJS. Calls from native code return an owned handle, with explicit duplication where an asynchronous callback outlives a call. A property setter consumes the value on either outcome. Each VM keeps its handles on its owning worker. Exceptions are transferred back through the enclosing native call. Both ordinary shutdown and startup failure check for leaked handles.

## What differs

- [JavaScriptCore](apple.c) uses the installed macOS framework. Its public C API drains Promise jobs as the call returns. The private build removes the QuickJS job iterator, runtime limits and interrupt code from the temporary worker source. Heap metric output is rejected. JavaScriptCore may use background threads. macOS supplies shared code that does not count toward executable bytes.
- [V8](chromium.cc) uses a static engine archive, a separate static Temporal implementation, the C++ runtime and two platform helper threads. Every application worker owns an isolate, allocator, context and deadline monitor. The thread that owns an isolate calls the microtask checkpoint and pumps pending platform tasks. V8 decides how much work runs inside each checkpoint. Heap constraints and groupings of Promise jobs differ from QuickJS. The experiment does not promise identical resource limits, internationalization, platform task support or recovery from exhaustion.
- In the initial V8 host, entering and leaving JS signals a condition variable each time. A second build, `v8-batch`, changes one compiler define. An atomic depth counter lets one notification start a burst. After 125 ms the monitor requests a deadline check for an active turn or returns to sleep. In both versions the worker itself checks its CPU and elapsed deadlines. The script, HTTP code, libraries, compiler options apart from the define, and profile are compared before scoring. This does not batch HTTP requests.
- A byte array view is copied before its backing pointer can become invalid. The native bridge and public engine APIs add different overheads for conversion, garbage collection, and callbacks. The experiment measures all of that together.
- The normal Blood socket deadline does not stop an unbounded JS loop in the JavaScriptCore test. Only run these trusted fixtures. No alternate executable is offered for application deployment.

## Performance protocol

[The lab driver](compare.mjs) tests direct Node, Blood with Node, the shipped executable with the default worker and with eight workers, and each independent engine variant. It loads the exact release framework into a private project, reconstructs the ordinary application, and requires the same fixture and production client graph as the primary trial. Each variant gets 107 checks before timing. A fresh Chrome context for each server launch checks hydration, the first successful click and navigation with matching visible text and CSS. Chrome is already running at process launch.

Each arm runs first twice, once in forward and once in reverse rotation. Each session starts a production process and records its PID, TCP listener, startup RSS and one-second idle cost. The three timed blocks are fresh SSR at 1 and 32 clients and the JSON API at 32 clients. Each discards 384 requests before collecting 10,000 validated responses. The workload order rotates as well. There is no high-cardinality cache-miss block in this experiment. The driver reuses the [same HTTP implementation](../../../bench/http.mjs) and [raw replay](../../../bench/audit.mjs) as the release trial. The report checks the actual launch arguments, order, process identity, error totals, IDs and the digest of each sample file. The one-round quick check uses 64 discarded and 96 measured responses per case. Keep it separate from the full study.

The difference between the two QuickJS counts measures the impact of the pool without changing any executable bytes. The new engine comparisons hold one application worker constant. Allow each VM to use its own helper threads. The production Node app still uses the normal Node renderer and host APIs. Whole-process RSS includes shared mappings. A rate close to the client limit, background load or a change of scheduling can obscure gains. Use the CPU and tail comparisons alongside throughput.

## Reproduce locally

Use a separate development copy with the [native build inputs](../../VERIFICATION.md), npm install, release artifacts, Chrome and the recorded 100-page executable available. Start in the Vessel root on macOS arm64. The release and every ordinary app build remain independent of these scripts. Reserve several GiB for the optional toolchain and intermediate files.

The first two commands fetch the public VM, Rust tools, target standard library and locked crates. The Rust prefix, Cargo home, download cache and build directories are private to `.work/standalone/v8-evaluate`. The script checks SHA-256 before extraction. It uses the [v158.1.0 archive](https://github.com/denoland/rusty_v8/releases/tag/v158.1.0), its matching C++ headers and [platform bindings](https://github.com/denoland/rusty_v8/blob/v158.1.0/src/binding.cc), [Rust 1.99.0](https://static.rust-lang.org/dist/channel-rust-1.99.0.toml) and `temporal_capi` 0.2.3 with its published lockfile. The final compile is offline.

```sh
sh standalone/lab/hosts/prepare-v8.sh inputs
sh standalone/lab/hosts/prepare-v8.sh deps
sh standalone/lab/hosts/prepare-v8.sh build
sh standalone/lab/hosts/prepare-v8.sh test
```

[The small pilot](pilot.cc) has to complete a Unicode Promise and report an undefined `process` binding. The [first link](../../evidence/bench/early-v8/pilot-01.txt) lacked 258 Temporal symbols. The [first Rust attempt](../../evidence/bench/early-v8/build-01.txt) lacked the allocator and panic handler. A Rust root crate using the standard library supplies both. The Blood linker needs ordinary files in its package. Debug records can include their absolute paths, so the Mac version strips them from the V8 host, signs the new template, then packages and signs the actual apps. The [failed attempts](../../evidence/bench/early-v8/) are separate from the release.

### Mac test cases

Use fresh labels each time. These shell commands exercise the same production pages with a new engine. The JavaScriptCore-only test works without the previous V8 steps.

```sh
for engine in apple v8 v8-batch; do
  node standalone/lab/hosts/build.mjs "host-$engine" "$engine" \
    listening-room dynamic-hello record-shop greetings-full stress || break
  node standalone/lab/hosts/smoke.mjs "check-$engine" "host-$engine" || break
done
node standalone/lab/hosts/compare.mjs my-host-check host-apple host-v8 host-v8-batch --quick
node standalone/lab/hosts/compare.mjs my-host-study host-apple host-v8 host-v8-batch
node standalone/lab/hosts/compare.mjs my-host-study --check
```

The [browser and runtime checks](smoke.mjs) run the original greeting and shop drivers against prebuilt files. Separate runs exercise first-open SQLite races with 32 visitors on eight workers, cancellation, HTTPS to a local peer and a slow consumer. The V8 builds also run the lifecycle suite with its version assertion changed to require the lab engine. Its CPU interruption case cannot run on the JavaScriptCore adapter.

### Linux isolation

The [Linux compiler](linux.mjs) takes Blood IR from the native Mac compiler and links it in the target architecture's Debian compiler container. It reuses the release compiler stage and its dependency checks. The [link script](link-linux.sh) uses SQLite directly. It rejects QuickJS or Node in the link map. The separate [isolation check](clean.mjs) uses the release driver in a private directory. It adds the OS C++ and GCC support libraries to the permitted file types, points to the experimental runtime libraries and requires a loopback-only command in the syscall trace. It retains the empty network namespace, read-only root, separate test clients, relocated binary, PID and browser checks.

On an Apple silicon Mac with Docker Desktop and the Linux [build and observer tools](../../VERIFICATION.md) already prepared, run the following from the project root. The two target names are `arm64` and `x64`. The latter depends on the host's ability to execute amd64 containers.

```sh
arch=arm64
sh standalone/lab/hosts/prepare-linux.sh "$arch" inputs
sh standalone/lab/hosts/prepare-linux.sh "$arch" build
node standalone/lab/hosts/build.mjs "host-$arch" v8-batch "--linux-$arch" \
  record-shop dynamic-hello greetings-full stress
node standalone/lab/hosts/clean.mjs "check-$arch" "host-$arch"
node standalone/lab/hosts/clean.mjs "check-$arch" --check
```

**Keep all lab binaries private.** They use development builds, limited host API coverage and a partial license inventory. They have no automated upstream update or complete third-party notice process. Only source, instructions and observations accompany the handoff. The local Vessel archives contain the verified QuickJS implementation.
