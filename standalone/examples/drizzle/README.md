# Drizzle tables in a Vessel executable

Run a shared reading list with typed Drizzle queries and one SQLite file. The UI uses the [same page and API routes](../reading-list/app/) as the [SQL template version](../reading-list/README.md). [This server module](books.server.ts) uses the table builder, a boolean column and JSON stored in a binary column.

[Desktop](../../evidence/vessel/examples/drizzle-final-02/1080.png) · [Phone](../../evidence/vessel/examples/drizzle-final-02/390.png) · [Test record](../../evidence/vessel/examples/drizzle-final-02/receipt.json) · [Local adapter](../../artifacts/drizzle/vessel-drizzle-sqlite-0.1.0-alpha.1.tgz)

## Run a prebuilt copy

Use a [Mac arm64](../../artifacts/drizzle/darwin-arm64/reading-list), [Linux arm64](../../artifacts/drizzle/linux-arm64/reading-list) or [Linux x64](../../artifacts/drizzle/linux-x64/reading-list) executable on a [compatible system](../../COMPATIBILITY.md). All three [independent rebuilds](../../evidence/vessel/examples/drizzle-binaries.json) matched the tested files. Verify the [checksums](../../artifacts/drizzle/SHA256SUMS) before copying. Pick a private directory for the database. On an Apple silicon Mac, run from the repository root

```sh
mkdir -p "$HOME/.vessel-demo"
VESSEL_READING_DB="$HOME/.vessel-demo/library.sqlite" \
  ./standalone/artifacts/drizzle/darwin-arm64/reading-list --host 127.0.0.1 --port 3000
```

Visit [the library](http://127.0.0.1:3000/). Each visitor sees the same shelf. Keep this demo private. Give it its own database, separate from the SQL template example. The executable includes all application code. SQLite still needs writable storage. A [Docker recipe](../../vessel/CONTAINERS.md#keep-data-across-replacements) covers persistent data on Linux.

## Edit the whole app

From the checkout root on a supported development machine, use Node 22.18 or later and npm 10 or later. Choose a new directory.

```sh
npm run create:library -- reading-list
cd reading-list
npm run build -- --standalone
./dist/reading-list --host 127.0.0.1 --port 3000
```

Open [the library](http://127.0.0.1:3000/), enter a title, mark it finished, and try the filters. Stop and restart the same executable in the same directory. The book and checkmark should still be there. For development run `npm run dev`. See [the app guide](Library.md) for the database path. Use a new database for this version. This demo has one list for all visitors and no access control.

The [installer](create.mjs) uses the local framework and adapter packages. Public dependencies come from a [pinned npm lock](app-lock.json). Use `--offline` with a populated project cache or `--no-install` to create just the source, lock and two local tarballs.

## What the adapter changes

An [unmodified import](../../evidence/vessel/sources/reading-test-01/books.server.ts) from `drizzle-orm/sqlite-core` brings in a module that calls `Buffer.isBuffer` and `Buffer.from`. The [original build error](../../evidence/vessel/examples/reading-test-01/receipt.json) explains the limitation. The [packager](pack.mjs) bundles [selected Drizzle 0.45.4 exports](exports.mjs) using [esbuild inject](https://esbuild.github.io/api/#inject) to bind free uses of Buffer to [the JavaScript package](https://github.com/feross/buffer) in this module. The SDK, global objects, app compiler and installed Drizzle package stay unchanged.

To try the adapter in another Vessel app, copy the [tarball](../../artifacts/drizzle/vessel-drizzle-sqlite-0.1.0-alpha.1.tgz) into its `vendor` directory. From the app root, run

```sh
npm install --save-exact drizzle-orm@0.45.4 ./vendor/vessel-drizzle-sqlite-0.1.0-alpha.1.tgz
```

Use a static import from `"vessel-drizzle-sqlite"` in a `.server.ts` module. The package re-exports types from the pinned Drizzle dependency. Use its exports together so your queries and tables come from the same library instance. Avoid importing the server driver into a component.

```ts
import { blob, eq, integer, sqliteTable } from "vessel-drizzle-sqlite"

const books = sqliteTable("books", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  details: blob("details", { mode: "json" }).$type<{ title: string }>().notNull(),
  finished: integer("finished", { mode: "boolean" }).notNull().default(false),
})

const hasId = (id: number) => eq(books.id, id)
```

See [the complete example](books.server.ts) for `DatabaseSync`, parameter binding, Valibot checks and the [Drizzle proxy callback](https://orm.drizzle.team/docs/connect-drizzle-proxy). Here the proxy invokes the local database. The example maps one ordered result shape and supports `run` and `all`. Extend that mapping before using another projection. Other dialects, database drivers, every Drizzle feature and general Node Buffer compatibility have not been verified.

## Cost and evidence

The package is 33,435 bytes. The [two adapter builds](../../evidence/vessel/examples/drizzle-pack.json) produced the same archive. It includes the upstream notices and an explicit list of the [source dependencies](input-lock.json). The packaged Mac app grew by 99,280 bytes over the simpler reading list, including the schema changes and licenses. **All three browser JavaScript files matched byte for byte.**

The Node and Blood with Node servers opened the same database as the one-file Mac server. Chrome exercised keyboard use, filters, writes, reloads and no-JavaScript rendering at 1080, 390 and 320 px. [Separate tests](guest.mjs) opened the renamed executable on macOS arm64, Linux arm64 and translated Linux x64. Each checked four real SQLite BLOB values including Unicode and punctuation, then verified deletion, two restarts and integrity. Linux used the offline Node test image for the independent verifier. Application execution used the packaged V8 host. See the [separate isolation evidence](../../vessel/VERIFICATION.md) for the SDK.

To verify or reproduce from the repository root after the workspace install, run

```sh
node standalone/examples/drizzle/pack.mjs --check
node standalone/examples/drizzle/check.mjs drizzle-final-02 --check
node standalone/examples/drizzle/standalone.mjs --check
```

On a development Mac with the [test dependencies and Linux images](../../vessel/VERIFICATION.md), use `node standalone/examples/drizzle/pack.mjs --rebuild --fetch` to reconstruct the adapter twice with the release tool versions. Use `node standalone/examples/drizzle/check.mjs library-retest all` with a fresh label to repeat the offline application checks after caching the app dependencies. Run `node standalone/examples/drizzle/standalone.mjs --rebuild` to repeat the three builds without changing the supplied binaries. The original [installer and test source](../../evidence/vessel/sources/drizzle-study-01/) remain with the initial [study](../../evidence/vessel/examples/drizzle-study-01/receipt.json).
