# Vessel website

Run `npm run dev` to edit this local preview. You can run `npm ci` first if you created a source-only copy. Use Node 22.18+ and npm 10+. Keep the local packages in `vendor` and `public`.

- The main page is `app/page.tsx`. The component example lives under `app/example`.
- `app/benchmarks.tsx` plays the two measured build durations. The bars display medians from the saved study.
- `app/measures.tsx` compares workload results from `public/benchmarks.json`. Choose **Throughput** or **Timings**.
- `/benchmarks` explains the test. `/results.html` is the full interactive report. The page loads it only when you follow a link.
- The starter download in `public` contains its own SDK. The copy under `vendor` builds this site.

To make a one-file Mac build on Apple silicon, use

```sh
npm run build -- --standalone
./dist/vessel-site --host 127.0.0.1 --port 3000
```

For Linux, use `--target linux-arm64` or `--target linux-x64` at the end of the build command. Each build replaces the same output path. The SQLite demos elsewhere in this checkout are separate apps. This site has no persistent database.

This is a local alpha. The benchmark ran on one Apple M4 Pro. The public domain and repository links are references. Running these commands leaves those services unchanged.
