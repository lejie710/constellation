# Architecture

Short and exact: what the parts are, where each lives, and what may depend on what. The contracts between the parts are in `interfaces.md`; the reasons are in `decisions.md`.

## 1. The system in one paragraph

Constellation is a static web page. There is no server of its own, no account and no scheduled job. A data pipeline, run by hand on a developer's machine, turns downloaded public files into a small snapshot that is committed and shipped with the page. In the visitor's browser the page loads that snapshot, computes where every object is this second in a worker, draws the result, and answers questions about the catalogue with SQL in a database that runs in the browser. At most once every six hours per visitor it asks the publisher for newer orbit data; if that fails it keeps the snapshot and says how old its data is. A visitor's location is used in the browser only and is never sent or stored.

## 2. The parts

```mermaid
flowchart LR
  subgraph build["On a developer's machine"]
    raw["data/raw<br/>downloaded files, unchanged<br/>sources.json, SHA256SUMS, PROVENANCE.md"]
    pipe["pipeline<br/>Python loads, SQL joins,<br/>classifies and counts"]
    codes["data/codes<br/>code tables read from<br/>the saved documentation pages"]
    snap["data/snapshot<br/>elements.csv, drawn.csv, catalogue.csv, history.csv,<br/>meta.json, accounting.json, answers.json"]
    raw --> pipe
    pipe --> codes
    codes --> pipe
    pipe --> snap
  end

  subgraph site["In the visitor's browser"]
    main["src/main.ts and the page<br/>story, dashboard, drawing"]
    core["src/core<br/>time, frames, observer geometry,<br/>rules, phrases, shared types"]
    worker["src/orbit<br/>orbit model in a worker"]
    db["src/db<br/>database in the browser"]
    main --> core
    worker --> core
    db --> core
    main -- "OrbitRequest / OrbitResponse" --> worker
    main -- "CatalogueDb" --> db
  end

  snap -- "copied unchanged to dist/data" --> main
  live["Publisher's orbit data<br/>at most once in 6 hours per visitor"] -. "same CSV format as elements.csv" .-> main

  subgraph proof["Proof"]
    tests["tests, pipeline/tests<br/>unit, contract and end-to-end"]
    verif["verification<br/>orbit model cases,<br/>space station comparison"]
    evid["evidence<br/>one file per measured claim,<br/>written by a script"]
    tests --> evid
    verif --> evid
  end

  core -. "same code path" .-> verif
  worker -. "same code path" .-> verif
  snap -. "answers.json equals the page's answers" .-> tests
  snap -. "the objects the orbit tests and the comparison read" .-> verif
```

## 3. Layout

| Path                                                                          | Holds                                                                                                                                               | Written by                                                                                             |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `data/raw/`                                                                   | Downloaded files, byte for byte as received, with `sources.json` (address, time, status, size), `SHA256SUMS` and `PROVENANCE.md`                    | A person downloads and fills in `sources.json`; `python -m pipeline raw --record` writes the other two |
| `data/codes/`                                                                 | `code,meaning` tables for the catalogue's codes                                                                                                     | `python -m pipeline codes --write`, from the saved pages in `data/raw/celestrak/pages/`                |
| `data/snapshot/`                                                              | The files the site ships. Nothing else may be put here                                                                                              | `python -m pipeline build`                                                                             |
| `pipeline/`                                                                   | The Python package: loading, running the SQL, writing output, checking                                                                              | People                                                                                                 |
| `pipeline/sql/`                                                               | The SQL: `rules/` (one file per rule), `stages/`, `checks/`, `reports/`, `questions/`, and `schema.sql`                                             | People                                                                                                 |
| `pipeline/tests/`                                                             | Tests of the pipeline (pytest), and `recount.py`, a second count of every output that uses no pipeline code                                         | People                                                                                                 |
| `pipeline/measure/`                                                           | The measurement of formats for the drawn objects                                                                                                    | People                                                                                                 |
| `src/core/`                                                                   | Pure domain code and the shared types: no page, no drawing, no orbit library                                                                        | People                                                                                                 |
| `src/orbit/`                                                                  | The orbit model and its worker                                                                                                                      | People                                                                                                 |
| `src/db/`                                                                     | The database in the browser, behind one interface                                                                                                   | People                                                                                                 |
| `src/` (other folders, added as the page is built)                            | Loading data, the drawing, the story, the dashboard                                                                                                 | People                                                                                                 |
| `tests/unit/`                                                                 | Unit tests that span modules, and the test that holds `src/core/snapshot.ts` to the snapshot. A test of one module sits beside it as `name.test.ts` | People                                                                                                 |
| `tests/e2e/`                                                                  | End-to-end tests of the built site in Chrome                                                                                                        | People                                                                                                 |
| `verification/`                                                               | Runs of the site's own code against outside references: `sgp4/` for the orbit model's published cases, `station/` for the space station comparison  | People                                                                                                 |
| `evidence/<topic>/`                                                           | One file for each measured or verified claim                                                                                                        | Scripts only                                                                                           |
| `tools/`                                                                      | Scripts for development and for writing evidence; `rule-breaks.json`, the one list of rules whose tests are shown to fail                           | People                                                                                                 |
| `public/`                                                                     | Files served as they are: icons, fonts, the fallback picture                                                                                        | People                                                                                                 |
| `docs/`                                                                       | This documentation: this page, `interfaces.md`, `conventions.md`, `decisions.md`, and one page per part: `data.md`, `orbit.md`, `station.md`        | People                                                                                                 |
| `build/`, `dist/`, `.venv/`, `node_modules/`, `.pytest-tmp/`, `test-results/` | Output and environments. Ignored by git, safe to delete                                                                                             | Tools                                                                                                  |

## 4. Boundaries

What may import what. An arrow in the diagram of section 2 is the only allowed direction.

| Part              | May use                                                              | Must not use                                                            | How it is enforced                                                                         |
| ----------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `src/core`        | Itself                                                               | The page, the drawing library, the orbit library, `src/orbit`, `src/db` | `tsconfig.core.json` compiles it with no page types; the lint rule `no-restricted-imports` |
| `src/orbit`       | `src/core`, the orbit library                                        | The page, the drawing library, `src/db`                                 | The same two checks                                                                        |
| `src/db`          | `src/core`, one database engine                                      | `src/orbit`; nothing outside `src/db` imports an engine                 | By review; the interface is `src/db/catalogue-db.ts`                                       |
| The rest of `src` | Everything in `src`                                                  | The pipeline, `data/raw`                                                | The build ships only `dist/`, which holds `data/snapshot` and nothing else from `data/`    |
| `pipeline`        | The standard library, `data/raw`, `data/codes`                       | Anything in `src`; any package at run time                              | By review; the test environment installs test tools only                                   |
| `verification`    | The same functions of `src/core` and `src/orbit` that the site calls | A second implementation of what it verifies                             | By review                                                                                  |

Two rules follow from the table and are worth stating on their own:

- A rule the page depends on is written once. If the pipeline decides it (what an object is, which rows are kept), the site reads the result from the snapshot and does not decide again. If the site decides it (what counts as above the horizon), it is one function in `src/core` with a test.
- The pipeline and the site share no code. They share the snapshot, described by `src/core/snapshot.ts` and `interfaces.md`, and the text of the SQL questions, which the site imports from `pipeline/sql/questions/` as plain text.

## 5. Where the bytes are fixed

The pipeline's promise is: the same raw files give byte-identical output on every machine. Three things hold it up.

| Where                      | What it fixes                                                                                                                                                                                                                                                                            |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.gitattributes`           | `data/raw/**`, `data/codes/**`, `data/snapshot/**` and `evidence/**` are marked `-text`: git never changes their line endings, on any system and whatever a contributor's settings are. All other text is stored and checked out with LF. So a file's SHA-256 is the same in every clone |
| `pipeline/files.py`        | Every output goes through its writers: UTF-8 without a byte order mark, a single line feed, sorted JSON keys, one final newline, no floats formatted by the platform. Nothing reads the clock or the locale                                                                              |
| `python -m pipeline check` | Compares the folder with its record instead of trusting it                                                                                                                                                                                                                               |

## 6. Commands

| Command                                       | Does                                                                                                                                                                                |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci`                                      | Installs the Node packages exactly as the lockfile names them                                                                                                                       |
| `npm run setup:python`                        | Creates `.venv` and installs the pinned test tools with their hashes checked                                                                                                        |
| `npm run dev`                                 | Serves the site on `127.0.0.1:5173` only                                                                                                                                            |
| `npm run build`                               | Builds the site into `dist/` and copies `data/snapshot` to `dist/data` unchanged                                                                                                    |
| `npm run typecheck`                           | Type-checks everything, then `src/core` and `src/orbit` again without page types                                                                                                    |
| `npm run lint`                                | ESLint, then the formatting check                                                                                                                                                   |
| `npm run format`                              | Rewrites files in the agreed format                                                                                                                                                 |
| `npm run test`                                | Unit tests (Vitest)                                                                                                                                                                 |
| `npm run test:pipeline`                       | Pipeline tests (pytest)                                                                                                                                                             |
| `npm run pipeline`                            | `python -m pipeline build`: raw files in, snapshot out                                                                                                                              |
| `npm run pipeline:check`                      | `python -m pipeline check`: raw files and code tables match their records, and the snapshot and the accounting are what a fresh build writes. Writes nothing                        |
| `npm run pipeline:repeat`                     | `python -m pipeline repeat`: two builds in two new processes, every output's SHA-256 compared                                                                                       |
| `npm run verify`                              | The verification runs in `verification/`: the orbit model's published cases through the site's code, and the tests of the space station comparison. No network                      |
| `npm run test:e2e`                            | Builds, serves `dist/` on `127.0.0.1:4173` and runs the end-to-end tests in the installed Chrome                                                                                    |
| `npm run check`                               | Everything a deployment must pass, in this order, stopping at the first failure: typecheck, lint, unit tests, pipeline tests, pipeline check, verify, build and end-to-end tests    |
| `npm run prove`                               | `node tools/prove-tests-fail.mjs`: breaks each rule of `tools/rule-breaks.json` once and requires its tests to fail. Takes about a quarter of an hour; not part of `check`          |
| `node tools/clean-copy-check.mjs`             | Copies the files git would hold to a new folder outside the repository, installs from the lockfiles, runs the repeatability measure and `npm run check` there, and deletes the copy |
| `node tools/wording-check.mjs --words <list>` | Searches every file for wording that must not be here (`conventions.md`, section 1), with a word list kept outside the repository                                                   |

On Windows and on Linux the commands are the same. `tools/py.mjs` finds the Python of `.venv` on either system, so no command names a platform path. Without npm: `.venv\Scripts\python -m pipeline check` on Windows, `.venv/bin/python -m pipeline check` on Linux.

## 7. What is proven, and what is not

Stated here so that nothing reads as done before it is. Each line names its evidence; the numbers are in the evidence, not here.

| Item                                    | State                                                                                                                                                                                                | Evidence                                                                |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Data accounting                         | Every element-set row read is kept or removed under one named rule; none unaccounted                                                                                                                 | `evidence/pipeline/accounting.md`                                       |
| Pipeline repeatability                  | Two builds give byte-identical output on one machine, and again in a clean copy of the repository on the same machine. Not shown on a second operating system or with another SQLite version         | `evidence/pipeline/repeatability.md`, `evidence/clean-copy/report.json` |
| Orbit model against its published cases | Measured through the site's own code. One case of the published set cannot be compared at its one listed time and is reported as a miss                                                              | `evidence/orbit-model/cases.md`, `docs/orbit.md` section 5              |
| Earth-fixed positions                   | Not checked against any outside reference: the published cases and the station comparison are both made before that step. Held by unit tests and by agreement with the orbit library's own functions | `docs/orbit.md` sections 5.3 and 7                                      |
| Space station comparison                | Not complete: the measure needs three counted days                                                                                                                                                   | `evidence/station/summary.md`, `docs/station.md`                        |
| The tests can fail                      | Shown for every rule in `tools/rule-breaks.json`                                                                                                                                                     | `evidence/tests-can-fail/report.md`                                     |
| The repository stands alone             | A copy without `node_modules`, `.venv` or build output installs and passes every check. The copy is a file copy, not a git checkout, so the line-ending rules of `.gitattributes` were not exercised | `evidence/clean-copy/report.json`                                       |
| `.github/workflows/check.yml`           | Written. Not yet run on a hosted runner, on either system                                                                                                                                            | none                                                                    |
| Linux                                   | Nothing has been run on Linux: the byte rules, the Python launcher and the browser tests are shown on Windows only                                                                                   | none                                                                    |
| The orbit worker in a browser           | `src/orbit/propagate.worker.ts` has not run as a worker; its logic is tested in Node                                                                                                                 | none                                                                    |
| Database engine in the browser          | Not chosen. `src/db/catalogue-db.ts` is the interface both candidates must meet, and `pipeline/sql/schema.sql` the tables it must create                                                             | none                                                                    |
| Frame rate and first paint              | Not measured: the page that draws does not exist yet. The format of the drawn objects was measured for size and parse time                                                                           | `evidence/pipeline/object-format.md`, decision 27                       |
