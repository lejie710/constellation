# First paint, measured

Written by `node tools/measure-first-paint.mjs --phone`. The built site was served on 127.0.0.1 with its text files compressed beforehand (gzip level 6, gzip level 9, brotli quality 11, or not at all) and loaded with a cold cache, 3 times for each case.

- Measured: 2026-12-03T18:50:05Z
- System: Windows_NT 10.0.26100, x64, 16 logical processors
- Browser: Chrome 158.0.8127.89, headless, emulating a phone: a window of 430 by 932, three device pixels for each CSS pixel, touch, the lighter picture; graphics: the machine’s graphics processor, through Direct3D 11
- Throttle: the browser's network emulation, 1.6 megabits a second down and up, 150 ms delay
- Element sets loaded: 29,401

The limits, written down before the measurement: throttled, the sentence and the picture of the Earth within 3000 ms and points moving within 10000 ms; unthrottled, points moving within 3000 ms. A case is judged by its slowest run.

| Compression | Throttled | Bytes sent before the points | Sentence, median ms | Earth begins to show, median ms | Earth fully shown, median ms | Earth fully shown, slowest ms | Points, median ms | Points, slowest ms |
|---|---|---|---|---|---|---|---|---|
| gzip, level 6 | yes | 1,647,437 | 652 | 2549 | 2954 | 2963 (within) | 9840 | 9890 (within) |
| gzip, level 9 | yes | 1,638,229 | 660 | 2594 | 2997 | 2998 (within) | 9727 | 9798 (within) |
| brotli, quality 11 | yes | 1,398,828 | 636 | 2416 | 2820 | 2822 (within) | 8579 | 8630 (within) |
| none | yes | 5,179,557 | 852 | 4993 | 5407 | 5456 (MISS) | 27545 | 27649 (MISS) |
| gzip, level 6 | no | 1,647,437 | 116 | 227 | 631 | 631 | 996 | 1093 (within) |

Times are from the start of the navigation. "Sentence" is the browser's first contentful paint; the sentence is in the page itself. "Earth begins to show" is the moment the page has drawn the Earth from its pictures and starts to fade the canvas in; "Earth fully shown" is the moment that fade has ended, and it is the one judged. Gzip at level 6 is what a host does when it compresses as it serves; level 9 and brotli at quality 11 need files compressed ahead of time. "Points" is the moment the first answer of the orbit worker has been handed to the picture. "Bytes sent before the points" leaves out what the page asks for afterwards: the large pictures of the Earth and `drawn.csv`.

This is not a measurement on a phone: the window, the pixel ratio and the touch input are a phone’s, and the processor, the graphics and the browser engine are this machine’s. Not measured here: a real phone, a real slow connection, a host’s own compression settings, and a second machine.
