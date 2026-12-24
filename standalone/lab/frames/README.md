# How quickly does a save change the screen?

The [100-page study](../../evidence/bench/vessel-dev-01/edits.json) recorded 26.89 ms from write to the second animation frame on Vessel and 26.84 ms using the preserved earlier dev server. At [1,000 pages](../../evidence/bench/vessel-devlarge-01/edits.json), these medians were 28.09 and 26.21 ms. The matching server logs reported 13 and 12 ms of rebuild time. Subtracting medians would hide which changes reached the browser just after a frame.

The [instrumented comparison](RESULTS.md) did not reproduce a reliable lead over the earlier server. With 120 ms pauses, the medians were 27.88 and 27.10 ms. With varying pauses, they were 32.42 and 33.15 ms. Vessel led 9 of 18 and 11 of 18 paired rounds, respectively. The mean differences also changed direction. Compiler work and the wait for the next two animation frames both varied. These numbers give little reason to switch servers for the edit time alone.

## Where we start and stop

The [new observer](observer.mjs) extends the original [browser test](../../../bench/browser.mjs). The development servers, commands and React fixture are unchanged. A save must change the heading. The filter must still contain **blue**, exactly one record must match, the clicked button must retain its count and the browser must keep the same document.

- The driver arms a [MutationObserver](https://developer.mozilla.org/en-US/docs/Web/API/MutationObserver). It measures how long that round trip takes, then starts the edit clock immediately before writing the file.
- Chrome records [monotonic times](https://developer.mozilla.org/en-US/docs/Web/API/Performance/now) when the observer is armed, when the new heading is visible in the DOM, and in each of the next two [animation callbacks](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame). The interval between callbacks gives the browser an opportunity to paint. It does not tell us the exact moment a physical display changed.
- The end-to-end measurement ends after [Playwright](https://playwright.dev/docs/evaluating) returns the final state to the driver. The browser and driver can have different clock origins. The analysis compares elapsed intervals only. For an approximate lower bound on time to the DOM change, subtract the entire arm round trip from the time between arming and observing the change. For the upper estimate, use the smaller of that browser interval and total time minus both frame waits. Allow 0.11 ms of rounding tolerance at each boundary.
- The server rounds each rebuild to whole milliseconds. Time outside the two frame waits includes the file write, watcher, rebuild, update delivery, React work and test overhead. The two frame waits are measured directly. Compare averages to see how those durations add up. Report medians and tails separately.

## When a save emits two rebuild messages

The [first 540 observations](../../evidence/bench/frames-repeat-01/timeline.json) passed the browser checks. Their original log analysis failed. The earlier server reported 12 builds during 10 saves in one round. Matching the nth log line with the nth edit would misassign durations. That run preserves the browser timeline only.

For the two later schedules, the driver counts complete build messages immediately before arming the edit, after receiving the last frame, and again after the inter-edit pause. Every edit interval must have at least one message. We use the duration of the first one in the interval as a **rebuild estimate** and report excess log counts separately. Standard output can lag the browser and a file watcher can fire more than once. The measurement cannot establish which notification triggered a repaint. A count taken after a pause does not add that pause to the edit time.

## Experiments

Use an Apple silicon Mac with [the benchmark tools](../../frameworks/README.md) prepared. The [runner](run.mjs) installs from the local tarball and reconstructs the earlier server from the archived refresh inputs. Node runs development in all three configurations. Vessel and the earlier server listen with Blood. The Node control uses the same new package as Vessel with its direct Node adapter.

Each round starts fresh development processes in rotated order. Each browser visit hydrates the page before the edit sequence. The fixed schedule waits 120 ms after each observation. The varied schedule cycles between 95 and 145 ms, with the same schedule for all three arms of a round. This changes the opportunity for saves to line up with a recurring frame interval. All remain closed-loop tests that wait for the previous edit to complete.

```sh
node standalone/lab/frames/run.mjs my-test test
node standalone/lab/frames/run.mjs my-repeat repeat
node standalone/lab/frames/run.mjs my-varied varied
node standalone/lab/frames/run.mjs my-repeat --check
node standalone/lab/frames/run.mjs my-varied --check
```

Use a new label for each live run. The instrumented runs are separate from the official edit figures.
