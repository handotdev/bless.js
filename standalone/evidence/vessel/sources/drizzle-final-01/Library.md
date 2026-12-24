# Your reading list

Start with `npm run dev`. Add a book, mark it finished and try the filters. Reload the page or restart the server. Everyone using this local app shares one library.

- [The page](app/page.tsx) has a server loader and an interactive React component.
- [The route](app/api/books/route.ts) checks requests with Valibot.
- [The queries](books.server.ts) use Drizzle with a local SQLite connection. No database service is required.

## Run one file

Use Node 22.18 or later and npm to build. When starting from a copy of this directory, run `npm ci` first. Keep both local archives in `vendor` while building.

```sh
npm run build -- --standalone
./dist/reading-list --host 127.0.0.1 --port 3000
```

The executable only needs a compatible operating system and a place for the database. It defaults to `library.sqlite` in the working directory. To use another location, set `VESSEL_READING_DB` to a file in an existing writable directory. Keep that file to preserve the books. Use a fresh file for this schema. The SQL-template example uses a different table layout.

For the regular Node renderer, use `npm run build` followed by `npm run start -- --engine node`. Stop the other server first.

The server-only adapter bundles selected Drizzle SQLite exports and a portable JavaScript implementation of Buffer. The local callback handles writes and one ordered read projection. If you change the selected columns, update their order in the callback too. The executable includes the dependency notices. See `./dist/reading-list --licenses`.

This demo has no accounts or access controls. Use it on loopback.
