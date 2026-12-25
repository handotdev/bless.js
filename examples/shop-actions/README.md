# Runout Records with page actions

Open a record, save it and follow **Saved picks**. The header and record cards agree on the first HTML response. Try the same flow with JavaScript disabled. With React active, switch to list view first, search for Blue Hour and use Enter to save it. Changing the selection keeps the view and keyboard focus.

From a prepared workspace, create the app in a new directory.

```sh
npm run create:shop-actions
cd .work/action-shop
../../node_modules/.bin/bless dev --no-open
```

The private workspace CLI still uses the historical executable name. The packaged CLI is `vessel`. This example uses the checkout's dependencies and stores its SQLite database in the generated app's `.data` directory. The standard server requires a Node version with `node:sqlite`. Run `../../node_modules/.bin/bless build --standalone` from the app to package the workspace standalone executable on a supported machine.

## How it works

- The generator copies the [record shop](../shop) without touching its benchmark inputs. It replaces the JSON write endpoint with [one server action](change.server.ts) shared by the catalog, detail and saved pages.
- The form sends the requested final state, `save` or `remove`. Repeating it leaves the record in that state. The server verifies the record, route parameter and intent, then uses the existing SQLite transaction and session code. A missing or expired session never grants access to another shopper's records.
- Each loader returns the shopper's selections in `data.initial`. These reads are private. The one layout passes its direct page child's props to the [shelf provider](picks.tsx). The provider holds the view preference. It gets the saved count and cards from the latest server response.
- The layout uses React context, so the compiler keeps full hydration. JavaScript is optional for the core shopping flow. With scripting off, ordinary browser navigation replaces each page. Filtering as you type and the view switch require JavaScript.

From the repository root, run `npm run test:shop-actions -- --browser`. To exercise the packed SDK and its V8 executable, first run `npm run pack:npm` and repeat the test with `--packed --browser`. Each engine uses a fresh temporary database. See [the smaller shelf](../shelf/app/page.tsx) for a page whose direct visit requests zero browser scripts.
