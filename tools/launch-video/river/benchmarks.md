# What the film measures

[Live results](https://vesseljs.com/benchmarks) · [Alpha.15 report](https://vesseljs.com/benchmarks/alpha-15) · [Raw rounds](https://vesseljs.com/benchmarks.json)

## The race

Vessel 0.2.0-alpha.15 and Next.js App Router 16.5.3 served fresh HTML from the same 100-page React catalog. Each request used a new identifier and an in-memory lookup. The local Linux ARM64 virtual machine ran on an Apple M4 Pro. The server and load generator shared the host. The study used 32 concurrent clients, 1,024 warmups and 10,000 measured requests per server in each of 12 rounds.

We took the median of the 12 per-round p50s for each server. The difference is 100 × (1 − 1.10971 / 19.99017), or 94.4487%. The site displays 94.4%. The film rounds the unrounded result to **94%**. The two clocks run at 100× slow motion. They stop when each server finishes returning HTML. The artwork illustrates those timings.

| Measurement | Vessel | Next.js App Router |
| --- | ---: | ---: |
| Median response time | 1.11 ms | 19.99 ms |
| Server memory, RSS | 239.2 MiB | 397.0 MiB |
| CPU time per request | 72.5 µs | 875 µs |
| Clean build | 1.72 s | 5.37 s |
| Server launch to first working click | 253.0 ms | 326.1 ms |
| Initial external JavaScript on the native Save form | 0 B | 136,735 B |

The first three results use the same Linux catalog test. Build, first interaction and native form measurements are separate workloads. The tested Vessel server used Blood for HTTP and Node.js to render React. The film shows the standalone executable separately.

“The fastest React framework” is product positioning. In this test Vessel had the lowest median response time among the nine configurations, including Next.js App Router and Pages Router, TanStack Start, React Router on two servers, Astro with React, Nuxt and SvelteKit. It beat Next.js App Router in each round. The figure is specific to this catalog and setup.

The separate [30-pair cloud study](https://vesseljs.com/benchmarks/alpha-15) on AWS and Google Cloud used a different method and comparison set. Its median paired reduction against Next.js App Router was 90.2%. That study is linked in the draft reply and does not supply the 94% headline.

## Browser JavaScript

The final row measures the first load of the [native Save form](../../npm/benchmarks/dynamic/page.tsx) with scripting enabled. Both apps read a cookie and query SQLite. The [form action](../../npm/benchmarks/dynamic/pick/route.ts) updates the selection and returns a redirect.

Chrome measured external script transfer after compression. Vessel sent 398 bytes of HTML, no inline scripts and zero external script bytes. Next.js transferred 136,735 bytes of external scripts. Two runs of three visits per framework give 12 enabled-browser form traces. A separate React meter requires JavaScript.

The [record shop](../../../examples/runout-records/README.md) was built for this film on alpha.15. Its homepage also works with scripting disabled. The standalone shot uses a capture from that build. Its sizes and timings are independent of the catalog and form results.

## Check the numbers

Run `python3 -B tools/launch-video/river/check_numbers.py` from the repository root. It reads the archived [catalog](https://github.com/handotdev/vessel.js/blob/89d9756741734cba85b96462ac49da073f3c0ea5/examples/docs/public/benchmarks.json) and [form traces](https://github.com/handotdev/vessel.js/blob/89d9756741734cba85b96462ac49da073f3c0ea5/examples/docs/public/delivery.json) from Git at `89d9756`. Those files match the reports used to make this cut. The script checks the per-round results, visible values and browser script transfers. A shallow clone may need `git fetch origin 89d9756741734cba85b96462ac49da073f3c0ea5` first.
