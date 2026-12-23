# Design decisions

- Keep Bless in its own local git repository, caches and lockfiles. No parent dependencies. Check packed artifacts in an unrelated temporary tree.
- Ship an explicit Node adapter as a control and fallback. Never change engines on failure. Bind loopback by default and keep the renderer private.
- One owner integrates the public API, compiler, UI and end-to-end tests. Parallel work is confined to native transport and the benchmark harness.

- Use esbuild's supported TSX parser/bundler, Babel binding analysis for the page cut, Lightning CSS for one deterministic module namespace, and React Refresh for compatible development edits. The server stays in ESM. Application builds never invoke Blood.
- Keep only a sorted route pattern, ID and browser chunk list public. Native selects the route before forwarding. The worker validates that winning pattern and extracts named parameters. An independent Node adapter handles requests in process.
- Use standard Web Request/Response, headers and thrown Responses. No directives, client data service or special runtime syntax. The one reuse policy stores validated public JSON, distinct from rendering and browser history. Absolute deadlines bound the application handler. Native transport enforces inactivity and queue limits.
- One native listener, one warm renderer and a production supervisor. The supervisor restarts failed renderers and counts in reported resource use. Dynamic overhead is measured against the direct Node listener.
- npm packs both tested native binaries and their notices. The offline generator embeds that same runtime and its exact starter lock. Published names and the workspace symlink play no part in the isolated install.
- Only issue an application data request when the client has a page destination. Public paths and API patterns in the matching index beat dynamic page candidates. Static explanations describe the file and never imply a React trace.
- Keep a private, hard-linked view of each running production release. A successful rebuild can replace the disk build without losing old lazy modules. Existing tabs need the old process or a refresh when an operator switches releases. Development writes lazy modules in a private run directory.
- Behind a trusted TLS terminator the shop needs a canonical HTTPS URL for origin checks and Secure cookies. BLESS_ORIGIN is validated at startup. Forwarded headers never choose the public scheme.
- Pin the generator's entire npm dependency graph in packages/create-bless/locked-deps.json. Packing supplies the local runtime's integrity. Repacking reproduced the earlier installed tarballs exactly without resolving package ranges.
- Defer large literal route groups. Smaller initial graphs cost an extra lookup on a cold click. Focus and pointer intent warm only a URL map. If it is unavailable, let the browser load a single document.
- Capture the handler deadline before aborting a request. Bind a public dev response to the opened file identity and include public contents in the release ID. Keep CLI interrupt handlers installed throughout the shutdown drain because npm can forward a second signal.
- Small dev apps compile eagerly. A large app registers every route but compiles entries as a session visits them. Use a full build as the preflight for all pages. An imported page gets the loader cut even when it has never received a request. React Refresh also reconciles a layout when a second page moves a helper to a shared chunk.
- Read Web Response bodies directly under backpressure. The first successful read allows a real 500 before commitment and cuts the conversion overhead on small API calls. Keep the alternating comparison since the two separate runs also moved the unchanged SSR path.
- Treat unknown request headers as private even without an X- prefix. The shared loader gets a headerless URL-only request. Explain records response byte counts without retaining any body data.
