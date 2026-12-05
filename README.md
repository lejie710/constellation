# Constellation

**What is over Penang right now, whose is it, and how did the sky get this way?**

A web page that computes, in your own browser, where the objects in Earth orbit are this second and shows which of them are above Penang's horizon.

![The first screen at a desk: the Earth from orbit above Penang, the objects in orbit as points, and the sentence stating how many are above Penang](docs/images/first-screen-1440x900.png)

## The answer, with its numbers

Every figure below is read from a file of this repository; `node tools/readme-figures.mjs` prints each one with its source and fails when this page states it differently.

- **How many.** 71,478 objects have been catalogued since 1957, and 35,293 are still in Earth orbit (the catalogue's last day is 30 November 2026). The page draws 29,401 of them: those whose orbit data the publisher serves without an account, downloaded on 1 December 2026. The other 5,892 are counted in the page's numbers and not drawn: 1,474 satellites recorded as not working, 1,470 with no status recorded, 2,234 pieces of debris, 137 rocket bodies, 569 working satellites and 8 objects of unknown type. The page says so.
- **Whose.** Starlink is 11,181 of the 16,913 working satellites drawn (66.1 percent). Among all working satellites in the catalogue it is 11,181 of 17,482 (64.0 percent). The rule is this project's own, printed on the page: an object counts for Starlink when its name begins with `STARLINK`. The public catalogue has no operator field.
- **How recent.** 10,318 of those 16,913 (61.0 percent) were launched in 2024 or later. 2024 is the latest year from which at least half of them were launched.
- **How much is junk.** 16,325 of the 35,293 (46.3 percent) are what the catalogue records as junk: 12,539 pieces of debris, 2,307 rocket bodies and 1,479 satellites recorded as not working. Satellites with no status recorded are not counted as junk.

The number above Penang changes every second and is computed in the visitor's browser; in the picture above it was 1,457. An object is above a place when it is more than 10 degrees above that place's horizon.

## How we know it is right

Each tolerance was written down before its measurement. A miss is reported as a miss. The page ends with three of these results in one line each (the orbit model, the space station, the catalogue), and its second page, `method.html`, states every rule and every result in full with its evidence file; that page is plain text written when the site is built and runs no script.

| Measure                                                                                                  | Result                                                                                                                                                                                                                                                                                                                                                                                                                      | Measured on                                                                                                               | Evidence                                                                       |
| -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Orbit model against its published verification cases, through the page's own code, within 1 m and 1 mm/s | 32 of 33 published cases. The miss is case 31: the reference file's one line for it repeats the last line of the previous case, so it cannot be compared; it is counted as a miss and not removed                                                                                                                                                                                                                           | Node 24 on Windows                                                                                                        | `evidence/orbit-model/cases.md`, `evidence/orbit-model/case-31-diagnosis.json` |
| The space station's computed position against NASA's published trajectory file                           | 1 of 3 days, not complete. On the counted day: 360 samples, the largest difference 3.71 km against a limit of 10 km. A second run (293 samples, largest 1.28 km, on 3 December 2026) does not count as a day, because a day counts only with a trajectory file and sample hours that no earlier counted day used. NASA's file is a prediction, so this is a comparison, not an independent verification                     | Node 24 on Windows                                                                                                        | `evidence/station/summary.md`                                                  |
| Pipeline repeatability: the same downloaded files give the same bytes                                    | Two builds in two new processes: 11 output files, 0 different, and equal to the shipped snapshot                                                                                                                                                                                                                                                                                                                            | Windows 11, Python 3.12, one machine                                                                                      | `evidence/pipeline/repeatability.md`                                           |
| Data accounting: every row kept or removed under a named rule                                            | 29,437 element sets read, 29,401 kept, 22 merged as second copies, 14 dropped as docked, 0 unaccounted; 71,478 catalogue rows read and 71,478 kept                                                                                                                                                                                                                                                                          | The same build                                                                                                            | `evidence/pipeline/accounting.md`                                              |
| Frame rate at a desk, at least 50 pictures a second and 95 percent of frames within 34 ms                | 59.4 to 60.1 pictures a second in every case of 3 runs, the longest frame 33.5 ms, with 29,397 objects drawn: met, headless. The browser had no window on a screen, so its frames were paced by its own clock and not by a display; a run in a window was not taken. Not measured again after the element files were split, which changed nothing drawn in a frame (decision 61)                                            | Chrome 158, headless, 1440 by 900, one laptop's graphics processor                                                        | `evidence/frame-rate/desktop.md`                                               |
| First paint on a throttled connection: the Earth within 3,000 ms, points moving within 10,000 ms         | With gzip as a host applies it while serving, at the slowest of three runs: the Earth fully shown at 2,555 ms against 3,000, and the points moving at 8,635 ms against 10,000: met. 2,325 and 7,747 ms with brotli: met. 4,809 and 22,167 ms with no compression: a miss. 952 ms on an unthrottled connection, against 3,000                                                                                                | Chrome 158, headless, the browser's own throttle: 1.6 megabits a second with 150 ms of delay, served from the same laptop | `evidence/first-paint/report.md`                                               |
| The lighter picture for phones, at least 30 pictures a second                                            | Emulation on a laptop, not a phone. With the processor slowed four times, the lowest figure is 39.6 pictures a second. With the processor slowed six times, 3 scrolling figures are under 30 (27.4, 29.3, 29.8): misses in that harsher case. The graphics processor was not slowed. Measured on 3 December 2026, before the short foot, the data refresh and the split element files, and not measured again (decision 59) | Chrome 158, headless, emulating a 430 by 932 phone on the same laptop                                                     | `evidence/phone/frame-rate.md`                                                 |

One condition of the space station measure was changed after its first run gave no sample (amended on 3 December 2026): a sample no longer has to lie within 12 hours of the creation time of NASA's file, so the comparison reaches further into NASA's prediction and says less about the element set alone. No result of the measure had been seen when the condition was changed; a comparison outside the measure had been (83 samples, 0.04 to 1.09 km, `evidence/station/can-it-fail.md`). The one counted day is that first run judged again under the amended rule.

The tests are shown to be able to fail for 292 rules, each broken once with a test failing (`evidence/tests-can-fail/report.md`). 292 rules are listed in `tools/rule-breaks.json`, and the kept report covers every one. It shows that each rule's tests can fail for the one edit listed, in one run on one machine, not that they catch every way of breaking the rule.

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

- **Not every object is drawn.** 5,892 of the objects in Earth orbit have no public orbit data, or no bulk query, and are counted only.
- **Positions are computed, not received.** They come from published orbit parameters and the standard orbit model, not from the satellites.
- **The orbit data is as old as the page says.** The page ships the orbit data downloaded on 1 December 2026 and always draws from it first. After the first picture it asks the publisher for newer orbit data, at most one round of three requests in six hours for a browser, and uses it only when all three arrive whole; a refusal, a redirect, a failure or a body that is not the expected file ends the round with no second try, and the page goes on with what an earlier round brought to that browser, or with the shipped data when there is none. A visitor behind a network address that has already asked is refused by the publisher and stays on the data the browser has. Either way the page states the date of the data it computes from. The catalogue, and with it every count of what is catalogued and what each object is, is never renewed in the browser: an object catalogued after the shipped catalogue was made is not drawn, and renewing the catalogue is a pipeline run and a new build by hand (`docs/data.md`, sections 6 and 8). No request of this kind has yet been answered by the publisher itself: every test of it answers from the repository’s own files. Whether a browser is allowed to read each of the three answers is therefore not shown; if it is not, every visitor stays on the shipped data. The procedure for renewing the catalogue has not been exercised since the first download.
- **Place names are approximate near coasts and borders.** The country or sea under an object comes from a grid of 0.1 degree, so close to a border it can name the neighbour; 0.8 percent of the Earth's surface has no name in the grid and is given as latitude and longitude.
- **First paint is met with gzip, on one machine, and depends on the host.** With gzip as a host applies it, the Earth is inside its limit by 445 ms and the points by 1,365 ms at the slowest of three runs; in a window the size of a phone's by 385 ms and 1,301 ms (`evidence/first-paint/phone.md`). A host that does not compress misses both limits by far. Earlier measurements of the same page have differed from each other by two or three tenths of a second, and one of five trials looked at before the kept measurement had the Earth 15 ms outside its limit; which build that trial measured was not recorded (decision 61). The kept measurement was taken once. Measured on one machine with the browser's own throttle, not on a real slow connection.
- **Not run on a real phone.** Every phone figure and the phone picture below are Chrome's emulation on a laptop.
- **Not run in a browser engine other than Chrome's.** Nothing is known about Firefox or Safari.
- **On Linux, only the checks that need no graphics processor run.** The hosted workflow (`.github/workflows/check.yml`) runs `npm run check:hosted`: typecheck, lint, the README figures, unit tests, pipeline tests, the pipeline check, repeatability, verification, build and the method page's end-to-end tests. In the workflow's first run on hosted runners (4 December 2026), which ran the full check, on Linux everything up to the end-to-end tests passed and 130 of 165 end-to-end tests passed; the 35 that failed draw the globe, which that runner computes without a graphics processor. Those tests are run on a development machine only. The workflow was then cut down to the checks named above and passed on a hosted Linux runner the same day, the repeatability check included; its runs are kept on the hosted repository's own page, and no file here records one.
- **The page is not deployed.** Its two publication addresses are unset (`src/core/published.ts`), so the page links no evidence file and carries no link-preview address.
- **The space station comparison is not complete**, and the positions fixed to the Earth are not checked against an outside reference (`docs/orbit.md`, section 7).
- **Untested:** a WebGL context lost after the page has started, which is not handled either; a connection for the names file that stalls for ever, which holds back the dashboard and the questions with no words on the page; a picked object's layout on a phone at the questions; the pipeline's bytes on a second operating system, apart from the hosted workflow's own comparison on Linux, which leaves no evidence file here.

## What it looks like

[`docs/WALKTHROUGH.md`](docs/WALKTHROUGH.md) follows one visitor through the main screens of the page, from the first screen to the method page and a phone's size, with a picture of each.

The dashboard, reached at the end of the story or directly at `?view=dashboard`:

![The dashboard: the same window with the count above Penang, the nearest object, the space station's next pass, the sky seen looking up, a list of objects rising and setting, and what is overhead by kind](docs/images/dashboard-1440x900.png)

The first screen in Chrome's emulation of a 430 by 932 phone on a laptop, not a phone:

<img src="docs/images/phone-430x932.png" alt="The first screen at a phone's size: the sentence above the Earth and the ring around Penang" width="300" />

The pictures are the application's own page, taken by `node tools/capture-readme.mjs`; `docs/images/images.json` records when and with what.

## Where it works, how large it is, and what leaves the device

- **Where.** Exercised in Chrome 158 on Windows 11, at a desk's sizes and in Chrome's emulation of a phone. Where the browser cannot draw in 3D the page shows still pictures of its own globe with live numbers.
- **First load.** Before the first points move the page sends 1,436,248 bytes with gzip, 1,253,908 with brotli, 4,112,971 uncompressed. What each object is, the objects' names, the larger pictures of the Earth and the catalogue for the questions arrive after that.
- **What leaves the device, and what stays on it.** Nothing a visitor provides. A location, if shared, is used in the page and is neither sent nor stored. The page requests files from its own address and, for newer orbit data, three files from CelesTrak, which sees those requests as any server does: the network address they come from, and no cookie and no address of the page. There are no analytics, no cookies and no tracker. The one thing the page stores in a browser is that orbit data, as fetched, with the time it was fetched and the time it last asked; `?data=snapshot` in the address turns the request and the storing off.

## Setup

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

## The smallest usage example

```
npm run dev
```

```
  VITE v8.4.1  ready in 456 ms

  ➜  Local:   http://127.0.0.1:5173/
```

Open that address in Chrome and touch nothing: the Earth turns under moving points and the sentence states how many objects are above Penang. Scroll for the story; `http://127.0.0.1:5173/?view=dashboard` opens the dashboard directly. The server listens on this machine only.

## Tests

```
npm run check
```

It runs, in order and stopping at the first failure: the type check, the lint and format check, this page's figures, the unit tests, the pipeline tests, the pipeline check, the verification runs, and a build with the end-to-end tests in Chrome. It takes about ten minutes. Each stage ends with a line like these:

```
ok    README.md states 39 figures as their sources give them
 Test Files  64 passed (64)
      Tests  805 passed (805)
174 passed
ok    snapshot and accounting are what a fresh build writes
 Test Files  6 passed (6)
      Tests  121 passed (121)
  171 passed
```

The outputs above are from runs on Windows 11 (10.0.26100, x64) with Node 24.22.0, npm 11.19.1, Python 3.12.10 and Chrome 158; the time in the development server's line differs from run to run. The install lines are those of a copy of the repository without `node_modules`, `.venv` or build output, which installed and passed every check (`evidence/clean-copy/report.json`).

## Data sources, credits and terms

| Source                                                                 | What is used                                                                 | Terms                                                                                                                                                       |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CelesTrak (celestrak.org), from data published through Space-Track.org | Orbit element sets and the satellite catalogue                               | No licence is stated on the publisher's pages. Used with credit; that this use is allowed is this project's reading of those pages, not a stated permission |
| NASA Earth Observatory                                                 | Blue Marble Next Generation and Black Marble 2016, the pictures of the Earth | Published for public use with credit. NASA does not endorse this page                                                                                       |
| Natural Earth (naturalearthdata.com)                                   | Country outlines, marine areas and populated places, for the names of places | Public domain                                                                                                                                               |
| NASA's published ISS trajectory file                                   | The space station comparison only; not shipped with the page                 | See `NOTICE.md`                                                                                                                                             |

Libraries shipped with the page: three, satellite.js and sql.js, each under the MIT licence. Typefaces: Newsreader, Sofia Sans and Cascadia Mono, under the SIL Open Font Licence. Every downloaded data and imagery file the page is built from is kept unchanged in `data/raw/` with its address, time, size and SHA-256; the files used only to verify are kept the same way under `verification/`. The full list, with what is still to be confirmed before release, is in `NOTICE.md`.

## Documentation

`docs/README.md` is the entry point to the engineering documents: requirements, acceptance checks and their tests, the risks, one operation traced through the code, operating guidance and the release assessment. `docs/WALKTHROUGH.md` follows one visitor through the main screens of the page, with a picture of each.

## Licence

The source code is under the MIT licence (`LICENSE`). The page's text, this documentation and the images made for the project are copyright 2026 Le Jie Tan, all rights reserved. Third-party material keeps its own terms (`NOTICE.md`).
