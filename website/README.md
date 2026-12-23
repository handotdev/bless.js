# Bless website

[blessjs.com](https://blessjs.com) is a static export of a Bless app. It includes the homepage, [documentation](https://blessjs.com/docs), and a [working example](https://blessjs.com/example).

## Run locally

Use Node.js 22.18 or later and npm 10. From the repository root, run

```sh
cd website
npm ci --ignore-scripts
cp ../artifacts/create-bless-0.1.0-alpha.1.tgz public/
npm run dev -- --port 3428
```

Open [the local site](http://127.0.0.1:3428). The app uses the framework package in `../artifacts/`. Copying the starter makes the download link work locally. On platforms without a bundled Blood binary, use `npm run dev -- --engine node --port 3428`.

## Export for production

On Apple silicon macOS or Linux arm64 with glibc, run the following commands from `website/`.

```sh
npm run check
npm run export
```

The export starts a temporary Blood server on loopback and checks that each page's HTML matches its navigation data. It writes the three pages, JSON responses, browser assets, and Vercel routing configuration to `dist/`. Deploy only that directory to the existing `blessjs` project. The starter download redirects to a pinned release in this repository.

## Update the example

The homepage reads `app/example/page.tsx` to display the same source that runs in the preview. Keep that file public. After changing the example or its artwork, refresh the download from `website/`.

```sh
zip -X public/record-picker.zip app/example/* public/sleeves/*.svg
```

The [benchmark data](public/benchmarks.json) includes the original trials, the Node control, and a separate edit-latency comparison for a development build. Font licenses are in [public/type](public/type/).
