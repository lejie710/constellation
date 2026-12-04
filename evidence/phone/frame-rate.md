# The lighter picture: pictures a second in an emulated phone

Written by `node tools/measure-phone-frames.mjs --rates 1,4,6`.

- Measured: 2026-12-03T18:42:03Z
- System: Windows_NT 10.0.26100, x64, 16 logical processors
- Browser: Chrome 158.0.8127.89, headless, emulating a phone: a window of 430 by 932, three device pixels for each CSS pixel, touch; graphics: the machine’s graphics processor, through Direct3D 11
- Objects drawn: 29,397
- Processor: slowed by the DevTools protocol by the factor in the first column (1x is not slowed)

**This is not a measurement on a real phone.** The window, the pixel ratio and the touch input are a phone's; the processor, the graphics processor and the browser engine are this machine's. The protocol slows the page's main thread; the graphics processor is not slowed at all, and a phone's is where a full-screen picture costs most. Whether the protocol slows the worker that computes the positions is not known here. The display is the headless browser's own.

The target, written down before the measurement: at least 30 pictures a second. Each figure is pictures really drawn a second, not animation frames; the scroll columns add the animation frames a second and the longest frame.

| Processor | Picture at the start and the end | Canvas, pixels | First screen at rest | Dashboard at rest | An answer lit, at rest | Whole page by touch, down | Whole page by touch, up |
|---|---|---|---|---|---|---|---|
| 1x | lighter, lighter | 645 x 1398 | 60 (within) | 60 (within) | 60 (within) | 59.8 (within), 59.8 frames, longest 33 ms | 59.8 (within), 59.8 frames, longest 34 ms |
| 4x | lighter, lighter | 645 x 1398 | 59.4 (within) | 59.2 (within) | 59.8 (within) | 42.6 (within), 42.6 frames, longest 51 ms | 43.3 (within), 43.3 frames, longest 67 ms |
| 6x | lighter, lightest | 645 x 1398 | 57.1 (within) | 41.1 (within) | 53.4 (within) | 27.4 (MISS), 27.4 frames, longest 150 ms | 29.3 (MISS), 29.3 frames, longest 200 ms |

The whole page once more, by a longer and quicker drag, in the same visit and after the cases above:

| Processor | Picture at the start and the end | Quicker drag, down | Quicker drag, up |
|---|---|---|---|
| 1x | lighter, lighter | 59.8 (within), 59.8 frames, longest 33 ms | 59.9 (within), 59.9 frames, longest 34 ms |
| 4x | lighter, lighter | 39.6 (within), 39.6 frames, longest 67 ms | 41.3 (within), 41.3 frames, longest 67 ms |
| 6x | lightest, lightest | 29.8 (MISS), 29.8 frames, longest 101 ms | 30 (within), 30 frames, longest 101 ms |

**Under the target:** 6x, whole page by touch, down: 27.4; 6x, whole page by touch, up: 29.3; 6x, quicker drag, down: 29.8.

**The declared case is 4x**, the processor slowed 4 times. As it measured: every figure is within the target, at rest and while scrolling; the lowest is 39.6 pictures a second (quicker drag, down). **6x is a harsher case than the declared one**, measured to see where the lighter picture gives way. Its figures under the target (6x, whole page by touch, down: 27.4; 6x, whole page by touch, up: 29.3; 6x, quicker drag, down: 29.8) are misses, in that harsher case: they are reported as misses and are not a miss of the declared case.

"At rest" is 5 seconds. "By touch" is a finger put on the picture, dragged 500 pixels and lifted, again and again, from the top of the page to its foot and back, with 16 milliseconds between its 12 steps. The quicker drag is 600 pixels with 8 milliseconds between its 12 steps. Following a picked object and scrolling the notes with an object picked are not measured here. Where the picture at the end differs from the picture at the start, the page measured itself under its own limit and stepped down while it was being measured.
