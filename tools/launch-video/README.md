# Vessel launch film

[River Flight](river/README.md) is the 30-second social cut. Follow a record shop from a server-rendered Save button through a React interaction to a standalone executable. The landscape and portrait versions use separate layouts and share an effects-only mix.

```sh
# Apple silicon Mac with Xcode command line tools and Python 3 with NumPy
bash tools/launch-video/river/render.sh wide
bash tools/launch-video/river/render.sh tall
```

See the [River Flight edit map](river/README.md#edit-map) for individual shots and still previews. Both renderers write generated files under the ignored `out/` folder.

## Original silent film

The [timeline](TIMELINE.md) maps each shot to its source, copy and edit points. The silent master runs for 30 seconds at 1920 × 1080 and 60 fps.

## Render from a fresh checkout

Use Node.js 22.18 or later, Google Chrome with WebGL 2, and FFmpeg with the `libx264` encoder on your PATH. Run these commands from the repository root.

```sh
npm ci --ignore-scripts --include=dev --include=optional
node tools/launch-video/render.mjs
```

The first command installs the workspace dependencies, including Playwright and esbuild. Skip it if they're already installed. The second writes **`tools/launch-video/out/Vessel.mp4`** and **`tools/launch-video/out/Vessel.html`**. The renderer uses the installed Chrome browser. No dev server, audio files, API keys or existing movie are needed.

## Iterate on a shot

Run `node tools/launch-video/render.mjs` with one of these options. Every run rebuilds the HTML player. Reload it in Chrome after an edit.

| Option | Result under `out/` |
| --- | --- |
| `--player` | `Vessel.html` with embedded code, data and font. No encoding. |
| `--clip 0 7.08` | `Clip-0-7.08.mp4` covers the eye, sunset and river headlines. |
| `--clip 19.85 25.57` | `Clip-19.85-25.57.mp4` covers Blood through One. |
| `--still 23.42` | `Frame-23.42.jpg` uses the full render's motion sampling. |
| `--graphics` | `graphics/` holds six benchmark designs in wide and portrait formats. |

Use **Space** to play or pause and **← / →** to step one frame. The scrubber shows elapsed seconds and a zero-based frame number. Chrome draws the player live, so it may skip frames on complex shots. Check the MP4 for final pacing and motion blur. Clip boundaries round to the nearest frame and exclude the end frame.

All output stays in the ignored `out/` directory. Another render with the same options replaces that output. Save a separate local copy before revising a cut you want to keep.

## Edit the source

- Start in [src/film.js](src/film.js) for shot order, chart animation, motion sampling and stills. [src/spec.js](src/spec.js) sets duration, frame rate, type sizes and alignment.
- Change captions in [src/letters.js](src/letters.js) and the corresponding graphic in `poster()` in `film.js`. Change the live opening title in [src/blink.js](src/blink.js) and the URL in `draw()` in `film.js`.
- The two river headlines, the counters, React, Blood, One and 0 B use shaped Sora outlines. To change one, update the string in [titles.py](titles.py) and the matching scene reference, then regenerate the outlines below. Keep the two lines of each river headline separate in [src/first.js](src/first.js).
- The closing symbol and wordmark scale together through `layout()` in [src/lib.js](src/lib.js). The wordmark has its own vector path in [src/glyphs.js](src/glyphs.js).

### Optional title regeneration

The repository includes [src/titles.js](src/titles.js). Python is only needed to rebuild it. These versions reproduce the checked-in outlines.

```sh
python3 -m venv .work/launch-typography
.work/launch-typography/bin/python -m pip install fonttools==4.60.2 uharfbuzz==0.51.7 brotli==1.2.1
.work/launch-typography/bin/python tools/launch-video/titles.py
node tools/launch-video/render.mjs --player
```

### Shared inputs

Keep the film in this checkout. The renderer reads [benchmarks.json](../../examples/docs/public/benchmarks.json), [Sora](../../examples/docs/public/type/sora.woff2) and its [license](../../examples/docs/public/type/sora-LICENSE.txt) from the docs site. If the rounded results change, the renderer stops before encoding so you can check the comparison and rebuild the numeric outlines. Review the chart labels and client count whenever the benchmark configuration changes.
