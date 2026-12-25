# Create Vessel App

Create a full-stack React and TypeScript app with Vessel. You need Node.js 22.18+ and npm 10+. Blood is bundled.

```sh
npx create-vessel-app@latest my-app
cd my-app
npm run dev
```

If the app doesn’t open automatically, use the address printed in your terminal. Click **Add a star** twice, then change `"Hello"` to `"Welcome"` in `app/page.tsx`. The page updates and keeps both stars.

Omit the directory for a prompt or use `.` inside an empty folder. Use `--yes` for the default name, `--no-install` to write the project without downloading dependencies, or `--offline` to install from a populated npm cache. For a fully offline run, the generator must also be cached.

For server rendering on Vercel, commit the generated `Dockerfile.vercel`, ignore files and lockfile alongside your code. Import the repository, choose the folder containing `package.json` as the root and use the Container preset. The [Container runtime](https://vercel.com/docs/functions/runtimes/container) is in beta. The starter deploys the same Blood + Node.js server as `npm run build` and `npm start`, including production dependencies.

For static hosting, `npm run export` writes `dist/`. Use `generateStaticParams()` to enumerate dynamic paths and `export const prerender = true` for public fixed-page loaders. See [Deployment](https://vesseljs.com/deployment) for hosting options and standalone limits.

New apps use the native TypeScript 7 checker. Existing apps can keep TypeScript 6. A production page with only literal JSX and simple layouts can serve zero browser JavaScript. Check with `npm run explain -- /` after building.

The first `npm run build -- --standalone` downloads the selected runtime. To prepare an offline build, run `./node_modules/.bin/vessel runtime` while connected, then `npm run build -- --standalone --offline`. See the [framework package](https://www.npmjs.com/package/vessel-react) for cross-build targets and cache settings.

This alpha includes native listeners for Apple silicon and glibc Linux on ARM64 and x64. Other platforms can try `npm run dev -- --engine node`. Standalone deployment is experimental.

[Framework package](https://www.npmjs.com/package/vessel-react) · [Vessel](https://vesseljs.com)
