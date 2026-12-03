# Interfaces

The contracts between the parts. A part may change anything inside itself; a change to anything on this page is a change for everyone, and is made here, in the type file named beside it, and in `decisions.md`, in the same commit.

| #   | Between                                 | Contract                      | Type file                    |
| --- | --------------------------------------- | ----------------------------- | ---------------------------- |
| 1   | Downloads and the pipeline              | The raw folder and its record | `pipeline/rawfiles.py`       |
| 2   | The pipeline and the site               | The snapshot files            | `src/core/snapshot.ts`       |
| 3   | The pipeline and the browser's database | The SQL questions             | `pipeline/sql/README.md`     |
| 4   | The page and the orbit worker           | Messages                      | `src/orbit/protocol.ts`      |
| 5   | The page and the browser's database     | One interface                 | `src/db/catalogue-db.ts`     |
| 6   | Everything in `src`                     | Shared vocabulary and units   | `src/core/types.ts`          |
| 7   | Any claim and its proof                 | Evidence files                | `conventions.md`, section 4  |
| 8   | The page and the picture                | The scene                     | `src/scene/globe-scene.ts`   |
| 9   | The page and its scroll                 | The scroll driver             | `src/story/scroll-driver.ts` |
| 10  | The page and its tests                  | The probe                     | `src/main.ts`                |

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

`python -m pipeline build` writes exactly these ten files into `data/snapshot/`: `elements.csv`, `elements.columns.txt`, `drawn.csv`, `catalogue.csv`, `history.csv`, `cities.csv`, `places.json`, `meta.json`, `accounting.json` and `answers.json`. The site reads them from `data/<name>` beside the page. Rules for all of them: UTF-8 without a byte order mark, a single line feed as the line ending, one final newline, written through `pipeline/files.py`; no time of building anywhere, so the same raw files give the same bytes.

### 2.1 `elements.csv`

The orbit element sets of the objects the site draws.

- The header and the columns are those of the publisher's CSV, in the same order.
- Every field is copied as the text that was read. No number is parsed and printed again.
- One row per catalogue number. Where an object arrived in more than one raw file, one row is kept by a rule the pipeline states and counts.
- Rows are sorted by `NORAD_CAT_ID` as a whole number, ascending.
- A row is here only if the object passes the Earth-orbit rule of section 2.2 and has a row in the catalogue.

Because the format is the publisher's own, the site reads the snapshot and a live refresh with one parser. The tests of `src/orbit` that need real objects read this file, so the orbit code is tested on what the page loads.

`elements.columns.txt` holds the same rows once more, written column by column. Its first line is the seventeen column names with commas between them; each of the seventeen lines after it is one column: the field of every row, in the order of `elements.csv`, with the ASCII unit separator (U+001F) between them. Every field is the same text as in `elements.csv`, so that file is rebuilt from this one exactly; a test in the pipeline and one in the site hold that. It exists because it is smaller once a server has compressed it. `elements.csv` is the canonical file: the one to read, the one the questions and the tests use, and the form a live refresh arrives in.

The first picture needs `elements.columns.txt` only. `drawn.csv` follows it, for the classes of the points.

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

### 2.5 `cities.csv` and `places.json`

Made from the Natural Earth files of `data/raw/naturalearth` and from nothing else. Neither holds anything about an object in orbit; the dashboard reads them, and only when it is reached.

`cities.csv`: one row for every populated place of the source file: `name`, `country`, `latitude`, `longitude`, `population`, the names as the source writes them, the coordinates in degrees to four decimal places. Sorted by population, largest first, then by name. The page finds a visitor's nearest city in it.

`places.json`: a grid over the whole Earth, the interface `PlaceGridFile` in `src/core/snapshot.ts`. `rows` by `columns` cells of `cell_degrees` (1,800 by 3,600 of a tenth of a degree), rows from the north pole down, columns from longitude -180 eastwards. `names` and `kinds` list each named place once, as the source writes it, with `country` or `marine`; entry 0 is empty and means no name. `row_runs` holds one text per row: runs of equal cells, each as the column it begins at and the number of its name, separated by single spaces. The rule of a cell: the country its centre lies in, the smaller where two overlap; with no country, the marine area, again the smaller; with neither, no name.

### 2.6 `meta.json`, `accounting.json`, `answers.json`

Their fields are the interfaces `SnapshotMeta`, `SnapshotAccounting` and `SnapshotAnswers` in `src/core/snapshot.ts`, which carry a comment for every field. Three points that the types cannot say:

- `accounting.json` must balance: rows read equal rows kept plus the rows of every rule whose effect is `dropped` or `merged`, and `unaccounted` is `0`. The pipeline stops if it does not.
- Every count the page states is read from `meta.json` or computed by a question; none is typed into the page.
- `answers.json` is made by running each file of `pipeline/sql/questions/` in SQLite over the same two tables the browser loads, filled from the shipped bytes of `catalogue.csv` and `elements.csv` into the tables of `pipeline/sql/schema.sql`. The page's answer to a question must equal the entry with the same `id`.
- `meta.json` is the manifest: it lists every other file with its size, SHA-256 and row count. `geography_inputs` lists the three Natural Earth files the two outputs of section 2.5 were made from.
- `meta.element_epochs.newest` can be later than `meta.elements_retrieved_utc`, because some element sets are issued ahead of time; `after_retrieval` counts them. The date the page shows for its data is `elements_retrieved_utc`, never an epoch.

### 2.7 Changing the snapshot

Adding a column at the end or a field is allowed without notice to readers that ignore what they do not know. Anything else (renaming, removing, changing meaning or order) raises `SNAPSHOT_SCHEMA_VERSION` and `schema_version` in the three JSON files.

## 3. The SQL questions

One file per question in `pipeline/sql/questions/`, a single `SELECT` over the tables `catalogue` (the columns of section 2.2) and `elements` (the seventeen columns of section 2.1, with their published upper-case names). Only SQL that SQLite accepts without extensions, so that the pipeline and whichever engine runs in the browser give the same answer. A question returns whole numbers and text only: a share is returned as its two counts and put into words by the page. The site imports the file's text; the text exists once.

A question the page offers has a second file of the same name in `pipeline/sql/lights/`: a single `SELECT` of the one column `norad_cat_id`, the objects the answer is about, in ascending order. The page lights those of them it draws. `answers.json` records for each such file the SHA-256 of its text, how many objects it returned, how many of those have an element set, and a SHA-256 of the numbers as decimal text, one to a line.

`pipeline/sql/schema.sql` creates the two tables, and is part of this contract: a database in the browser that creates other column types, or stores an empty field as NULL instead of empty text, can give another answer.

`catalogue` has one column that is not in the file: `drawn`. `pipeline/sql/drawn/reset.sql` makes it equal to `has_elements`, and the pipeline leaves it there. The page runs the same file and then `pipeline/sql/drawn/clear.sql` once for each object that has an element set but no position this second, before every question, so a question that says `drawn = 1` counts exactly the points on the globe and returns the story's own numbers. `starlink_share` and `working_launched_since` count that way; the other questions count the catalogue.

## 4. The orbit worker

`OrbitRequest` and `OrbitResponse` in `src/orbit/protocol.ts`. The points behind the types:

- The page sends the element-set CSV text (`load`), or the text of `elements.columns.txt` (`loadColumns`), from which the worker rebuilds the CSV text and reads it with the same reader. Either is answered with `loaded`. The page never builds an orbit record.
- Every array in a response is indexed like `noradIds` of the last `loaded` message and is transferred, not copied.
- Positions are Earth-fixed (the frame that turns with the Earth), in kilometres, origin at the Earth's centre, z through the north pole, x through latitude 0 longitude 0. The orbit model's own frame does not leave the worker.
- An object that cannot be placed is marked, not dropped: `placed` is `0` and its angles are `NaN`. The page counts such objects and says so.
- An element set dated after the present instant is normal and is propagated backwards.
- A `frame` response carries, besides the positions: velocities relative to the turning Earth, elevation, azimuth, range and height of every object, the marks `placed`, `above` and `failure`, and the counts `placedCount`, `aboveCount` and `futureEpochCount`. `above` and the counts are decided in the worker in double precision; the page never applies the horizon rule to a single-precision copy.
- A `loaded` response lists the rows that cannot be used with the reason (`unreadable`, `model_error`, `duplicate`) and the lines that did not have seventeen fields.
- A `path` of `steps` intervals holds `steps + 1` positions, both ends included.
- A `pass` request answers with the object's next pass over the observer, or with the reason there is none: none within the search, not placeable, unknown object. For a pass under way the highest point can lie before the time asked about.
- An `observer` request has no reply unless the observer is not a place on the Earth; then the reply is an `error` and the earlier observer is kept.
- The page's side, `OrbitClient` in `src/data/orbit-client.ts`, turns each request into a promise: `load`, `loadColumns`, `frame`, `path`, `pass`, and `setObserver`, which has no answer. Requests are answered in order, so a caller that needs another observer's count for one instant sends that observer, the frame and the first observer again in one step, and nothing can come between them.

## 5. The database in the browser

`CatalogueDb` in `src/db/catalogue-db.ts`. The engine is SQLite compiled to WebAssembly, chosen by measurement (`evidence/database-choice/report.md`, decision 49). Nothing outside `src/db/` imports it.

- `openCatalogueDb()` in `src/db/open-catalogue-db.ts` starts the worker `src/db/catalogue.worker.ts` and resolves once `catalogue` is filled. The worker fetches `data/catalogue.csv` itself, so the file's text never passes through the page's thread. `elements` is created and left empty: no question on the page reads it.
- `query(sql)` runs one statement that begins with `SELECT` or `WITH` and holds no semicolon; anything else is refused. `QueryResult.elapsedMs` and `CatalogueDbInfo` exist because the page shows the engine, its version, the rows and the time behind a control.
- `setNotDrawn(noradIds)` makes `drawn` follow the picture, as section 3 says. The same list twice costs nothing.
- The messages between the two sides are in `src/db/protocol.ts`; each request carries a number and gets one answer with that number.
- `src/db/sqlite-catalogue.ts` holds everything that touches the engine's objects (creating the tables from `schema.sql`, filling, `drawn`, running a question) and does not know where the engine came from, so a unit test runs the same code in Node.
- `src/db/questions.ts` imports the text of each question and of its lights file from `pipeline/sql/`.

## 6. Shared vocabulary and settled values

`src/core/types.ts` holds the types every part uses: `EpochMs`, `Observer`, `Vector3`, `ObjectClass`, `ElementSetRow`. A quantity carries its unit in its name: `Deg`, `Rad`, `Km`, `Ms`, `S`.

These values are settled by the design. Each is written once, in `src/core`, as a named constant or a function with a test, and nowhere else:

| Value             | Setting                                                                                                                                                         |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Default observer  | George Town, Penang: latitude 5.4141 north, longitude 100.3288 east, height 0 km                                                                                |
| Above the horizon | Elevation greater than 10 degrees                                                                                                                               |
| Live refresh      | The rule, not yet used by the page: at most once every 6 hours per visitor; CSV format; no retry; any response other than success stops fetching for that visit |
| Time              | UTC, as milliseconds since 1970 (`EpochMs`)                                                                                                                     |
| A count in text   | `formatCount` in `src/core/phrases.ts`: commas between groups of three digits, whatever the visitor's locale                                                    |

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
| `downloads`      | `fonts.json`                                                          | `node tools/record-fonts.mjs`                                                         |
| `first-paint`    | `report.md`, `report.json`                                            | `node tools/measure-first-paint.mjs`, after `npm run build`                           |
| `first-paint`    | `phone.md`, `phone.json`                                              | `node tools/measure-first-paint.mjs --phone`, after `npm run build`                   |
| `frame-rate`     | `desktop.md`, `desktop.json`                                          | `node tools/measure-desktop-frames.mjs`, after `npm run build`                        |
| `phone`          | `frame-rate.md`, `frame-rate.json`                                    | `node tools/measure-phone-frames.mjs`, after `npm run build`                          |

## 8. The picture

`GlobeScene` in `src/scene/globe-scene.ts` is what the page drives; it is the only file that uses the drawing library. The values of the look (colours, sizes, the camera's views, timings) are named constants in `src/scene/constants.ts`.

The scene frame: one unit is one equatorial radius of the Earth; the Earth does not turn; Earth-fixed kilometres (x, y, z) become scene (x, z, -y) / radius, so the north pole is +Y. Object positions stay in Earth-fixed kilometres all the way into the vertex shader, exactly as the worker wrote them.

What exists, and is used by the first three stops:

| Member                                                                                                            | Contract                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setObjectCount(count)`                                                                                           | Once, when the worker has answered `loaded`. Allocates the per-object arrays; they are never allocated again                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `setFrame(frame)`                                                                                                 | The arrays of a worker's `frame` answer. Copied into the allocated arrays; `above` and `placed` become one state per point (`POINT_STATE` in `attributes.ts`): dust, lit, or not drawn. Between two answers a point moves along its velocity                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `setClasses(codes)`                                                                                               | One class code per object, the place of its class in `OBJECT_CLASSES`. May arrive after the first frame                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `setTrails(buffers, ends, headTimeMs)`                                                                            | Line pieces packed by `packTrails`: real past positions of the objects above the observer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `setObserver(observer, ringAngleDeg)`                                                                             | The observer's mark and the horizon ring                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `setEarthImages(day, night)`, `setSun(vector)`                                                                    | The Earth's two pictures (may be given again, larger) and the Earth-fixed direction of the Sun, which sets the line between day and night                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `setStoryAttributes(groups, launchYears, junk)`                                                                   | One group (`STORY_GROUP` in `src/core/story-words.ts`), one launch year and one junk mark per object, copied into arrays allocated by `setObjectCount`. May arrive after the first frame; until then every object is in the group "everything else", is not junk and is lit by no year                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `setLook({ ring, trails, atmosphereIntensity, whose, history, dialYear, yearFade, fresh, junk, dim, dashboard })` | Everything that changes with scroll, as uniforms: the parts that fade, each as a share of its own strength, and what the colour of a point means. `whose` blends from the first screen's colours to colour by group; `history` blends from there to the year dial, where a point is lit once `dialYear` has reached its launch year (gradually when `yearFade` is true, at once when not); `fresh` is how much a point just lit stands out; `junk` blends the dial's one tone to junk in green and the rest receded; `dim` multiplies every point's strength, 1 at rest and less while the visitor has picked an object; `dashboard` goes from the first screen's dust, ring and trails (0) to the dashboard's quieter values (1, `src/scene/dashboard-look.ts`). No array is rebuilt or rewritten for any of it |
| `resize(width, height, pixelRatio)`                                                                               | CSS pixels and canvas pixels for each. The page calls it when the window changes, never per frame                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `render(pose, nowMs)`                                                                                             | One picture: the camera at a `CameraPose`, the objects moved on to `nowMs`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

Beside it, without the drawing library and tested without a canvas:

| Need                                          | Where                 | Contract                                                                                                                                                                                                                                  |
| --------------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A camera pose                                 | `camera-pose.ts`      | `CameraPose`: position, target and up in the scene frame, field of view in degrees, and the picture's shift right and down as shares of its size. `windowPose` and `abovePose` make the two families of view                              |
| Poses blended by a scroll value               | `blendPoses(a, b, t)` | `t` from 0 to 1. The camera goes round the Earth: direction blended, distance blended on a logarithmic scale; the rest in a straight line. The page blends as many poses as it has stretches of scroll                                    |
| The whole Earth of the story                  | `wholeEarthPose`      | Above the observer, moved on by the third stop's three steps (`HISTORY_TRAVEL`), each by a share from 0 to 1, and floating a little about that point on a clock the page gives; no float for a visitor who asked for reduced motion       |
| The opening move                              | `openingHeightFactor` | From `OPENING.startFactor` to 1 over `OPENING.seconds`; 1 at once with reduced motion                                                                                                                                                     |
| Projecting a place or an object to the screen | `projection.ts`       | `projectorFor(pose, width, height)` then `projectPoint(projector, x, y, z, out)`: CSS pixels, and `visible` false when outside the picture, behind the camera or behind the Earth. An object's place is `sceneFromEcefKm` of its position |
| Packing                                       | `attributes.ts`       | `packStates`, `TrailHistory`, `packTrails`: pure functions over typed arrays that write into arrays the caller keeps                                                                                                                      |

What the dashboard added, each beside the scene and none inside it. They are loaded with the dashboard, after the first picture:

| Need                                                                    | Where               | Contract                                                                                                                                                                                                                                                                                                                     |
| ----------------------------------------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The first window over any observer                                      | `camera-pose.ts`    | `windowViewOver(view, latitudeDeg, longitudeDeg)`: the settled view of Penang as offsets from the observer; over Penang it is the view itself                                                                                                                                                                                |
| Picking the nearest object to a screen point                            | `picking.ts`        | `nearestObject(projector, positionsEcefKm, velocitiesEcefKmS, dtS, placed, x, y, withinPx)` returns an index or -1. It moves each object on along its velocity as the shader does, never returns one hidden by the Earth, and counts one on the far side as half as far again. `isClick` says whether a press was a click    |
| The order of the arrow keys, the ground a line of words keeps, coasting | `picking.ts`        | `stepOrder(places)` and `steppedTo(order, pickedIndex, direction)`; `onWordsGround(box, x, y)`; `coastsOnRelease(sinceLastMoveMs, cancelled, reducedMotion)`                                                                                                                                                                 |
| The questions' globe, turned                                            | `ask-view.ts`       | `askTurned`, `askHomed`, `askIsAway`, `askDegreesPerPixel`: the turn of the whole Earth as two angles, kept within the poles' limit                                                                                                                                                                                          |
| The side of the place's label                                           | `label-side.ts`     | `labelSide(current, mark, ring, box)` returns `right`, `below` or `above`; `labelOffset(side, box)` is where the label is then placed                                                                                                                                                                                        |
| The dashboard's camera                                                  | `dashboard-view.ts` | `dashboardPose(observerLatitudeDeg, observerLongitudeDeg, view, aspect)` from a `ViewState` (degrees turned by a drag, or an object followed) to a pose. `turned`, `dragTurn`, `latitudeRoom`, `coasted` and `glided` are the drag, its limits at the poles, the coasting and the glide. The scene only ever receives a pose |
| Emphasising one object                                                  | The dashboard       | The picked object's ring, its point and its line are drawn over the picture through `projectPoint`, on a 2D canvas and one element; the scene's part is `dim`                                                                                                                                                                |

What later parts need, and where it will go. None of this is built; the shapes are fixed here so that building them changes no existing member:

| Need                                                  | Shape                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Recolouring by a per-object attribute and one uniform | Built for the second and third stops as `setStoryAttributes` and the colour fields of `setLook` (decision 37). A later colouring (the dashboard's, an answer's objects) adds its own attribute and its own field of the look in the same way; the state attribute keeps its meaning, so "above" can be combined with any colouring                                                                                       |
| Fading trails and ring                                | Exists: `setLook`                                                                                                                                                                                                                                                                                                                                                                                                        |
| Emphasising a set of objects                          | Built for "Ask the catalogue" (decision 50): `setEmphasis(indices: Iterable<number> \| null, style: PointStyle)`, one unsigned-byte attribute, 1 for the objects named, and three fields of the look: `ask` (from everything before to that section's dust and lit objects), `emphasisDim` (the dust's opacity multiplied by it) and `emphasisPulse`. The dimming moved from the call to the look because it is animated |
| A still-picture mode                                  | Built otherwise than sketched here (decision 53): not a second `GlobeScene`. Where `createGlobeScene` throws, or the address asks, the page runs with no scene, as it already could, and `mountStills` in `src/still/still.ts` puts prepared pictures behind the words: `show(place)` for one of `STILL_PLACES`, and `info`, a promise of when they were made                                                            |

## 9. The scroll driver and the plan of the story

`ScrollDriver` in `src/story/scroll-driver.ts`. The page is a scrolling document with the picture pinned behind it.

- The page gives the driver its stretches of scroll in pixels (`setSegments`), measured when the window changes size.
- One passive scroll listener notes the position. Nothing else happens in it.
- After the story's stretches comes one more, `ask`, from the end of the dashboard's rest to the mark inside the questions' section. `src/ask/ask-plan.ts` turns its value into the hand-over to that section: `askShares` gives the camera's share, how much of the dashboard's words is left, how far the points have taken the section's look and how strongly its words show. It is given to the driver on the direct address too, where the story's stretches are not.
- The page calls `step(dtS, reducedMotion)` once in its animation frame. It returns true when a value changed; the page does its scroll-dependent work only then.
- `value(name)` gives a stretch's progress from 0 to 1, raw and eased. With reduced motion the picture does not glide after the scroll, and a stretch's value is a cut from 0 to 1 at `REDUCED_MOTION_CUT`, or at the share the stretch names (`reducedMotion: { cutAt }`). A stretch marked `reducedMotion: 'follow'` keeps following the scroll: the year dial, where scrolling is the control.
- `scrolled(name)` gives the plain share of a stretch the reader has scrolled, also where the stretch cuts for reduced motion. The plan takes it for the travel as `travelScrolled`, and the cue at the foot of the first screen fades by it, so the cue leaves with the first scroll for every visitor.
- No layout is read per frame by the driver or by the page's frame.
- `placeOf(marksPx, positionPx)` and `pixelOf(marksPx, place)` keep the reader's place as a stretch between two landmarks and a share of it. When the window changes size while the reader is part-way down, the page measures the new landmarks, scrolls to the same place and tells the driver with `jumpTo`, so the reader returns to the same place in the story and not to the same pixel.

The lengths of scroll are custom properties of `src/styles/page.css`, as shares of the window's height, and nowhere else. The style sheet places a mark at the end of each; the page reads the marks when the window changes size and passes them to `storySegments` in `src/story/story-plan.ts`:

| Stretch  | Length      | What it does                                                                                              | With reduced motion   |
| -------- | ----------- | --------------------------------------------------------------------------------------------------------- | --------------------- |
| `travel` | 85 percent  | The camera goes from the first screen's window to the whole Earth; the ring, its label and the trails go  | One cut at 55 percent |
| (rest)   | 50 percent  | Stop 2                                                                                                    |                       |
| `leave`  | 80 percent  | Stop 2's words and colours go out, every point goes dark, the dial arrives                                | One cut at 30 percent |
| `dial`   | 200 percent | The year turns from the first year of `history.csv` to the last, the same scroll for each                 | Follows the scroll    |
| (rest)   | 115 percent | The last year, with its sentence                                                                          |                       |
| `turn`   | 70 percent  | The dial's one tone becomes junk in green and the rest receded                                            | One cut at 50 percent |
| (rest)   | 110 percent | The junk                                                                                                  |                       |
| `home`   | 70 percent  | The junk's words go, the story's colours go out, the camera returns to the first window over the observer | One cut at 50 percent |
| (rest)   | 100 percent | The dashboard; the page ends here until the next stop is built                                            |                       |

`story-plan.ts` holds, as pure functions of the five stretches' values: what the colour of a point means (`colourLook`), how far the camera has gone along the third stop's steps (`cameraShares`), and how strongly each block of words is shown (`wordShows`). A block of words is pinned and only fades. Because all of it is a function of the scroll position and nothing else, scrolling back shows exactly what scrolling down showed.

The resting places are reached with the keyboard by the browser's own scrolling: a press of Space or PageDown scrolls 87.5 percent of the window, and every landing from the top to the end falls where one block of words is shown in full. The page handles no key itself.

## 10. What the page tells a test

With `?probe` in its address the page puts `__constellationProbe` on the window: the interface `Probe` in `src/main.ts`. It is for the end-to-end tests and the measuring scripts in `tools/`. Without `?probe` the object does not exist. Class names on the root element mark the states of the first screen and are part of this contract, because the style sheet, the tests and the measuring script read them:

| Class         | Set when                                                                                                                                                                |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `has-stage`   | The canvas is drawing and is shown, with the pinned labels. Never set without WebGL                                                                                     |
| `has-picture` | The Earth is drawn from its pictures. Not set when those pictures did not arrive, even though the canvas is shown                                                       |
| `labels-in`   | The pinned labels have ended their first fade; from then on the ring's label follows the scroll with no delay                                                           |
| `is-live`     | The worker's first answer is drawn and the sentence has its number                                                                                                      |
| `no-picture`  | There is no moving picture: WebGL is missing or the address asked for still pictures. No label is shown                                                                 |
| `no-objects`  | The element sets or the orbit worker did not arrive before a first answer. The sentence stands without a number, the small line says so, and the ring's label is hidden |
| `has-stills`  | The still pictures' module has arrived and stands in for the moving picture                                                                                             |

Two attributes of the root element say what the device is shown, and the style sheets read them: `data-layout` is `phone` or `desktop`, by the window; `data-render` is `full`, `lighter`, `lightest` or `still`, by `pickLevel` in `src/core/device-level.ts`. `?picture=<level>` in the address forces the level. The class `notes-up` is set while the dashboard's notes cross the bottom edge on a phone, and `is-phone`, `is-tight`, `has-pick` and `has-answer` on the blocks they belong to.

The probe's `render` field tells a test the level and the kind of reason for it, the canvas's pixels for each CSS pixel, the interval between the worker's answers, the pieces of a trail, the pictures a second the page last measured itself drawing, the layout, whether the phone is held sideways, the room fitted for the Earth on each whole-Earth screen of a phone (`zones`, `askZone`), and the still picture now shown.

A failure after the first answer (the classes, the large pictures, the trails, a later answer) sets no class: the page keeps what it has, and the failure is written to the console and to `problems` in the probe.

The probe's `story` field (`StoryProbe` in `src/main.ts`) tells a test about the second and third stops: whether their words are written and have come in (`ready`), how far they have come in since they were written (`arrived`, 0 to 1 over 1.2 seconds, at once with reduced motion), the scroll position the picture shows and whether it has caught up, the landmarks in pixels, each stretch as scrolled, what the colour of a point means as given to the picture (`look`), how strongly each block of words is shown (`shows`), the year on the dial, the whole camera pose (enough to work out where the picture draws any place, which `tests/e2e/story-colours.spec.ts` does), and the counts behind the words with the instant they were counted at (`numbers`). The words and `numbers` are written in one step of the page, so one read sees a matching pair; the dial's count line is written in the next animation frame.

The three blocks of words of the second and third stops (`#whose-pinned`, `#beat-fill`, `#beat-junk`) carry the `hidden` attribute in `index.html`. The page removes it in the step that writes their numbers, and never when a file of the story did not arrive. Until then no sentence that needs a number can be read by eye, by a screen reader or by a search of the page; the style sheet keeps a hidden block in the layout so that the marks and the curve's plot measure the same.

The probe's `dash` field (`DashboardProbe` in `src/dashboard/dashboard.ts`) is `null` until the dashboard's script has arrived and built itself. It then tells a test: whether every number is written (`ready`); whether the dashboard is the screen at rest (`active`), which is the only time the picture can be touched; the observer and whose sky it is; the instant and the count the notes were last written from; the two counts of a visitor's line with their one instant and the city; the nearest object; what is overhead; the station's pass and sentence; the ticker's lines; the picked object with its facts, its period, the size of its path and where its ring is; the view, whether it is away from home, being dragged or still gliding; and two functions, `screenOf(index)` and `indexOf(noradId)`, with which a test finds the pixel of an object to click. `direct` is true on the address `?view=dashboard`, which also puts the class `is-direct` on the root element.

The dashboard's block (`#dash`) carries the `hidden` attribute in `index.html`, like the blocks of the second and third stops. The dashboard removes it in the step that writes its numbers from the worker's first answer.

The probe's `dash.placeLabel` is the place's label as it was last placed: its side, its mark, its size and the centre of the nearest object's ring where that was counted. The probe's `askTouch` field (`QuestionsTouchProbe` in `src/touch/questions-touch.ts`) is `null` until the questions' globe can be handed over. It then tells a test whether the globe can be touched (`active`), the picked object as the dashboard's probe gives it, how far the Earth is turned, whether it is away from home, being dragged or turning home, and the same two functions, `screenOf(index)` and `indexOf(noradId)`. `ask.picked` is true while a picked object's sentence stands in the questions' place.

A failure of `history.csv` after the first answer sets no class either: the words of the second and third stops are not shown, the colours keep the first screen's meaning, and the failure is in the console and in `problems`.

## 11. The places of the page, the foot, and what they need from other parts

`src/core/page-places.ts` is the one list of the page's places and their addresses: `now`, `whose`, `how`, `overhead`, `ask`. A place's key is its address (`#whose`) and the `id` of its section in `index.html`. `docs/chrome.md` describes the behaviour; this section is what another part may rely on.

| Contract                                   | Rule                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A place is offered when its section exists | The marker shows a place only when an element with the place's key as its `id` is on the page. Nothing else has to be registered                                                                                                                                                                                                                                                         |
| Where the questions' section rests         | The section has `id="ask"`. An element with `id="m-ask1"` inside it marks, by its offset from the section's top, where the section rests; without that element the section's top is taken                                                                                                                                                                                                |
| The foot follows the last section          | `<section id="foot">` is the last child of `<main>`. A new section goes before it, at the comment in `index.html` that says so                                                                                                                                                                                                                                                           |
| What the foot says of the database         | `mountFoot` in `src/chrome/foot.ts` returns a `Foot`; `Foot.setDatabase({ engine, version, catalogueRows })` puts the engine, its version and the rows loaded into the paragraph on the questions. `src/main.ts` calls it when the questions' database has opened (`AskHost.opened`). Until then that paragraph states no figure; the credits name the database's library from the start |
| The page's length                          | The page measures its stretches again whenever `#foot` changes size. A section that changes the page's length after it is built must cause a measure the same way                                                                                                                                                                                                                        |
| Outside addresses                          | `src/core/published.ts` is the only place an address outside the site is set. Both of its addresses are unset; code that needs one takes it from there and renders plain text or nothing while it is unset                                                                                                                                                                               |

Two more class names belong to the contract of section 10: `is-foot` on the root element while the foot covers the picture (the credit and the pinned labels are then not shown), and `is-reading` on `#chrome` while the foot's text passes under the name's row.

The probe's `chrome` field (`ChromeProbe` in `src/chrome/chrome.ts`) tells a test the current place, where each place on the page rests in pixels of scroll, and whether the page is still holding the place its address named.
