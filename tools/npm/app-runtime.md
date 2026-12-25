## Check the production output

Production can skip hydration when a page and its layouts contain only literal JSX. Run `npm run explain -- /` after a build to inspect the initial JavaScript. The interactive starter uses React in the browser.

The first standalone build downloads only the selected runtime. For an offline build, prepare the runtime while connected.

```sh
./node_modules/.bin/vessel runtime --target linux-x64
npm run build -- --standalone --target linux-x64 --offline
```

The other targets are `linux-arm64` and `darwin-arm64`. Build the macOS executable on a Mac with `codesign`. Omit `--target` in both commands to use the current platform. Set `VESSEL_RUNTIME_CACHE` to reuse the runtime across build jobs.
