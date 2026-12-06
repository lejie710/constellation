# First paint, measured on the published site

Written by `node tools/measure-first-paint.mjs --live https://lejie710.github.io/constellation/`. The published site at https://lejie710.github.io/constellation/ was loaded from its own host with a cold cache, 3 times for each case. The browser was started so that it could find no other host. No request to another host was seen from the page itself; the tool as it ran watched the page's own requests only, not those of its workers, and the request for newer elements is made by a worker. (This paragraph's last two sentences were put right by hand after the measurement, and the tool now watches the workers as well; every figure is as the tool wrote it.)

- Measured: 2026-12-06T11:39:09Z
- System: Windows_NT 10.0.26100, x64, 16 logical processors
- Browser: Chrome 158.0.8127.108, headless, 1440 by 900; graphics: the machine’s graphics processor, through Direct3D 11
- Throttle: the browser's network emulation, 1.6 megabits a second down and up, 150 ms delay
- Element sets loaded: 29,401

The limits, written down before the measurement: throttled, the sentence and the picture of the Earth within 3000 ms and points moving within 10000 ms; unthrottled, points moving within 3000 ms. A case is judged by its slowest run.

| Compression | Throttled | Bytes sent before the points | Sentence, median ms | Earth begins to show, median ms | Earth fully shown, median ms | Earth fully shown, slowest ms | Points, median ms | Points, slowest ms |
|---|---|---|---|---|---|---|---|---|
| the host's own: gzip | yes | 1,464,807 | 1188 | 2652 | 3057 | 3340 (MISS) | 9679 | 9702 (within) |
| the host's own: gzip | no | 1,464,807 | 672 | 831 | 1239 | 1423 | 1982 | 2206 (within) |

Times are from the start of the navigation. "Sentence" is the browser's first contentful paint; the sentence is in the page itself. "Earth begins to show" is the moment the page has drawn the Earth from its pictures and starts to fade the canvas in; "Earth fully shown" is the moment that fade has ended, and it is the one judged. The compression named is what the host answered with for the elements file. "Points" is the moment the first answer of the orbit worker has been handed to the picture. "Bytes sent before the points" is the sum of the lengths the host declared for the bodies it sent, compressed where it compressed them, and leaves out what the page asks for afterwards: the large pictures of the Earth, `drawn.csv` and `elements.other.txt`.

The throttle is laid over this machine’s own connection to the host, so the real connection adds its own delay to every figure, and a run on another day or network will differ. Not measured here: a real slow connection, a phone, and a second machine.
