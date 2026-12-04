# First paint, measured

Written by `node tools/measure-first-paint.mjs --phone`. The built site was served on 127.0.0.1 with its text files compressed beforehand (gzip level 6, gzip level 9, brotli quality 11, or not at all) and loaded with a cold cache, 3 times for each case.

- Measured: 2026-12-04T16:29:34Z
- System: Windows_NT 10.0.26100, x64, 16 logical processors
- Browser: Chrome 158.0.8127.108, headless, emulating a phone: a window of 430 by 932, three device pixels for each CSS pixel, touch, the lighter picture; graphics: the machine’s graphics processor, through Direct3D 11
- Throttle: the browser's network emulation, 1.6 megabits a second down and up, 150 ms delay
- Element sets loaded: 29,401

The limits, written down before the measurement: throttled, the sentence and the picture of the Earth within 3000 ms and points moving within 10000 ms; unthrottled, points moving within 3000 ms. A case is judged by its slowest run.

| Compression | Throttled | Bytes sent before the points | Sentence, median ms | Earth begins to show, median ms | Earth fully shown, median ms | Earth fully shown, slowest ms | Points, median ms | Points, slowest ms |
|---|---|---|---|---|---|---|---|---|
| gzip, level 6 | yes | 1,439,449 | 688 | 2102 | 2490 | 2615 (within) | 8617 | 8699 (within) |
| gzip, level 9 | yes | 1,430,403 | 668 | 2072 | 2470 | 2474 (within) | 8553 | 8577 (within) |
| brotli, quality 11 | yes | 1,256,617 | 640 | 1930 | 2321 | 2342 (within) | 7720 | 7732 (within) |
| none | yes | 4,122,755 | 920 | 4442 | 4837 | 4842 (MISS) | 22114 | 22130 (MISS) |
| gzip, level 6 | no | 1,439,449 | 100 | 203 | 599 | 608 | 895 | 899 (within) |

Times are from the start of the navigation. "Sentence" is the browser's first contentful paint; the sentence is in the page itself. "Earth begins to show" is the moment the page has drawn the Earth from its pictures and starts to fade the canvas in; "Earth fully shown" is the moment that fade has ended, and it is the one judged. Gzip at level 6 is what a host does when it compresses as it serves; level 9 and brotli at quality 11 need files compressed ahead of time. "Points" is the moment the first answer of the orbit worker has been handed to the picture. "Bytes sent before the points" leaves out what the page asks for afterwards: the large pictures of the Earth, `drawn.csv` and `elements.other.txt`.

This is not a measurement on a phone: the window, the pixel ratio and the touch input are a phone’s, and the processor, the graphics and the browser engine are this machine’s. Not measured here: a real phone, a real slow connection, a host’s own compression settings, and a second machine.
