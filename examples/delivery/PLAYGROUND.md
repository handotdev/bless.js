# Side A

A small working React app for the private Vessel preview. Each page can choose its own balance of HTML and interactive React automatically.

## Start editing

You need Node.js 22.18+ and npm 10+. Keep `vendor/vessel-react.tgz` with the project. The lockfile pins this exact SDK and the other dependencies. Install those dependencies once, then start development.

```sh
npm ci --ignore-scripts
npm run dev
```

Open the address in the terminal. Save a record, open **Tap tempo** and tap a few beats, then search for the record you saved. Edit [the shelf](app/page.tsx) to change the heading or validation message. The development server sends JavaScript on all three pages so edits can update the browser.

## Inspect a production build

Stop development with Control-C. Build the app and check what a direct visit downloads.

```sh
npm run check
npm run build
npm run explain -- /
npm run explain -- /tempo
npm run explain -- /search
npm start
```

| Route | Try this |
| --- | --- |
| [Shelf](app/page.tsx) | Disable JavaScript and reload. Save or remove a title. An empty submission shows a server validation error. |
| [Tempo](app/tempo/page.tsx) | Enable JavaScript. The meter uses hooks in a single React root. The rest of the page stays HTML. |
| [Search](app/search/page.tsx) | Type to filter as you go. Follow the shelf link to see an in-app navigation. Reload there to get a script-free document. |

In a second terminal, run `curl -sI http://127.0.0.1:3000/tempo` using the port printed by the server. Look for `X-Bless-Cache: prerender`. The [tempo page](app/tempo/page.tsx) opts into a public build with `export const prerender = true`. A request with a session cookie gets a live render instead. The shelf reads saved records on the server, even with zero browser scripts.

To see a build fail before shipping unplanned scripts, add `"use client"` as the first line of `app/page.tsx`. Its zero-byte limit in [vessel.config.json](vessel.config.json) will reject the new build. Remove that line to restore the original behavior.

The demo uses `shelf.sqlite` in this directory by default. A local browser cookie selects your shelf. Use disposable data on loopback. The demo has no account or recovery system. A standalone production build additionally needs the matching platform archive. Static export cannot run this app's server action.
