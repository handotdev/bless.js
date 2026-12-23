# Design decisions

- Keep Bless in its own local git repository, caches and lockfiles. No parent dependencies. Check packed artifacts in an unrelated temporary tree.
- Ship an explicit Node adapter as a control and fallback. Never change engines on failure. Bind loopback by default and keep the renderer private.
- One owner integrates the public API, compiler, UI and end-to-end tests. Parallel work is confined to native transport and the benchmark harness.

- Use esbuild's supported TSX parser/bundler, Babel binding analysis for the page cut, Lightning CSS for one deterministic module namespace, and React Refresh for compatible development edits. The server stays in ESM. Application builds never invoke Blood.
- Keep only a sorted route pattern, ID and browser chunk list public. Native selects the route before forwarding. The worker validates that winning pattern and extracts named parameters. An independent Node adapter handles requests in process.
- Use standard Web Request/Response, headers and thrown Responses. No directives, client data service or special runtime syntax. The one reuse policy stores validated public JSON, distinct from rendering and browser history. Absolute deadlines bound the application handler. Native transport enforces inactivity and queue limits.
- One native listener, one warm renderer and a production supervisor. The supervisor restarts failed renderers and counts in reported resource use. Dynamic overhead is measured against the direct Node listener.
- npm packs both tested native binaries and their notices. The offline generator embeds that same runtime and its exact starter lock. Published names and the workspace symlink play no part in the isolated install.
