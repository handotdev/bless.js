# Listening shelf

Save a record, reload and remove it. The [single page](app/page.tsx) has a SQLite loader, an action and a React component. The production build detects that the view only reads JSON data and renders standard HTML. It needs no browser scripts. Development keeps the refresh client.

From a prepared Vessel checkout, use Node 22.18+ and the workspace dependencies.

```sh
cd examples/shelf
node ../../packages/blessjs/bin/bless.mjs build
node ../../packages/blessjs/bin/bless.mjs explain /
node ../../packages/blessjs/bin/bless.mjs start --engine node
```

Use the URL printed by the server. Try submitting a blank title, saving **Blue Hour** twice and opening a second browser profile. The first profile has one copy. The second starts empty. The session cookie is scoped to this demo and disappears when the browser ends the session. SQLite keeps the rows. For a disposable run, set `SHELF_DB` to a temporary file.

To try it in an app created from the matching private SDK, copy `app/page.tsx`, `app/record-row.tsx` and `app/style.css`, use `vessel-react` in the type import, and run `npm run build -- --standalone`. The normal private runtime setup applies. The example uses its own SQLite connection per request and a session cookie. Treat it as a local demo. A shared service needs its own access controls, retention policy and persistent storage.

Run `npm run test:forms -- --browser` from the checkout root for the browser and restart checks. After `npm run pack:npm`, add `--packed` to exercise the packaged SDK.
