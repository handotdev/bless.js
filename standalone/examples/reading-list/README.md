# A reading list with React and SQLite

[Desktop](../../evidence/vessel/examples/reading-study-01/1080.png) · [Phone](../../evidence/vessel/examples/reading-study-01/390.png) · [Narrow phone](../../evidence/vessel/examples/reading-study-01/320.png) · [Test record](../../evidence/vessel/examples/reading-study-01/receipt.json)

This small book club shares one list among everyone using the same database. Add a title, mark it finished and try the filters. Stop the server and restart it in the same directory. The saved titles and checkmarks return. Keep it on loopback. There are no accounts or per-reader permissions. For separate sessions, use the [record shop](../../vessel/Shop.md).

## Build it

Use a new directory name. From the checkout root with the [local CLI packages](../../artifacts/vessel/packages/), Node 22.18+ and npm, run

```sh
npm run create -- --no-install -- reading-list
cp -R standalone/examples/reading-list/app/. reading-list/app/
cp standalone/examples/reading-list/books.server.ts reading-list/
mkdir -p reading-list/public
cp standalone/examples/reading-list/public/drizzle-license.txt reading-list/public/
cd reading-list
npm install --save-exact drizzle-orm@0.45.4 lucide-react@1.96.0 valibot@1.6.0
npm run check
npm run build -- --standalone
./dist/reading-list --host 127.0.0.1 --port 3000
```

Visit [the list](http://127.0.0.1:3000/). Run `npm run dev` to edit the app after stopping the server. The database defaults to `books.sqlite` in the working directory. Set `VESSEL_READING_DB` to an absolute path in a writable directory to keep data separate. The executable can live in a read-only folder. Pass `--target linux-arm64` or `--target linux-x64` after `--standalone` to build a Linux file. See the [target requirements](../../START-HERE.md).

## Read the code

- In [app/page.tsx](app/page.tsx), `load` returns the list for server rendering. `PageProps<typeof load>` types the hook state. [Lucide](https://lucide.dev/guide/react/getting-started) icons render into the HTML. Hooks handle filters and updates. With JavaScript disabled, saved titles and the finished state remain visible.
- [app/api/books/route.ts](app/api/books/route.ts) accepts JSON. [Valibot](https://valibot.dev/api/safeParse/) rejects unexpected keys, blank titles, invalid lengths and invalid IDs. A successful mutation returns the updated list.
- [books.server.ts](books.server.ts) uses [Drizzle SQL templates](https://orm.drizzle.team/docs/sql) and the SQLite subset of `node:sqlite` in Vessel. It binds parameters separately from SQL text. The example accepts only numbers and strings. A second Valibot schema checks the rows and converts SQLite 0 and 1 to booleans. One worker owns one connection.
- The [dependency pins](dependencies.json) and [npm lock](lock.json) identify the exact packages. The Drizzle archive omits the text of the Apache license. The app includes the [license](public/drizzle-license.txt) from the [matching release](https://github.com/drizzle-team/drizzle-orm/blob/0.45.4/LICENSE) at `/drizzle-license.txt`. The installer checks package integrity and the tests compare the served notice byte for byte.

**Want the table builder?** Run `npm run create:library -- library` to try the [optional adapter](../drizzle/README.md). It uses a separate database schema. The React UI and browser bundles match this example.

**Direct Drizzle support is partial.** The [original table-builder example](../../evidence/vessel/sources/reading-test-01/books.server.ts) used `drizzle-orm/sqlite-proxy`. It worked on both Node adapters. The [standalone build rejected it](../../evidence/vessel/examples/reading-test-01/receipt.json) because an imported BLOB module uses `Buffer.isBuffer`. This happens even with a table that only stores text and integers. The working example uses `drizzle-orm/sql` and `drizzle-orm/casing`. The SDK and npm packages are unmodified.

## Check the evidence

```sh
node standalone/examples/reading-list/check.mjs reading-study-01 --check
```

This replays saved checks from the repository root. The example is built separately from the 24 release binaries. The [test](check.mjs) installs the CLI into an empty temporary project with the pinned lock, verifies direct Node and Blood + Node, then reads their data with the relocated executable. It scans all three browser builds for server modules and checks package notices. Chrome checks the Mac app at three widths, including a keyboard toggle, filtering, adding and deleting a title, reloading, an accessibility scan and the initial page without JS.

Linux checks run in a read-only container with external networking disabled. The arm64 container is native to the VM. The x64 container uses translation. Node drives the checks and independently inspects the resulting database. The application starts from a renamed binary with a missing PATH. See the [separate isolation tests](../../vessel/VERIFICATION.md) for the proof on a minimal Linux filesystem with no installed Node.

For a new run on the development Mac, seed the isolated npm cache with `node standalone/examples/reading-list/install.mjs --prepare` and use `node standalone/examples/reading-list/check.mjs my-reading-test test`. With both pinned Linux test images already available, use `node standalone/examples/reading-list/check.mjs my-reading-run study`. Each run needs an unused label.
