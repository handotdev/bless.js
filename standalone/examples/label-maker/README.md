# Label maker

Give a record a title, an artist and a side. Submit the form and reload the resulting URL. The server renders the same label. The application sends nothing off the machine and stores no records. **Use public text only.** The fields appear in the URL and can enter browser history and server logs.

On the verified Mac, start from the Vessel repository root.

```sh
./standalone/artifacts/label-compact/darwin-arm64/label-maker --host 127.0.0.1 --port 3000
```

[Open the sample](http://127.0.0.1:3000/?title=Glass+Orchard&artist=City+Lines&side=B) · [All target files](../../artifacts/label-compact/) · [SHA-256](../../artifacts/label-compact/SHA256SUMS) · [Results](../../evidence/label-compact.json)

## What to look at

- [The page](app/page.tsx) puts a typed server loader and a React component with hooks in one file. Without browser JavaScript, the form submits a GET request. With React running, the button sends JSON to the local API and changes the URL without a document reload.
- [The server module](lib/label.server.ts) imports the real [Zod](https://zod.dev/basics) package. It trims fields, checks lengths and rejects extra properties. Both paths use it. The browser gets the validated result.
- [The API](app/api/label/route.ts) returns 200 for a valid label, 400 for malformed JSON and 422 for a failed schema check. It has no side effects.

## Rebuild from the starter

Run from the repository root. Only the development machine needs Node, npm and the package cache or registry. Each command below affects the new project.

```sh
example="$PWD/standalone/examples/label-maker"
project="$(mktemp -d)/label-maker"
npm run create:standalone -- "$project"
cp "$example/app/page.tsx" "$example/app/style.css" "$project/app/"
cp -R "$example/app/api" "$project/app/"
cp -R "$example/lib" "$project/"
cd "$project"
npm install --save-exact zod@4.6.0
npm run build -- --standalone
./dist/label-maker --host 127.0.0.1 --port 3000
```

This additional example uses the frozen local archives. It is independent of the seven-app release matrix and the timing comparisons. The [test driver](check.mjs) checks Zod's integrity and license, changes a private validation message, rebuilds, verifies that every browser file stayed identical, and restores the original executable digest. It removes the disposable project before serving the relocated Mac file.

To repeat the checks, use a fresh result label on a Mac configured for [release verification](../../VERIFICATION.md). Omit `--linux` to skip Docker. Omit `--fetch` to require the cached starter and Zod.

```sh
node standalone/examples/label-maker/check.mjs recheck --linux --fetch
```

## How the import affects the file

The example uses `import * as z from "zod"`. Changing that single line from `import { z } from "zod"` kept the existing `z.string()` calls and made the Mac executable 364,032 bytes smaller. The build report attributed most of the difference to locale modules. The count fell from 63 to two. The import spelling matters here because the bundler can follow the individual exports used in this schema.

| Server code with Zod 4.6.0 | Mac file in bytes | Gzip level 6 | Server script | Zod contribution | Locale portion |
| --- | ---: | ---: | ---: | ---: | ---: |
| `import { z }` | 4,624,096 | 2,138,476 | 708,588 | 448,459 | 256,936 |
| **`import * as z`** | **4,260,064** | **2,068,789** | **345,251** | **85,502** | **2,720** |
| Individual named exports | 4,260,064 | 2,068,789 | 345,251 | 85,502 | 2,720 |
| [Zod Mini](https://zod.dev/packages/mini) with `.check()` | 4,190,944 | 2,048,305 | 276,262 | 16,651 | 30 |

The last two columns use esbuild estimates for uncompressed script fragments. Locale bytes are part of Zod's total. Gzip measures distribution of the entire executable. The two equally sized builds have different SHA-256 digests. Mini saved another 69,120 bytes and required a different schema. These measurements apply to this app and compiler.

All four variants passed the same Mac HTTP checks and produced identical browser assets. The [original](../../evidence/label-example.json) and [selected](../../evidence/label-compact.json) forms also passed the three-target and browser tests. Inspect the [source variants and numbers](../../evidence/label-imports-final.json). After populating the cache with the example check, run `node standalone/examples/label-maker/size.mjs another-comparison` from the repository root to repeat the [comparison](size.mjs).
