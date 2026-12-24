# Vessel website with the standalone results

[Desktop comparison](../../evidence/vessel/site/website-01/screens/rate-1360.png) · [Phone comparison](../../evidence/vessel/site/website-01/screens/time-390.png) · [Interactive report](../../frameworks/results.html) · [App verification](../../evidence/vessel/site/website-01/receipt.json)

Run the website, report and matching starter download from one local executable. The [original packaged landing](../../artifacts/vessel/) documents the earlier Node-rendered measurements. This separate website uses the same SDK and [frozen design](../../vessel/landing-lock.json) with updated charts and guides. No public deployment is required.

## Open the site

On an Apple silicon Mac, from the checkout root, run

```sh
./standalone/artifacts/website/darwin-arm64/vessel-site --host 127.0.0.1 --port 3000
```

The [Linux arm64](../../artifacts/website/linux-arm64/vessel-site) and [Linux x64](../../artifacts/website/linux-x64/vessel-site) executables take the same flags. Check the [hashes](../../artifacts/website/SHA256SUMS) and [system libraries](../../COMPATIBILITY.md#choose-a-target) before copying a binary. Keep the preview on loopback.

- Open [Vessel](http://127.0.0.1:3000/). Select **Terminal** and choose **Download starter** to see how to create an app in a separate directory.
- Under [Benchmarks](http://127.0.0.1:3000/#table), switch between **Throughput** and **Timings**. Choose any row label to open its detailed comparison. The build replay shows saved median durations.
- Read [how we tested](http://127.0.0.1:3000/benchmarks). Open [all 17 studies](http://127.0.0.1:3000/results.html#http-ssr-32/rate/next) for per-round results, additional frameworks, the direct Node control, single-worker defaults and tuned configurations.

## Make an editable copy

Use a new directory. The installer needs the [workspace setup](../../../START-HERE.md#starting-from-a-fresh-checkout), local release and benchmark evidence, Node 22.18+, npm 10+, tar and Python 3. It uses Python to recreate the small example ZIP with the Vessel imports. The installed site is an ordinary TypeScript project.

```sh
node standalone/examples/website/create.mjs vessel-site
cd vessel-site
npm run dev
```

See the generated [app instructions](Project.md) to build your own executable. The [installer](create.mjs) also supports `--offline` with the populated project npm cache and `--no-install` for a source-only copy. It rejects existing directories. The small table uses the [same inputs](data.mjs) as the offline report. It exposes the sample ranges and source hashes at `/benchmarks.json`. The full report loads when a link opens it.

## Verification

Both [builds](check.mjs) for each of the three targets produced identical bytes. The [HTTP driver](guest.mjs) opened the renamed file with an empty working directory and an unusable executable search path. All three served fresh HTML, navigation data, docs, the measurement JSON, the full chart in plain and gzip encodings and the exact starter archive. Linux tests used Node as a separate verifier in offline development images with the application mounted read-only. See [the scratch tests](../../vessel/VERIFICATION.md) for deployment isolation. Linux x64 ran through Rosetta.

[Chrome](browser.mjs) checked the Mac executable at 320, 390, 768, 920, 1024 and 1360 pixels. Each view exercised both tables, the keyboard, downloads or chart links and the guide. All 24 automated accessibility scans of the two themes and two documentation pages returned no violations. The separate checks cover reduced motion, actual build replay and server rendering with JavaScript disabled. These tests do not replace manual assistive technology testing.

From an installed workspace, replay the receipt without a running browser or Docker daemon.

```sh
node standalone/examples/website/check.mjs website-01 --check
```

For a live repeat on an Apple silicon development Mac with Chrome, [the cached Linux test images](../../vessel/VERIFICATION.md) and starter dependencies, replace `website-01 --check` with `my-website-test --run`. The repeat writes a new evidence directory and leaves the supplied website executables untouched.
