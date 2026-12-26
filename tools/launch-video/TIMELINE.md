# Vessel launch film · edit brief

For the current 38-second social cut with music and sound effects, see the [Blue Hour edit map](river/README.md#edit-map). The timeline below covers the original silent film.

**30 seconds · 1920 × 1080 · 60 fps · 1,800 frames · silent**

The film starts with a name inside a living eye. The blink opens onto the landscape from Vessel’s homepage. The river takes us from the product promise to the numbers. Then we move from what the developer writes to what they ship. The eye returns for the signature, followed by a clean URL.

[Build the player or export a clip](README.md). Times below are elapsed seconds in the master. Ranges overlap where the outgoing and incoming shots share the frame. The first frame is 0 and the last is 1,799. Use the arrow keys to step through a transition.

## 00.00–07.08 · Eye, valley and river

| Seconds | Picture and timing | Edit in |
| --- | --- | --- |
| 00.00–00.86 | **Vessel** is centered and readable from frame 0. Red capillaries enter from all four edges. The screen starts completely open. Light builds along the fibers toward the pupil. | [blink.js](src/blink.js) · `pigment`, `fill` |
| 00.86–02.00 | The eyelids take shape through 1.48. The camera pulls back from 1.11 to 1.79. Keep the name at full size through 1.36, then let it recede into the pupil. The eye closes from 1.72 to 2.00. | [blink.js](src/blink.js) · `blink`, `sink`, `lids` |
| 02.00–02.85 | Open the same eyelids onto a low sun at the head of the river. The view widens until the valley fills all four corners. | [current.js](src/current.js) · `sky`, [valley.js](src/valley.js) · `landscape` |
| 02.96–04.79 | **The fastest** / **React framework**. Word starts at 2.96, 3.02, 3.08 and 3.14. Each settles over 0.25 seconds. The sun sets from 3.32 to 4.55. The headline lifts away and fades from 4.27 to 4.79. | [first.js](src/first.js) · `leading`, `words` |
| 04.32–05.92 | Follow the current downstream. The horizon exits through the top as the camera travels 1,900 design pixels. The river bends, widens and darkens behind the next title. Keep the sun at the horizon and the landscape continuous to the edges. | [first.js](src/first.js) · `follow`, [current.js](src/current.js) · `sky` |
| 05.37–07.08 | **No client-side** / **JavaScript**. Stagger the three words by 85 ms. Each settles over 0.29 seconds. Let the title hold after the camera settles. Cut to the speed trails on frame 425. | [first.js](src/first.js) · `clientCopy`, `leading` |

## 07.08–14.62 · Speed and comparison

| Seconds | Picture and timing | Edit in |
| --- | --- | --- |
| 07.08–09.46 | **0.69 ms** with “Median HTML response”. Perspective trails spread toward lower left and upper right, leaving the center clear. Count from 0.00 to 0.69 between 7.30 and 8.10. Hold the final value before the caption leaves at 9.05. | [speed.js](src/speed.js) · `speed`, [letters.js](src/letters.js) · `figures` |
| 09.46–11.88 | **95.5%** with “Lower median latency vs. Next.js”. The trails change direction as the number changes. Count from 0.0 to 95.5 between 9.65 and 10.45. Decimal points and units stay fixed. Both counters advance every third frame and slow into the final value. | [letters.js](src/letters.js) · `reading`, `measure` |
| 11.82–14.62 | **Median response time** and “HTML · 32 clients” appear first. The five bars start at 12.070, 12.237, 12.404, 12.571 and 12.738. Each takes 0.76 seconds. A light follows the tip while the value appears. Hold the complete comparison, then fade from 14.36 to 14.62. | [film.js](src/film.js) · `chart`, `draw` |

## 14.46–25.93 · React, the native form and the executable

| Seconds | Picture and timing | Edit in |
| --- | --- | --- |
| 14.46–17.58 | **Build with React**. Draw three fixed ellipses around the letters. Lights travel along them at slightly different speeds, crossing in front of and behind the text. React enters from 14.63 to 15.28. Two paths withdraw as the upright orbit becomes the zero. | [letters.js](src/letters.js) · `orbit`, `framework` |
| 17.35–19.85 | **0 B** with “JavaScript for a native form”. The zero slides left as the B enters from 17.57 to 17.98. The caption settles by 18.10. Lift and fade the group from 19.45 to 19.85. | [letters.js](src/letters.js) · `framework` |
| 19.85–22.22 | **Written in Blood**. Two filled, tapered drops share a narrow bridge in place of the lowercase o’s. They compress, recoil and merge on the second pulse. Small droplets fall back in. The lettering fades through 22.16, leaving one bead in the center. | [liquid.js](src/liquid.js) · `collision`, `drop`, [film.js](src/film.js) · `blood` |
| 22.22–23.42 | The bead expands into a glossy sheet. The splash fills the picture before its center opens onto a curved vessel. Match the opening to the path of the camera so the shot reads as a single push forward. | [splash.js](src/splash.js) · `splash` |
| 22.81–24.67 | Fly through the vessel. Cells tumble past the camera and the walls curl back around a dark opening, echoing the iris. The rim fades from 24.39 to 24.60. | [passage.js](src/passage.js) · `passage`, WebGL 2 shaders and camera |
| 23.84–25.93 | **One** becomes visible through the opening and settles by 24.41. “standalone executable” enters from 24.17 to 24.62. Hold the entire word, then close the eyelids from 25.57 to 25.93. | [letters.js](src/letters.js) · `one`, [last.js](src/last.js) · `closing` |

## 25.97–30.00 · Signature and website

| Seconds | Picture and timing | Edit in |
| --- | --- | --- |
| 25.97–26.75 | The eye reopens on the centered Vessel symbol. Its two pieces settle independently by 26.48. The warm afterglow recedes. | [last.js](src/last.js) · `closing`, `logo` |
| 26.56–28.50 | The symbol moves left as the wordmark slides into place. Hold the complete lockup from 27.32 to 28.04, then fade it away. | [last.js](src/last.js) · `logo`, [lib.js](src/lib.js) · `layout` |
| 28.47–30.00 | **vesseljs.com** fades up alone, reaches full brightness at 29.06 and holds to the last frame. | [film.js](src/film.js) · `draw` |

## Visual rules and edit points

- Use Sora Medium and warm ivory `#fff3ee` throughout. The headlines share a 192 px size and a 610 px baseline. On two-line titles the baselines are 0.51 em above and below that reference before the camera offset. Let the words settle without bouncing.
- Set captions and all chart text at 42 px. Use at most two sizes in one frame. The signature and URL share a separate 96 px scale. The symbol is 5% taller than the visible wordmark, with a 0.22 em gap.
- Keep the eye, river and vessel as distinct environments. Carry motion across related beats. Use a clean cut for a new subject. Let the sun set in the landscape, keep the decimal points typographic and reserve the symbol for the close.
- [spec.js](src/spec.js) controls shared geometry. [film.js](src/film.js) passes master seconds to each scene. The chart uses elapsed time since 11.82 and the vessel shader uses elapsed time since 22.83. If a cue moves, check the shutter ranges in `frame()` and the poster times in `poster()`.
- The drop simulation runs at 480 steps per second and interpolates between steps. The renderer samples up to nine instants per output frame. Review fast moves in a rendered clip, especially the first blink, the electron trails and the splash.

## What the numbers mean

The [response-time data](../../examples/docs/public/benchmarks.json) compares a 100-page catalog on a Linux ARM64 VM with 32 concurrent clients. The five displayed medians are Vessel **0.69 ms**, TanStack Start **2.53 ms**, React Router Node **9.18 ms**, React Router Serve **11.65 ms** and Next.js App Router **15.27 ms**. The comparison uses the unrounded medians, `100 × (1 − 0.6895 / 15.26662)`, rounded to **95.5%**. “The fastest React framework” is launch copy. The chart only establishes the result for these configurations.

“No client-side JavaScript” describes the HTML-only path. The **0 B** figure is the initial JavaScript for the [native form example](../../examples/docs/lib/delivery.server.ts), measured separately in [delivery.json](../../examples/docs/public/delivery.json). Hydrated controls can ship JavaScript. Recheck that example before changing the zero claim.
