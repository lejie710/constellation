# The orbit model

What computes where an object is, what that computation is and is not, how it was checked, and where it stops being right. The code is `src/core` (time, frames, the shape of the Earth, the observer's sky) and `src/orbit` (the model and everything that calls it). The contract with the page is `src/orbit/protocol.ts`.

## 1. What the model is, and what it is not

Every position on the page is **computed from published orbit elements. Nothing is received from a satellite**, and nothing is measured by this project.

| Question                        | Answer                                                                                                                                                                                                                                                                                                           |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What goes in                    | One element set per object: seven numbers that describe an average orbit at a stated instant (its epoch), plus a drag term. They are published by CelesTrak from data of the United States Space Force, in the form called GP or OMM; the page reads the CSV form                                                |
| What turns them into a position | The SGP4 model, with its deep-space part (SDP4) for orbits of 225 minutes and longer. It is the model the element sets are made for: the publisher fits each set so that this model, and only this model, reproduces the tracked orbit. Feeding the same numbers to any other orbit formula gives a worse answer |
| Which implementation            | The code published with Vallado, Crawford, Hujsak and Kelso, "Revisiting Spacetrack Report #3" (AIAA 2006-6753), as carried by the library `satellite.js` at the version pinned in `package.json`. The gravity constants are WGS 72, which the library has built in and the model requires                       |
| What comes out                  | Position and velocity at any instant, before or after the epoch. An epoch later than the present is normal and is propagated backwards                                                                                                                                                                           |

How good it is. The paper and its authors' later comparisons against precise orbits put the model at about a kilometre at the epoch, growing by one to three kilometres a day in low orbit, mostly along the direction of travel, and faster for an object that is low and dragging or that manoeuvres after the epoch. The model knows nothing of a manoeuvre: after one, the position is wrong until a new element set is published. **These figures are the literature's, not this project's.** What this project measured is in section 5 (the implementation against its published cases) and in `docs/station.md` (one object against a published trajectory).

What it is not:

- It is not tracking. The page shows where the published elements say an object is.
- It does not say whether an object can be seen. That needs the Sun's position and the object's brightness.
- It is not for close approaches. A kilometre of error is far more than the distance that matters there.
- It is only as fresh as the element sets. The page shows the data's date; `src/core/refresh.ts` holds the rules by which the page asks for newer ones, and `data.md`, section 8, says how they replace the snapshot's in the worker.

## 2. The path of one position

One function does each step, and the verification of section 5 goes through the same functions.

```mermaid
flowchart LR
  csv["Element-set CSV text<br/>snapshot or live refresh"]
  rows["parseElementsCsv<br/>rows of text fields"]
  rec["buildRecord<br/>text to numbers, once;<br/>the model's record"]
  teme["propagateTeme<br/>position and velocity<br/>in the model's frame"]
  ecef["placeEcef<br/>Earth-fixed position,<br/>velocity, height"]
  look["lookAngles<br/>elevation, azimuth, range"]
  rule["isAbove<br/>the horizon rule"]
  csv --> rows --> rec --> teme --> ecef --> look --> rule
```

| Step                      | Function            | File                            | What it decides                                                                                                                                                                                                       |
| ------------------------- | ------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Read the file             | `parseElementsCsv`  | `src/orbit/elements-csv.ts`     | The header must be the seventeen published columns. A line with another number of fields is reported by line number                                                                                                   |
| Build a record            | `buildRecord`       | `src/orbit/record.ts`           | The only place where text becomes numbers. A row that cannot be read is refused with the reason and never repaired. Catalogue numbers of six digits are ordinary values. The operation mode is set here (section 5.4) |
| Time argument             | `minutesSinceEpoch` | `src/orbit/propagate.ts`        | Minutes from the epoch, as a difference of milliseconds, never of Julian dates (section 4)                                                                                                                            |
| Run the model             | `propagateTeme`     | `src/orbit/propagate.ts`        | When the model reports an error there is no position, and none is invented                                                                                                                                            |
| Change frame              | `writeEcefState`    | `src/core/frames.ts`            | One rotation by sidereal time (section 3)                                                                                                                                                                             |
| Height and the decay rule | `placeEcef`         | `src/orbit/propagate.ts`        | An object lower than 80 km above the ellipsoid is reported as decayed and is not drawn                                                                                                                                |
| The observer's sky        | `lookAngles`        | `src/core/observer-geometry.ts` | Elevation, azimuth, range from a place given as latitude, longitude and height on the WGS 84 ellipsoid                                                                                                                |
| The horizon rule          | `isAbove`           | `src/core/observer-geometry.ts` | Above means an elevation greater than 10 degrees. Exactly 10 is not above                                                                                                                                             |

Built on those: `propagateBatch` (`batch.ts`) places every object at one instant into typed arrays and counts how many were placed and how many are above; `orbitPath` (`path.ts`) gives the path of one object over the next revolution; `findNextPass` (`passes.ts`) finds one object's next pass over the observer; `OrbitSession` (`session.ts`) answers the page's messages, and `propagate.worker.ts` is the worker entry, a few lines that pass messages to it.

An object that cannot be placed is never dropped. It keeps its place in the arrays, is marked with the reason (`unreadable`, `model_error`, `decayed`, `duplicate`), and every quantity for it is not-a-number, so that it can neither be drawn nor counted by accident.

## 3. Frames

The model works in a frame that does not turn with the Earth. The page draws, and an observer stands, in a frame that does.

```mermaid
flowchart LR
  teme["TEME<br/>the model's frame:<br/>z along the Earth's axis,<br/>x toward the equinox,<br/>does not turn with the Earth"]
  ecef["Earth-fixed<br/>z through the north pole,<br/>x through latitude 0 longitude 0,<br/>y through longitude 90 east"]
  sky["The observer's sky<br/>east, north, up<br/>at a place on the ellipsoid"]
  teme -- "turn about z by<br/>Greenwich sidereal time" --> ecef
  ecef -- "subtract the observer's position,<br/>project on east, north, up" --> sky
```

| Frame                               | Used for                                                                            | Units                                  |
| ----------------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------- |
| TEME ("true equator, mean equinox") | Inside `src/orbit` only. It never reaches the page                                  | km, km/s                               |
| Earth-fixed                         | Everything the page receives and draws                                              | km; km/s relative to the turning Earth |
| The observer's sky                  | Elevation (0 on the horizon, 90 straight up), azimuth (clockwise from north), range | degrees, km                            |

The conversion from TEME to Earth-fixed is one rotation about the z axis by Greenwich mean sidereal time, in the 1982 expression that the model's reference code uses (`greenwichSiderealTimeRad` in `src/core/time.ts`). The velocity is rotated the same way and the velocity of the turning frame is taken away.

What the conversion leaves out:

| Left out                                                                                    | How large                                                                                                                                                                                                                                           | Why it is left out                                                                                                                |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Polar motion: the axis of rotation wanders over the crust                                   | A few tenths of an arc second. Three tenths of an arc second is about 9 m on the ground, 10 m for an object in low orbit and 60 m at the geostationary belt                                                                                         | It needs daily values from the International Earth Rotation Service, and it is a hundred times smaller than the model's own error |
| UT1 minus UTC: sidereal time is defined on UT1 and is given UTC                             | Never more than 0.9 s, by the definition of UTC. 0.9 s of the Earth's rotation is about 420 m on the equator, 450 m for an object in low orbit and 2.8 km at the geostationary belt, east or west. The value on a given day is not read by the page | The same reason. For what an observer sees, it is the same as moving the observer by up to 420 m east or west                     |
| The slow change of the length of the day in the rotation rate                               | Parts in a hundred million of the velocity                                                                                                                                                                                                          | Negligible                                                                                                                        |
| For the observer's sky: the bending of light by the air, and the time light takes to arrive | The air lifts an object at 10 degrees by about a tenth of a degree; in the time light takes to cross 1,500 km an object in low orbit moves about 40 m                                                                                               | Both are below what the page states: a count of objects above 10 degrees, and a pass time to the second                           |

The sizes in this table are arithmetic on the stated quantities (an angle times a radius), not measurements. The size of polar motion is the literature's figure.

The Earth is the WGS 84 ellipsoid: semi-major axis 6,378.137 km and reciprocal of flattening 298.257223563, from NIMA Technical Report 8350.2, third edition. They are named constants in `src/core/geodesy.ts`, and everything else about the ellipsoid is derived from those two. The orbit model itself uses WGS 72 internally, as it must; the two are not mixed: WGS 72 lives inside the library, WGS 84 places the observer and measures height.

## 4. Time

Every instant is a number of milliseconds since 1970-01-01T00:00:00Z, in UTC. Nothing in `src/core` or `src/orbit` reads the clock, the time zone or the locale.

| Trap                                                                                                                       | What is done                                                                                                                                                                                                                                                                                           |
| -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The publisher writes an epoch without a zone letter (`2026-11-30T18:34:30.789408`), which a browser may read as local time | `parseUtcTimestamp` reads the fields itself and never hands such text to the date parser                                                                                                                                                                                                               |
| An epoch has microseconds; the usual date type keeps milliseconds                                                          | The epoch is kept as a number with a fraction of a millisecond. A double holds an instant of this century to about a quarter of a microsecond                                                                                                                                                          |
| A Julian date near the present holds an instant only to about 40 microseconds, which is 0.3 m along a low orbit            | The model's time argument is a difference of milliseconds. Julian dates are used only inside the library, for the epoch itself                                                                                                                                                                         |
| Leap seconds                                                                                                               | UTC milliseconds as every computer counts them, which have no leap seconds. A second of 60 in an epoch is refused. An interval that spans a leap second comes out one second short. The page computes over minutes to days from the present, so this can matter only in the hours around a leap second |

## 5. Verification against the published cases

### 5.1 The reference

The paper's code archive carries a file of 33 test element sets, chosen by the authors to reach every branch of the model (low and high orbits, the resonant deep-space cases, decaying objects, deliberate error cases), and the output its test programs wrote for them. Two files are kept in `verification/sgp4/reference/`: the element sets (`SGP4-VER.TLE`) and the output of the FORTRAN test program (`tforverf.out`). `reference/source.json` records the download: address, time, size and SHA-256 of the archive and of each file. The archive itself, the paper and the source code are not copied.

The output lists, for each case, position and velocity in TEME at a series of times, printed to 10^-8 km and 10^-9 km/s. It was produced with the WGS 72 constants in operation mode `a`.

### 5.2 The tolerance

Fixed before the first run: at every listed time, position within 1 metre and velocity within 1 millimetre a second of the published value; a case the reference ends in an error also ends in an error. Two correct implementations differ by rounding in the last printed digit, and by the resolution of the time they are given (section 5.5); a wrong unit, constant or time moves the answer by kilometres.

### 5.3 The method, and exactly what it exercises

`verification/sgp4/cases.ts` runs every case at every listed time. `npm run verify` runs it as a test; `node verification/sgp4/write-evidence.ts` writes the evidence.

The published cases are two-line element sets, a form the site never reads. Each is first rewritten as one row of the CSV form the site reads (`verification/sgp4/tle-to-omm.ts`). The rewriting is on the text, digit for digit: the epoch's day fraction becomes microseconds by whole-number arithmetic (one hundred-millionth of a day is exactly 864 microseconds), implied decimal points are written out, everything else is copied. `tests/unit/tle-to-omm.test.ts` shows, for every case, that the numbers reaching the model are the same numbers the library's own reading of the two lines gives.

Then the row goes through the site's functions: `parseElementsCsv`, `buildRecord`, `propagateTeme`. The instant handed to `propagateTeme` is the record's epoch plus the listed minutes, in milliseconds, so the site's own computation of the time argument is part of what is tested.

| Exercised by the cases                                   | Not exercised by the cases                                                                                                                                                                                       |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The model's arithmetic in every branch the authors chose | The change of frame from TEME to Earth-fixed: the reference is in TEME. The harness does not use sidereal time at all, so it cannot catch a wrong one (`evidence/tests-can-fail/report.md` shows which tests do) |
| The site's reading of CSV text into a record             | The publisher's own conversion between its two-line and CSV forms                                                                                                                                                |
| The site's time argument                                 | Present-day element sets: the cases date from 1980 to 2006                                                                                                                                                       |
| The operation mode and the gravity constants             | Whether the element sets describe the real objects. That is the model's accuracy, section 1                                                                                                                      |
| The model's error reporting                              | The observer's sky, the horizon rule, passes: these have unit tests                                                                                                                                              |

The frame conversion is checked separately: `src/core/time.test.ts` (sidereal time against a worked example of the literature), `src/orbit/propagate.test.ts` (against the library's own sidereal time and its own conversion). The comparison in `docs/station.md` is made in an inertial frame and does not cover this step either. Nothing outside this repository's own tests and the library checks the Earth-fixed positions.

### 5.4 The operation mode

The published model has two modes. Mode `a` follows the behaviour of the code the element sets are produced with, as far as it is publicly understood; mode `i` changes how some deep-space orbits are handled so that their output is smoother. The published output is in mode `a`. The library builds records in mode `i` unless told otherwise, and its reader of two-line element sets is fixed to mode `i`.

The site builds its records in mode `a` (`OPERATION_MODE` in `src/orbit/record.ts`). The evidence carries two more columns that show what the other mode gives on the same cases: the library's two-line path, and the library's CSV-field reader in mode `i`, which differs from the site's path in the mode alone. Both miss the same deep-space case by hundreds of metres, which the site's path does not.

### 5.5 The result

`evidence/orbit-model/cases.md` and `cases.json` hold, for each case, the largest position and velocity difference, the count of times compared and the verdict, and the totals. The differences of every passing case but one are at the size of the last printed digit of the reference (10^-5 m). The exception is case 12 (object 22312), which has the largest difference of the run and is still thousands of times inside the tolerance: its listed times are not whole minutes, and the site holds an instant as milliseconds since 1970 in a double, which cannot hold a present-day instant more finely than a few tenths of a microsecond. Turning the listed minutes into such an instant and back moves the time by less than that, and the object moves a fraction of a millimetre in that time. This is the site's own time resolution, not rounding in the reference.

One case misses the tolerance as it was written, and it is reported as a miss: case 31 (object 33334). The reference lists one state for it, at its epoch. The site's code gives no state there: the model reports its error 3 when the record is built. So that one listed time cannot be compared.

The cause was run to ground by `node verification/sgp4/diagnose-case-31.ts`, which writes `evidence/orbit-model/case-31-diagnosis.json`:

- The line the reference lists for case 31 is, digit for digit, the last line it lists for case 30. It is not a state of object 33334.
- The reference's test program writes the epoch line of every case before it looks at the model's error number, and for case 31 the model had computed no new state, so the numbers left from the case before were printed. (The program's source was read for this; it is in the downloaded archive and is not kept here.)
- A first explanation, that the reference simply carries on after error 3 where the library stops, was tested on a temporary altered copy of the library and does not hold: carrying on, the model reaches its error 4 and still computes no state.

So the reference and the site agree on what the model does with this element set: an error at the epoch. They differ in that the reference file carries a stale line. The verdict stays a miss against the written tolerance; the tolerance was not changed and the case was not dropped. `verification/sgp4/published-cases.verify.ts` pins the miss, so the run fails if it changes in either direction.

### 5.6 The tests can fail

`node tools/prove-tests-fail.mjs` breaks each rule of `tools/rule-breaks.json` once, requires the tests to fail, restores the source byte for byte and requires them to pass. The orbit code's rules in that list: sidereal time, the unit of the time argument, the operation mode, the direction of the frame rotation, the strictness of the horizon rule, the reach of the fraction rule, the direction azimuth is measured from, the observer's height, and the end of the pass search. The result is `evidence/tests-can-fail/report.md`.

## 6. The observer's sky, passes, bands

| Rule                             | Where                                                                                            | Stated as                                                                                                                                                                                                                                                                                                                                                        |
| -------------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Default observer                 | `DEFAULT_OBSERVER`, `src/core/observer-geometry.ts`                                              | George Town, Penang: 5.4141 north, 100.3288 east, on the ellipsoid                                                                                                                                                                                                                                                                                               |
| Above the horizon                | `isAbove`                                                                                        | Elevation greater than 10 degrees. Not a number (an object that could not be placed) is not above                                                                                                                                                                                                                                                                |
| Rise and set between two updates | `horizonCrossing` in `src/core`; `findCrossings` in `src/orbit/batch.ts` for all objects at once | From not above to above is a rise, the reverse a set. An object that could not be placed at either update gives no event. `findCrossings` works from the marks each update already carries, so the rule is not applied a second time                                                                                                                             |
| Next pass                        | `findNextPass`, `src/orbit/passes.ts`                                                            | Samples every 20 seconds, then halves the bracket on whole seconds. A sample higher than both neighbours and not above is searched for a short pass. Rise is the first whole second above, set the first whole second no longer above. Looks 72 hours ahead, then answers that there is none within that time. A pass time is not a promise of seeing the object |
| Altitude bands                   | `ALTITUDE_BANDS`, `src/core/altitude-bands.ts`                                                   | Below 2,000 km; 2,000 to 30,000; 30,000 to 40,000 (the height of the geostationary belt); 40,000 and above. An edge belongs to the band above it. Height is above the ellipsoid                                                                                                                                                                                  |
| A share in words                 | `fractionPhrase`, `src/core/phrases.ts`                                                          | The nearest of nine simple fractions if the share is within 3 percentage points of it, with "Nearly", "About" (within a quarter of a point) or "More than"; otherwise a whole percentage. Computed on whole numbers, so an edge always falls the same way                                                                                                        |
| Asking for newer data            | `mayRefresh`, `refreshPlan`, `refreshWanted`, `src/core/refresh.ts`                              | At most one round in 6 hours for a browser; never again in a visit after a failure, nor on a reload within the 6 hours; off on the loopback address, on a private network and in the development server unless the address asks for it                                                                                                                           |

The pass search is tested twice: on made-up skies whose passes are known exactly (including one of nine seconds between two samples, and a rise and a set in the last seconds of a search that is not a whole number of samples long), and on the space station over Penang against a second-by-second scan. For a pass that is already under way, the highest point reported can lie before the time asked about; the page then says "reached".

The observer's sky is tested against two things that do not use its own vectors: places given by latitude and longitude alone (a place one degree north is at azimuth 0, east near 90, south at 180, west near 270, in each hemisphere; an observer 5 km up is 395 km below a point 400 km up), and the orbit library's own look-angle function on more than a hundred objects of the snapshot from six places, two of them above the ellipsoid (`src/orbit/look-angles.test.ts`).

The tests that need real objects read `data/snapshot/elements.csv`, the file the page loads, so the orbit code is tested on every kind of object the page draws and not on working satellites alone.

## 7. Limits, and what is not verified

- The accuracy of positions against the real objects is not measured here. Section 1 quotes the literature; `docs/station.md` is this project's one measurement, for one object.
- The published cases verify the model in its own frame. The frame conversion rests on the unit tests named in section 5.3 alone: a worked example of the literature for sidereal time, and agreement with the library's own conversion.
- Polar motion and UT1 minus UTC are left out (section 3). The value of UT1 minus UTC on any day was not looked up; the figure given is its bound.
- The worker entry file (`propagate.worker.ts`) runs in Chrome, where the page's first screen loads it and an end-to-end test compares the page's number with the worker's own count (`tests/e2e/first-screen.spec.ts`). It has not run in another browser. Its logic (`session.ts`) is tested in Node.
- Speed was not measured. The frame-rate measures belong to the page and are taken there.
- The verification ran on one system (see the evidence file for which). The model's arithmetic uses the language's own maths functions, which may differ in the last bit between engines; the differences seen are far inside the tolerance (the evidence file has them).
- An object that manoeuvres, or decays, after its epoch is shown where its last element set puts it until a newer one arrives.

## 8. Running it again

| Command                                        | Does                                                                                                                                                  |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run test`                                 | Unit tests of `src/core` and `src/orbit`, and of the conversion in `tests/unit/`                                                                      |
| `npm run verify`                               | The published cases through the site's code; fails if the committed evidence no longer matches                                                        |
| `node verification/sgp4/write-evidence.ts`     | Writes `evidence/orbit-model/cases.md` and `cases.json`                                                                                               |
| `node verification/sgp4/diagnose-case-31.ts`   | Writes `evidence/orbit-model/case-31-diagnosis.json`                                                                                                  |
| `node tools/prove-tests-fail.mjs --part orbit` | Breaks each orbit rule once and requires the tests to fail; without `--part` it does so for every rule and writes `evidence/tests-can-fail/report.md` |
