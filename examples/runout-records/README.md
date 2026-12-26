# Runout Records

This is the app shown when the record comes out of its sleeve. The launch film uses [a capture](../../tools/launch-video/river/media/runout.png) from this app running in a single executable. The chrome, prompt and sleeve are animated.

The home page renders [a native form](app/page.tsx). The [POST handler](app/pick/route.ts) sets a cookie and redirects back to the shop. The separate [tempo page](app/tempo/page.tsx) places a React control inside a static aside. A 500 ms gap between taps gives 120 BPM. The waveform and spinning record are the film’s illustration of the taps.

## Reproduce the build

These commands start in this directory. The tested environment used Node.js 22.18.0 and npm 10.9.3 for the build, with Vessel 0.2.0-alpha.15 and React 19.3.1. The [deployment guide](https://vesseljs.com/deployment#part-4) lists compatible systems and limitations of experimental standalone builds.

```sh
npm ci
npm run check
npm run build -- --standalone
./dist/runout-records --host 127.0.0.1 --port 3000
```

Open the [shop](http://127.0.0.1:3000/) with JavaScript disabled, save Blue Hour and reload the page. Re-enable JavaScript and visit the [meter](http://127.0.0.1:3000/tempo). Stop the server with Control-C when finished.

## What the production test checked

- On Apple silicon, the output directory contained a single 48,574,720-byte executable. It bundled the app, its assets, Blood 0.0.19 and V8. System libraries are still required.
- We copied the executable into an otherwise empty directory. The server ran with an empty PATH and no adjacent files. Node.js was on the build machine. It was absent from the server’s launch path.
- The compiler selected `html` for the home page and `islands` for the separate tempo page. Chrome received the same pictures with scripting enabled and disabled on the home page. The browser requested zero scripts there.
- The form returned GET 200, POST 303 and GET 200. The saved state survived a refresh. A second click removed the record. On the tempo page, six clicks half a second apart returned 120 BPM.
- The compact visual example is separate from the [benchmark fixture](../../tools/launch-video/river/benchmarks.md). The benchmark value of 398 bytes describes that fixture's HTML. This shop's styled home page returned 574 bytes of HTML.

App artwork comes from the [Vessel example](../docs/public/sleeves/blue-hour.svg). [Sora license](sora-LICENSE.txt) · [Project license](LICENSE)
