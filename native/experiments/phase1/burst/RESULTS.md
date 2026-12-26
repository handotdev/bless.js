# Fresh connections on the 101-route catalog

The [method and limits](README.md) explain the two experiments. Each cell below counts failed attempts / total attempts. The three builds ran in rotating order. The first experiment used 32 launches per build, the second 20. All clients used local HTTP/1.1 with identity encoding and no retries.

| Attempt group | alpha.18 | Before queue fix | After queue fix |
| --- | ---: | ---: | ---: |
| First wave, all 256 together | 2,002 / 4,096 | 1,957 / 4,096 | 0 / 4,096 |
| First wave, eight groups of 32 | 0 / 4,096 | 0 / 4,096 | 0 / 4,096 |
| Seven later waves of 256 | 0 / 57,344 | 0 / 57,344 | 0 / 57,344 |
| Warmup at 32 | 0 / 40,960 | 0 / 40,960 | 0 / 40,960 |
| Timed at 32 | 0 / 409,600 | 0 / 409,600 | 0 / 409,600 |
| Warmup at 64 | 0 / 40,960 | 0 / 40,960 | 0 / 40,960 |
| Timed at 64 | 0 / 409,600 | 0 / 409,600 | 0 / 409,600 |
| Warmup at 128 | 0 / 40,960 | 0 / 40,960 | 0 / 40,960 |
| Timed at 128 | 0 / 409,600 | 0 / 409,600 | 0 / 409,600 |
| Warmup at 256 | 6,278 / 40,960 | 4,673 / 40,960 | 0 / 40,960 |
| Timed at 256 | 0 / 409,600 | 0 / 409,600 | 0 / 409,600 |
| 32 fresh clients after 256 | 0 / 40,960 | 0 / 40,960 | 0 / 40,960 |

| Build | Attempts | Failed | First waves with errors out of 16 | 256-client warmups with errors out of 20 |
| --- | ---: | ---: | ---: | ---: |
| alpha.18 | 1,908,736 | 8,280 | 16 | 20 |
| Before queue fix | 1,908,736 | 6,630 | 16 | 20 |
| After queue fix | 1,908,736 | 0 | 0 | 0 |

All observed failures were HTTP 502 on fresh connections. Each success passed the catalog content and UUID checks. The host wall and monotonic clocks differed by 2 ms across the two experiments.

## Timed requests after warmup

These are medians of 20 blocks per configuration. Warmup failures are included above. Each cell shows completion p50 / p95 in ms / successful requests per second. A fast timed interval can follow an unsuccessful warmup.

| Clients | alpha.18 | Before queue fix | After queue fix |
| --- | ---: | ---: | ---: |
| 32 | 0.796 / 1.580 / 32,649 | 0.677 / 1.345 / 39,762 | 0.683 / 1.369 / 39,227 |
| 64 | 1.730 / 3.193 / 31,761 | 1.463 / 2.788 / 39,169 | 1.449 / 2.778 / 39,268 |
| 128 | 3.649 / 5.430 / 31,637 | 3.087 / 4.634 / 38,111 | 3.088 / 4.905 / 38,667 |
| 256 | 7.832 / 10.032 / 31,051 | 6.676 / 8.476 / 37,168 | 6.634 / 8.074 / 37,483 |
