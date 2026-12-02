# Station comparison: summary

Written by `node verification/station/run.ts --recompute 2026-12-02` from the evidence files of the days in this folder. Not edited by hand.

The station's position computed from its published element set, compared against NASA's published ISS trajectory at the trajectory's own times. The trajectory is NASA's prediction, not a measurement, and this covers one object in one low orbit.

## Where the measure stands

**0 of 3 days collected; not yet complete.**

Declared before measuring: every sample within 10 km; at least 30 samples on each of 3 different days; at least 90 in all; each sample within 12 hours of the element set's epoch and of the trajectory file's creation time, and not after a manoeuvre the file lists. A day is one run; it counts with a trajectory file and with sample hours that no earlier counted day used.

Days counted: 0. Samples on counted days: 0. Samples beyond 10 km on any day, counted or not: 0.

## Each day

| Run date (UTC) | Counted | Samples | Largest km | Median km | Smallest km | Beyond 10 km | Element set age, hours | Result |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| 2026-12-02 | no | 0 | none | none | none | 0 | none | none |

Element set age is the sample time minus the element set epoch; a negative age is a sample before the epoch.

## 2026-12-02

Evidence file: `evidence/station/2026-12-02.json`.

Not counted: no state vector meets the conditions: the element set epoch and the trajectory file's creation time are 31.5 hours apart, and samples exist only where 12 hours either side of each overlap; 0 samples, fewer than the 30 a day needs.

| Input | Fetched (UTC) | Status | Bytes | SHA-256 | Saved as |
| --- | --- | --- | ---: | --- | --- |
| NASA ISS trajectory | 2026-12-02T15:55:51.753Z | 200 | 717568 | `340e2aebea0af46cfae5289c5e2498134e238fc05ee46e75a5a777526362abff` | `verification/station/runs/2026-12-02/ISS.OEM_J2K_EPH.txt` |
| Element set for 25544 | 2026-12-02T15:55:55.369Z | 200 | 377 | `3e071a7474b41e20e0a20f476e8fecf4cb7d1b5995752070afad5711061de52f` | `verification/station/runs/2026-12-02/gp_25544.csv` |

Trajectory file created 2026-11-30T17:26:38.580 UTC, 5404 state vectors. Element set epoch 2026-12-02T00:55:31.426752 UTC. Positions from: the site's propagation module (src/orbit: buildRecord and propagateTeme), version 7.2.0.

The trajectory file lists no event and no manoeuvre in its header.

Sample selection: 5404 state vectors in the file; 360 within 12 hours of the epoch; 0 of those also within 12 hours of the creation time; 0 removed as later than a listed manoeuvre; 0 samples.
