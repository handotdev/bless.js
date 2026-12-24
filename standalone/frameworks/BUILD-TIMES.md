# What the build clock includes

[Framework comparison](results.html#build-production/clean/next) · [Optimizations](EXPERIMENTS.md) · [Build timings](../evidence/bench/build-clock-01/summary.json) · [Command logs](../evidence/bench/build-clock-01/commands/) · [Linker timings](../evidence/vessel/compiler/link-large-01/summary.json)

The [original study](../evidence/bench/vessel-builds-01/summary.json) measured a build from outside the command. Vessel prints the time from entering its standalone build function through assembling the executable. It starts that clock after loading the CLI and stops it before saving the report and publishing the output. This is why timing the whole command can give a different answer.

These are the 32 Vessel builds from the comparison, in milliseconds. Columns show medians with the full range. Outside is computed separately for each build. Do not sum the columns of medians.

| Step | Wall ms | Reported ms | Outside ms |
| --- | --- | --- | --- |
| Clean | 1,335 (835–2,146) | 808 (629–996) | 522 (206–1,150) |
| Unchanged | 810 (759–1,668) | 582 (538–898) | 241 (217–788) |
| After an edit | 912 (873–1,688) | 679 (653–946) | 241 (220–761) |
| Edit reverted | 898 (844–1,084) | 651 (626–831) | 232 (218–263) |

## Changing only the invocation

The follow-up covered 96 additional builds. The two commands alternate which runs first in each round. Both use the installed SDK and the same Node version. Every executable, including the edit, had to match the hash from the original study for its exact phase. Dependencies were already installed.

- **npm** runs `npm run build -- --standalone`.
- **direct** runs `node node_modules/vesseljs/bin/vessel.mjs build --standalone` from the project root. This bypasses npm’s lifecycle hooks. The fixture has none. The ordinary build command remains the supported interface.

![Build time per round for npm and direct invocation](build-timing.svg)

| Step | Command | Wall ms | Reported ms | Outside ms | Residual to print | After print |
| --- | --- | --- | --- | --- | --- | --- |
| Clean | npm | 1,098 (1,058–3,329) | 868 | 219 (210–1,046) | 211 | 7.8 |
| Clean | direct | 926 (890–4,130) | 824 | 104 (99–111) | 99 | 4.5 |
| Unchanged | npm | 983 (905–1,273) | 757 | 229 (221–399) | 220 | 8.2 |
| Unchanged | direct | 876 (807–955) | 759 | 118 (110–155) | 113 | 4.9 |
| After an edit | npm | 1,105 (1,039–2,134) | 867 | 234 (225–248) | 225 | 7.9 |
| After an edit | direct | 982 (897–1,465) | 856 | 119 (109–234) | 114 | 4.9 |
| Edit reverted | npm | 1,064 (1,037–1,228) | 826 | 237 (225–359) | 227 | 8.0 |
| Edit reverted | direct | 976 (923–1,953) | 859 | 120 (114–163) | 115 | 4.9 |

Residual to print is the time to the CLI summary minus the reported build time. It includes process startup, module loading, any edit, publishing the output and delivering stdout. After print covers the remaining time until the command closes. These clocks cannot identify which specific operation caused an outlier.

| Step | Saved ms | Direct faster | npm first | Direct first | Omit one |
| --- | --- | --- | --- | --- | --- |
| Clean | 167 | 11/12 | 167 | 169 | 160 to 173 |
| Unchanged | 95 | 12/12 | 99 | 95 | 93 to 98 |
| After an edit | 138 | 10/12 | 149 | 127 | 135 to 141 |
| Edit reverted | 86 | 10/12 | 104 | 40 | 77 to 95 |

Saved milliseconds are the median paired difference, npm minus direct. Positive values favor direct invocation. The next two time columns split the pairs by invocation order. The last column omits one round at a time and gives the lowest and highest resulting medians. These additional runs keep the original release rankings intact.

## Changing only server module resolution

The [linker study](../vessel/link-study.mjs) switches between the earlier resolver and the [release planner](../vessel/resolver.mjs) in separate fixture installations at each project size. It times the warmed linker and then the full repeat build, checking the server bundle, inputs, notices and executable for equality. Each full build includes type checking. The ratio is the median of same-round earlier time divided by release time. The compiler can overlap some steps, so a linker speedup need not produce the same gain on the whole command.

| Pages | Scope | Earlier ms | Release ms | Speedup | Release faster |
| --- | --- | --- | --- | --- | --- |
| 100 | Link only | 388 (364–541) | 83 (73–95) | 4.80× | 10/10 |
| 100 | Complete rebuild | 1,174 (1,136–1,297) | 1,048 (1,015–1,143) | 1.12× | 5/5 |
| 1,000 | Link only | 5,019 (4,802–5,210) | 296 (285–365) | 17.13× | 10/10 |
| 1,000 | Complete rebuild | 7,717 (7,480–7,975) | 2,135 (2,015–3,141) | 3.59× | 5/5 |

## Verify

```sh
node standalone/frameworks/build-clock.mjs build-clock-01 --check
node standalone/vessel/link-study.mjs link-large-01 --check
node standalone/frameworks/build-timing.mjs --check
```

For a fresh comparison, follow the [local setup](README.md#run-a-new-comparison). Preserve the original production build logs in the benchmark work directory. Use new labels for each new run.

```sh
node standalone/frameworks/build-clock.mjs clock-repeat study vessel-builds-01
node standalone/vessel/link-study.mjs linker-repeat local large
```
