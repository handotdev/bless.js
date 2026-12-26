# Ten thousand public pages in a dynamic app

Four paired rounds on Apple M4 Pro with Node v22.18.0. The first Phase 1 implementation pinned 20,000 files. The revised build stores HTML and navigation data in a single private archive. Startup also avoids rebuilding the page index inside the renderer. This comparison measures the combined change. Both versions reuse the same standalone runtime packages.

| Median measurement | Separate files | One archive | Rounds lower |
| --- | ---: | ---: | ---: |
| Clean production build, ms | 7,134.16 | 764.37 | 4/4 |
| Default startup, ms | 10,056.17 | 286.34 | 4/4 |
| Default initial RSS, MiB | 114.91 | 88.7 | 4/4 |
| Default check all paths, ms | 1,089.93 | 1,070.43 | 3/4 |
| Default RSS after reads, MiB | 119.66 | 94.2 | 4/4 |
| Default shutdown, ms | 1,091.45 | 106.54 | 4/4 |
| Direct Node startup, ms | 9,479.72 | 118.7 | 4/4 |
| Direct Node initial RSS, MiB | 120.09 | 99.24 | 4/4 |
| Direct Node check all paths, ms | 1,170.36 | 1,136.23 | 2/4 |
| Direct Node RSS after reads, MiB | 124.91 | 120.24 | 4/4 |
| Direct Node shutdown, ms | 815.76 | 13.89 | 4/4 |

The [driver](../../../bench/delivery-scale.mjs) verified 320,688 responses. The fixture lists 10,000 articles with 4,136,670 bytes of uncompressed output per build. Each adapter must serve the correct HTML and navigation data for every article, then honor a live loader for 42 cookie reads and one unlisted article. Check time includes client assertions on loopback. The RSS sum includes shared pages more than once.

Each pair uses fresh projects, the same React source, and both serving adapters on the same output. Build order and adapter order alternate. Startup spans process spawn through the first advertised address. Shutdown spans TERM through exit, with private directory cleanup checked afterward. OS caches stay warm. This measures small articles on one local filesystem.

## Thirty thousand paths on the later preview

The [queue fix](burst/README.md) also passed two fresh 30,000-page builds. Each produced one archive with 12,476,670 bytes of uncompressed HTML and JSON. Each adapter handled 60,000 public responses, 125 private cookie reads and one unlisted path per build. All 240,504 responses matched. The two runs check correctness at this scale. Startup varied with run order, so both observations are shown.

| Round | First adapter | Build, ms | Blood startup, ms | Node startup, ms | Blood RSS after reads, MiB | Node RSS after reads, MiB |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | Blood | 1,643.98 | 476.61 | 175.85 | 150 | 185.28 |
| 2 | Direct Node | 1,582.26 | 357.7 | 443.87 | 148.03 | 185.25 |

To repeat the [larger check](scale-30k.json.gz), pack the local preview at `532e3793a5c8819bcda1bd7027b66d0ac89f0ce1` and run `npm run bench:scale -- check-large 30000 2`.

## Reproduce

Use [the package instructions](../../../tools/npm/README.md) to produce local `0.2.0-alpha.19` previews at `0ba35cf` and `4d635183c77cf0a735fef7eb99f24f407d7f5f2a`. Preserve the first SDK tarball as `.work/files.tgz` in the second checkout, then measure there.

```sh
npm run bench:scale -- check-pages 10000 4 .work/files.tgz
```

The command writes new measurements to `.work/delivery/check-pages.json`. Omit the last argument to measure only the current SDK. From the checkout containing this report, `node native/experiments/phase1/scale.mjs` validates the [recorded run](scale.json.gz) and prints this table.
