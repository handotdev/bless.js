# Your reading list

Start with `npm run dev`. Add a book, mark it finished and try the filters. Reload the page or restart the server. Everyone using this local app shares one library.

- `app/page.tsx` has a server loader and an interactive React component.
- `app/api/books/route.ts` checks requests with Valibot.
- `books.server.ts` runs Drizzle queries with a local SQLite connection. No database service is required.

## Run one file

Use Node 22.18 or later and npm to build. When starting from a copy of this directory, run `npm ci` first. Keep the local SDK archive in `vendor` while building.

```sh
npm run build -- --standalone
./dist/reading-list --host 127.0.0.1 --port 3000
```

The executable only needs a compatible operating system and a place for the database. It defaults to `library.sqlite` in the working directory. To use another location, set `VESSEL_READING_DB` to a file in an existing writable directory. Keep that file to preserve the books. Use a fresh file for this schema. The SQL-template example uses a different table layout.

For the regular Node renderer, use `npm run build` followed by `npm start -- --engine node`. Stop the other server first.

The server imports Drizzle’s SQLite table builder and proxy directly. Vessel supplies the Buffer operations for JSON BLOBs. The local callback handles writes and one ordered read projection. If you change the selected columns, update their order in the callback too. The executable includes the dependency notices. See `./dist/reading-list --licenses`.

This demo has no accounts or access controls. Use it on loopback.
