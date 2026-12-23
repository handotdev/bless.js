# Design decisions

- Keep Bless in its own local git repository, caches and lockfiles. No parent dependencies. Check packed artifacts in an unrelated temporary tree.
- Ship an explicit Node adapter as a control and fallback. Never change engines on failure. Bind loopback by default and keep the renderer private.
- One owner integrates the public API, compiler, UI and end-to-end tests. Parallel work is confined to native transport and the benchmark harness.
