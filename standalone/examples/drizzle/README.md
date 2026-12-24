# Drizzle tables in a Vessel executable

Run a shared reading list with typed Drizzle queries and one SQLite file. The UI uses the [same page and API routes](../reading-list/app/) as the [SQL template version](../reading-list/README.md). [This server module](books.server.ts) uses the table builder, a boolean column and JSON stored in a binary column.

The current app imports `drizzle-orm/sqlite-core` and `drizzle-orm/sqlite-proxy` directly. Vessel 0.2.0-alpha.2 provides the Buffer support used by Drizzle for JSON BLOBs. Keep the example local. It has no access controls.

## Edit the whole app

From the checkout root on a supported development machine, use Node 22.18 or later and npm 10 or later. Choose a new directory.

```sh
npm run create:library -- reading-list
cd reading-list
npm run build -- --standalone
./dist/reading-list --host 127.0.0.1 --port 3000
```

Open [the library](http://127.0.0.1:3000/), enter a title, mark it finished, and try the filters. Stop and restart the same executable in the same directory. The book and checkmark should still be there. For development run `npm run dev`. See [the app guide](Library.md) for the database path. Use a new database for this version. This demo has one list for all visitors and no access control.

The [installer](create.mjs) keeps the local Vessel SDK in `vendor/vesseljs.tgz` and adds three [pinned public dependencies](../reading-list/dependencies.json) from the [reading-list lock](../reading-list/lock.json). Use `--offline` with a populated project cache or `--no-install` to create only the project files and local SDK.

## Using the SQLite table builder

The [server module](books.server.ts) imports the upstream schema definitions and the proxy function.

```ts
import { DatabaseSync } from "node:sqlite"
import { drizzle } from "drizzle-orm/sqlite-proxy"
import { blob, integer, sqliteTable } from "drizzle-orm/sqlite-core"
import { eq } from "drizzle-orm"
```

The proxy callback runs SQL against a local connection. It implements `run` and `all` and maps one fixed projection into Drizzle's expected column order. Update the mapping if you change the selection. Other drivers, arbitrary projections and the rest of the Drizzle API have separate requirements.

The [production fixture](../../production/library-test.mjs) tested Unicode and punctuation in four real SQLite BLOBs, validation, private storage and two restarts. See [macOS ARM64 with Chrome](../../production/evidence/checks/darwin-arm64/library-test.json), [Linux ARM64](../../production/evidence/checks/linux-arm64/library-test.json) and [translated Linux x64](../../production/evidence/checks/linux-x64/library-test.json).

## Run a prebuilt copy

**Historical alpha.1 experiment.** The following optional binaries, screenshots and package-size results use the original adapter. The current scaffold above needs only the Vessel archive and public packages.

[Desktop](../../evidence/vessel/examples/drizzle-final-02/1080.png) · [Phone](../../evidence/vessel/examples/drizzle-final-02/390.png) · [Archived test record](../../evidence/vessel/examples/drizzle-final-02/receipt.json) · [Local adapter](../../artifacts/drizzle/vessel-drizzle-sqlite-0.1.0-alpha.1.tgz)

Use a [Mac arm64](../../artifacts/drizzle/darwin-arm64/reading-list), [Linux arm64](../../artifacts/drizzle/linux-arm64/reading-list) or [Linux x64](../../artifacts/drizzle/linux-x64/reading-list) executable on a [compatible system](../../COMPATIBILITY.md). All three [independent rebuilds](../../evidence/vessel/examples/drizzle-binaries.json) matched the tested files. Verify the [checksums](../../artifacts/drizzle/SHA256SUMS) before copying. Pick a private directory for the database. On an Apple silicon Mac, run from the repository root

```sh
mkdir -p "$HOME/.vessel-demo"
VESSEL_READING_DB="$HOME/.vessel-demo/library.sqlite" \
  ./standalone/artifacts/drizzle/darwin-arm64/reading-list --host 127.0.0.1 --port 3000
```

Visit [the library](http://127.0.0.1:3000/). Each visitor sees the same shelf. Keep this demo private. Give it its own database, separate from the SQL template example. The executable includes all application code. SQLite still needs writable storage. A [Docker recipe](../../vessel/CONTAINERS.md#keep-data-across-replacements) covers persistent data on Linux.

### How the original adapter worked

An [unmodified import](../../evidence/vessel/sources/reading-test-01/books.server.ts) from `drizzle-orm/sqlite-core` brings in a module that calls `Buffer.isBuffer` and `Buffer.from`. The [original build error](../../evidence/vessel/examples/reading-test-01/receipt.json) explains the limitation. The [packager](pack.mjs) bundles [selected Drizzle 0.45.4 exports](exports.mjs) using [esbuild inject](https://esbuild.github.io/api/#inject) to bind free uses of Buffer to [the JavaScript package](https://github.com/feross/buffer) in this module. The SDK, global objects, app compiler and installed Drizzle package stay unchanged.

The adapter package was 33,435 bytes. The [two adapter builds](../../evidence/vessel/examples/drizzle-pack.json) produced identical archives. The [dependency lock](input-lock.json) records the adapter inputs. The Mac app grew by 99,280 bytes over the SQL template version, including schema changes and licenses. Its three browser JavaScript files matched byte for byte.

The [original source](../../evidence/vessel/sources/drizzle-study-01/) and [study](../../evidence/vessel/examples/drizzle-study-01/receipt.json) describe that experiment. Use the current build instructions above to test the direct package imports.
