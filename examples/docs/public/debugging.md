# Debugging

Fix a broken edit and trace a request from the URL to the response.

[Interactive guide](https://vesseljs.com/debugging) · [All guides](https://vesseljs.com/llms.txt)

## Fix a broken edit

Open the file and line shown in the error dialog or terminal. Fix the first error and save. Vessel retries automatically.

For a server error, check the dev terminal. It names the failing step, such as `load()`, `action()` or rendering, and the first app location it can resolve. A broken import includes the path through the modules that led to it.

Choose Copy error to share the details or the icon next to the filename to copy just the location. Review the text first because browser errors can include values from your app. [Show more detail](https://vesseljs.com/debugging#details) for server exceptions.

## Trace a request

Run `npm run dev` and visit `/`. In a second terminal inside the app, run the first command for a readable report or the second for JSON.

```sh
npm run explain -- /
npm run --silent explain -- / --json
```

Use the exact path and query you visited. For example, `npm run explain -- "/weather/Oslo?units=F"`. The command reads a local trace without sending another request.

## A new page returns 404

Check the file path first. The [weather page](https://vesseljs.com/start#part-3) lives at `app/weather/page.tsx` and opens at `/weather`. For the [city page](https://vesseljs.com/routing#part-2), keep the brackets in `[city]` and visit `/weather/Oslo`.

New folders can take a few seconds to appear. Wait for “Updated” in the terminal and reload. If the server still hasn’t picked up the file, stop it with Ctrl-C and run `npm run dev` again. Use the new URL and run `npm run explain -- /weather` with the path you visited to confirm the matched file.

If the wrong page loads, compare the URL with the [route patterns](https://vesseljs.com/routing#part-1). Two folders that differ only in parameter names need distinct paths.

## Common errors

If the browser imports server code, follow the import chain, move private work into a [server module](https://vesseljs.com/data#part-1) and return only the data the component needs.

If the trace is missing, visit the exact URL on the running build. If you rebuilt, restart the server and visit it again. An empty observation means Vessel found no matching local request.

For `ECONNREFUSED`, check the service address and whether the service is running. For a 504, inspect the phase that reached its deadline.

## Inspect a production build

Run `npm run build` before measuring [browser JavaScript](https://vesseljs.com/rendering#inspect). Inspect `build.browser.mode` and `build.browser.reason`. If `maxInitialJsBytes` failed, check the build error. The previous successful build stays on disk.

The report lists the winning route, its layouts and server-only dependencies. Page-only counts initial JavaScript used by just that route. Chunk sizes are gzip estimates. App input sizes are measured before compression and may overlap across pages.

After a change, follow the import chain for the largest growing input. Move work into `load` when the component only needs the result. A production build checks the entire app. In development, apps with more than 32 routes can compile a page on its first visit.

## Read the request trace

An observation describes the matching request for the running build. Inspect `observed.status` and the cache decision first. Cookies bypass public loader caching. Follow the same link in a new private window to compare.

Routing measures how long the adapter took to select a route. Blood ingress includes scheduling and transfer until Node receives the request. Handler includes setup, loader or cache wait, and rendering. These times overlap. The return transfer is unmeasured.

Reply reports the prepared body, decoded representation and JSON before HTML escaping. The sizes overlap too. Gzip shows compression time and whether the server reused compressed public data. A dash means unavailable. An interrupted API stream can retain its original status.

## Inspect error details

Choose Wrap lines for a long line or expand Call stack to trace calls through your app. Press Esc to minimize the dialog. Select the error count to reopen it. Use the left and right arrow keys to move between errors.

To see the first line of a server exception, stop the dev server and run `npm run dev -- --debug` in a private terminal. Reproduce the error, then restart without `--debug` before sharing logs. Messages can contain secrets.

This flag works only in development. It keeps server exception messages out of browser responses and request traces. Traces omit raw queries, bodies and cookies. Unexpected production errors omit source locations, exception text and stack traces.

[Next guide · Deployment](https://vesseljs.com/deployment.md)
