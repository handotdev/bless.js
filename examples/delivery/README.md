# Side A

All three pages use Vessel's file-based router. Use a direct visit or reload to inspect each one. All three share the same [layout](app/layout.tsx) and [CSS record sleeve](app/style.css).

| Page | What to try | Direct production visit |
| --- | --- | --- |
| [Shelf](../shelf/app/page.tsx) | Save Blue Hour twice, then remove it. Try it with scripting disabled. | HTML and CSS, zero scripts. The record rows are imported React components. |
| [Tap tempo](app/tempo/page.tsx) | Tap the beat a few times with the keyboard and reset it. | One React root inside the existing aside. The heading, artwork and navigation stay HTML. |
| [Search](app/search/page.tsx) | Type part of a title, follow Back to shelf and remove a record. | The whole page hydrates. Search also works as a native GET form. |

The [generator](create.mjs) shares the standalone shelf's SQLite code with this application. Use a checkout with dependencies installed and a Node runtime that provides `node:sqlite`. Run the following from the repository root.

```sh
npm run restore
npm run create:delivery
cd .work/listening-shelf
../../node_modules/.bin/bless build
../../node_modules/.bin/bless explain /
../../node_modules/.bin/bless explain /tempo
../../node_modules/.bin/bless explain /search
../../node_modules/.bin/bless start
```

On a platform without a bundled Blood listener, skip `npm run restore` and add `--engine node` to the start command. Use the URL printed at startup for these checks.

```sh
curl -sI http://127.0.0.1:3000/tempo
curl -sI -H 'Cookie: member=1' http://127.0.0.1:3000/tempo
curl -sI http://127.0.0.1:3000/
```

Only the first response has `X-Bless-Cache: prerender`. The [tempo page](app/tempo/page.tsx) opts in with `export const prerender = true`. The button still hydrates. A cookie sends the request through the live renderer. The shelf runs its loader on each visit and reads SQLite for returning visitors, even though it sends zero JavaScript.

The checkout CLI still uses its original binary name. An installed app uses `vessel`. The example creates `shelf.sqlite` in its working directory unless you set `SHELF_DB`. Session cookies belong to the current profile. Use disposable data and local access only.

## Create an editable preview outside this checkout

After `npm run pack:npm -- --preview`, run `node examples/delivery/project.mjs /path/to/side-a` with an unused destination. It uses the checked compact installer to generate a standalone npm project with the same sources, budgets, SDK and lockfile. Follow the [playground instructions](PLAYGROUND.md) in that project's README.

With Chrome installed and the npm cache primed, run `node tests/npm-preview.mjs --browser`. It checks the meter before and after saving a record and confirms a second visitor has an empty shelf with JavaScript off.

## Check the default server in a browser

After `npm run pack:npm`, run `node tests/delivery-demo.mjs --packed` with Chrome installed. The first visit checks that Blood serves the anonymous tempo page and the meter hydrates. The browser then saves records, visits the same page with a cookie, searches and removes a record. It checks the script downloads against `vessel explain` at desktop and mobile widths, with scripting enabled and disabled. Add `--screenshots` to save the JavaScript-enabled views in `.work/demo-default/screens/`.

## Check the packed standalone executable

After `npm run pack:npm`, build an unused label for your platform. The three targets are `darwin-arm64`, `linux-arm64` and `linux-x64`. The Mac build needs macOS. Omit the target list on a Mac to build all three.

```sh
node tools/npm/benchmarks/delivery-targets.mjs trial darwin-arm64
node .work/demo-trial/darwin-arm64/check.mjs
node tests/delivery-demo.mjs trial --screenshots
```

The target check runs the executable with no Node on its PATH, an isolated SQLite database and four workers. The driver needs Node 22.18+ and verifies 16 sessions, exact script response sizes, a rejected cross-origin write, validation, duplicate saves, removals and a restart. Copy the whole target directory to run `node check.mjs` on another machine. The browser check additionally uses local Chrome and runs at two widths with scripting enabled and disabled.

Use `Start.command` in the Mac output to start the executable and open a local browser. It stores the demo database next to the executable in `.data`. Control-C stops the server. Set `VESSEL_DEMO_NO_OPEN=1` to print the address without opening a browser.
