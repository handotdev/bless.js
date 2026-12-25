# Vessel launch film | River Flight

The landscape and portrait masters each run 30 seconds at 60 fps. Frame 0 starts in motion. The score, sound effects and closing keyboard sequence are mixed in stereo at 48 kHz. There is no narration.

## Render on an Apple silicon Mac

Run these commands at the repository root with Xcode command line tools installed. Full exports also need Python 3 with NumPy. Set `PYTHON` to your preferred interpreter if it differs from `python3`.

```sh
bash tools/launch-video/river/render.sh wide
bash tools/launch-video/river/render.sh tall
```

Each run writes a fresh folder in the ignored `tools/launch-video/out/` directory. It contains the 1080p60 H.264 film, the stereo WAV, the final frame of the intro and the local render binaries. The encoder checks the frame timestamps, dimensions, duration and audio. No API keys, voice profiles or downloaded movies are required.

For a quick visual check, pass any frame numbers from 0 through 1799. This renders JPEGs and skips the audio and encoder. Frame 179 provides the texture for the push into the mark.

```sh
bash tools/launch-video/river/render.sh wide 0 179 180 350 425 740 940 1130 1340 1460 1770
bash tools/launch-video/river/render.sh tall 0 179 180 350 425 740 940 1130 1340 1460 1770
```

## Edit map

| Seconds | Frames | Action | Source |
| --- | --- | --- | --- |
| 0 to 3 | 0 to 179 | Enter the river and reveal the mark | `src/flight.cpp`, Cam and World |
| 3 to 5 | 180 to 299 | Push through the mark into the speed claim | `src/open.hpp`, speed |
| 5 to 7 | 300 to 419 | Reveal the native server language in red glass | `src/open.hpp`, glass |
| 7 to 10 | 420 to 599 | Compare the median response times | `src/proof.hpp`, race |
| 10 to 13 | 600 to 779 | Save Blue Hour with zero browser JavaScript | `src/proof.hpp`, zero |
| 13 to 15 | 780 to 899 | Pull back from 0 B into the measurements | `src/proof.hpp`, wall |
| 15 to 19 | 900 to 1139 | React orbits, TSX and an animated counter | `src/proof.hpp`, react |
| 19 to 23 | 1140 to 1379 | The file vortex resolves into a single executable | `src/box.hpp`, binary |
| 23 to 26 | 1380 to 1559 | Return to the river and ship | `src/ship.hpp`, ship |
| 26 to 30 | 1560 to 1799 | Enter the agent prompt | `src/ship.hpp`, endcard |

The 0 B demonstration uses the Blue Hour record from the Vessel demo. The native form and the interactive counter illustrate separate pages. Both are animated examples.

## Sound and artwork

- [Mix cues](src/mix.py) align the instrumental, opening flyby and foley. The score and foley were generated for this film with Sound. For future narration, mute the MP4 track, place the rendered `mix.wav` at time zero and lower it under speech.
- The renderer uses the [site mark](../../../examples/docs/public/favicon.svg), the [original wordmark outlines](../src/glyphs.js) and a raster copy of the [Blue Hour sleeve](../../../examples/docs/public/sleeves/blue-hour.svg).
- The three Core Text fonts in `media/type` are static instances of the site's Sora at weights 500 and 600 and Paper Mono at 500. See the [Sora license](../../../examples/docs/public/type/sora-LICENSE.txt) and [Paper Mono license](../../../examples/docs/public/type/paper-mono-LICENSE.txt).

## Release copy and evidence

- The headline follows the Vessel homepage. The server is written in Blood. Application code remains React and TypeScript.
- The 95% figure uses 0.6895 ms for standalone Vessel and 15.26662 ms for Next.js App Router in a fresh HTML catalog test. The comparison is the median across 12 rounds on Linux ARM64 with 32 clients. It concerns that workload. Other environments can differ.
- The native Save form in the separate alpha.13 study sent 0 B of browser JavaScript. Adding the interactive React counter sends JavaScript. The displayed counter is a snippet inside a component.
- One executable refers to the experimental standalone build for supported apps. The standard server runs on Node.js.
- [Benchmark report](https://vesseljs.com/benchmarks) and [deployment notes](https://vesseljs.com/deployment). The local [benchmark excerpt](benchmarks.md) captures the measurements at edit time.

## Agent prompt

```text
Start a Vessel app using
https://vesseljs.com/start.md
```
