# Vessel

React framework, built with Blood. This local SDK pairs TypeScript and React with a single file router. Write a server-only `load` and an interactive page component together.

Use the matching `create-vessel` archive for a working app with pinned dependencies. From your app directory use `npm run dev`, `npm run build` and `npm start`. The direct Node adapter is available via `--engine node`.

For an experimental single-file build use `npm run build -- --standalone`. The executable embeds V8, React and your compiled app. The development machine still uses npm. Inspect the target, dependencies, links and sizes in `.vessel/build/standalone.json`. See `vessel --help` for the available commands.

The [Vessel site](https://vesseljs.com) and earlier package archives may document a different release. This archive is for local evaluation.
