# Station comparison: can it fail?

Written by `node verification/station/can-it-fail.ts` at 2026-12-02T17:41:34.699Z. Not edited by hand.

A check that cannot fail proves nothing. The comparison is run here on a saved pair of files three times: correctly, and with each of the two faults the declared measure names. The predictions were written down before the comparison existed; the figures below are what came out.

## Inputs

- Trajectory: `verification/station/fixtures/iss_oem_first_12001_bytes.txt`, SHA-256 `50a7d93bae5cb57c14621f6b2e1474758382e9e90631c7f0d9c8c7ff8a87cda6` (a partial copy of the publisher's file; its cut last line is not used).
- Element set: the row for catalogue number 25544 in `data/snapshot/elements.csv`, SHA-256 of that file `f2b6fa3a150b7dda0c51139cd2608da14e4dbdb4de8ae374615b9d4fba958e39`.
- Positions from: the site's propagation module (src/orbit: buildRecord and propagateTeme), version 7.2.0.
- System: win32-x64, Node v24.22.0.

## Result

| Case | Predicted | Samples | Smallest km | Median km | Largest km | Beyond 10 km | What the tool reports |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| As the tool does it | within 10 km | 83 | 0.039 | 0.365 | 1.085 | 0 | pass |
| Frame conversion left out | about 45 km | 83 | 11.444 | 32.547 | 45.054 | 83 | miss |
| Clock two seconds late | about 15 km | 83 | 14.589 | 15.298 | 16.416 | 83 | miss |

Trajectory file created 2026-11-30T17:26:38.580 UTC; element set epoch 2026-11-30T16:25:26.005728 UTC; samples from 2026-11-30T12:00:00.000 to 2026-11-30T17:28:00.000 UTC, element set age -4.42 to 1.04 hours.

Both faults are reported as a miss and the correct run as a pass: the comparison can fail.

Against the predictions, as measured:

- Frame conversion left out: predicted about 45 km; measured 11.4 to 45.1 km, median 32.5 km.
- Clock two seconds late: predicted about 15 km; measured 14.6 to 16.4 km, median 15.3 km.

The predictions are single figures and the measured faults are ranges. Leaving out the frame conversion turns the frame about one axis, so the displacement is largest where the station is far from that axis and smaller near it: the prediction describes the largest displacement, not every sample. A late clock moves the station along its track by its speed times the delay, which is nearly the same everywhere. What matters for the measure is the last two columns: every sample of both faulty runs is beyond the tolerance.

This saved pair is not one of the three days of the measure: it is a partial file, used here and in the tests only.

## The frame conversion against its published worked example

Worked example: Vallado, Crawford, Hujsak and Kelso, "Revisiting Spacetrack Report #3", AIAA 2006-6753, Appendix C; a TEME state at 2004-04-06T07:51:28.386009 UTC and its J2000 equivalent.

| Conversion | Distance from the published J2000 position, metres |
| --- | ---: |
| As the tool does it | 0.0001 |
| With only the first term of the equinox angle | 0.0714 |
| Left out altogether | 9783.7523 |

The example is from 2004; the gap between the two frames grows with the years since 2000, which is why leaving the conversion out costs more in the table above than here.
