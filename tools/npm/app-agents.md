# Working in this Vessel app

Read `package.json` for the installed `vessel-react` version and scripts. Use the lockfile and the project-local CLI through npm scripts. The starter uses Node.js 22.18+ and npm 10+.

## Edit the source

- `app/page.tsx` renders the homepage. A page default-exports a React component. `app/hello/[name]/page.tsx` matches `/hello/Emi`. Use `layout.tsx` with `children` for shared UI and `route.ts` for HTTP handlers.
- Import `Link`, `type LoadContext` and `type PageProps` from `"vessel-react"`. A page can export a server `load` function and use React hooks in the same file. Type the component props with `PageProps<typeof load>`. See the dynamic route in `README.md`.
- Loader results reach the browser. Keep private imports in `*.server.ts` and secrets out of returned data and `public/`.
- Edit source files. Vessel generates `.vessel/` and `dist/`.

## Verify the result

- Start with `npm run dev -- --no-open --port 0`. Use the printed URL. If the native listener is unsupported, add `--engine node`.
- Open the changed route and test its interactions. After a request, inspect it with `npm run --silent explain -- "/path" --json`, substituting the actual path and query.
- Run `npm run check` and `npm run build` after code changes. For static output also run `npm run export` and check the generated pages.
- See the [Vessel docs index](https://vesseljs.com/llms.txt) for routing, data, debugging and deployment.
