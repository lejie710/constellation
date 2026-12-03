# The full picture at a desk: pictures a second

Written by `node tools/measure-desktop-frames.mjs --runs 3`.

- Measured: 2026-12-03T19:21:06Z
- System: Windows_NT 10.0.26100, x64, 16 logical processors
- Browser: Chrome 158.0.8127.89, headless, a window of 1440 by 900, one device pixel for each CSS pixel; graphics: the machine’s graphics processor, through Direct3D 11
- Objects drawn: 29,397
- Picture: the full one at the start and the end of every run; canvas 1440 x 900 pixels
- Page: 12153 pixels high

**The run is headless.** The browser has no window on a screen: its frames are paced by its own clock of 60 a second, not by a display, and nothing else is drawn beside the page. **A run in a window on a screen was not taken**: on this machine it would open a window on the desktop in use, and no virtual display is installed. So these figures say what the page costs the processor and the graphics processor in this browser; they do not show the page on a display. One machine, one browser.

Passes when, in every case of every run: at least 50 pictures a second on average, and at least 95 percent of animation frames no longer than 34 ms. Both figures were written down before the measurement.

**Result: met in all 3 runs.**

Each cell: pictures really drawn a second on average, the share of animation frames no longer than 34 ms, the longest frame.

| Case | Run 1 | Run 2 | Run 3 |
|---|---|---|---|
| First screen, at rest | 60, 100%, 17.5 ms | 59.8, 100%, 17.6 ms | 59.8, 100%, 17.6 ms |
| Whose the working satellites are, at rest | 59.9, 100%, 17.6 ms | 59.8, 100%, 17.7 ms | 60, 100%, 17.7 ms |
| The year dial, part of the way, at rest | 60, 100%, 17.5 ms | 60, 100%, 17.5 ms | 60, 100%, 17.6 ms |
| The year dial at today, at rest | 59.9, 100%, 17.5 ms | 59.9, 100%, 17.6 ms | 60, 100%, 17.6 ms |
| The junk, at rest | 59.8, 100%, 17.7 ms | 59.9, 100%, 17.7 ms | 59.8, 100%, 17.8 ms |
| Dashboard, at rest | 60, 100%, 17.3 ms | 59.8, 100%, 17.6 ms | 59.9, 100%, 17.7 ms |
| Questions with an answer lit, at rest | 59.9, 100%, 19.3 ms | 59.9, 100%, 17.5 ms | 60, 100%, 17.7 ms |
| Foot of the page, at rest | 60, 100%, 17.5 ms | 59.9, 100%, 17.6 ms | 59.9, 100%, 17.5 ms |
| Scripted scroll, top to foot | 59.9, 100%, 17.7 ms | 59.9, 100%, 17.7 ms | 60, 100%, 17.5 ms |
| Scripted scroll, foot to top | 60, 100%, 17.6 ms | 60, 100%, 17.6 ms | 60, 100%, 17.6 ms |

Each run is a new visit. "At rest" is 5 seconds, begun a second and a half after the page has caught up with the scroll. The scripted scroll moves the page 24 pixels at every animation frame from the top to the foot (7.8 s, 7.8 s, 7.8 s) and back (7.8 s, 7.8 s, 7.8 s); it sets the scroll position itself, so it is not a wheel or a finger. The share of frames is cut to a tenth of a percent, not rounded up. Dragging the globe and following a picked object are not in this measure. The counts of frames and the seconds of each case are in `desktop.json`.
