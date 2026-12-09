# The space station comparison

The site computes where every object is from published orbit parameters. This comparison asks whether that computing lands where another publisher says an object is. It takes one object, the International Space Station, computes its position with the site's own code, and compares it against the trajectory NASA publishes for the station.

Where the measure stands is in `evidence/station/summary.md`, which a script writes: since 2026-12-07 it is a miss, and since 2026-12-09 it is complete, with three days counted. This page gives the numbers of a day only where a decision or a caution rests on them (sections 2, 4 and 9); the summary and the day's evidence file are the source.

One condition of the measure was changed after the first run. Section 2 says what was changed, when, what had been seen at that moment, and what it costs; the summary says the same above its results.

## 1. What it proves and what it does not

| It shows                                                                                                                                                                 | It does not show                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| That the site's chain from a published element set to a position (reading the text, the orbit model, the clock, the reference frame) has no fault of kilometres or more  | That the site is right for any other object. One object was compared                                                                                                                                                                             |
| That the two classic faults are caught: a missing frame conversion and a clock error of two seconds each put every sample beyond the tolerance (`can-it-fail.md`)        | That the site is right for other kinds of orbit. The station flies low and nearly circular; high, eccentric and deep-space orbits use other parts of the orbit model. Those are covered by the model's published verification cases, not by this |
| Agreement with a trajectory made by a different producer with a different method: NASA's flight controllers publish state vectors, not element sets fitted for the model | Where the station really was. The trajectory is NASA's prediction, not a measurement, and NASA does not say which tracking data feed it. The two sources may share tracking data                                                                 |
|                                                                                                                                                                          | Anything about the Earth-fixed part of the site's chain (the Earth's rotation, the observer's horizon). The comparison is made in an inertial frame, before that step                                                                            |

The wording that follows from this, on the page and everywhere else: the station's computed position was **compared against** NASA's published ISS trajectory. It was not "independently verified", and the comparison is not a statement about accuracy in general.

## 2. The declared measure

Stated once in code, in `verification/station/measure.ts`. As it stands now:

- every sample within 10 km;
- at least 30 samples on each of 3 different days, at least 90 in all;
- each sample within 12 hours of the element set's epoch;
- no sample later than a manoeuvre the trajectory file lists.

A result outside this is reported as a miss. Until three days count, the summary says `n of 3 days collected; not yet complete`, and when a counted day already holds a sample beyond 10 km it adds that the measure will be a miss. That is what it said from 2026-12-07 (see "The day of 2026-12-07" below) until the third day was counted on 2026-12-09. Since then it says `3 days and 1080 samples collected; MISS: at least one sample is beyond 10 km`.

### The amendment of 2026-12-03

The measure was fixed on 2026-12-02, before the first measurement, and it then had one condition more: each sample also had to lie within 12 hours of the trajectory file's creation time. One condition has been changed since, once. This is the whole of it:

|                                        |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The first rule                         | A sample within 12 hours of the element set's epoch **and** within 12 hours of the trajectory file's creation time, and not after a listed manoeuvre                                                                                                                                                                                                                                                                                                                                      |
| What happened                          | The first run, on 2026-12-02, gave no sample. NASA's file had been created 31.5 hours before the element set's epoch, so no time lay inside both windows. The condition had assumed that NASA publishes a new file about daily; that had not been checked, and the file is replaced about three times a week                                                                                                                                                                              |
| The change                             | Made on 2026-12-03, after that run. The condition on the file's creation time was removed. In its place the file's age at every sample (sample time minus creation time) is recorded, and its smallest, median and largest are reported for each day                                                                                                                                                                                                                                      |
| What stands                            | 10 km; 30 samples on each of 3 different days; 90 in all; within 12 hours of the element set's epoch; not after a listed manoeuvre                                                                                                                                                                                                                                                                                                                                                        |
| What had been seen when it was changed | No result of this measure: under the first rule the first run had no sample to give. A comparison outside the measure had been seen, on the saved pair of files of section 6: 83 samples, 0.04 to 1.09 km                                                                                                                                                                                                                                                                                 |
| What it costs                          | A condition of the measure was changed after a first run, however little that run showed. And the comparison now reaches further from the file's creation time, where NASA's file is a longer prediction: a difference found there says less about the element set and the site's computing alone, and more about the two predictions together. On the first day the file was 19.5 to 43.5 hours old at the samples, on the second counted day 35.5 to 59.5, and on the third 8.5 to 32.4 |

The first run's two saved files were computed again under the amended rule, with no new request; a test holds the 31.5 hours, and that every sample of that day is further than 12 hours from the file's creation time, to those files (`comparison.verify.ts`). The decision is recorded in `decisions.md`, decision 42.

### The day of 2026-12-07: a miss

The second counted day was taken on 2026-12-07 and has samples beyond 10 km. The measure asks for every sample within 10 km, so it was a miss from that day on, whatever the third day would give. The third day was taken on 2026-12-09 and completed the count ("The day of 2026-12-09" below).

What the day's evidence shows (`evidence/station/2026-12-07.json`, and the day's table in the summary):

- 360 samples; 28 of them are beyond 10 km, the largest at 10.40 km. NASA's file had been created 47.5 hours before the element set's epoch and was 35.5 to 59.5 hours old at the samples. Its header lists no event and no manoeuvre.
- The difference lies almost wholly along the orbit: 3.30 to 10.40 km along-track, while the radial part stays within 0.30 km and the cross-track part within 0.51 km.
- It rises through the day's 24 hours, with a swing each orbit: 3.31 to 6.71 km over the first third of the samples, 5.64 to 7.44 km over the second, 7.51 to 10.40 km over the last. The 28 samples beyond the limit are among the last 50 of the day, where the file was 56.2 to 59.5 hours old and the element set 8.7 to 11.9 hours past its epoch.
- Over the ages of the file that the first two counted days both cover, 35.5 to 43.5 hours, the difference was 2.57 to 3.71 km on 2026-12-02 and 3.31 to 6.71 km on 2026-12-07. The two days have different files and different element sets.

What it does not show. Through a day the file's age and the element set's age rise together, sample by sample, so one day cannot say which of the two predictions had drifted from the other, or whether both had. A difference along the orbit that grows with time is what a prediction of a low orbit gives as it ages, whoever made it. It is also what a fault in the site's own computing that grows with time would give, and the day cannot tell these apart. Its size is not explained either: the largest difference is beyond the few kilometres the limit was reasoned from (below), with every sample within 12 hours of the element set's epoch. A burn made before the file was created, or one the file did not foresee, would not be listed in its header (section 4), and nothing here shows one or rules one out. The miss is not explained here, and it is not put down to NASA's file.

What was done about it: nothing. The limit stays 10 km. The day is not deleted, not taken again and not computed again with other inputs, and the rule is not amended a second time. The decision is recorded in `decisions.md`, decision 65.

### The day of 2026-12-09: the count is complete

The third counted day was taken on 2026-12-09, by the procedure of section 4. Its element set's epoch is 40.2 hours after that of the second counted day, and its trajectory file is one that no run had fetched. With it three days count and the measure is complete: 1080 samples on counted days, 28 of them beyond 10 km, all on 2026-12-07. The measure is a miss.

What the day's evidence shows (`evidence/station/2026-12-09.json`, and the day's table in the summary):

- 360 samples, none beyond 10 km: the smallest difference 0.08 km, the median 0.48 km, the largest 1.47 km. NASA's file had been created 20.4 hours before the element set's epoch and was 8.5 to 32.4 hours old at the samples. Its header lists no event and no manoeuvre.
- Along the orbit the difference runs from -1.47 to 0.45 km; the radial part stays within 0.29 km and the cross-track part within 0.43 km.

What it does not change, and does not show. The 28 samples of 2026-12-07 stand: a day within the limit does not take them back, and the measure asks for every sample. The day does not explain them either. It has its own file and its own element set, and its file was younger at every sample than the file of 2026-12-07 was at any, so the two days share no file age at which they could be compared. That the run with the younger file has the smaller differences is what section 9 notes of all the runs, and for the reasons given there it does not say which prediction a difference belongs to.

Why 10 km: the orbit model is good to about a kilometre at its epoch and loses a few kilometres a day in a low orbit, so honest agreement is a few kilometres at most. The faults worth catching are much larger. Leaving out the frame conversion moves the station by up to about 45 km, and a clock two seconds off moves it about 15 km. Ten kilometres sits between.

Two readings of the measure were needed to turn it into a tool. Both are the stricter reading:

- A **day** is one run of the tool, named by its UTC date. A day counts only if its trajectory file is one that no earlier counted day used, and only if the hours its samples cover, from the first sample to the last, do not overlap the hours of an earlier counted day. Either would count one day's evidence twice. Since the amendment the samples of a day are the 24 hours round its element set's epoch, so this reading now asks for more than it did: two days count only when their element sets' epochs are at least 24 hours apart, and one shared sample is enough to keep the later day out. When two runs fetch the same trajectory file, the summary says so under the later day: those days compare different element sets against the same NASA prediction.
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

## 4. How to take a day

Three days are counted since 2026-12-09 and the measure is complete (section 2), so no further day is to be taken for it. This is the procedure by which the days were taken, kept so that it can be read and followed.

You need the repository with `npm ci` done, Node 24 or later, and a network connection. Run everything from the repository's top folder.

**Step 1. Look first.** This asks NASA's server for the file's headers only. It saves nothing and does not touch the element-set publisher.

```
node verification/station/run.ts --look
```

It prints when the file was put on the server and how long ago, and whether a run already fetched this file. NASA replaces the file about three times a week. The samples of a run are the file's state vectors within 12 hours of the element set's epoch, and the epoch is usually some hours before now. So:

- If it says the file is one a run already fetched, **wait** for NASA to replace it. A day counts only with a file no counted day has used.
- If the last counted day was taken **less than about a day and a half ago**, **wait**. A day counts only if none of its samples falls in hours an earlier counted day covered, which needs an element set whose epoch is at least 24 hours after that day's. The summary gives each day's epoch. A run too early uses up its UTC date and does not count: the run of 2026-12-03 was not counted for this reason, with 14 of its 293 samples in hours the day before had covered.
- Otherwise go on to step 2. The file's age no longer decides whether samples exist. The older the file, the longer the prediction that is compared; the age is reported with the day. The day of 2026-12-07 was taken with a file 35.5 to 59.5 hours old at the samples and is a miss (section 2).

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

A manoeuvre that happened before the file was created is already in NASA's trajectory, and the file does not list it. If the element set is older than such a burn, the difference will be large. That would be reported as a miss, and it would be a true one for that element set. The 12-hour window round the epoch keeps this rare. The other way round is now possible too: with an old file, an element set made after a burn that the file did not foresee would differ from it by the burn. That also would be reported as a miss.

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
| `evidence/station/<date>.json`                 | A day: inputs, header comments, selection counts, every sample with the element set's age and the trajectory file's age, the summary figures          |
| `evidence/station/summary.md`                  | The state of the measure, the amendment, and all days                                                                                                 |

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
- How NASA's prediction degrades with its age has not been measured here, and neither has how the element set's does. Across the four runs, the run whose file was older at its oldest sample had the larger largest difference (1.28 km in a run whose file was at most 15.8 hours old, 1.47 km at most 32.4 hours, 3.71 km at most 43.5 hours, 10.40 km at most 59.5 hours). Within a run the largest difference did not always fall where the file was oldest: in the run of 2026-12-03 it was the first sample, where the file was youngest. Each run has its own file and its own element set, and within a run the two ages rise together. That is not enough to say which prediction a difference belongs to; the file's age is reported beside each day so that a reader can weigh it.
- Why the day of 2026-12-07 missed is not known (section 2).
