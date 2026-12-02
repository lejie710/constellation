# Interfaces

The contracts between the parts. A part may change anything inside itself; a change to anything on this page is a change for everyone, and is made here, in the type file named beside it, and in `decisions.md`, in the same commit.

| #   | Between                                 | Contract                      | Type file                   |
| --- | --------------------------------------- | ----------------------------- | --------------------------- |
| 1   | Downloads and the pipeline              | The raw folder and its record | `pipeline/rawfiles.py`      |
| 2   | The pipeline and the site               | The snapshot files            | `src/core/snapshot.ts`      |
| 3   | The pipeline and the browser's database | The SQL questions             | `pipeline/sql/README.md`    |
| 4   | The page and the orbit worker           | Messages                      | `src/orbit/protocol.ts`     |
| 5   | The page and the browser's database     | One interface                 | `src/db/catalogue-db.ts`    |
| 6   | Everything in `src`                     | Shared vocabulary and units   | `src/core/types.ts`         |
| 7   | Any claim and its proof                 | Evidence files                | `conventions.md`, section 4 |

## 1. The raw folder

`data/raw/` holds downloaded files exactly as received, grouped by publisher. `sources.json` lists each with `path`, `publisher`, `url`, `retrieved_utc`, `http_status`, `bytes`, `what`, and where they exist `response_headers` and `note`. `SHA256SUMS` and `PROVENANCE.md` are written by `python -m pipeline raw --record`. Where the response headers of a file were saved, `retrieved_utc` is the server's `Date` line and `http_status` the status of the first line, and `python -m pipeline raw --check` fails when the record says otherwise.

The pipeline reads raw files and never writes them. `python -m pipeline build` refuses to start if `python -m pipeline raw --check` would fail.

The inputs of the snapshot:

| File                                                           | Rows                                                                  | Columns                                                                                                                                                                                                  |
| -------------------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `celestrak/gp_active.csv`, `gp_name_deb.csv`, `gp_name_rb.csv` | One orbit element set per row; an object can be in more than one file | The seventeen of `ELEMENT_SET_COLUMNS` in `src/core/types.ts`                                                                                                                                            |
| `celestrak/satcat.csv`                                         | One per catalogued object                                             | `OBJECT_NAME, OBJECT_ID, NORAD_CAT_ID, OBJECT_TYPE, OPS_STATUS_CODE, OWNER, LAUNCH_DATE, LAUNCH_SITE, DECAY_DATE, PERIOD, INCLINATION, APOGEE, PERIGEE, RCS, DATA_STATUS_CODE, ORBIT_CENTER, ORBIT_TYPE` |
| `data/codes/*.csv`                                             | One per documented code                                               | `code, meaning`                                                                                                                                                                                          |

All four CelesTrak files end their lines with a carriage return and a line feed. The two name searches return every object whose name contains the word, so what an object is must come from the catalogue and never from its name or from the file it arrived in.

## 2. The snapshot

`python -m pipeline build` writes exactly these seven files into `data/snapshot/`: `elements.csv`, `drawn.csv`, `catalogue.csv`, `history.csv`, `meta.json`, `accounting.json` and `answers.json`. The site reads them from `data/<name>` beside the page. Rules for all of them: UTF-8 without a byte order mark, a single line feed as the line ending, one final newline, written through `pipeline/files.py`; no time of building anywhere, so the same raw files give the same bytes.

### 2.1 `elements.csv`

The orbit element sets of the objects the site draws.

- The header and the columns are those of the publisher's CSV, in the same order.
- Every field is copied as the text that was read. No number is parsed and printed again.
- One row per catalogue number. Where an object arrived in more than one raw file, one row is kept by a rule the pipeline states and counts.
- Rows are sorted by `NORAD_CAT_ID` as a whole number, ascending.
- A row is here only if the object passes the Earth-orbit rule of section 2.2 and has a row in the catalogue.

Because the format is the publisher's own, the site reads the snapshot and a live refresh with one parser. The tests of `src/orbit` that need real objects read this file, so the orbit code is tested on what the page loads.

The first picture needs this file and `drawn.csv` only.

### 2.2 `catalogue.csv`

One row for every row of the raw catalogue, sorted by `norad_cat_id` ascending. This is the table the browser's database loads.

| Column             | Type                                                               | From                                                                                         |
| ------------------ | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| `norad_cat_id`     | whole number                                                       | `NORAD_CAT_ID`                                                                               |
| `object_name`      | text                                                               | `OBJECT_NAME`                                                                                |
| `object_id`        | text                                                               | `OBJECT_ID`, the international designator                                                    |
| `object_type`      | text                                                               | `OBJECT_TYPE`: `PAY`, `R/B`, `DEB`, `UNK`                                                    |
| `ops_status_code`  | text, may be empty                                                 | `OPS_STATUS_CODE`, as written                                                                |
| `owner`            | text                                                               | `OWNER`, the source code, as written                                                         |
| `launch_date`      | `YYYY-MM-DD`                                                       | `LAUNCH_DATE`                                                                                |
| `decay_date`       | `YYYY-MM-DD` or empty                                              | `DECAY_DATE`                                                                                 |
| `orbit_center`     | text                                                               | `ORBIT_CENTER`                                                                               |
| `orbit_type`       | text                                                               | `ORBIT_TYPE`                                                                                 |
| `data_status_code` | text, may be empty                                                 | `DATA_STATUS_CODE`                                                                           |
| `in_earth_orbit`   | `0` or `1`                                                         | Derived: `1` when `decay_date` is empty and `orbit_center` is `EA` and `orbit_type` is `ORB` |
| `object_class`     | one of the six values below, or empty when `in_earth_orbit` is `0` | Derived                                                                                      |
| `operator`         | text, empty when no rule names one                                 | Derived from the start of `object_name`, by a printed list of prefixes                       |
| `has_elements`     | `0` or `1`                                                         | Derived: `1` when the object has a row in `elements.csv`                                     |
| `launch_year`      | whole number                                                       | Derived: the year of `launch_date`                                                           |

`object_class`, for every row with `in_earth_orbit` = `1`, from `object_type` and `ops_status_code` compared without regard to case. It is the page's word for what an object in Earth orbit is; a question about objects that are no longer in orbit uses `object_type`.

| Value                         | When                                        |
| ----------------------------- | ------------------------------------------- |
| `payload_working`             | `PAY` with status `+`, `P`, `B`, `S` or `X` |
| `payload_not_working`         | `PAY` with status `-`                       |
| `payload_status_not_recorded` | `PAY` with an empty status                  |
| `rocket_body`                 | `R/B`                                       |
| `debris`                      | `DEB`                                       |
| `unknown`                     | `UNK`                                       |

A payload in Earth orbit with any other status has no value in this table. The pipeline does not guess one: it stops and names the rows. These values are the ones in `ObjectClass` in `src/core/types.ts`.

### 2.3 `drawn.csv`

One row for each row of `elements.csv`, in the same order: `norad_cat_id`, `object_class`, `operator`, `launch_year`, each equal to that object's value in `catalogue.csv`. It lets the page colour and count its points before the catalogue, the largest file, has arrived. A check in the build and a test hold the two files equal.

### 2.4 `history.csv`

One row for each year from the first launch to the catalogue's last day: `year`, `through_date`, `payloads_in_earth_orbit`, `rocket_bodies_in_earth_orbit`, `payloads_launched`, `rocket_bodies_launched`. The counts in orbit are those at the end of `through_date`, which is 31 December, or the catalogue's last day for its last, unfinished year. Debris is not in this file: a debris row carries the launch date of the launch it came from, not the date it came to exist.

### 2.5 `meta.json`, `accounting.json`, `answers.json`

Their fields are the interfaces `SnapshotMeta`, `SnapshotAccounting` and `SnapshotAnswers` in `src/core/snapshot.ts`, which carry a comment for every field. Three points that the types cannot say:

- `accounting.json` must balance: rows read equal rows kept plus the rows of every rule whose effect is `dropped` or `merged`, and `unaccounted` is `0`. The pipeline stops if it does not.
- Every count the page states is read from `meta.json` or computed by a question; none is typed into the page.
- `answers.json` is made by running each file of `pipeline/sql/questions/` in SQLite over the same two tables the browser loads, filled from the shipped bytes of `catalogue.csv` and `elements.csv` into the tables of `pipeline/sql/schema.sql`. The page's answer to a question must equal the entry with the same `id`.
- `meta.json` is the manifest: it lists every other file with its size, SHA-256 and row count.
- `meta.element_epochs.newest` can be later than `meta.elements_retrieved_utc`, because some element sets are issued ahead of time; `after_retrieval` counts them. The date the page shows for its data is `elements_retrieved_utc`, never an epoch.

### 2.6 Changing the snapshot

Adding a column at the end or a field is allowed without notice to readers that ignore what they do not know. Anything else (renaming, removing, changing meaning or order) raises `SNAPSHOT_SCHEMA_VERSION` and `schema_version` in the three JSON files.

## 3. The SQL questions

One file per question in `pipeline/sql/questions/`, a single `SELECT` over the tables `catalogue` (the columns of section 2.2) and `elements` (the seventeen columns of section 2.1, with their published upper-case names). Only SQL that SQLite accepts without extensions, so that the pipeline and whichever engine runs in the browser give the same answer. A question returns whole numbers and text only: a share is returned as its two counts and put into words by the page. The site imports the file's text; the text exists once.

`pipeline/sql/schema.sql` creates the two tables, and is part of this contract: a database in the browser that creates other column types, or stores an empty field as NULL instead of empty text, can give another answer.

## 4. The orbit worker

`OrbitRequest` and `OrbitResponse` in `src/orbit/protocol.ts`. The points behind the types:

- The page sends the element-set CSV text; the worker parses it. The page never builds an orbit record.
- Every array in a response is indexed like `noradIds` of the last `loaded` message and is transferred, not copied.
- Positions are Earth-fixed (the frame that turns with the Earth), in kilometres, origin at the Earth's centre, z through the north pole, x through latitude 0 longitude 0. The orbit model's own frame does not leave the worker.
- An object that cannot be placed is marked, not dropped: `placed` is `0` and its angles are `NaN`. The page counts such objects and says so.
- An element set dated after the present instant is normal and is propagated backwards.
- A `frame` response carries, besides the positions: velocities relative to the turning Earth, elevation, azimuth, range and height of every object, the marks `placed`, `above` and `failure`, and the counts `placedCount`, `aboveCount` and `futureEpochCount`. `above` and the counts are decided in the worker in double precision; the page never applies the horizon rule to a single-precision copy.
- A `loaded` response lists the rows that cannot be used with the reason (`unreadable`, `model_error`, `duplicate`) and the lines that did not have seventeen fields.
- A `path` of `steps` intervals holds `steps + 1` positions, both ends included.
- A `pass` request answers with the object's next pass over the observer, or with the reason there is none: none within the search, not placeable, unknown object. For a pass under way the highest point can lie before the time asked about.
- An `observer` request has no reply unless the observer is not a place on the Earth; then the reply is an `error` and the earlier observer is kept.

## 5. The database in the browser

`CatalogueDb` in `src/db/catalogue-db.ts`. The engine is chosen by measurement; both candidates implement this interface and load the same two CSV files into the same two tables. `QueryResult.elapsedMs` and `CatalogueDbInfo` exist because the page shows the engine, its version, the rows and the time behind a control.

## 6. Shared vocabulary and settled values

`src/core/types.ts` holds the types every part uses: `EpochMs`, `Observer`, `Vector3`, `ObjectClass`, `ElementSetRow`. A quantity carries its unit in its name: `Deg`, `Rad`, `Km`, `Ms`, `S`.

These values are settled by the design. Each is written once, in `src/core`, as a named constant or a function with a test, and nowhere else:

| Value             | Setting                                                                                                                     |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Default observer  | George Town, Penang: latitude 5.4141 north, longitude 100.3288 east, height 0 km                                            |
| Above the horizon | Elevation greater than 10 degrees                                                                                           |
| Live refresh      | At most once every 6 hours per visitor; CSV format; no retry; any response other than success stops fetching for that visit |
| Time              | UTC, as milliseconds since 1970 (`EpochMs`)                                                                                 |
| A count in text   | `formatCount` in `src/core/phrases.ts`: commas between groups of three digits, whatever the visitor's locale                |

## 7. Evidence

Each measured or verified claim has a file in `evidence/<topic>/`, written by a script and never by hand, that names the command which made it. See `conventions.md`, section 4. Existing topics:

| Topic            | Files                                                                 | Command                                                                               |
| ---------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `pipeline`       | `accounting.md`, `accounting.json`, `rejects.csv`, `reclassified.csv` | `python -m pipeline build`; compared with a fresh build by `python -m pipeline check` |
| `pipeline`       | `repeatability.md`, `repeatability.json`                              | `python -m pipeline repeat`                                                           |
| `pipeline`       | `object-format.md`, `object-format.json`                              | `node pipeline/measure/object-formats.mjs`                                            |
| `orbit-model`    | `cases.md`, `cases.json`                                              | `node verification/sgp4/write-evidence.ts`                                            |
| `orbit-model`    | `case-31-diagnosis.json`                                              | `node verification/sgp4/diagnose-case-31.ts`                                          |
| `station`        | `<UTC date>.json`, `summary.md`, `downloads.json`                     | `node verification/station/run.ts`                                                    |
| `station`        | `can-it-fail.md`                                                      | `node verification/station/can-it-fail.ts`                                            |
| `tests-can-fail` | `report.md`, `report.json`                                            | `node tools/prove-tests-fail.mjs`                                                     |
| `clean-copy`     | `report.json`                                                         | `node tools/clean-copy-check.mjs`                                                     |
| `repository`     | `wording-check.md`, `wording-check.json`                              | `node tools/wording-check.mjs --words <list>`                                         |
| `downloads`      | `npm-packages.json`, `python-packages.json`                           | `node tools/record-npm-downloads.mjs`, `python tools/pin_python_tools.py`             |
