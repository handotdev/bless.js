# Fresh connections on the 101-route catalog

These previews have identical Blood binaries and app builds. The only package file that changed is the [request handling code](../headers/README.md).

The [method and limits](README.md) explain the two experiments. Each cell below counts failed attempts / total attempts. The three builds ran in rotating order. The first experiment used 32 launches per build, the second 20. All clients used local HTTP/1.1 with identity encoding and no retries.

| Attempt group | alpha.18 | Earlier preview | Updated preview |
| --- | ---: | ---: | ---: |
| First wave, all 256 together | 2,012 / 4,096 | 0 / 4,096 | 0 / 4,096 |
| First wave, eight groups of 32 | 0 / 4,096 | 0 / 4,096 | 0 / 4,096 |
| Seven later waves of 256 | 0 / 57,344 | 0 / 57,344 | 0 / 57,344 |
| Warmup at 32 | 0 / 40,960 | 0 / 40,960 | 0 / 40,960 |
| Timed at 32 | 0 / 409,600 | 0 / 409,600 | 0 / 409,600 |
| Warmup at 64 | 0 / 40,960 | 0 / 40,960 | 0 / 40,960 |
| Timed at 64 | 0 / 409,600 | 0 / 409,600 | 0 / 409,600 |
| Warmup at 128 | 0 / 40,960 | 0 / 40,960 | 0 / 40,960 |
| Timed at 128 | 0 / 409,600 | 0 / 409,600 | 0 / 409,600 |
| Warmup at 256 | 6,446 / 40,960 | 0 / 40,960 | 0 / 40,960 |
| Timed at 256 | 0 / 409,600 | 0 / 409,600 | 0 / 409,600 |
| 32 fresh clients after 256 | 0 / 40,960 | 0 / 40,960 | 0 / 40,960 |

| Build | Attempts | Failed | First waves with errors out of 16 | 256-client warmups with errors out of 20 |
| --- | ---: | ---: | ---: | ---: |
| alpha.18 | 1,908,736 | 8,458 | 16 | 20 |
| Earlier preview | 1,908,736 | 0 | 0 | 0 |
| Updated preview | 1,908,736 | 0 | 0 | 0 |

All observed failures were HTTP 502 on fresh connections. Each success passed the catalog content and UUID checks. The host wall and monotonic clocks differed by 1 ms across the two experiments.

## Timed requests after warmup

These are medians of 20 blocks per configuration. Warmup failures are included above. Each cell shows completion p50 / p95 in ms / successful requests per second. A fast timed interval can follow an unsuccessful warmup.

| Clients | alpha.18 | Earlier preview | Updated preview |
| --- | ---: | ---: | ---: |
| 32 | 0.800 / 1.604 / 32,113 | 0.687 / 1.381 / 39,142 | 0.674 / 1.348 / 40,038 |
| 64 | 1.751 / 3.175 / 31,776 | 1.477 / 2.792 / 38,779 | 1.427 / 2.714 / 39,913 |
| 128 | 3.734 / 4.964 / 31,893 | 3.132 / 4.143 / 38,371 | 3.030 / 4.251 / 39,342 |
| 256 | 7.852 / 9.436 / 31,435 | 6.615 / 7.913 / 37,473 | 6.495 / 8.087 / 38,215 |
