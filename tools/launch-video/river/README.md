# Vessel launch film | Blue Hour

Three independent compositions share a 38-second stereo mix. The square feed cut uses 1,140 frames at 30 fps. The landscape and vertical versions each use 2,280 frames at 60 fps. The square camera, typography, app and disc all have their own framing.

## Render on an Apple silicon Mac

Use Xcode command line tools and Python 3 with NumPy. Run a command below from the repository root. Set `PYTHON` if your NumPy installation uses an interpreter other than `python3`.

```sh
bash tools/launch-video/river/render.sh square
bash tools/launch-video/river/render.sh wide
bash tools/launch-video/river/render.sh tall
```

Each export creates a fresh directory inside `tools/launch-video/out/`. It includes an H.264 MP4, a 48 kHz stereo WAV and the local renderer binaries. The encoder checks frame timestamps, resolution and audio. The renderer streams frames to the encoder in order. A full export uses one drawing thread per orientation. No API keys or voice profiles are needed.

### Compare formats and rehearse

```sh
bash tools/launch-video/river/render.sh all
```

This builds all three cuts in one output directory. Open `Compare.html` there to scrub them together or jump to a specific shot. Open `Rehearse.html` to try the optional read with a quieter backing track, edit the timing cues’ text and export the script or SRT. The editor stores changes locally when the browser allows it. The films contain only music and sound effects.

### Inspect frames and clips

Pass frame numbers to render JPEGs without encoding a movie. The clip command rebuilds the mix from source before rendering previews.

```sh
bash tools/launch-video/river/render.sh square 0 60 128 401 466 555 629 705 720 735 750 765 780 1065 1139
bash tools/launch-video/river/render.sh wide 0 119 120 180 245 367 452 805 1110 1243 1292 1466 1856 2130 2279
bash tools/launch-video/river/render.sh tall 154 335 792 1184 1286 1410 1466 1822 2110
python3 -B tools/launch-video/river/excerpts.py all tools/launch-video/out/review
```

The clip renderer accepts `disc` for the square hydration and executable preview, `save` or `loop` for a landscape preview, `both` for the two landscape clips, and `all` for the three previews. Supply `--mix path/to/mix.wav` to use a new master. Choose a fresh output folder for each pass.

## Edit map

Playback starts at zero. The main clock is in [film.cpp](src/film.cpp). Each section receives local time for the internal movements. Frame numbers in the table refer to the 60 fps masters. At 30 fps, use half the frame number rounded down.

| Playback | Frames | Picture | Source |
| --- | --- | --- | --- |
| 0 to 2 | 0 to 119 | The disc slides onto the spindle and the arm swings in. | [Loading](src/loading.hpp) |
| 2 to 3 | 120 to 179 | The macro shot keeps the needle tip in place across the cut. A shadow and a lit bevel define the engraving in the red surface. | [Pickup](src/stylus.hpp), [engraving](src/engraving.hpp) |
| 3 to 9.5 | 180 to 569 | The grooves rise around the wordmark, turn into React orbits and collapse under the Blood drop. | [Reveal](src/take.hpp) |
| 9.5 to 14.5 | 570 to 869 | A wave becomes the timing rule. Two measured times play at 100× slow motion. | [Race](src/race.hpp) |
| 14.5 to 16.5 | 870 to 989 | Both times land in the first row of the table. The last row introduces the initial browser script transfer. | [Results](src/delivery.hpp) |
| 16.5 to 21.5 | 990 to 1289 | The “Browser JavaScript” label and 0 B stay together. Save lands at 18.50. The server returns the updated form. The checkmark becomes the label on Blue Hour. | [Form](src/delivery.hpp), [record](src/meter.hpp) |
| 21.5 to 26.5 | 1290 to 1589 | Highlight the meter within the aside. The second tap registers 120 BPM. Six pulses move outward from the record. | [Meter](src/meter.hpp), [clicks](src/features.hpp) |
| 26.5 to 29 | 1590 to 1739 | The Blue Hour sleeve, React app and runtime come together as one object. The build flag is typed above the inserts. | [Sleeve](src/ship.hpp), [assembly](src/release.hpp) |
| 29 to 32.5 | 1740 to 1949 | Run the executable. The sleeve slides away from the page served by the binary. The seal becomes the favicon. | [Run](src/release.hpp), [browser capture](media/runout.png) |
| 32.5 to 36.73 | 1950 to 2203 | The favicon becomes the mark in the wordmark. The composer fills and the agent begins reading the guide. | [Agent](src/ship.hpp) |
| 36.73 to 38 | 2204 to 2279 | The mark lands on the next record. The camera continues through frame zero. | [Camera](src/film.cpp) |

The Save form and interactive meter are separate routes connected by one visual movement. The included [Runout Records project](../../../examples/runout-records/README.md) contains both. The launch animation shows the page of a real executable inside simulated browser chrome. The URL uses the example local port. The build and launch commands are animated. The original build was tested offline with a cached runtime.

## Sound and artwork

- The [mixer](src/needle_mix.py) edits the original 120 BPM Sound recording and two dry Sound effects recordings. The [effects reel](src/mix.py) supplies the keyboard and paper details. Change playback timings in the mixer, then rebuild the master and optional backing. One clock drives the six mechanical clicks, the cursor press, the pulse around the vinyl and the moving waveform.
- The approach and release share an uninterrupted mechanical sound at the loop boundary. The downbeat falls at 3.00. The taps land every 0.50 seconds from 23.50 through 26.00. In the square film, those are frames 705, 720, 735, 750, 765 and 780. Return lands at 27.29 for the build, 30.49 for the executable and 35.82 for the agent prompt.
- The renderer uses the [site mark](../../../examples/docs/public/favicon.svg), [wordmark outlines](../src/glyphs.js) and [brand colors](../../../docs/vessel-logo.svg). The mark and lettering use `#ff7789` and `#fff7f5` on the dark River background, `#0f0c0e`.
- The [Blue Hour](../../../examples/docs/public/sleeves/blue-hour.svg), [After Rain](../../../examples/docs/public/sleeves/after-rain.svg) and [Melt Index](../../../examples/docs/public/sleeves/melt-index.svg) sleeves are raster copies of the site artwork. The final sleeve includes a two-color print of the river.
- The three Core Text fonts in `media/type` are static instances of the site's Sora at weights 500 and 600 and Paper Mono at 500. See the [Sora license](../../../examples/docs/public/type/sora-LICENSE.txt) and [Paper Mono license](../../../examples/docs/public/type/paper-mono-LICENSE.txt).

```sh
mkdir -p tools/launch-video/out
python3 -B tools/launch-video/river/src/needle_mix.py tools/launch-video/out/full.wav
python3 -B tools/launch-video/river/src/needle_mix.py tools/launch-video/out/under.wav --under
python3 -B tools/launch-video/river/check_numbers.py
```

## Release copy and evidence

The headline follows the product positioning. [Benchmark notes](benchmarks.md) give the actual test population, versions, comparison and source exports. The standalone executable includes Blood, V8, the app and its assets. The [deployment guide](https://vesseljs.com/deployment) lists the experimental build's platform and route constraints. The film uses the included project `runout-records`.

The final exchange animates the following prompt. It does not submit a request to any service.

```text
Start a Vessel app using
vesseljs.com/start.md
```
