# How sensitive are the comparisons?

[Full results](RESULTS.md) · [Method](README.md) · [Every paired value](../evidence/bench/sensitivity.json)

The Mac was shared. Interleaving fresh processes reduces the influence of drift, but cannot recreate an idle machine. These checks use all ten rounds of the two 100-page trials and the shop. The main scoring rules remain unchanged.

Each figure is the median standalone throughput divided by its control after matching each round. Values above 1× favor standalone. The order columns split rounds according to which engine ran first. Each time column covers five rounds. The last range recomputes the median ten times, leaving out one pair at a time.

A flag means the indicated split or range reaches both sides of 1× or touches 1×. Treat a flagged lead or deficit as especially uncertain. A consistent direction in this sample cannot rule out host load or client limitations. These ranges are descriptive and provide no statistical confidence level.

| Run | Host busy %, median | Range, % | 1-minute load, median | Near saturation / samples |
| --- | --- | --- | --- | --- |
| primary | 100.0 | 92.2–100.0 | 87.5 | 50 / 51 |
| tuned | 51.4 | 35.9–100.0 | 11.2 | 12 / 62 |
| shop | 99.8 | 87.7–100.0 | 106.5 | 22 / 24 |

Host samples use changes in whole-machine CPU counters between observations, normally 30 seconds apart. Each interval counts once. Near saturation means at least 95% busy. The totals include the browser, load generator, server and other work. The CPU column below counts only the serving processes per completed request. Lower CPU ratios use less CPU.

11 of 68 throughput comparisons had at least one flag. The [raw breakdown](../evidence/bench/sensitivity.json) applies these checks separately to CPU per request, process RSS and both completion tails.

## Against direct Node

| Trial | Workload | Clients | VMs | All | CPU | First (n) | Second (n) | Early | Late | Leave one out | Flags |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| primary | Fresh SSR | 1 | 1 | 0.235× | 4.762× | 0.235× (6) | 0.222× (4) | 0.247× | 0.224× | 0.224×–0.247× | — |
| primary | JSON | 1 | 1 | 0.653× | 1.276× | 0.555× (6) | 0.696× (4) | 0.493× | 0.786× | 0.617×–0.689× | — |
| primary | Small SVG | 1 | 1 | 1.315× | 0.322× | 1.382× (6) | 1.315× (4) | 1.073× | 1.579× | 1.200×–1.430× | — |
| primary | Large SVG | 1 | 1 | 1.111× | 0.330× | 1.123× (6) | 1.111× (4) | 1.065× | 1.261× | 1.065×–1.157× | — |
| primary | Cached data | 1 | 1 | 0.243× | 4.195× | 0.191× (6) | 0.287× (4) | 0.250× | 0.237× | 0.237×–0.250× | — |
| primary | Cache miss | 1 | 1 | 0.209× | 4.150× | 0.176× (6) | 0.223× (4) | 0.215× | 0.204× | 0.204×–0.215× | — |
| primary | Fresh SSR | 32 | 1 | 0.202× | 5.059× | 0.222× (6) | 0.194× (4) | 0.138× | 0.221× | 0.182×–0.221× | — |
| primary | JSON | 32 | 1 | 1.047× | 1.350× | 1.205× (6) | 0.614× (4) | 0.752× | 1.177× | 0.916×–1.177× | order, time, one round |
| primary | Small SVG | 32 | 1 | 1.733× | 0.449× | 1.922× (6) | 1.449× (4) | 1.307× | 1.952× | 1.575×–1.891× | — |
| primary | Large SVG | 32 | 1 | 1.454× | 0.544× | 1.477× (6) | 1.253× (4) | 0.778× | 1.649× | 1.306×–1.602× | time |
| primary | Cached data | 32 | 1 | 0.237× | 4.451× | 0.309× (6) | 0.221× (4) | 0.232× | 0.241× | 0.232×–0.241× | — |
| primary | Cache miss | 32 | 1 | 0.275× | 3.715× | 0.367× (6) | 0.275× (4) | 0.224× | 0.326× | 0.224×–0.326× | — |
| tuned | Fresh SSR | 1 | 8 | 0.255× | 5.249× | 0.250× (5) | 0.260× (5) | 0.273× | 0.236× | 0.250×–0.260× | — |
| tuned | JSON | 1 | 8 | 0.594× | 1.799× | 0.599× (5) | 0.589× (5) | 0.656× | 0.580× | 0.589×–0.599× | — |
| tuned | Small SVG | 1 | 8 | 1.292× | 0.371× | 1.252× (5) | 1.339× (5) | 1.339× | 1.225× | 1.252×–1.331× | — |
| tuned | Large SVG | 1 | 8 | 1.256× | 0.411× | 1.298× (5) | 1.243× (5) | 1.298× | 1.243× | 1.243×–1.269× | — |
| tuned | Cached data | 1 | 8 | 0.297× | 4.677× | 0.270× (5) | 0.319× (5) | 0.300× | 0.269× | 0.293×–0.300× | — |
| tuned | Cache miss | 1 | 8 | 0.255× | 4.577× | 0.248× (5) | 0.281× (5) | 0.281× | 0.254× | 0.254×–0.257× | — |
| tuned | Fresh SSR | 32 | 8 | 1.089× | 5.936× | 1.090× (5) | 1.052× (5) | 1.177× | 1.075× | 1.089×–1.090× | — |
| tuned | JSON | 32 | 8 | 1.168× | 2.018× | 1.248× (5) | 1.069× (5) | 1.217× | 1.118× | 1.118×–1.217× | — |
| tuned | Small SVG | 32 | 8 | 1.040× | 0.405× | 1.088× (5) | 1.030× (5) | 1.047× | 1.033× | 1.033×–1.047× | — |
| tuned | Large SVG | 32 | 8 | 1.042× | 0.444× | 1.045× (5) | 1.040× (5) | 1.045× | 1.040× | 1.040×–1.045× | — |
| tuned | Cached data | 32 | 8 | 1.135× | 5.638× | 1.210× (5) | 1.114× (5) | 1.255× | 1.114× | 1.115×–1.156× | — |
| tuned | Cache miss | 32 | 8 | 1.266× | 4.902× | 1.240× (5) | 1.305× (5) | 1.262× | 1.305× | 1.262×–1.270× | — |
| shop | Mixed shop | 1 | 1 | 0.372× | 2.774× | 0.399× (5) | 0.338× (5) | 0.424× | 0.321× | 0.344×–0.399× | — |
| shop | Mixed shop | 32 | 1 | 0.284× | 3.012× | 0.330× (5) | 0.244× (5) | 0.296× | 0.244× | 0.271×–0.296× | — |
| shop | Mixed shop | 1 | 8 | 0.444× | 2.919× | 0.511× (5) | 0.434× (5) | 0.755× | 0.246× | 0.435×–0.454× | — |
| shop | Mixed shop | 32 | 8 | 0.981× | 3.729× | 0.944× (5) | 1.017× (5) | 1.076× | 0.944× | 0.944×–1.017× | order, time, one round |

## Against Blood with Node

| Trial | Workload | Clients | VMs | All | CPU | First (n) | Second (n) | Early | Late | Leave one out | Flags |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| primary | Fresh SSR | 1 | 1 | 0.302× | 3.159× | 0.330× (5) | 0.239× (5) | 0.274× | 0.330× | 0.274×–0.330× | — |
| primary | JSON | 1 | 1 | 0.963× | 0.938× | 0.975× (5) | 0.952× (5) | 0.676× | 1.001× | 0.952×–0.975× | time |
| primary | Small SVG | 1 | 1 | 1.097× | 0.947× | 1.079× (5) | 1.116× (5) | 0.825× | 1.125× | 1.079×–1.116× | time |
| primary | Large SVG | 1 | 1 | 1.161× | 0.943× | 1.238× (5) | 1.083× (5) | 1.083× | 1.238× | 1.083×–1.238× | — |
| primary | Cached data | 1 | 1 | 0.366× | 2.643× | 0.420× (5) | 0.312× (5) | 0.436× | 0.312× | 0.312×–0.420× | — |
| primary | Cache miss | 1 | 1 | 0.264× | 3.480× | 0.398× (5) | 0.262× (5) | 0.262× | 0.291× | 0.262×–0.266× | — |
| primary | Fresh SSR | 32 | 1 | 0.202× | 3.780× | 0.230× (5) | 0.201× (5) | 0.185× | 0.202× | 0.201×–0.202× | — |
| primary | JSON | 32 | 1 | 0.817× | 0.950× | 0.842× (5) | 0.792× (5) | 0.761× | 0.842× | 0.792×–0.842× | — |
| primary | Small SVG | 32 | 1 | 1.244× | 1.017× | 1.218× (5) | 1.269× (5) | 1.218× | 1.305× | 1.218×–1.269× | — |
| primary | Large SVG | 32 | 1 | 1.153× | 1.045× | 1.255× (5) | 0.869× (5) | 0.869× | 1.286× | 1.050×–1.255× | order, time |
| primary | Cached data | 32 | 1 | 0.220× | 3.392× | 0.319× (5) | 0.214× (5) | 0.319× | 0.200× | 0.214×–0.225× | — |
| primary | Cache miss | 32 | 1 | 0.318× | 3.036× | 0.292× (5) | 0.344× (5) | 0.292× | 0.344× | 0.292×–0.344× | — |
| tuned | Fresh SSR | 1 | 8 | 0.302× | 3.966× | 0.299× (4) | 0.319× (6) | 0.325× | 0.278× | 0.300×–0.304× | — |
| tuned | JSON | 1 | 8 | 0.789× | 1.169× | 0.785× (4) | 0.789× (6) | 0.759× | 0.819× | 0.759×–0.819× | — |
| tuned | Small SVG | 1 | 8 | 1.021× | 0.977× | 1.021× (4) | 1.021× (6) | 1.019× | 1.022× | 1.019×–1.022× | — |
| tuned | Large SVG | 1 | 8 | 1.008× | 1.057× | 0.977× (4) | 1.028× (6) | 0.985× | 1.031× | 0.985×–1.031× | order, time, one round |
| tuned | Cached data | 1 | 8 | 0.330× | 3.705× | 0.330× (4) | 0.327× (6) | 0.321× | 0.339× | 0.321×–0.339× | — |
| tuned | Cache miss | 1 | 8 | 0.308× | 3.734× | 0.289× (4) | 0.315× (6) | 0.322× | 0.307× | 0.307×–0.308× | — |
| tuned | Fresh SSR | 32 | 8 | 1.016× | 4.914× | 0.986× (4) | 1.044× (6) | 1.095× | 0.964× | 0.993×–1.039× | order, time, one round |
| tuned | JSON | 32 | 8 | 1.095× | 1.501× | 1.054× (4) | 1.319× (6) | 1.082× | 1.107× | 1.082×–1.107× | — |
| tuned | Small SVG | 32 | 8 | 0.995× | 1.003× | 1.001× (4) | 0.995× (6) | 0.981× | 1.006× | 0.985×–1.006× | order, time, one round |
| tuned | Large SVG | 32 | 8 | 1.019× | 0.975× | 0.993× (4) | 1.047× (6) | 1.002× | 1.057× | 1.002×–1.036× | order |
| tuned | Cached data | 32 | 8 | 1.062× | 4.353× | 1.028× (4) | 1.104× (6) | 1.143× | 1.008× | 1.059×–1.065× | — |
| tuned | Cache miss | 32 | 8 | 1.159× | 4.501× | 1.182× (4) | 1.146× (6) | 1.211× | 1.108× | 1.108×–1.211× | — |
| shop | Mixed shop | 1 | 1 | 0.450× | 2.317× | 0.450× (4) | 0.422× (6) | 0.466× | 0.425× | 0.447×–0.454× | — |
| shop | Mixed shop | 32 | 1 | 0.341× | 2.541× | 0.331× (4) | 0.341× (6) | 0.350× | 0.310× | 0.339×–0.344× | — |
| shop | Mixed shop | 1 | 8 | 0.596× | 2.333× | 0.601× (4) | 0.494× (6) | 0.717× | 0.395× | 0.594×–0.599× | — |
| shop | Mixed shop | 32 | 8 | 1.130× | 3.211× | 0.968× (4) | 1.361× (6) | 1.249× | 1.011× | 1.011×–1.249× | order |

## Against Next.js

| Trial | Workload | Clients | VMs | All | CPU | First (n) | Second (n) | Early | Late | Leave one out | Flags |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| tuned | Fresh SSR | 1 | 8 | 3.082× | 0.248× | 3.195× (6) | 3.044× (4) | 2.994× | 3.134× | 3.030×–3.134× | — |
| tuned | JSON | 1 | 8 | 2.135× | 0.300× | 2.077× (6) | 2.392× (4) | 2.125× | 2.146× | 2.125×–2.146× | — |
| tuned | Small SVG | 1 | 8 | 3.314× | 0.064× | 3.240× (6) | 3.497× (4) | 3.645× | 3.257× | 3.279×–3.350× | — |
| tuned | Large SVG | 1 | 8 | 3.085× | 0.069× | 3.048× (6) | 3.106× (4) | 3.145× | 2.992× | 3.066×–3.104× | — |
| tuned | Cached data | 1 | 8 | 3.839× | 0.211× | 3.781× (6) | 3.908× (4) | 3.854× | 3.825× | 3.825×–3.854× | — |
| tuned | Cache miss | 1 | 8 | 3.812× | 0.194× | 4.033× (6) | 3.523× (4) | 3.391× | 4.082× | 3.640×–3.983× | — |
| tuned | Fresh SSR | 32 | 8 | 20.793× | 0.297× | 20.189× (6) | 21.073× (4) | 21.551× | 20.035× | 20.035×–21.551× | — |
| tuned | JSON | 32 | 8 | 7.590× | 0.277× | 7.747× (6) | 6.425× (4) | 6.694× | 7.685× | 7.496×–7.685× | — |
| tuned | Small SVG | 32 | 8 | 2.415× | 0.056× | 2.415× (6) | 2.414× (4) | 2.395× | 2.436× | 2.395×–2.436× | — |
| tuned | Large SVG | 32 | 8 | 2.170× | 0.065× | 2.098× (6) | 2.254× (4) | 2.086× | 2.342× | 2.110×–2.231× | — |
| tuned | Cached data | 32 | 8 | 23.016× | 0.252× | 23.477× (6) | 22.939× (4) | 22.904× | 23.057× | 22.975×–23.057× | — |
| tuned | Cache miss | 32 | 8 | 23.087× | 0.227× | 22.796× (6) | 23.114× (4) | 21.963× | 23.683× | 22.544×–23.629× | — |

## Does request history affect memory?

A server starts once per arm per round. The 32-client cache-miss block requests a new cache key every time. The first three numeric columns show median process-tree RSS before and after that block and the median within-block change, in MiB. The last two split fresh 32-client SSR measurements by whether they occurred earlier or later in the same process. Each cell includes its sample count.

| Trial | Runtime | Before misses | After misses | Change | SSR earlier | SSR later |
| --- | --- | --- | --- | --- | --- | --- |
| primary | node | 143.6 (10) | 161.6 (10) | 19.4 (10) | 162.5 (4) | 164.3 (6) |
| primary | blood | 209.4 (10) | 238.2 (10) | 27.3 (10) | 213.2 (4) | 236.3 (6) |
| primary | standalone | 15.2 (10) | 14.7 (10) | 0.0 (10) | 14.7 (4) | 14.3 (6) |
| tuned | node | 152.8 (10) | 176.6 (10) | 35.3 (10) | 175.3 (4) | 183.1 (6) |
| tuned | blood | 213.4 (10) | 244.7 (10) | 34.0 (10) | 231.7 (4) | 246.5 (6) |
| tuned | pool8 | 55.0 (10) | 55.2 (10) | 0.1 (10) | 55.1 (4) | 55.3 (6) |
| tuned | next | 353.1 (10) | 798.1 (10) | 392.3 (10) | 382.3 (4) | 937.3 (6) |
| control | node | 168.7 (5) | 179.5 (5) | 36.5 (5) | 187.1 (1) | 191.0 (4) |
| control | blood | 211.4 (5) | 229.0 (5) | 31.3 (5) | 208.8 (1) | 235.7 (4) |
| control | standalone | 16.9 (5) | 17.1 (5) | 0.0 (5) | 16.6 (1) | 17.1 (4) |
| control | next | 378.6 (5) | 516.4 (5) | 129.5 (5) | 378.6 (1) | 575.1 (4) |

The main score uses the larger of the two endpoint RSS readings. It can include retained memory from previous routes. This extra check was added after seeing the first three rounds with Next.js. It cannot distinguish live cache entries from allocation, garbage collection, loaded code or other process state. Other blocks can intervene. These observations alone do not demonstrate a leak.

## Cost of a small response

All three paths return the same 15 HTML bytes. These are paired differences in total server CPU per response, in microseconds. Each cell shows the median difference and the number of rounds where the extra work cost more. The estimates include differences in routing and headers. A negative number can arise from noise or process effects and cannot establish negative rendering cost.

| Clients | Runtime | Constant API minus file | React API minus constant API |
| --- | --- | --- | --- |
| 1 | node | 23.08 (10/10) | 1.81 (7/10) |
| 1 | blood | 86.08 (10/10) | -1.62 (4/10) |
| 1 | standalone | 71.35 (10/10) | 53.71 (10/10) |
| 32 | node | 14.80 (10/10) | 12.27 (6/10) |
| 32 | blood | 45.20 (10/10) | -2.34 (4/10) |
| 32 | standalone | 44.85 (10/10) | 40.84 (10/10) |
