# Contributing to Vessel

Found a bug? A small example that reproduces it helps us fix it. If a guide left you stuck, tell us which step and what you saw.

[Report a bug](https://github.com/handotdev/vessel/issues/new?template=bug.yml) · [Suggest a feature](https://github.com/handotdev/vessel/issues/new?template=feature.yml) · [Ask a question](https://github.com/handotdev/vessel/discussions)

If you suspect a vulnerability, [report it privately](SECURITY.md). Keep the details out of public issues, discussions and pull requests.

## Run Vessel from source

Use Node.js 22.24.0 and npm 10 to match the main Linux checks. If you’re working from a fork, use its URL in the first command.

```sh
git clone https://github.com/handotdev/vessel.git
cd vessel
git switch -c my-change
npm ci --ignore-scripts --include=dev --include=optional
npm run prime:npm
npm test
```

`prime:npm` installs the starter’s TypeScript compiler and the SDK compressor. For a quicker look at the examples, use the [small checkout](START-HERE.md#small-checkout). Run `git sparse-checkout disable` while online before running the full suite.

### Try a change

Run `npm run shop -- --engine node` from the repository root. Open the printed URL, search for **Blue** and open **Blue Hour**. In a second terminal, run `npm run inspect -- /records/blue-hour` to see which route handled the request.

The [record shop](examples/shop/) uses the local framework, so you can test changes before packaging them. The workspace CLI is still called `bless`. New apps use `vessel`. The [docs site](examples/docs/) uses a published version of `vessel-react`.

## What to test

Choose the checks closest to your change. Run commands from the repository root.

- For [framework changes](packages/blessjs/src/), add a regression test under [`tests/`](tests/). Run it directly, for example `node --test tests/routing.test.mjs`, then run `npm test`.
- For the default server on Apple silicon or glibc Linux ARM64 or x64, run `npm run restore` and `npm run test:delivery`. To test native source changes, [rebuild the listener](native/README.md) first.
- For the [starter, CLI or packaging](tools/npm/), run `npm run test:npm -- --browser` with Chrome installed. It builds and tests local preview packages.
- For the [docs site](examples/docs/), preview with `npm run docs -- --engine node`. Run `node tools/docs-sync.mjs` and `npm run build:docs` to check the examples and export.
- For the [experimental standalone build](standalone/), run `npm run test:standalone` and `npm run check:production`.
- For [benchmarks](BENCHMARKS.md), run `node tools/verify-benchmarks.mjs` to recompute the published figures from the recorded data.

For a guide, follow the steps as a reader would. Check that code copied into a fresh app works. Keep generated reports, local databases and unrelated changes to recorded results out of the diff.

## Open a pull request

1. Target `main` with one focused change. Link the issue if there is one.
2. Describe what a user sees before and after. For a bug, include the smallest reproduction. For a visual change, include a screenshot.
3. List the checks you ran and any platform you couldn’t test. Remove secrets and personal data from output.
4. Keep your branch up to date with `main`. The required **Vessel package checks** run on documentation changes too.

The [release workflow](tools/npm/README.md#automatic-releases) handles package versions and publishing after merge.
