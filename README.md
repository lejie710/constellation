# Constellation

**What is over Penang right now, whose is it, and how did the sky get this way?**

A web page that computes, in your own browser, where the objects in Earth orbit are this second and shows which of them are above Penang's horizon.

![The first screen at desktop size: the Earth from orbit above Penang, the objects in orbit as points, and the sentence stating how many are above Penang](docs/images/first-screen-1440x900.png)

[https://lejie710.github.io/constellation/](https://lejie710.github.io/constellation/)

## The answer

- **How many.** 35,293 objects are in Earth orbit, and the page draws 29,401 of them.
- **Whose.** Starlink is 11,181 of the 16,913 working satellites drawn (66.1 percent).
- **How recent.** 10,318 of those 16,913 (61.0 percent) were launched in 2024 or later.
- **How much is junk.** 16,325 of the 35,293 (46.3 percent) are what the catalogue records as junk.

The number above Penang changes every second and is computed in the visitor's browser; in the picture above it was 1,509. An object is above a place when it is more than 10 degrees above that place's horizon. Each figure is stated with its rule and its source under [The numbers in full](#the-numbers-in-full).

## What it looks like

The dashboard, reached at the end of the story or directly at `?view=dashboard`:

![The dashboard: the same window with the count above Penang, the nearest object, the space station's next pass, the sky seen looking up, a list of objects rising and setting, and what is overhead by kind](docs/images/dashboard-1440x900.png)

The first screen in Chrome's emulation of a 430 by 932 phone on a laptop, not a phone:

<img src="docs/images/phone-430x932.png" alt="The first screen at a phone's size: the sentence above the Earth and the ring around Penang" width="300" />

[`docs/WALKTHROUGH.md`](docs/WALKTHROUGH.md) follows one visitor through the main screens of the page, from the first screen to the method page and a phone's size, with a picture of each.

The pictures are the application's own page, taken by `node tools/capture-readme.mjs`; `docs/images/images.json` records when and with what.

## How we know it is right

Each tolerance was written down before its measurement. A miss is reported as a miss. The page ends with three of these results in one line each (the orbit model, the space station, the catalogue), and its second page, `method.html`, states every rule and every result in full with its evidence file, except the first-paint measurement of the published site: it states first paint as measured locally and does not carry the published miss (decision 64). That page is plain text written when the site is built and runs no script.

| Measure                                                                                                  | Result                                                                                                                                                                                                                                                                   | Evidence                                                                       |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| Orbit model against its published verification cases, through the page's own code, within 1 m and 1 mm/s | 32 of 33 published cases; the miss is case 31, which cannot be compared and is counted as a miss and not removed.                                                                                                                                                        | `evidence/orbit-model/cases.md`, `evidence/orbit-model/case-31-diagnosis.json` |
| The space station's computed position against NASA's published trajectory file                           | 2 of 3 days, not complete, and already a miss: 28 samples are beyond the limit, all on 7 December 2026. On the two counted days 720 samples, the largest difference 10.40 km against a limit of 10 km. The third day cannot make it a pass.                              | `evidence/station/summary.md`                                                  |
| Pipeline repeatability: the same downloaded files give the same bytes                                    | Met: two builds in two new processes gave 11 output files, 0 different, and equal to the shipped snapshot.                                                                                                                                                               | `evidence/pipeline/repeatability.md`                                           |
| Data accounting: every row kept or removed under a named rule                                            | 29,437 element sets read, 29,401 kept, 22 merged as second copies, 14 dropped as docked, 0 unaccounted; 71,478 catalogue rows read and 71,478 kept.                                                                                                                      | `evidence/pipeline/accounting.md`                                              |
| Desktop frame rate, at least 50 frames per second and 95 percent of frames within 34 ms                  | Met, headless: 59.4 to 60.1 frames per second in every case of 3 runs, the longest frame 33.5 ms, with 29,397 objects drawn; a run in a window was not taken.                                                                                                            | `evidence/frame-rate/desktop.md`                                               |
| First paint on a throttled connection: the Earth within 3,000 ms, points moving within 10,000 ms         | Missed on the published site at the slowest of three runs: the Earth fully shown at 3,340 ms, 340 over its limit; the points at 9,702 ms, met. Served locally with gzip before publication: 2,555 ms and 8,635 ms, met; with no compression 4,809 and 22,167 ms, a miss. | `evidence/first-paint/live.md`, `evidence/first-paint/report.md`               |
| The lighter picture for phones, at least 30 frames per second                                            | Emulation on a laptop, not a phone: lowest 39.6 with the processor slowed four times; slowed six times, 3 scrolling figures are under 30 (27.4, 29.3, 29.8), misses.                                                                                                     | `evidence/phone/frame-rate.md`                                                 |

The first two measures were taken in Node 24 on Windows, the next two on Windows 11 with Python 3.12 on one machine, and the last three in Chrome 158, headless, on one laptop with Windows 11; the phone row is Chrome's emulation of a 430 by 932 phone on that laptop, not a phone. The published site's first-paint figures were taken on 6 December 2026 from that laptop, over its own connection to the host. The two frame rate measures were not taken again after later changes to the page (decisions 59 and 61).

One condition of the space station measure was changed after its first run gave no sample; what was changed, when, and what had been seen at that moment is stated after the measures under [The numbers in full](#the-numbers-in-full).

The tests are shown to be able to fail for 292 rules, each broken once with a test failing (`evidence/tests-can-fail/report.md`).

## Limits

What the page does not do, by decision:

| Not here                                           | Why                                                                                                                           |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Whether an object can be seen with the eye tonight | That needs illumination and brightness. The page gives the space station's next pass time only, with no promise of visibility |
| Collision prediction                               | It needs precision data this project does not have                                                                            |
| The sky on a past date                             | The history holds yearly counts, not past positions. Positions are for the present moment only                                |
| Pointing a phone at the sky to label satellites    | Camera and orientation sensors differ from phone to phone                                                                     |
| Accounts, favourites, notifications                | They need a server                                                                                                            |
| A box to type a question into or to type SQL into  | The questions are fixed buttons, each running a fixed SQL query                                                               |

What the result is not, as found:

| Limit                    | State                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Objects not drawn        | 5,892 of the objects in Earth orbit have no public orbit data, or no bulk query, and are counted only.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Positions                | They are computed from published orbit parameters and the standard orbit model, not received from the satellites.                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Age of the orbit data    | The page ships the orbit data downloaded on 1 December 2026 and states the date of the data it computes from.                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Newer orbit data         | No test, tool or measurement has sent the page's request for newer orbit data to the publisher itself. On 6 December 2026 the owner opened the published page in a desktop browser and read "CelesTrak data, an hour old" at its foot, which the page writes only when newer data has been read from the publisher. That is one browser on one day, reported by a person; no file records it. A browser that is not allowed to read the answers stays on the shipped data. The measurement taken at the published address kept the publisher out of the browser's reach. |
| The catalogue            | It is never renewed in the browser, and the procedure for renewing it by hand has not been exercised since the first download.                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Place names              | The country or sea under an object comes from a grid of 0.1 degree, so close to a border it can name the neighbour, and 0.8 percent of the Earth's surface has no name in the grid.                                                                                                                                                                                                                                                                                                                                                                                      |
| First paint              | On the published site the Earth misses its limit by 340 ms at the slowest of three runs; the points and the unthrottled case are inside theirs. That measurement was taken once, on one day, from one machine with the browser's own throttle laid over its own connection, not on a real slow connection or a phone. Served locally before publication, the measure was met with gzip and with brotli; a host that does not compress misses both limits by far.                                                                                                         |
| First paint, the margin  | On the published site the Earth has none: its three runs were 3,009, 3,057 and 3,340 ms against 3,000, and the points are inside their limit by 298 ms. In the local measurement the Earth is inside its limit by 445 ms; earlier measurements of the same page have differed from each other by two or three tenths of a second, and one of five trials looked at before the kept measurement had the Earth 15 ms outside its limit.                                                                                                                                    |
| Phones                   | Every phone figure and the phone picture are Chrome's emulation on a laptop; the graphics processor was not slowed, and the phone frame rate was measured on 3 December 2026 and not measured again after later changes (decision 59).                                                                                                                                                                                                                                                                                                                                   |
| Other browsers           | Nothing is known about Firefox or Safari.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Linux                    | Only the checks that need no graphics processor run in the hosted Linux workflow; the 35 end-to-end tests that draw the globe failed there and are run on a development machine only.                                                                                                                                                                                                                                                                                                                                                                                    |
| Space station comparison | 2 of 3 days, not complete, and already a miss: 28 samples are beyond the limit, on a day when NASA's file was 35.5 to 59.5 hours old at the samples, and the third day cannot make it a pass (decision 65); NASA's file is a prediction, so this is a comparison, not an independent verification; and the positions fixed to the Earth are not checked against an outside reference.                                                                                                                                                                                    |
| Orbit model              | 32 of 33 cases; case 31 cannot be compared and is counted as a miss.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| The tests can fail       | Shown for each of the 292 rules by one edit each, in one run on one machine, not for every way of breaking a rule.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Untested in the page     | A WebGL context lost after the page has started, which is not handled either; a connection for the names file that stalls for ever, which holds back the dashboard and the questions with no words on the page; and a picked object's layout on a phone at the questions.                                                                                                                                                                                                                                                                                                |
| Untested in the pipeline | The pipeline's bytes on a second operating system, apart from the hosted workflow's own comparison on Linux, which leaves no evidence file here.                                                                                                                                                                                                                                                                                                                                                                                                                         |

Each limit is stated in full in [`docs/README.md`](docs/README.md), section 9.

## Run it

### Setup

Needs Node 24 or later, Python 3.12, and Google Chrome for the end-to-end tests. `npm ci` downloads the packages named in `package-lock.json` from the npm registry; `npm run setup:python` downloads six pinned test tools from PyPI. After that nothing needs a network.

```
npm ci
```

```
added 151 packages, and audited 152 packages in 26s
found 0 vulnerabilities
```

```
npm run setup:python
```

```
Installing collected packages: pygments, pluggy, packaging, iniconfig, colorama, pytest
Successfully installed colorama-0.4.6 iniconfig-2.3.1 packaging-26.4 pluggy-1.7.0 pygments-2.21.0 pytest-9.2.0
```

### The smallest usage example

```
npm run dev
```

```
  VITE v8.4.1  ready in 456 ms

  ➜  Local:   http://127.0.0.1:5173/
```

Open that address in Chrome and touch nothing: the Earth turns under moving points and the sentence states how many objects are above Penang. Scroll for the story; `http://127.0.0.1:5173/?view=dashboard` opens the dashboard directly. The server listens on this machine only.

### Tests

```
npm run check
```

It runs, in order and stopping at the first failure: the type check, the lint and format check, this page's figures, the unit tests, the pipeline tests, the pipeline check, the verification runs, and a build with the end-to-end tests in Chrome. It takes about ten minutes. Each stage ends with a line like these:

```
ok    README.md states 51 figures as their sources give them
 Test Files  64 passed (64)
      Tests  805 passed (805)
174 passed
ok    snapshot and accounting are what a fresh build writes
 Test Files  6 passed (6)
      Tests  121 passed (121)
  174 passed
```

The outputs above are from runs on Windows 11 (10.0.26100, x64) with Node 24.22.0, npm 11.19.1, Python 3.12.10 and Chrome 158; the time in the development server's line differs from run to run. The install lines are those of a copy of the repository without `node_modules`, `.venv` or build output, which installed and passed every check (`evidence/clean-copy/report.json`).

## The numbers in full

Every figure below is read from a file of this repository; `node tools/readme-figures.mjs` prints each one with its source and fails when this page states it differently.

- **How many.** 71,478 objects have been catalogued since 1957, and 35,293 are still in Earth orbit (the catalogue's last day is 30 November 2026). The page draws 29,401 of them: those whose orbit data the publisher serves without an account, downloaded on 1 December 2026. The other 5,892 are counted in the page's numbers and not drawn: 1,474 satellites recorded as not working, 1,470 with no status recorded, 2,234 pieces of debris, 137 rocket bodies, 569 working satellites and 8 objects of unknown type. The page says so.
- **Whose.** Starlink is 11,181 of the 16,913 working satellites drawn (66.1 percent). Among all working satellites in the catalogue it is 11,181 of 17,482 (64.0 percent). The rule is this project's own, printed on the page: an object counts for Starlink when its name begins with `STARLINK`. The public catalogue has no operator field.
- **How recent.** 10,318 of those 16,913 (61.0 percent) were launched in 2024 or later. 2024 is the latest year from which at least half of them were launched.
- **How much is junk.** 16,325 of the 35,293 (46.3 percent) are what the catalogue records as junk: 12,539 pieces of debris, 2,307 rocket bodies and 1,479 satellites recorded as not working. Satellites with no status recorded are not counted as junk.

### The measures, with what each was measured on

- **Orbit model.** The miss is case 31: the reference file's one line for it repeats the last line of the previous case, so it cannot be compared; it is counted as a miss and not removed. Measured in Node 24 on Windows.
- **Space station.** 2 of 3 days, not complete, and already a miss: 28 samples are beyond the limit, and the measure needs every sample within it, so the third day, still to be taken, cannot make it a pass. On the two counted days: 720 samples, the largest difference 10.40 km against a limit of 10 km. The days: 360 samples, largest 3.71 km, on 2 December 2026, none beyond the limit; 360 samples, largest 10.40 km, on 7 December 2026, 28 of them beyond the limit. On 7 December NASA's file was 35.5 to 59.5 hours old at the samples, against 19.5 to 43.5 hours on 2 December. That day's difference lies almost wholly along the orbit (across it and in height it stays within 0.51 km) and rises through the day's 24 hours, with a swing each orbit, from 3.42 km at the first sample to 10.35 km at the last; the 28 are among the last 50 samples, where the file was 56.2 to 59.5 hours old and the element set 8.7 to 11.9 hours past its epoch. Both ages rise together through a day, so the evidence does not say which of the two predictions had drifted. The limit is not moved, and the day is not discarded or taken again (decision 65). A second run (293 samples, largest 1.28 km, on 3 December 2026) does not count as a day, because a day counts only with a trajectory file and sample hours that no earlier counted day used. NASA's file is a prediction, so this is a comparison, not an independent verification. Measured in Node 24 on Windows.
- **Pipeline repeatability.** Two builds in two new processes: 11 output files, 0 different, and equal to the shipped snapshot. Measured on Windows 11 with Python 3.12, on one machine.
- **Data accounting.** 29,437 element sets read, 29,401 kept, 22 merged as second copies, 14 dropped as docked, 0 unaccounted; 71,478 catalogue rows read and 71,478 kept. Counted in the same build.
- **Desktop frame rate.** 59.4 to 60.1 frames per second in every case of 3 runs, the longest frame 33.5 ms, with 29,397 objects drawn: met, headless. The browser had no window on a screen, so its frames were paced by its own clock and not by a display; a run in a window was not taken. Not measured again after the element files were split, which changed nothing drawn in a frame (decision 61). Measured in Chrome 158, headless, at 1440 by 900, on one laptop's graphics processor.
- **First paint.** On the published site, whose host answered with gzip for the element file, at the slowest of three runs: the Earth fully shown at 3,340 ms against 3,000, a miss by 340 ms (3,057 ms at the middle run), and the points moving at 9,702 ms against 10,000: met. 2,206 ms on an unthrottled connection to the published site, against 3,000: met. Measured on 6 December 2026 in Chrome 158, headless, from one laptop, with the browser's own throttle laid over that laptop's own connection to the host, which adds its delay to every figure; the browser could find no other host, no request to another host was seen from the page itself, and a worker's requests were not watched. The limit is not moved and the page was not changed for the miss (decision 64). Before publication, served from the same laptop with gzip as a host applies it while serving, at the slowest of three runs: the Earth rendered at 2,555 ms against 3,000, and the points moving at 8,635 ms against 10,000: met, as a local measurement. 2,325 and 7,747 ms with brotli: met. 4,809 and 22,167 ms with no compression: a miss. 952 ms on an unthrottled connection, against 3,000. Both were measured with the same throttle: 1.6 megabits a second with 150 ms of delay.
- **The lighter picture for phones.** Emulation on a laptop, not a phone. With the processor slowed four times, the lowest figure is 39.6 frames per second. With the processor slowed six times, 3 scrolling figures are under 30 (27.4, 29.3, 29.8): misses in that harsher case. The graphics processor was not slowed. Measured on 3 December 2026, before the short foot, the data refresh and the split element files, and not measured again (decision 59). Measured in Chrome 158, headless, emulating a 430 by 932 phone on the same laptop.

One condition of the space station measure was changed after its first run gave no sample (amended on 3 December 2026): a sample no longer has to lie within 12 hours of the creation time of NASA's file, so the comparison reaches further into NASA's prediction and says less about the element set alone. No result of the measure had been seen when the condition was changed; a comparison outside the measure had been (83 samples, 0.04 to 1.09 km, `evidence/station/can-it-fail.md`). The first counted day, 2 December 2026, is that first run judged again under the amended rule. The amendment is what lets a day with a file as old as that of 7 December 2026 count at all.

292 rules are listed in `tools/rule-breaks.json`, and the kept report (`evidence/tests-can-fail/report.md`) covers every one. It shows that each rule's tests can fail for the one edit listed, in one run on one machine, not that they catch every way of breaking the rule.

## Where it works, how large it is, and what leaves the device

- **Where.** Exercised in Chrome 158 on Windows 11, at desktop sizes and in Chrome's emulation of a phone. Where the browser cannot draw in 3D the page shows still pictures of its own globe with live numbers.
- **First load.** Before the first points move the published host sends 1,464,807 bytes; it answered with gzip for the element file, the only file whose encoding was recorded. Served locally before publication, the page sent 1,436,248 bytes with gzip, 1,253,908 with brotli, 4,112,971 uncompressed. What each object is, the objects' names, the larger pictures of the Earth and the catalogue for the questions arrive after that.
- **What leaves the device, and what stays on it.** Nothing a visitor provides. A location, if shared, is used in the page and is neither sent nor stored. The page requests files from its own address and, for newer orbit data, three files from CelesTrak, which sees those requests as any server does: the network address they come from, and no cookie and no address of the page. There are no analytics, no cookies and no tracker. The one thing the page stores in a browser is that orbit data, as fetched, with the time it was fetched and the time it last asked; `?data=snapshot` in the address turns the request and the storing off.

## Data sources, credits and terms

| Source                                                                 | What is used                                                                 | Terms                                                                                                                                                       |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CelesTrak (celestrak.org), from data published through Space-Track.org | Orbit element sets and the satellite catalogue                               | No licence is stated on the publisher's pages. Used with credit; that this use is allowed is this project's reading of those pages, not a stated permission |
| NASA Earth Observatory                                                 | Blue Marble Next Generation and Black Marble 2016, the pictures of the Earth | Published for public use with credit. NASA does not endorse this page                                                                                       |
| Natural Earth (naturalearthdata.com)                                   | Country outlines, marine areas and populated places, for the names of places | Public domain                                                                                                                                               |
| NASA's published ISS trajectory file                                   | The space station comparison only; not shipped with the page                 | See `NOTICE.md`                                                                                                                                             |

Libraries shipped with the page: three, satellite.js and sql.js, each under the MIT licence. Typefaces: Newsreader, Sofia Sans and Cascadia Mono, under the SIL Open Font Licence. Every downloaded data and imagery file the page is built from is kept unchanged in `data/raw/` with its address, time, size and SHA-256; the files used only to verify are kept the same way under `verification/`. The full list is in `NOTICE.md`.

## Documentation

| Document                                       | What it holds                                                                                                                                                                                                                                                               |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`docs/README.md`](docs/README.md)             | The entry point to the engineering documents: what the page is for and what it must do, how each requirement is checked, the risks, one operation traced through the code, how to run and look after the project, and what is implemented, tested, simulated and unverified |
| [`docs/WALKTHROUGH.md`](docs/WALKTHROUGH.md)   | One visitor followed through the main screens of the page, from the first screen to the foot, then to the method page and to a phone's size, with a picture of each                                                                                                         |
| [`docs/architecture.md`](docs/architecture.md) | What the parts are, where each lives, and what may depend on what                                                                                                                                                                                                           |
| [`docs/data.md`](docs/data.md)                 | How downloaded files become the snapshot the site ships, which rule decides what, and how to check or repeat any of it                                                                                                                                                      |
| [`docs/orbit.md`](docs/orbit.md)               | What computes where an object is, what that computation is and is not, how it was checked, and where it stops being right                                                                                                                                                   |
| [`docs/dashboard.md`](docs/dashboard.md)       | The last stop of the page: what it shows, where each part lives, in what order it loads, and what is not done                                                                                                                                                               |
| [`docs/questions.md`](docs/questions.md)       | The section after the dashboard, where pressing a button runs a fixed SQL query in a database in the visitor's browser and shows the answer as one sentence                                                                                                                 |
| [`docs/phone.md`](docs/phone.md)               | A layout for a narrow window, a picture that costs less to draw, and still pictures where no picture can be drawn at all                                                                                                                                                    |
| [`docs/chrome.md`](docs/chrome.md)             | The name, the marker of places, the short foot and the method page: what each is, where its values come from and how it is checked                                                                                                                                          |
| [`docs/interfaces.md`](docs/interfaces.md)     | The contracts between the parts                                                                                                                                                                                                                                             |
| [`docs/station.md`](docs/station.md)           | The space station comparison: one object's position computed with the site's own code and compared against the trajectory NASA publishes                                                                                                                                    |
| [`docs/decisions.md`](docs/decisions.md)       | Each decision with its context, the choice, the alternatives weighed, and the consequences including what it costs                                                                                                                                                          |
| [`docs/conventions.md`](docs/conventions.md)   | The rules for anyone who changes this repository                                                                                                                                                                                                                            |
| [`method.html`](method.html)                   | The page's second page: every rule behind its numbers, how each is checked, what was measured and on what, and where the data comes from                                                                                                                                    |
| [`NOTICE.md`](NOTICE.md)                       | What in this repository is whose, and on what terms                                                                                                                                                                                                                         |

## Licence

The source code is under the MIT licence (`LICENSE`). The page's text, this documentation and the images made for the project are copyright 2026 Le Jie Tan, all rights reserved. Third-party material keeps its own terms (`NOTICE.md`).
