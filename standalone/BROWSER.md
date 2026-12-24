# Browser and HTTP verification

These commands replay the compact build. For the Vessel SDK use [current validation](vessel/VERIFICATION.md). The [Vessel drivers](vessel/drivers.mjs) reuse the React and HTTP assertions below.

Run these drivers from the repository root with the locked dev dependencies, Node 22.18 or later and a local Google Chrome installation. Playwright starts isolated, headless Chrome profiles. All test services bind to loopback. The driver and the application are separate processes.

## Run the three applications

```sh
node standalone/tests/browser.mjs --hello --out=.work/hello.json
node standalone/tests/browser.mjs --out=.work/greetings.json
node standalone/tests/shop.mjs --out=.work/shop.json
```

The default engine is `standalone`. Append `--engine=node` or `--engine=blood` for the two existing production controls. The latter uses the original Blood listener and Node renderer. Give each run its own output file. A failed assertion exits nonzero. Check `passed`, `checks` and any `skipped` entries in the JSON.

Each local build uses a disposable app under `.work`. The driver scans every public build artifact for private markers. For standalone it copies the executable to a different name in a read-only directory, deletes the disposable app, and starts the copy with an empty PATH from a separate empty directory. The driver checks the engine header, build ID, unchanged executable digest, clean working directory and graceful termination. This is a relocation and behavior test. Proving what the process loaded or accessed requires separate OS-level inspection and isolation.

* `--hello` uses the [original hello route](tests/fixture/app/hello/%5Bname%5D/page.tsx) with its shared layout and form. It checks randomized Unicode input, escaped text including a closing script tag with JavaScript disabled, fresh server UUIDs, navigation JSON, HEAD and the React button retaining its initial UUID.
* The full greetings fixture also tests an [instrumented loader](tests/fixture/app/probe/%5Bname%5D/page.tsx) that invokes the same hello loader. A separate loopback HTTP service assigns a unique ticket to each invocation. The test checks that hydration and a lazy button click leave the count at one, then checks new tickets on history navigation. This counter applies to the wrapper. The bare hello route remains unchanged. Server-side `jsesc@3.1.0` and lazy client-side `ms@2.1.3` have observable outputs. The test also checks nested layout state, route precedence, errors, redirects, independent concurrent requests, multiple cookies, a large POST and byte-for-byte delivery of a generated 2,097,253-byte asset. One stream must send bytes while its upstream is blocked. Another request disconnects and must cancel the upstream fetch.
* The shop uses the [existing application](../examples/shop) unchanged. It verifies mobile browsing without JavaScript, covers, fonts, CSS, two independent Chrome customers, save and remove operations, personalized HTML and JSON, keyboard filtering, history and interruption of a slow navigation. A test edit checks cache invalidation and restores the title. The driver stops the process, opens the external database read-only with the driver's SQLite implementation, runs an integrity check and verifies both sessions again after restart. It also tests a fresh database and failed writes to a read-only directory. Run as an unprivileged user for the permission test. Root gets an invalid directory check and an explicit skip instead.

## Verify the packaged build

Point `--workspace` at a separately installed starter containing the locally packed distribution. The driver builds under its `.work` with its installed CLI and dependencies. The full greetings fixture requires `jsesc@3.1.0` and `ms@2.1.3` to resolve from this workspace. Those versions are already in the locked dependency tree. Use `--cli` to override the path to `bless.mjs`.

```sh
node standalone/tests/browser.mjs --workspace="$STARTER" --keep --out=.work/packed-greetings.json
node standalone/tests/shop.mjs --workspace="$STARTER" --keep --out=.work/packed-shop.json
```

`--keep` prints and preserves the scratch directory containing the renamed executable and any test data. To supply an independently built executable, prepare the source under an installed workspace, then run its CLI. The preparation step creates a new directory and writes the app inputs only. It requires an existing parent and performs no installation.

```sh
node standalone/tests/browser.mjs --prepare="$STARTER/greetings"
(cd "$STARTER/greetings" && node ../node_modules/blessjs/bin/bless.mjs build --standalone)
node standalone/tests/browser.mjs --binary="$STARTER/greetings/dist/greetings" --out=.work/exact.json
```

Use `shop.mjs` and `dist/record-shop` for the shop. For minimal greetings add `--hello` to both driver commands. The prebuilt mode verifies the copy by digest and scans downloaded content. Keep a local build report for the full build asset scan.

## Check an already running local deployment

Use an HTTP origin on `127.0.0.1` with an explicit port. The shop must be a disposable, freshly seeded test instance with `BLESS_TEST=1`. The test writes saved picks, temporarily edits a record and leaves test sessions in the database.

```sh
node standalone/tests/browser.mjs --hello --origin=http://127.0.0.1:3100 --out=.work/remote-hello.json
node standalone/tests/shop.mjs --origin=http://127.0.0.1:3101 --out=.work/remote-shop.json
```

This mode checks the exposed behavior only. The caller owns startup, binary identification, isolation, storage inspection, restart and cleanup. Full greetings needs the driver to supply a fresh upstream port before launch. Use `--binary` or a local build for that test.

## Exercise other browser engines

Run this additional check on the development Mac with the Firefox and WebKit builds for the installed Playwright version already in `.work/browsers`. If those browser binaries are in a different cache, set `PLAYWRIGHT_BROWSERS_PATH` to that directory. No driver installation is needed on a deployment machine.

```sh
node standalone/tests/browser-family.mjs family-recheck final
```

The [recorded six combinations](evidence/family-01.json) use the exact three Mac release files in both browser engines. They check starter clicks and keyboard input, dynamic Unicode greetings without JavaScript and after hydration, filter and list state, client navigation and focus, a shared SQLite pick visible after disabling JavaScript, a separate visitor with an empty crate, and a narrow touch viewport. The WebKit run enables mobile mode. The Firefox run uses a touch viewport. These are Playwright browser builds on the Mac. Phone hardware and Apple's Safari application remain untested.
