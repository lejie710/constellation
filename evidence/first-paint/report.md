# First paint, measured

Written by `node tools/measure-first-paint.mjs`. The built site was served on 127.0.0.1 with its text files compressed beforehand (gzip level 6, gzip level 9, brotli quality 11, or not at all) and loaded with a cold cache, 3 times for each case.

- Measured: 2026-12-02T21:38:19Z
- System: Windows_NT 10.0.26100, x64, 16 logical processors
- Browser: Chrome 158.0.8127.89, headless, 1440 by 900; graphics: the machine’s graphics processor, through Direct3D 11
- Throttle: the browser's network emulation, 1.6 megabits a second down and up, 150 ms delay
- Objects placed: 29,401

The limits, written down before the measurement: throttled, the sentence and the picture of the Earth within 3000 ms and points moving within 10000 ms; unthrottled, points moving within 3000 ms. A case is judged by its slowest run.

| Compression | Throttled | Bytes sent before the points | Sentence, median ms | Earth begins to show, median ms | Earth fully shown, median ms | Earth fully shown, slowest ms | Points, median ms | Points, slowest ms |
|---|---|---|---|---|---|---|---|---|
| gzip, level 6 | yes | 1,622,218 | 604 | 2430 | 2877 | 2905 (within) | 9819 | 9880 (within) |
| gzip, level 9 | yes | 1,613,047 | 576 | 2443 | 2877 | 2904 (within) | 9787 | 9798 (within) |
| brotli, quality 11 | yes | 1,377,115 | 572 | 2305 | 2748 | 2757 (within) | 8617 | 8647 (within) |
| none | yes | 5,104,534 | 680 | 4702 | 5138 | 5178 (MISS) | 27322 | 27426 (MISS) |
| gzip, level 6 | no | 1,622,218 | 120 | 211 | 636 | 638 | 1012 | 1032 (within) |

Times are from the start of the navigation. "Sentence" is the browser's first contentful paint; the sentence is in the page itself. "Earth begins to show" is the moment the page has drawn the Earth from its pictures and starts to fade the canvas in; "Earth fully shown" is the moment that fade has ended, and it is the one judged. Gzip at level 6 is what a host does when it compresses as it serves; level 9 and brotli at quality 11 need files compressed ahead of time. "Points" is the moment the first answer of the orbit worker has been handed to the picture. "Bytes sent before the points" leaves out what the page asks for afterwards: the large pictures of the Earth and `drawn.csv`.

Not measured here: a real slow connection, a phone, a host's own compression settings, and a second machine.
