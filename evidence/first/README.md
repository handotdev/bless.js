# First working wire proof

The tiny serial listener in native/src/probe.blood accepts the TCP connection and selects one of three routes. For data or JavaScript it writes a new request to a private Unix socket. tests/first.mjs uses the same in-process React renderer for this and the direct Node control. Each checked detail response does a disk read and includes a new UUID. This is an experiment, separate from the production protocol and benchmark.

After the pinned compiler is installed use `native/blood.sh build bless.probe.main -o bin/probe`, then `NODE_ENV=production npm run first`. The latter saves a fresh run to .work/first/observed.json. The checked-in observed.json is the original run including actual PIDs, sample arrays in milliseconds, Chrome version and checks. See native/probe.json for direct native responses and the missing route that never reached the renderer. Chrome and lsof are required.

An M4 Pro on AC was also doing development work. Fifty measured samples per adapter make the tails noisy. Both clients used new loopback connections, alternated after warm-up. These timings do not compare against the independent, more complex Next.js control.
