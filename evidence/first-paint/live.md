# First paint, measured on the published site

Written by `node tools/measure-first-paint.mjs --live https://lejie710.github.io/constellation/`. The published site at https://lejie710.github.io/constellation/ was loaded from its own host with a cold cache, 3 times for each case. The browser was started so that it could find no other host, and every request of the page and of its workers was watched: celestrak.org was asked for and not reached, so the page ran on the elements it ships with.

- Measured: 2026-12-08T00:38:38Z
- System: Windows_NT 10.0.26100, x64, 16 logical processors
- Browser: Chrome 158.0.8127.108, headless, 1440 by 900; graphics: the machine’s graphics processor, through Direct3D 11
- Throttle: the browser's network emulation, 1.6 megabits a second down and up, 150 ms delay
- Element sets loaded: 29,401

The limits, written down before the measurement: throttled, the sentence and the picture of the Earth within 3000 ms and points moving within 10000 ms; unthrottled, points moving within 3000 ms. A case is judged by its slowest run.

| Compression | Throttled | Bytes sent before the points | First contentful paint, median ms | Sentence readable, median ms | Sentence readable, slowest ms | Earth begins to show, median ms | Earth faded in, median ms | Earth fully shown, median ms | Earth fully shown, slowest ms | Points live, median ms | Points seen, median ms | Points seen, slowest ms |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| the host's own: gzip | yes | 1,468,452 | 1064 | 4477 | 4484 (MISS) | 2528 | 2915 | 4478 | 4484 (MISS) | 9302 | 9302 | 9307 (within) |
| the host's own: gzip | no | 1,466,893 | 372 | 2144 | 2340 | 498 | 894 | 2145 | 2343 | 1516 | 2144 | 2340 (within) |

Times are from the start of the navigation. A visit that begins at the first screen begins under the opening curtain, a dark ground with the name on it that covers the sentence, the Earth and the points until the points are ready or 4,000 ms after the visit began, whichever is first; it then takes about 500 ms to lift, and nothing is counted as seen before it is gone. The opening curtain was up in all 6 loads. "First contentful paint" is the browser's own figure and is not judged: with the curtain up it is the curtain, not the sentence. "Sentence readable" is the moment a visitor can read the sentence: it has been painted and the curtain is gone or fully transparent; it is judged on the throttled connection against the limit it shares with the Earth. "Earth begins to show" is the moment the page has drawn the Earth from its pictures and starts to fade the canvas in; "Earth faded in" is the moment that fade has ended, whether or not the curtain is still over it; "Earth fully shown" is the moment the fade has ended and the curtain is gone, and it is the one judged. The compression named is what the host answered with for the elements file. "Points live" is the moment the first answer of the orbit worker has been handed to the picture, whether or not the curtain is still over it, and is not judged; "Points seen" is the moment a visitor can see them: the page is live and the curtain is gone, and it is the one judged. "Bytes sent before the points" is counted to the moment the page is live: the page itself and every file it asked for before that moment, by the browser's own record of when each request began, as the sum of the lengths the host declared for the bodies it sent, compressed where it compressed them. What the page asks for afterwards is left out, the large pictures of the Earth, `drawn.csv` and `elements.other.txt` among it.

The throttle is laid over this machine’s own connection to the host, so the real connection adds its own delay to every figure, and a run on another day or network will differ. Not measured here: a real slow connection, a phone, and a second machine.
