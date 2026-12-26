# Server forms and browser JavaScript in Vessel

Start with `npx create-vessel-app@latest my-app` or update an existing project to `vessel-react@latest`. A page consists of a default React component and optional named server exports. You can keep the whole feature in one TypeScript file.

See [the Browser JavaScript guide](https://vesseljs.com/rendering) for a walkthrough. To reproduce the published results in a starter project, run `npm install --save-exact vessel-react@0.2.0-alpha.15` and commit the updated package manifest and lockfile. Rebuild before testing a direct visit.

Try [the complete preferences example](../tools/npm/framework.md#save-a-preference-with-a-form), [the SQLite shelf](../examples/shelf) or [the three-route demo](../examples/delivery). The [record shop](../examples/shop-actions) exercises a larger app with client navigation and a persistent React layout.

## What the compiler chooses

A server render and a zero-script visit are separate properties. All three modes below render real React markup on the server. A direct visit means opening or reloading that URL in a fresh document.

| Direct visit | Behavior | Typical page |
| --- | --- | --- |
| `html` | No external JavaScript, inline hydration state or browser router. Native links and forms work normally. | A private list rendered from SQLite, with ordinary add and remove forms. |
| `islands` | Each independent control hydrates in an existing container. Only those controls receive serialized props. | An article with a tap meter in its own `aside`. |
| `full` | React hydrates the page and shared layouts. Links can navigate in the current document. | Search as you type, a stateful layout, or code that needs the browser. |

```mermaid
flowchart TD
  A[TypeScript page] --> B[Remove server exports and private dependencies from browser code]
  B --> C{All layouts verified with one children slot?}
  C -->|No| F[Full React page]
  C -->|Yes| D{Can ordinary HTML cover the entire view?}
  D -->|Yes| H[HTML and CSS]
  D -->|No| I{Independent controls in fixed containers?}
  I -->|Yes| J[Hydrate just those controls]
  I -->|No or uncertain| F
  H --> K[Check the route budget]
  F --> K
  J --> K
```

The compiler checks syntax after splitting out the server exports, then verifies the browser bundler's actual import graph. A layout may surround the page with markup and display components. It must pass `children` through once. Simple expressions over JSON, conditionals and lists made with `map` can qualify. Local React components can live in another file. Their code and dependencies must also pass. Cycles, custom JSX runtimes, executable imports and unrecognized syntax keep the full page interactive.

You can format a name with `data.name.trim().toUpperCase()` or a price with `data.price.toFixed(2)` and still ship just HTML. The compiler accepts `trim`, `trimStart`, `trimEnd`, `toUpperCase` and `toLowerCase` with no arguments. For `toFixed`, omit the argument or use a literal integer from 0 to 100. Format locale-dependent strings in `load` if you want the same text on every browser.

An isolated component must be the only child of a fixed container such as `<aside><Meter /></aside>`. The compiler never inserts a wrapper. It accepts literal props and simple reads of loader or validation data. It avoids crossing a form, a context provider or a conditional boundary. A control can use hooks, but controls in different roots cannot share React context. For shared state, put the state in the page or its layout. See the [tap meter](../examples/delivery/app/tempo/page.tsx) for a working example.

Adding `"use client"` at the top of a page explicitly keeps full hydration. No directive is required to use hooks. Development always keeps React and refresh support. A mixed production app retains page modules for incoming client navigation. Following a Vessel `Link` from a full page can render the destination in that existing React tree, even when a direct visit to the same URL needs zero scripts.

## Read and write at the same URL

Use `<form method="post">`. The compiler keeps `load` and `action`, their private imports and server-only helpers off the client. Use `PageProps<typeof load, typeof action>` to infer both results. For a page without a loader, use `PageProps<undefined, typeof action>`.

1. Vessel checks the request origin, encoding and limits before invoking `action`. The context contains `request`, `params`, `headers` and `formData`. The last is a `URLSearchParams`, so `getAll` preserves repeated names.
2. Authenticate the user, authorize the change, validate every field and perform the write. Use explicit final states such as save or remove and a unique database constraint when the operation must tolerate retries.
3. Return nothing on success. A native submission receives a private 303 to the same URL. The browser follows it with a GET, including any accepted cookies. A redirect response can select another same-origin URL. Vessel normalizes redirects to 303.
4. For a validation error, return JSON containing a nonempty `error` string. Vessel reads fresh data and renders a private 422 with `actionData`. Display it near the field or in an element with `role="alert"`. A thrown error or a failure response follows the normal error path.

On a hydrated page, a same-page POST can keep the React tree, focus and layout state. Read `pending` to show feedback. Vessel marks the submitting form busy and suppresses a second concurrent enhanced submission. When the action sets no response headers, an enhanced success can re-run the loader in that response. A cookie, explicit destination or other response policy takes the browser through a real redirect. An ambiguous network failure never causes Vessel to replay a POST.

The enhanced path respects submitter overrides, custom prevention, targets and other destinations. Browser-native form behavior still works before hydration. Avoid field names that shadow DOM methods, such as `setAttribute`. React itself can fail while mounting a form with such a child. If a legacy endpoint requires that name, a control outside the form with a matching `form` attribute can associate it after the form mounts.

## Boundaries and tradeoffs

- Page actions accept same-origin URL-encoded POSTs by default. On the regular server, use [multipart actions](../examples/docs/public/data.md#upload-a-file) for small file uploads. The default body limit is 1 MiB including multipart boundaries. Actions accept up to 4,096 fields. Use `route.ts` for JSON, webhooks or cross-origin clients. Static export rejects actions.
- Require an exact `Origin` or, when absent, a matching `Referer`. Cross-site fetch metadata is rejected. Configure `VESSEL_ORIGIN` to the public origin behind a trusted proxy. These checks do not authenticate a user or replace application authorization.
- Treat the entire return value of `load` and every validation field as public to that browser. A script-free document can still have a navigation data endpoint. Never return credentials, session tokens or private fields.
- Responses to page actions stay private and bypass loader caching. A successful action clears eligible shared loader results in the serving application, including in-flight reads. Independent replicas still need a shared invalidation strategy. Avoid shared caching for personalized data.
- A full interactive page or a small isolated button still needs React and React DOM. Check the bytes in the built app. A native form on an HTML page navigates the document, so local component state does not persist through that navigation.

### When access changes

Check the current session and the user's permission for the requested resource in both `load` and `action`. A form can remain open after someone signs out. Read the user identity from the server session. Treat hidden fields and route parameters as untrusted input.

Throw `new Response(null, { status: 401 })` if the user needs to sign in or `new Response(null, { status: 403 })` if the user cannot change this resource. The built-in error page shows a generic explanation and omits private response bodies. [The draft test](../tests/form-access.mjs) revokes a session after the user opens a form, then checks that neither the native submission nor the React submission changes the database.

## When a server is still needed

A zero-script document can be different on every request. The [preferences page](../tools/npm/framework.md#save-a-preference-with-a-form) reads the visitor's cookie and handles POSTs. Use `npm run build` and `npm start`, or run the standalone executable. A server performs the reads and writes even when the browser runs no JavaScript.

A static export works for content that can be public at build time. For example, the [hello page](../tools/npm/framework.md#add-a-page) at `app/hello/[name]/page.tsx` can use `generateStaticParams()` to list the names to export. The [benchmark report](../tools/npm/benchmarks/report/page.tsx) is a fixed public page with `prerender = true`. Both can use `npm run export` in an app where all routes are exportable. Adding a page action to that app makes the export fail.

## Enforce a budget

Use `vessel.config.json`. A number applies to every page. A map accepts exact file-route patterns and an optional `*` fallback. A mistyped route fails the build.

```json
{
  "maxInitialJsBytes": {
    "*": 100000,
    "/": 0,
    "/records/[slug]": 85000
  }
}
```

After a production build run `npm run explain -- /`, or use `npx vessel explain / --json`. The output includes the delivery mode, reason, component names, byte limit and initial script sizes. Each distinct external JavaScript response counts once at its gzip size if compressed and its raw size otherwise. This excludes inline data, HTML, styles, images, later dynamic imports and the separately fetched navigation index. A failed budget preserves the preceding successful build.

## Verification

The [published alpha.15 comparison](../tools/npm/benchmarks/ALPHA15.md) measures a personalized SQLite record. All three Vessel servers delivered 398 bytes of HTML and no scripts for the native form. Adding a React counter brought the external scripts to 70,447 bytes, plus 27 inline bytes already in the HTML. The test uses the same `POST /pick` route in both apps. It measures initial delivery and read latency. For the behavior of `action` itself, see the [preferences example](https://vesseljs.com/data#forms).

The [earlier measurements](../tools/npm/benchmarks/DELIVERY.md) compare the private release candidate with the previous implementation on the same host. The preview labels in the report are local build identifiers. The [browser checks](../tests/forms.mjs) run with scripting on and off, validate the guide's code and exercise the fallback paths. The [compiler tests](../tests/content.test.mjs) cover names that resolve to different files, transitive effects, cycles and changes between builds. The [linker test](../tests/delivery-link.test.mjs) inspects all four combinations of actions and isolated controls.
