# Vessel launch film | River Flight

The landscape and portrait masters each run 30 seconds at 60 fps. Frame 0 starts in motion. The flyby gives way to pencil, paper, vinyl and keyboard sounds in a 48 kHz stereo mix. There is no music or narration.

## Render on an Apple silicon Mac

Run these commands at the repository root with Xcode command line tools installed. Full exports also need Python 3 with NumPy. Set `PYTHON` to your preferred interpreter if it differs from `python3`.

```sh
bash tools/launch-video/river/render.sh wide
bash tools/launch-video/river/render.sh tall
```

Each run writes a fresh folder in the ignored `tools/launch-video/out/` directory. It contains the 1080p60 H.264 film, the stereo WAV, the final frame of the intro and the local render binaries. The encoder checks the frame timestamps, dimensions, duration and audio. No API keys, voice profiles or downloaded movies are required.

For a quick visual check, pass any frame numbers from 0 through 1799. This renders JPEGs and skips the audio and encoder. Frame 179 supplies the last river image as the mark takes on its brand colors.

```sh
bash tools/launch-video/river/render.sh wide 0 179 180 350 425 740 940 1130 1340 1460 1770
bash tools/launch-video/river/render.sh tall 0 179 180 350 425 740 940 1130 1340 1460 1770
```

## Edit map

| Seconds | Frames | Action | Source |
| --- | --- | --- | --- |
| 0 to 3 | 0 to 179 | Enter the river and reveal the mark | `src/flight.cpp`, Cam and World |
| 3 to 7 | 180 to 419 | The wordmark becomes the first word of the sentence. A pencil line under Blood opens the chart. | `src/open.hpp`, branding |
| 7 to 10 | 420 to 599 | Compare median response times | `src/open.hpp`, proof |
| 10 to 13 | 600 to 779 | Save Blue Hour with zero browser JavaScript | `src/proof.hpp`, album and control |
| 13 to 15 | 780 to 899 | Pull back from 0 B into the measurements | `src/proof.hpp`, ledger |
| 15 to 19 | 900 to 1139 | Use the React record picker to switch to After Rain | `src/proof.hpp`, codeSample and album |
| 19 to 23 | 1140 to 1379 | Gather the app and runtime into the Runout Records sleeve | `src/ship.hpp`, bundle and edition |
| 23 to 26 | 1380 to 1559 | Ship it with Vessel | `src/ship.hpp`, signature |
| 26 to 30 | 1560 to 1799 | Enter the agent prompt | `src/ship.hpp`, signature |

The edit follows one record shop across two examples. The native Save form and the interactive React picker are separate pages. The animation adapts the picker from the [Vessel docs](../../../examples/docs/app/snippet.ts).

## Sound and artwork

- [Mix cues](src/mix.py) place the original flyby and individual sound effects generated with Sound. For future narration, mute the MP4 track, place `mix.wav` at time zero and lower it under speech.
- The renderer uses the [site mark](../../../examples/docs/public/favicon.svg), [wordmark outlines](../src/glyphs.js) and [brand colors](../../../docs/vessel-logo.svg). The mark and lettering use `#ff7789` and `#fff7f5` on dark backgrounds, then `#ab0730` and `#32111e` on paper.
- The [Blue Hour](../../../examples/docs/public/sleeves/blue-hour.svg) and [After Rain](../../../examples/docs/public/sleeves/after-rain.svg) sleeves are raster copies of the site artwork. The final sleeve brings the opening river back as a print.
- The three Core Text fonts in `media/type` are static instances of the site's Sora at weights 500 and 600 and Paper Mono at 500. See the [Sora license](../../../examples/docs/public/type/sora-LICENSE.txt) and [Paper Mono license](../../../examples/docs/public/type/paper-mono-LICENSE.txt).

## Release copy and evidence

- The headline follows the Vessel homepage. The server is written in Blood. Application code remains React and TypeScript.
- The 95% figure uses 0.6895 ms for standalone Vessel and 15.26662 ms for Next.js App Router in a fresh HTML catalog test. The comparison is the median across 12 rounds on Linux ARM64 with 32 clients. It concerns that workload. Other environments can differ.
- The native Save form in the separate alpha.13 study sent 0 B of browser JavaScript. The React picker uses client JavaScript. The code on screen is an excerpt from a component.
- One executable refers to the experimental standalone build for supported apps. The standard server runs on Node.js.
- [Benchmark report](https://vesseljs.com/benchmarks) and [deployment notes](https://vesseljs.com/deployment). The local [benchmark excerpt](benchmarks.md) captures the measurements at edit time.

## Agent prompt

```text
Start a Vessel app using
https://vesseljs.com/start.md
```
