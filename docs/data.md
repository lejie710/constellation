# The data pipeline

How downloaded files become the snapshot the site ships, which rule decides what, and how to check or repeat any of it. The numbers themselves are not on this page: they are in `evidence/pipeline/accounting.md`, which the pipeline writes.

## 1. The flow

```mermaid
flowchart TD
  subgraph raw["data/raw/celestrak, never edited"]
    a["gp_active.csv<br/>the group the publisher calls active"]
    d["gp_name_deb.csv<br/>every name containing DEB"]
    r["gp_name_rb.csv<br/>every name containing R/B"]
    s["satcat.csv<br/>the catalogue, 1957 to the file's date"]
  end

  subgraph load["Python: pipeline/staging.py"]
    rg[("raw_gp<br/>all text, file and row number kept")]
    rs[("raw_satcat<br/>all text, row number kept")]
  end

  a --> rg
  d --> rg
  r --> rg
  s --> rs

  subgraph sql["SQL: pipeline/sql"]
    ci{{"checks/inputs<br/>a catalogue row that cannot be read stops the build"}}
    cc[("catalogue_classified<br/>stage 10: in Earth orbit, kind, operator, launch year")]
    gr[("gp_readable<br/>stage 20")]
    gu[("gp_unique<br/>stage 30: one element set per object")]
    gk[("gp_kept, elements<br/>stage 40")]
    ca[("catalogue<br/>stage 50: adds has_elements")]
    dr[("drawn<br/>stage 55")]
    rj[("rejects<br/>stage 60: one rule per removed row")]
    rc[("reclassified<br/>stage 70")]
    hi[("history<br/>stage 80")]
    cr{{"checks/results<br/>every row kept or rejected exactly once"}}
  end

  rs --> ci --> cc
  rg -- "unreadable" --> gr
  gr -- "duplicate" --> gu
  gu -- "not_in_catalogue, decayed,<br/>docked, not_in_earth_orbit" --> gk
  cc --> gk
  cc --> ca
  gk --> ca
  ca --> dr
  gk --> rc
  cc --> hi
  gr -.-> rj
  gu -.-> rj
  gk --> cr
  rj --> cr

  subgraph out["data/snapshot, shipped with the site"]
    o1["elements.csv"]
    o2["drawn.csv"]
    o3["catalogue.csv"]
    o4["history.csv"]
    o5["answers.json"]
    o6["accounting.json"]
    o7["meta.json<br/>the manifest"]
  end

  gk --> o1
  dr --> o2
  ca --> o3
  hi --> o4
  o1 -- "loaded again into an empty database,<br/>questions/*.sql run there" --> o5
  o3 --> o5
  rj --> o6

  subgraph ev["evidence/pipeline"]
    e1["accounting.md, accounting.json"]
    e2["rejects.csv, reclassified.csv"]
  end
  rj --> e2
  rc --> e2
  cr --> e1
```

Python does three things and decides nothing about the data: it loads the raw files into SQLite as text (`pipeline/staging.py`), runs the SQL files in order, and writes the tables out (`pipeline/snapshot.py`, through `pipeline/files.py`). The working database lives in memory and is not kept.

Order of a build: load; `checks/inputs`; every file of `rules/` (each creates a view and reads nothing yet); the files of `stages/` by number (each creates a table from the views); `checks/results`; write the CSV files; load those bytes into a second, empty database and run `questions/`; count the rows of every rule and require the balance; write the JSON files.

## 2. The rules

A rule is one file in `pipeline/sql/rules/`. Its first line, `-- rule:`, is the rule in one sentence and is the text the accounting prints; its second line, `-- effect:`, says what the rule does to a row. The table gives each rule in short; the file holds the exact wording.

Rules that give a catalogue row a value:

| Rule                           | In short                                                                                                                                                                                                                                                         | SQL                                                   |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `in_earth_orbit`               | No decay date, orbit centre `EA`, orbit type `ORB`                                                                                                                                                                                                               | `pipeline/sql/rules/in_earth_orbit.sql`               |
| `object_class`                 | One of six kinds for an object in Earth orbit: a payload is working with status `+ P B S X` in either case, not working with `-`, of unrecorded status when empty; `R/B` is a rocket body, `DEB` debris, `UNK` unknown. Any other payload status stops the build | `pipeline/sql/rules/object_class.sql`                 |
| `operator`                     | A name that begins `STARLINK` belongs to Starlink. The project's own rule: the catalogue has no operator field                                                                                                                                                   | `pipeline/sql/rules/operator.sql`                     |
| `history_in_orbit_at_year_end` | In Earth orbit at a year's end when launched by then and either in Earth orbit today or decayed later with centre `EA`. Payloads and rocket bodies only                                                                                                          | `pipeline/sql/rules/history_in_orbit_at_year_end.sql` |

Rules that remove an element-set row, in the order they are applied. Each reads only the rows the earlier ones let through, so a row is counted once, under the first rule that removes it:

| Order | Rule                 | Effect  | In short                                                                                                                                                                                                                                                                                                                                                | SQL                                         |
| ----- | -------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| 1     | `unreadable`         | dropped | Not seventeen fields; a catalogue number that is not a whole number; an epoch that is not a real date and time in the one form `YYYY-MM-DDTHH:MM:SS.ffffff`; an orbital field that is not written as a number; an ephemeris type, element set number or revolution number that is not a whole number. The row is counted once, under the first of these | `pipeline/sql/rules/unreadable.sql`         |
| 2     | `duplicate`          | merged  | Several element sets for one object: the newest epoch is kept; between equal epochs the first file in reading order, then the earlier row                                                                                                                                                                                                               | `pipeline/sql/rules/duplicate.sql`          |
| 3     | `not_in_catalogue`   | dropped | No catalogue row with that number, so nothing says what the object is                                                                                                                                                                                                                                                                                   | `pipeline/sql/rules/not_in_catalogue.sql`   |
| 4     | `decayed`            | dropped | The catalogue gives the object a decay date                                                                                                                                                                                                                                                                                                             | `pipeline/sql/rules/decayed.sql`            |
| 5     | `docked`             | dropped | The catalogue records the object as docked to another; it has no orbit of its own to draw                                                                                                                                                                                                                                                               | `pipeline/sql/rules/docked.sql`             |
| 6     | `not_in_earth_orbit` | dropped | Not decayed, not docked, and still not `EA` and `ORB`                                                                                                                                                                                                                                                                                                   | `pipeline/sql/rules/not_in_earth_orbit.sql` |

Rules that list a kept row without removing it:

| Rule                       | Effect       | In short                                                                                | SQL                                               |
| -------------------------- | ------------ | --------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `name_suggests_other_type` | reclassified | The name contains `R/B` or `DEB`, the catalogue type is another one; the catalogue wins | `pipeline/sql/rules/name_suggests_other_type.sql` |
| `active_group_not_working` | noted        | Arrived in the active group, is not a working payload in the catalogue                  | `pipeline/sql/rules/active_group_not_working.sql` |

Three points the table cannot carry:

- The two name searches return every object whose name contains the word. A payload launched together with a rocket stage can be named after both, so the search for `R/B` returns payloads too. What an object is comes from the catalogue's `OBJECT_TYPE` and never from its name or from the file it arrived in.
- Debris has no place in the history. A debris row carries the launch date of the launch it came from, not the date of the break-up that made it, so a yearly debris count would be wrong for every year before the break-up.
- A catalogue row is never dropped. `checks/inputs/catalogue_rows_are_well_formed.sql` stops the build on a row that cannot be read (not seventeen fields, a catalogue number that is not a whole number or is used twice, a launch date or a decay date that is not a date of the calendar), and `checks/results/object_class_is_known.sql` stops it on an object in Earth orbit that the rule gives no kind. The build names the rows and guesses nothing. The decay date is checked this closely because an object counts as decayed when that field is not empty.
- "Written as a number" is one shape, stated once in `unreadable.sql`: an optional sign, digits with at most one decimal point and at least one digit, and optionally an exponent with at least one digit. The epoch has one form so that the rule `duplicate` can compare two epochs as text.
- The catalogue's last day is the later of its last launch date and its last decay date. The history ends its last year there, and the two questions that count to a last day (`oldest_in_orbit`, `this_year_up_and_down`) use the same day and return it as `counted_to`; a test holds the three equal.

Adding a rule: add its file with the two header lines; if it removes or lists rows, add its identifier to `RULE_ORDER` in `pipeline/snapshot.py` and its rows to stage 60 or 70; add a test with hand-made rows; add the rule to `pipeline/tests/recount.py`; add an entry to `tools/rule-breaks.json`. The build refuses to run when a rule file that acts on rows is missing from the accounting.

## 3. The outputs

All in `data/snapshot/`: UTF-8 without a byte order mark, line feeds, one final newline, rows in a fixed order, no time of building. `python -m pipeline check` fails when any of them differs from a fresh build.

| File                 | Rows                                                             | Holds                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `elements.csv`       | One per drawn object, by catalogue number as a number            | The publisher's seventeen columns in the publisher's order, every field the text that was read. Each line is a line of a raw file. The fields the orbit model needs are among them; none is recomputed                                                                                                                                                                                                                                    |
| `elements.orbit.txt` | The same objects in the same order                               | Twelve columns of `elements.csv` once more, one column after another: a line of column names, then one line per column with the unit separator between fields. They are the columns an orbit is computed from, with the catalogue number. The first picture loads this file and no other element file, because it is smaller once compressed and leaves out what the points do not need (decisions 32 and 61)                             |
| `elements.other.txt` | The same objects in the same order                               | The other five columns in the same form, the names among them. The page asks for it after the first points. The two files share no column and `elements.csv` is rebuilt from them exactly                                                                                                                                                                                                                                                 |
| `drawn.csv`          | The same objects in the same order                               | `norad_cat_id, object_class, operator, launch_year`: what the page needs to colour and count the points before the catalogue is loaded                                                                                                                                                                                                                                                                                                    |
| `catalogue.csv`      | One per catalogue row, by catalogue number                       | The eleven source columns the page and its questions use, then `in_earth_orbit`, `object_class`, `operator`, `has_elements` (the object is drawn) and `launch_year`                                                                                                                                                                                                                                                                       |
| `history.csv`        | One per year, from the first launch to the catalogue's last date | `year, through_date, payloads_in_earth_orbit, rocket_bodies_in_earth_orbit, payloads_launched, rocket_bodies_launched`. The last year is not a full year; `through_date` says where it ends                                                                                                                                                                                                                                               |
| `cities.csv`         | One per populated place of the Natural Earth file, largest first | `name, country, latitude, longitude, population`: the list the dashboard finds a visitor's nearest city in. Names as the source writes them; coordinates to four decimal places                                                                                                                                                                                                                                                           |
| `places.json`        | One entry per run of equal cells                                 | A grid of a tenth of a degree over the whole Earth, each cell named by the country its centre lies in, or else the marine area, the smaller where two overlap; the dashboard looks up the place under an object in it. Made by `pipeline/geography.py` in plain Python, with no SQL: it is about places, not about catalogue rows                                                                                                         |
| `answers.json`       | One entry per file of `pipeline/sql/questions/`                  | The answer the pipeline got from the same SQL text the page runs, with the SHA-256 of that text. Whole numbers and text only. For a question with a file in `pipeline/sql/lights/`: how many objects the answer is about, how many of them have an element set, and a SHA-256 of their catalogue numbers                                                                                                                                  |
| `accounting.json`    | One entry per rule that removes or lists rows                    | Rows read per file, rows kept, rows per rule, and `unaccounted`, which is `0` or the build stops                                                                                                                                                                                                                                                                                                                                          |
| `meta.json`          |                                                                  | The manifest: SHA-256, size and row count of every other file; the raw inputs with their SHA-256 and download times; the catalogue's dates; the counts the page states; the oldest, middle and newest epoch, and how many epochs lie after the download. The newest epoch can be later than the download, because some element sets are issued ahead of time: it is not the date of the data, and the page shows `elements_retrieved_utc` |

The tables a question may read are defined in `pipeline/sql/schema.sql`: `catalogue` with the columns of `catalogue.csv`, and `elements` with the seventeen published names. An empty field is empty text, not NULL, so a question asks `decay_date = ''`.

Why the drawn objects ship as CSV, and what that costs, is decision 27 in `decisions.md` (which restates decision 20); the measurements behind it are in `evidence/pipeline/object-format.md`.

## 4. Evidence

| File in `evidence/pipeline/`                 | Written by                                 | Says                                                                                                                                                                    |
| -------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `accounting.md`, `accounting.json`           | `python -m pipeline build`                 | Rows in per file, rows out, every rule with its count, the balance; the catalogue by kind, drawn and not drawn; the merged copies and how often the tie rule was needed |
| `rejects.csv`                                | the same                                   | Every removed element-set row: file, row number, catalogue number, name, rule, detail                                                                                   |
| `reclassified.csv`                           | the same                                   | Every kept object whose kind is not what its name or group suggests                                                                                                     |
| `repeatability.md`, `repeatability.json`     | `python -m pipeline repeat`                | Two builds in two new processes and two temporary folders, the SHA-256 of every output compared between them and with `data/snapshot`                                   |
| `../tests-can-fail/report.md`, `report.json` | `node tools/prove-tests-fail.mjs`          | Each rule of `tools/rule-breaks.json` broken once by one edit, the tests required to fail, the file restored. The pipeline's rules are the part `pipeline` of that list |
| `object-format.md`, `object-format.json`     | `node pipeline/measure/object-formats.mjs` | Size and parse time of six formats for the drawn objects, four of which keep the publisher's text                                                                       |

The first three are compared with a fresh build by `python -m pipeline check`, so they cannot drift from the snapshot. The others state when and on what they were measured and are made again by their command.

## 5. Commands

| Command                                           | Does                                                                                                                                                                               |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `python -m pipeline build`                        | Checks the raw files against their record, then writes `data/snapshot/` and the accounting                                                                                         |
| `python -m pipeline check`                        | Rebuilds in memory and fails on any difference from what is committed. Writes nothing                                                                                              |
| `python -m pipeline repeat`                       | The repeatability measure. Fails on any difference                                                                                                                                 |
| `node tools/prove-tests-fail.mjs --part pipeline` | Shows the pipeline's tests fail when a rule is broken, without writing evidence. About a quarter of an hour                                                                        |
| `python -m pytest`                                | The tests: each rule and each question on hand-made rows, the balance, the bytes, and every output against a second count that uses no pipeline code (`pipeline/tests/recount.py`) |
| `node pipeline/measure/object-formats.mjs`        | The format measurement                                                                                                                                                             |

`python` here is the one in `.venv`; `npm run pipeline`, `npm run pipeline:check`, `npm run pipeline:repeat` and `npm run test:pipeline` call the first, second, third and fifth through `tools/py.mjs`.

## 6. Refreshing the raw files

The publisher's rules are strict and a mistake is paid for by everyone behind the same network address: one download of each file per data update, only the data needed, and an address that keeps asking is refused and then blocked. Orbit data changes two or three times a day and the catalogue once or twice. So a refresh is done by hand, rarely, and exactly like this.

1. Decide that a refresh is needed. A visitor's browser renews the orbit data for itself (section 8), but only for the objects the snapshot draws, and it never renews the catalogue: replace the snapshot when the catalogue, the figures, what is drawn or the shipped orbit data are to be brought up to date.
2. Make sure nobody else on the same network has fetched the same files in the last few hours. All users behind one address count as one client.
3. Request each of the four addresses in `data/raw/sources.json` once, one after another, by hand: no loop, no script that retries, no second attempt. Save the response headers beside each file, for example `curl -sS -D gp_active.headers.txt -o gp_active.csv "<address>"`. Fetch the catalogue and the three element files in the same sitting, so that an object new in one is in the other.
4. After each request read the first line of the saved headers. If it is not `200`, stop: do not request the remaining files and do not try again that day. A file that is not a complete `200` response is not put into `data/raw/`.
5. Replace the four files in `data/raw/celestrak/` and their `.headers.txt`. Never open them in a tool that saves them back.
6. In `data/raw/sources.json` set `retrieved_utc` (the `Date` line of the headers), `http_status` and `bytes` for each of the four, and correct the note that quotes the catalogue's `Last-Modified`. Run `python -m pipeline raw --record`, then `python -m pipeline raw --check`: it fails if a status or a time you entered is not the one the saved headers show.
7. Run `python -m pipeline build`. If it stops, it names the rows: a new status code or object type is a question for the publisher's documentation (`python -m pipeline codes --check` after saving the pages again), not something to map by guess.
8. Read `evidence/pipeline/accounting.md` against the previous one (`git diff`). Look at every rule whose count moved, at `rejects.csv`, and at the balance.
9. Run `python -m pytest`. Nothing is typed in for the new files: `pipeline/tests/test_recount.py` counts them a second time in plain Python, without SQLite and without any code of the pipeline, and requires every table, every rejected and reclassified row and every answer to equal what the build wrote. A difference is a fault in one of the two counts and is run to ground before anything is committed.
10. Run `python -m pipeline repeat` and `npm run check`. Commit the raw files, the snapshot and the evidence together.

The documentation pages of the codes (`data/raw/celestrak/pages/`) change rarely and are fetched again only when step 7 meets a code they do not explain.

## 7. What is not shown

- Byte-identical output has been shown for two runs on one machine, and again in a clean copy of the repository on the same machine (`evidence/clean-copy/report.json`). It has not been shown from a git checkout or on a second operating system; `evidence/pipeline/repeatability.md` says what it was run on.
- SQLite's version differs between machines. The SQL uses window functions and recursive queries, which need SQLite 3.25 or later; the version of each measured run is in its evidence file.
- The rules `unreadable`, `not_in_catalogue`, `decayed`, `not_in_earth_orbit` and `active_group_not_working` may have no row in a given download. They are then tested only on hand-made rows, which is what the tests in `pipeline/tests/test_snapshot_rules.py` are for.
- The second count of `pipeline/tests/recount.py` was written from the same sentences as the SQL. It finds a slip in either; it does not find a rule that both state wrongly.
- The refresh procedure of section 6 has not been exercised: nothing was downloaded after the files of the first download.
- What section 8 does not show is listed at its end.

## 8. Newer orbit data in the browser

A snapshot ages: positions computed from it drift as days pass. So the page asks the publisher for newer element sets itself, after it has drawn from the snapshot, and under rules stricter than the publisher's own, because the publisher counts every request against the visitor's network address. Each rule is one function or constant in `src/core/refresh.ts`; the order of events is `runRefresh` in `src/data/live-refresh.ts`.

| Step | What happens                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Stated in                                                          |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 1    | The snapshot draws first. Nothing of the refresh is loaded or run before the first points are drawn and the first picture has settled; its script is asked for when the browser is next idle                                                                                                                                                                                                                                                                                                                              | `beginRefresh` in `src/main.ts`; `src/data/refresh-client.ts`      |
| 2    | The page decides whether it refreshes at all. `data=snapshot` in the address: never. `data=live`: yes. With neither: yes for a built page on a public address; no in the development server, on the loopback address and on an address of a private network                                                                                                                                                                                                                                                               | `refreshWanted`, `isPrivateHost`                                   |
| 3    | The browser's own storage is read. No round, or one that began 6 hours ago or more: a round is requested. A younger one: nothing is requested, and the texts the browser holds from the last round that succeeded are used when they are newer than the snapshot and not dated in the future; with no such texts the snapshot stays in use                                                                                                                                                                                | `refreshPlan`, `storedDataUsable`, `LIVE_REFRESH_MIN_INTERVAL_MS`  |
| 4    | The time of the round is stored in the same step that read the stored round, so of two tabs opened together only one finds that it may ask. Only then the three addresses the snapshot's element files came from are asked for, in the pipeline's reading order, one after another, each once, with no cookie, no credential, no referrer and no cached copy, and with a redirect taken as a failure and not followed                                                                                                     | `REFRESH_QUERIES`, `REQUEST_OPTIONS`; `src/data/refresh.worker.ts` |
| 5    | The round ends at the first thing that is not a whole success: a status other than 200, a request that does not complete (a redirect among them: following one would be a second request for one answer), or a body that is not the expected CSV. There is no retry and no later attempt in the visit, and because the time was stored first, none on a reload within 6 hours either. What had arrived of that round is not used. The texts of an earlier round stay stored and stay in use; with none, the snapshot does | `runRefresh`, `checkElementFile`                                   |
| 6    | The three texts are stored as fetched, the duplicate rule keeps one element set for each object, and the result is handed to the orbit worker                                                                                                                                                                                                                                                                                                                                                                             | `keepOnePerObject`, `elementsCsvOf`                                |
| 7    | The worker joins the new element sets to the objects it already holds, by catalogue number, and answers with the counts                                                                                                                                                                                                                                                                                                                                                                                                   | `reload` in `src/orbit/session.ts`; `joinToSnapshot`               |
| 8    | The page states the date of the data it now computes from                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `dataDateWords` in `src/core/stop-one-words.ts`                    |

The three addresses, as `data/raw/sources.json` records them:

```text
https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=csv
https://celestrak.org/NORAD/elements/gp.php?NAME=DEB&FORMAT=csv
https://celestrak.org/NORAD/elements/gp.php?NAME=R%2FB&FORMAT=csv
```

**The expected CSV.** A body is used only when its first line is exactly the seventeen published column names; every row has seventeen fields, a catalogue number that is a whole number and an epoch that is a real date and time in the one form `YYYY-MM-DDTHH:MM:SS.ffffff`; the text ends with a line ending, as each of the publisher's files does; and it holds at least eight tenths and at most twice the rows of the snapshot's file of the same query (`rows_read` in `accounting.json`). A body cut inside a row fails the first or the second of these. A body cut exactly between two rows reads as a shorter file, and only the count of rows can refuse it: that is why the lower bound is close to the whole, at the cost that a query which lost more than a fifth of its objects since the snapshot would be refused until a new snapshot is made. One row that fails refuses the whole body; nothing is repaired. This is stricter than the pipeline, which drops an unreadable row and counts it: in the browser nobody reads an accounting, so a body that is not entirely as expected is not trusted in part.

**The duplicate rule.** An object named in two of the files, or twice in one, keeps the element set with the newest epoch; between equal epochs the first file in reading order, then the earlier row. It is the rule of `pipeline/sql/rules/duplicate.sql`, stated a second time for the browser. Two tests keep the two statements together: `pipeline/tests/fixtures/duplicate_cases.json` is one list of hand-made cases that `pipeline/tests/test_duplicate_cases.py` runs through the SQL and `src/core/refresh.test.ts` through `keepOnePerObject`; and `tests/unit/refresh-real-files.test.ts` runs the browser's rule on the three raw files of the repository and requires, for every drawn object, the very line the pipeline wrote to `elements.csv`.

**The join.** What an object is (its kind, its operator, its launch year, its name) comes from the snapshot's files and from nowhere else: the catalogue is not renewed in the browser. So:

| An object                                                                                                                                            | Is                                             | Counted as      |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | --------------- |
| In the new data and drawn by the snapshot, with a usable element set                                                                                 | Drawn from the new element set                 | `drawn`         |
| In the new data and drawn by the snapshot, with an element set the orbit model refuses                                                               | Not drawn                                      | `unusable`      |
| In the new data and not drawn by the snapshot: catalogued after the snapshot, docked, decayed, or without an element set when the snapshot was built | Not drawn: nothing in the page says what it is | `notInSnapshot` |
| Drawn by the snapshot and no longer in the new data                                                                                                  | No longer drawn                                | `withdrawn`     |

Every object keeps its place in the worker's arrays; one that is no longer drawn is marked as not placed. So the picture does not stop, the reader's place does not move, a picked object stays picked while it has a position, and is let go, as "Clear" lets it go, when the new data no longer holds it (its shortcut, if it has one, can then not be pressed and says so), and every sentence that counts drawn objects counts them from the worker's answer as before: the count over Penang, the shares of the second and third stops, the dashboard's notes, the foot's line. The trails are computed again from the new element sets, the first answer from them is not compared with the last answer from the old ones (an object that moved with its data did not rise or set), and the space station's next pass is found again.

**What keeps the snapshot's date.** Every figure of the catalogue: objects catalogued, in Earth orbit, by kind, the history, and the answers of the SQL questions, whose `elements` table is the snapshot's. The page's credit and the foot's credit state the date of the element sets in use: the day the snapshot was downloaded, or the age of fetched ones in whole hours ("under an hour old", "5 hours old"), and their day once they are a day old.

**What is stored.** One IndexedDB record: database `constellation-orbit-data`, store `rounds`, key `last`, holding `requestedAtMs` (when the last round began), `files` (the three texts of the last round that succeeded, as fetched, or `null` while none has) and `filesAtMs` (when that round began: the date of those texts). A round that fails writes its own time and leaves the texts and their time as they were. Nothing else is stored anywhere by the site, and nothing about the visitor: no place, no identifier, no record of visits. A location a visitor shares is still neither stored nor sent. IndexedDB was chosen over the Cache API because one record takes the time of a failed round and the data of a successful one in a single write, and over `localStorage` because that holds too little and cannot be used from a worker (decision 55).

**What the publisher sees.** Three requests from the visitor's network address, as any server sees a request: no cookie, no credential and no address of the page.

**Working on the page.** The development server and any page on the loopback address or on an address of a private network (`10.`, `172.16.` to `172.31.`, `192.168.`, `169.254.`, `0.0.0.0`, a name ending in `.localhost`) do not refresh, so building, previewing, testing and measuring never contact the publisher. `?data=live` turns the refresh on there: use it only in a test that intercepts the three addresses, as `tests/e2e/refresh.spec.ts` does. That file starts the browser unable to find any outside host, takes every request that is not for the page's own address, answers the three addresses from the repository's raw files with a few rows changed, and requires that nothing else was asked for.

**What is not shown.**

- No request has been sent to the publisher by this code. Every test answers from files in the repository. The saved response headers of the two name searches carry `Access-Control-Allow-Origin: *`; those of the active group, which was downloaded without an origin, do not. If the publisher does not allow a browser to read one of the three, that request fails, the round ends and the page stays on its snapshot.
- A refusal that a browser is not allowed to read reaches the page as a failed request, not as a status. Both end the round the same way.
- Visitors behind one network address share the publisher's allowance. The second of them within one data update is refused and stays on the snapshot for 6 hours.
- A browser whose storage cannot be used (some private windows) never refreshes: a round that cannot be remembered could be repeated on every load.
- The texts of an earlier round stay in use for as long as no later round succeeds: a browser the publisher keeps refusing computes from data that grows older, stated by its age and then by its day. They are dropped only when the site ships a snapshot that is newer than they are.
- A redirect has not been seen: the test tool cannot answer one, so that a redirect ends the round is shown by the options the request is sent with (`REQUEST_OPTIONS`) and not by a browser.
- A body cut exactly between two rows that still holds eight tenths of the snapshot's rows is taken for whole.
- An object the snapshot's catalogue knows but had no element set for is not drawn when the new data holds one. What each object is stays as the snapshot's catalogue recorded it: a satellite that stopped working after the snapshot is still coloured as working.
- The name and the time of one revolution in the sentence about a single object are read from the snapshot's element sets, not from the new ones.
