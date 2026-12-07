# First paint, measured

Written by `node tools/measure-first-paint.mjs`. The built site was served on 127.0.0.1 with its text files compressed beforehand (gzip level 6, gzip level 9, brotli quality 11, or not at all) and loaded with a cold cache, 3 times for each case.

- Measured: 2026-12-07T13:25:40Z
- System: Windows_NT 10.0.26100, x64, 16 logical processors
- Browser: Chrome 158.0.8127.108, headless, 1440 by 900; graphics: the machine’s graphics processor, through Direct3D 11
- Throttle: the browser's network emulation, 1.6 megabits a second down and up, 150 ms delay
- Element sets loaded: 29,401

The limits, written down before the measurement: throttled, the sentence and the picture of the Earth within 3000 ms and points moving within 10000 ms; unthrottled, points moving within 3000 ms. A case is judged by its slowest run.

| Compression | Throttled | Bytes sent before the points | First contentful paint, median ms | Sentence readable, median ms | Sentence readable, slowest ms | Earth begins to show, median ms | Earth faded in, median ms | Earth fully shown, median ms | Earth fully shown, slowest ms | Points live, median ms | Points seen, median ms | Points seen, slowest ms |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| gzip, level 6 | yes | 1,438,502 | 700 | 4483 | 4485 (MISS) | 2081 | 2481 | 4484 | 4485 (MISS) | 8771 | 8771 | 8952 (within) |
| gzip, level 9 | yes | 1,429,454 | 708 | 4477 | 4483 (MISS) | 2064 | 2459 | 4478 | 4484 (MISS) | 8555 | 8555 | 8765 (within) |
| brotli, quality 11 | yes | 1,256,023 | 688 | 4479 | 4481 (MISS) | 1931 | 2324 | 4480 | 4481 (MISS) | 7770 | 7770 | 8208 (within) |
| none | yes | 4,126,105 | 1016 | 4484 | 4488 (MISS) | 4458 | 4863 | 4863 | 4869 (MISS) | 22080 | 22080 | 22329 (MISS) |
| gzip, level 6 | no | 1,438,502 | 132 | 1765 | 1844 | 220 | 621 | 1766 | 1846 | 1134 | 1765 | 1844 (within) |

Times are from the start of the navigation. A visit that begins at the first screen begins under the opening curtain, a dark ground with the name on it that covers the sentence, the Earth and the points until the points are ready or 4,000 ms after the visit began, whichever is first; it then takes about 500 ms to lift, and nothing is counted as seen before it is gone. The opening curtain was up in all 15 loads. "First contentful paint" is the browser's own figure and is not judged: with the curtain up it is the curtain, not the sentence. "Sentence readable" is the moment a visitor can read the sentence: it has been painted and the curtain is gone or fully transparent; it is judged on the throttled connection against the limit it shares with the Earth. "Earth begins to show" is the moment the page has drawn the Earth from its pictures and starts to fade the canvas in; "Earth faded in" is the moment that fade has ended, whether or not the curtain is still over it; "Earth fully shown" is the moment the fade has ended and the curtain is gone, and it is the one judged. Gzip at level 6 is what a host does when it compresses as it serves; level 9 and brotli at quality 11 need files compressed ahead of time. "Points live" is the moment the first answer of the orbit worker has been handed to the picture, whether or not the curtain is still over it, and is not judged; "Points seen" is the moment a visitor can see them: the page is live and the curtain is gone, and it is the one judged. "Bytes sent before the points" is counted to the moment the page is live: the page itself and every file it asked for before that moment, by the browser's own record of when each request began. What the page asks for afterwards is left out, the large pictures of the Earth, `drawn.csv` and `elements.other.txt` among it.

Not measured here: a real slow connection, a phone, a host's own compression settings, and a second machine.
