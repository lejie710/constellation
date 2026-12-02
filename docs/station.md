# The space station comparison

The site computes where every object is from published orbit parameters. This comparison asks whether that computing lands where another publisher says an object is. It takes one object, the International Space Station, computes its position with the site's own code, and compares it against the trajectory NASA publishes for the station.

Where the measure stands is in `evidence/station/summary.md`, which a script writes. This page does not repeat its numbers.

## 1. What it proves and what it does not

| It shows                                                                                                                                                                 | It does not show                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| That the site's chain from a published element set to a position (reading the text, the orbit model, the clock, the reference frame) has no fault of kilometres or more  | That the site is right for any other object. One object was compared                                                                                                                                                                             |
| That the two classic faults are caught: a missing frame conversion and a clock error of two seconds each put every sample beyond the tolerance (`can-it-fail.md`)        | That the site is right for other kinds of orbit. The station flies low and nearly circular; high, eccentric and deep-space orbits use other parts of the orbit model. Those are covered by the model's published verification cases, not by this |
| Agreement with a trajectory made by a different producer with a different method: NASA's flight controllers publish state vectors, not element sets fitted for the model | Where the station really was. The trajectory is NASA's prediction, not a measurement, and NASA does not say which tracking data feed it. The two sources may share tracking data                                                                 |
|                                                                                                                                                                          | Anything about the Earth-fixed part of the site's chain (the Earth's rotation, the observer's horizon). The comparison is made in an inertial frame, before that step                                                                            |

The wording that follows from this, on the page and everywhere else: the station's computed position was **compared against** NASA's published ISS trajectory. It was not "independently verified", and the comparison is not a statement about accuracy in general.

## 2. The declared measure

Fixed before the first measurement, and stated once in code, in `verification/station/measure.ts`:

- every sample within 10 km;
- at least 30 samples on each of 3 different days, at least 90 in all;
- each sample within 12 hours of the element set's epoch and within 12 hours of the trajectory file's creation time;
- no sample later than a manoeuvre the trajectory file lists.

A result outside this is reported as a miss. The figures are not changed afterwards. Until three days count, the summary says `n of 3 days collected; not yet complete`.

Why 10 km: the orbit model is good to about a kilometre at its epoch and loses a few kilometres a day in a low orbit, so honest agreement is a few kilometres at most. The faults worth catching are much larger. Leaving out the frame conversion moves the station by up to about 45 km, and a clock two seconds off moves it about 15 km. Ten kilometres sits between.

Two readings of the measure were needed to turn it into a tool. Both are the stricter reading:

- A **day** is one run of the tool, named by its UTC date. A day counts only if its trajectory file is one that no earlier counted day used, and only if the hours its samples cover, from the first sample to the last, do not overlap the hours of an earlier counted day. The same file gives the same sample times, and a file issued again within a day has another checksum and nearly the same hours; either would count one day's evidence twice.
- **Every** state vector of the trajectory file that meets the conditions is a sample. None is picked and none is left out, so the samples are as spread as the file itself, one every four minutes.

## 3. How it works

One run does this, in this order (`verification/station/run.ts`; the decisions about requests are in `take-day.ts`, where they are tested with a made-up clock and made-up requests):

1. Refuses to start if the element-set publisher was asked less than 2 hours ago, or if a run for this UTC date already exists.
2. Requests NASA's trajectory file once and saves it byte for byte with its response headers. The run stops here unless the status is 200, the `ETag`, `Last-Modified` and `Content-Length` fields are present, the size matches, and the file itself is what the comparison was written for: a CCSDS OEM version 2.0 from NASA/JSC/FOD/TOPO, for the ISS, Earth-centred, frame `EME2000`, time system `UTC`, with no key in its header or metadata that the comparison does not know (a new key is how a change of meaning would be announced), and with a creation date and usable times that can be read.
3. Requests the station's element set once, as a single-object query, and saves it the same way. Any status other than 200 ends the run. Nothing is ever retried.
4. Reads the comment lines of the trajectory file's header and sorts each into known, event, or unrecognised (section 5).
5. Selects the samples: the file's own state vectors that meet the conditions of section 2.
6. At each sample time, computes the station's position from the element set with the site's own functions, converts it to the trajectory's frame, and subtracts the published position. The difference is also split along the published orbit's own axes: radial, along-track and cross-track.
7. Writes `evidence/station/<UTC date>.json` and writes `evidence/station/summary.md` again from all the days.

### The same code as the site

`verification/station/propagator.ts` is the only file that reaches the orbit model. It calls the site's `buildRecord` (`src/orbit/record.ts`, the one place where an element set's text becomes numbers) and `propagateTeme` (`src/orbit/propagate.ts`, through which every position the site shows is computed). The element-set file is read by the site's own CSV reader. Each evidence file records this in `propagator.uses_site_code`.

The position is taken in the orbit model's own frame, before the site turns it into the Earth-fixed frame for drawing.

### The frame conversion

The orbit model gives positions in a frame called TEME (true equator of date, mean equinox). NASA's file is in EME2000, the mean equator and equinox of the year 2000. The two differ by the precession and nutation of the Earth's axis since then, about 0.37 degrees in 2026.

`verification/station/frames.ts` converts TEME to J2000 by the IAU-76/FK5 reduction: IAU 1976 precession and IAU 1980 nutation with all 106 terms, as set out in Vallado, Crawford, Hujsak and Kelso, "Revisiting Spacetrack Report #3", AIAA 2006-6753, Appendix C. The nutation coefficients are not typed in: `nutation-1980-table.ts` is generated from a saved copy of a reference implementation (`reference/erfa_nut80.c`), and a test holds the table to that file value for value.

The conversion is tested against the worked example of that paper (`frames.verify.ts`); the distance from the published result is in `evidence/station/can-it-fail.md`.

What the conversion leaves out, with the rough size of each at the station's distance. These sizes are reasoned from the size of each term; they were not measured:

| Left out                                                                                           | Size                               |
| -------------------------------------------------------------------------------------------------- | ---------------------------------- |
| The daily corrections to the nutation that the IERS publishes (not part of TEME; needs a download) | about 0.1 arcsecond, up to 4 m     |
| The fixed offset between the FK5 J2000 frame and the ICRF                                          | about 0.02 arcsecond, under 1 m    |
| Whether TEME is "of date" or "of epoch", which the element sets' publisher does not document       | up to 0.1 arcsecond in 12 h, 3 m   |
| The two readings of the equinox angle (see the top of `frames.ts`)                                 | under 0.003 arcsecond, under 0.1 m |

Together under about 10 metres: a thousandth of the tolerance, and well below the differences the comparison finds.

## 4. How to take a day (day two and day three)

You need the repository with `npm ci` done, Node 24 or later, and a network connection. Run everything from the repository's top folder.

**Step 1. Look first.** This asks NASA's server for the file's headers only. It saves nothing and does not touch the element-set publisher.

```
node verification/station/run.ts --look
```

It prints when the file was put on the server and how long ago. NASA replaces the file about three times a week. Samples exist only where two windows overlap: 12 hours either side of the file's creation time, and 12 hours either side of the element set's epoch (usually some hours before now). So:

- If the file was put there **less than about 20 hours ago**, go on to step 2.
- If it is older, **wait**. A run now would find few samples or none, and that UTC date would be used up. Look again later. This is the normal case on most days.
- If it says the file is one a run already fetched, wait for NASA to replace it.

**Step 2. Take the day.**

```
node verification/station/run.ts
```

It prints what it requested, the file's header comments, how many samples it selected, the largest, median and smallest difference, and where the measure stands. It exits with status 0 when it wrote a result, and 1 when it stopped.

**Step 3. Read what it printed.** A day counts when all of these hold:

- at least 30 samples;
- no line starting `HELD:`;
- the trajectory file was not used by an earlier counted day, and its samples do not cover hours an earlier counted day covered.

`evidence/station/summary.md` lists every day, says which count and why the others do not, and gives the statement of the whole measure.

**Step 4. Check and hand over.** Run `npm run verify` (it must pass), then hand the changed files over to be committed: `verification/station/runs/<date>/`, `evidence/station/<date>.json`, `evidence/station/downloads.json` and `evidence/station/summary.md`.

### The rules the tool enforces

| Rule                                                    | What you see                                                                               | What to do                                                                                                                                 |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| The element-set publisher is not asked twice in 2 hours | `STOPPED: the element-set publisher was asked less than 2 hours ago. Not before <time>.`   | Wait until the time shown. Do not delete files to get round it                                                                             |
| A sample beyond 10 km                                   | `samples beyond 10 km: <n>`, and the day's result is `miss`                                | Nothing. The day stands as recorded: it is not deleted, not taken again and not computed again with other inputs. It is reported as a miss |
| One run per UTC date                                    | `STOPPED: a run for <date> (UTC) already exists.`                                          | Come back on a later UTC date. UTC midnight is 08:00 in Penang                                                                             |
| No retry                                                | `no result: the element-set request failed (status 403, not 200); not retried` or the like | Stop. Do not run again that day. A refusal means the publisher's limit was reached; see below                                              |
| A file that is not as expected ends the run             | `no result: the trajectory file is not as expected (...)`                                  | Read the message and the saved file. The format may have changed; the reader must be updated                                               |

The 2-hour rule exists because the element-set publisher allows one download per data update and blocks addresses that ask more often. It counts every earlier request, including one that failed. It reads `evidence/station/downloads.json`, and for a run whose request is not in that record it reads the time on disk of the file saved under `runs/`, so losing the record does not open it. In a fresh copy of the repository the times on disk are the time of the copy; they are not read for runs that are in the record, so a fresh copy does not close the guard by itself. If the record is missing in a fresh copy, the guard stays closed for 2 hours after the copy was made: wait, and do not edit file times. The publisher's limit is per network address: on a shared network, someone else's requests count too, and a refusal (403) can happen on a first run. It is not a fault of the tool, and the answer is to wait a day, not to try again.

### If NASA's file lists a manoeuvre

An element set knows nothing of a burn that comes after it was made. A comparison taken after a manoeuvre would measure the manoeuvre, not the orbit model. NASA lists coming events in the file's header.

- **A listed event with a velocity change** is a manoeuvre. The tool finds it, prints it, and uses no state vector later than it. Nothing for you to do. If that leaves fewer than 30 samples the day does not count; take another day.
- **A listed event with zero velocity change** (a launch, a docking) is printed and recorded and does not remove samples.
- **A header line the tool does not recognise** is printed as `NOT RECOGNISED, line <n>:` and the day is held: `HELD: ... header comment line(s) were not recognised and must be read by a person`. Read each such line in the saved file.
  - If none of them is about a manoeuvre, compute the day again and say you have read them:

    ```
    node verification/station/run.ts --recompute <date> --accept-comments
    ```

  - If one of them gives a manoeuvre the tool could not read, give its time in UTC as well, with the number of the line it was read from, as the tool prints it (`NOT RECOGNISED, line 1: ...`). No sample later than that time is used:

    ```
    node verification/station/run.ts --recompute <date> --accept-comments --manoeuvre-utc 2026-12-06T19:47:00 --from-line 1
    ```

  Both inputs are written into the day's evidence file, the manoeuvre time with the text of the line it was read from, so it is on record that a person supplied them and from what. A manoeuvre time is refused without such a line: on a day whose header the tool read completely, nothing a person says can remove a sample. `--recompute` makes no request.

The event table's layout is written into `verification/station/header-comments.ts` from the publisher's usual layout. The file saved for the tests listed no event, so the reading of a real event table has not been tried on a real file. That is why anything that does not fit exactly is held for a person rather than guessed.

A manoeuvre that happened before the file was created is already in NASA's trajectory, and the file does not list it. If the element set is older than such a burn, the difference will be large. That would be reported as a miss, and it would be a true one for that element set. The 12-hour windows keep this rare.

## 5. Computing a day again

Every day's two raw files are kept under `verification/station/runs/<date>/` for this. When the site's propagation code changes, or the comparison's own code does, compute each day again from the saved files:

```
node verification/station/run.ts --recompute <date>
```

It checks that the saved files still have the SHA-256 recorded when they were fetched, makes no request, and writes the day's evidence file and the summary again. Pass `--accept-comments` and `--manoeuvre-utc <time> --from-line <n>` again if the day had them; the day's evidence file shows the command that last wrote it.

`node verification/station/run.ts --summary` writes the summary again without computing anything.

## 6. Showing that it can fail

| Command                                          | Shows                                                                                                                                                                                                                                                   | Writes                              |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `node verification/station/can-it-fail.ts`       | The comparison run on a saved pair of files three times: correctly, with the frame conversion left out, and with the clock two seconds late, against the sizes predicted                                                                                | `evidence/station/can-it-fail.md`   |
| `node tools/prove-tests-fail.mjs --part station` | For each rule of the comparison in `tools/rule-breaks.json`: the rule broken by one edit, the tests failing, the source restored byte for byte, the tests passing. Without `--part` it does so for every rule of the repository and writes the evidence | `evidence/tests-can-fail/report.md` |
| `npm run verify`                                 | The tests of the reader, the header comments, the sample selection, the frame conversion, the verdict, the guard, and the rules of a run about requests (`verification/station/*.verify.ts`). No network is used                                        | nothing                             |

The saved pair used by the first command and by the tests is a partial copy of NASA's file and the station's element set of the same day from `data/snapshot/elements.csv`, the file the site ships. It is not one of the days of the measure.

## 7. Files

| Path                                           | What                                                                                                                                                  |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verification/station/run.ts`                  | The tool                                                                                                                                              |
| `verification/station/take-day.ts`             | The decisions of a run about requests: the guard, one run per UTC date, the trajectory first, no second request after a failure or an unexpected file |
| `verification/station/measure.ts`              | The declared figures and the verdict                                                                                                                  |
| `verification/station/fetch.ts`                | The two addresses, the one-request rule, the 2-hour guard                                                                                             |
| `verification/station/oem.ts`                  | Reader of the trajectory file                                                                                                                         |
| `verification/station/header-comments.ts`      | Events and manoeuvres in the header                                                                                                                   |
| `verification/station/selection.ts`            | Which state vectors are samples                                                                                                                       |
| `verification/station/propagator.ts`           | The one place that calls the site's propagation code                                                                                                  |
| `verification/station/frames.ts`               | TEME to J2000                                                                                                                                         |
| `verification/station/compare.ts`, `day.ts`    | The differences, and a day computed from two files                                                                                                    |
| `verification/station/summary.ts`              | Writer of the summary                                                                                                                                 |
| `verification/station/runs/<date>/`            | The two raw files of each run and their response headers, never edited                                                                                |
| `verification/station/fixtures/`, `reference/` | The saved pair's trajectory file and the nutation reference, recorded in `sources.json` beside them                                                   |
| `evidence/station/downloads.json`              | Every request the tool has made: address, time, status, size, SHA-256, `ETag`, `Last-Modified`                                                        |
| `evidence/station/<date>.json`                 | A day: inputs, header comments, selection counts, every sample, the summary figures                                                                   |
| `evidence/station/summary.md`                  | All days and the state of the measure                                                                                                                 |

## 8. Credit

The trajectory is the International Space Station trajectory data published by NASA (Johnson Space Center, Flight Operations Directorate, Trajectory Operations and Planning) for public use. NASA does not endorse this project, and the NASA name is used here only to say where the data comes from.

The element sets are published by CelesTrak from data published through Space-Track.org. The station's standard element set is used, never CelesTrak's supplemental element set for the station: that one is derived from the same NASA trajectory, so comparing against it would compare the trajectory with itself.

The frame conversion follows Vallado, Crawford, Hujsak and Kelso, "Revisiting Spacetrack Report #3", AIAA 2006-6753. The nutation coefficients come from the ERFA library (BSD 3-Clause; its notice is at the end of `verification/station/reference/erfa_nut80.c`).

## 9. Not verified

- The reading of an event table in the header has not been tried on a real file that lists an event (section 4).
- The published values of the worked example in `verification/station/worked-example.ts` were entered by hand and should be checked once more against the paper itself. The conversion, written separately from them, reproduces them to a fraction of a millimetre, which is the reason to believe both.
- The sizes of what the frame conversion leaves out (section 3) are reasoned, not measured.
- The failure paths of a real request (a status other than 200, a missing field, a size that does not match, a timeout) were not seen for real. The decisions that follow from them are tested with made-up requests (`run.verify.ts`); the reading of a real failed response is not.
- The tool has been run on Windows only.
