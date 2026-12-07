# Decisions

Each decision: the context, the choice, the alternatives weighed, and the consequences including what it costs. A decision is not rewritten; a later one replaces it and says so.

## 1. A static site with no server

**Context.** The page must keep working with no upkeep: no account, no bill, no scheduled job. It must open from one link with nothing to install.

**Choice.** A static site. Positions are computed in the visitor's browser from orbit data shipped with the page.

**Alternatives.** A small server that computes positions or proxies the publisher's data: simpler browser code and one place to cache, but a running cost and something to keep alive. A scheduled job that refreshes the data: fresher snapshots, but it is upkeep and it needs credentials.

**Consequences.** Nothing can break after release except the browser and the publisher's address. The cost: the shipped snapshot ages, so positions drift as weeks pass; the page therefore shows the date of its data. A live refresh was intended; its rule is written and tested, and the page as built does not send the request. All computing happens on the visitor's device, so a weak phone has to be planned for.

## 2. TypeScript, strict, built with Vite, no interface framework

**Context.** The page is one canvas and a small amount of text and controls around it. Its weight and its first paint are declared measures.

**Choice.** TypeScript with `strict` and `noUncheckedIndexedAccess`; Vite to build; the page's elements are made and updated with the browser's own interfaces.

**Alternatives.** React, Vue or Svelte: a familiar structure for state and controls, and components others can read at once. Plain JavaScript: nothing to compile.

**Consequences.** Less code is shipped and nothing stands between a frame and the canvas. Types catch unit and index mistakes in the arithmetic, which is where this project is most likely to be wrong. The cost: updating the text when state changes is written by hand, with no framework to keep it consistent, and a reader who expects components has to learn this code's own small structure. If the controls grow well beyond the dashboard, this decision should be looked at again.

## 3. TypeScript 6.0, not the newest major version

**Context.** The newest TypeScript release is a major version whose compiler no longer offers the programming interface that the type-aware lint rules use. The lint tool accepts versions below 6.1.

**Choice.** `typescript` 6.0.3.

**Alternatives.** The newest compiler without type-aware linting: faster type checks, but no check for unhandled promises, which matter in the worker and loading code. The newest compiler with a second, older copy for linting: two compilers that can disagree.

**Consequences.** One compiler does both jobs. The cost: slower type checks than the newest compiler, and an upgrade to make once the lint tool supports it.

## 4. The pipeline is Python with the standard library only, and its logic is SQL

**Context.** The catalogue work (joining orbit data to the catalogue, classifying, counting) is the part of the project a reader should be able to open and check. Its output must be byte-identical for the same input.

**Choice.** Python 3.12 using only `csv`, `sqlite3`, `hashlib`, `json` and `argparse` at run time. Python loads the raw files into SQLite and writes results out; every join, class and count is a `.sql` file in `pipeline/sql/`. pytest is the only added package and is a test tool.

**Alternatives.** pandas or DuckDB in Python: shorter code and faster, but a dependency whose versions can change the output, and logic hidden in method chains. Doing the work in TypeScript: one language, but no SQL to read and no second implementation to compare the browser's answers with.

**Consequences.** Nothing to install to run the pipeline, and no dependency that can change a number. A reader sees the rules as SQL. The cost: two languages in one repository, and loading CSV into SQLite by hand is more code than a data-frame library would need. SQLite's version differs between machines; the SQL must stay within what all of them accept, and results must be compared on both systems before the output is called repeatable.

## 5. Raw files are committed unchanged, with a record that is checked

**Context.** Every number starts from a downloaded file. The publisher of the orbit data allows one download per data update, so the files cannot simply be fetched again by whoever wants to check.

**Choice.** The downloaded files are committed under `data/raw/` exactly as received. `sources.json` holds what cannot be computed (address, time, status, reported size); `SHA256SUMS` and `PROVENANCE.md` are written by a command; a check that is part of every full run fails on any difference.

**Alternatives.** Download at build time: a smaller repository, but builds that cannot be repeated and that break the publisher's rule. Git LFS for the large files: a smaller clone, but a second service to depend on.

**Consequences.** A fresh clone can rebuild and check everything with no network. The cost: about 28 MB in the repository, most of it two images and the catalogue, and it stays in the history. The data is a snapshot of one moment and says so.

## 6. Line endings are fixed by the repository, and data is exempt

**Context.** Byte-identical output is a declared measure. On Windows, git may convert line endings on checkout, which would change a file's SHA-256 between systems.

**Choice.** `.gitattributes` stores and checks out all text with LF, and marks `data/raw/**`, `data/codes/**`, `data/snapshot/**` and `evidence/**` as `-text` so git never converts them. Pipeline output is written in binary mode through one module that always writes LF.

**Alternatives.** Rely on each contributor's git settings: no file to maintain, and it fails silently on the first machine set differently. Mark everything as binary: safe, but text files lose readable diffs.

**Consequences.** A recorded SHA-256 is true in every clone. The cost: raw CSV files keep the publisher's CRLF endings and show as such in some tools, and nobody may let an editor "fix" them.

## 7. The snapshot ships as CSV and JSON, in the publisher's own element format

**Context.** The site needs orbit elements for the objects it draws and the catalogue for its questions. It also reads newer elements from the publisher when it can. The database engine in the browser is not chosen yet.

**Choice.** `elements.csv` uses the publisher's CSV columns with every field copied as text; `catalogue.csv` carries the catalogue columns the page uses plus the derived ones; three small JSON files carry dates, accounting and expected answers.

**Alternatives.** A compact binary or column-array JSON file: smaller and faster to parse, but a second format beside the live one and number formatting that has to be made repeatable. A ready-made SQLite database file: nothing to load in the browser, but its bytes depend on the SQLite version that wrote it, and it ties the site to one engine.

**Consequences.** One parser reads both the snapshot and a live refresh. No number is printed twice, so there is nothing to round differently. Either database engine can load the files. The cost: CSV is larger than a packed format and has to be parsed and inserted in the browser on every visit; that time counts against the first-paint measure and has to be measured, and this decision is replaced if it does not fit.

## 8. One interface for the browser's database, engine chosen later by measurement

**Context.** Two engines can run SQL in the browser. They differ in download size, start-up time and SQL dialect, and none of that has been measured here.

**Choice.** `src/db/catalogue-db.ts` defines the interface. Nothing outside `src/db/` imports an engine. The question SQL is restricted to what SQLite accepts without extensions.

**Alternatives.** Choose now from published figures: one fewer open item, but a choice made on someone else's data and machine.

**Consequences.** The choice can be made on figures from this page and changed later without touching the page. The cost: an extra layer, and the questions cannot use an engine's stronger features.

## 9. Orbit computing runs in a worker, and the page receives Earth-fixed positions

**Context.** About thirty thousand objects are recomputed every second. Doing that on the page's main thread would stall scrolling and drawing.

**Choice.** `src/orbit` runs in a Web Worker. The page sends the element text, an observer and an instant; the worker returns typed arrays of Earth-fixed positions in kilometres, elevation and range, transferred without copying.

**Alternatives.** Compute on the main thread in slices: no messaging, but every slice competes with drawing. Compute on the graphics card: fastest, but the orbit model would have to be rewritten and could no longer be checked against its published cases through the same code.

**Consequences.** Drawing never waits for arithmetic, and the verified code path is the one that runs. The cost: a message protocol to keep in step (`src/orbit/protocol.ts`), a result that is always one message old, and positions in single precision for drawing (a few metres at geostationary distance), so anything stated as a number is computed in the worker in double precision.

## 10. `src/core` is pure and compiled without page types

**Context.** The same time, frame and geometry code must run on the page, in the worker and in the tests and verification runs, and be the only statement of each rule.

**Choice.** `src/core` imports nothing outside itself. A second type-check compiles `src/core` and `src/orbit` with worker types only, and a lint rule rejects imports of the drawing library or of the parts built on top.

**Alternatives.** A convention without checks: nothing to configure, and the first accidental `document` in a shared function breaks the worker at run time.

**Consequences.** A mistake of this kind fails `npm run check` instead of the page. The cost: two type-check passes, and shared code that needs a browser feature has to take it as a parameter.

## 11. End-to-end tests use the Chrome already installed

**Context.** The development machine must not download browsers, and the hosted runners already carry Chrome.

**Choice.** Playwright with `channel: 'chrome'`, against the built site served on `127.0.0.1`.

**Alternatives.** Playwright's own browsers: the same browser version everywhere, at the price of a large download on every machine.

**Consequences.** No browser download. The cost: the Chrome version is whatever the machine has, so a run records which version it used when a measurement depends on it, and other browsers are not covered by these tests.

## 12. Python tools are pinned with hashes; one launcher runs Python on every system

**Context.** The same commands must work on Windows and on a Linux runner, and a test tool must be the same archive everywhere.

**Choice.** `requirements-dev.txt` lists every package with its version and SHA-256 and is installed with `--require-hashes` into `.venv`. `tools/py.mjs` finds that environment's Python on either system, so the npm scripts are the same everywhere.

**Alternatives.** A range of versions: fewer updates to make, and a different test runner on different days. A shell script per system: no Node needed to run Python, and two files to keep alike.

**Consequences.** One line runs the pipeline or its tests anywhere. The cost: the pin was resolved on Windows and includes one package that only Windows needs, which Linux installs without using; the list must be made again by `tools/pin_python_tools.py` whenever a tool is updated.

## 13. The space station comparison: its own tool, its own frame conversion, and strict readings of the measure

**Context.** The declared measure compares the station's computed position against NASA's published trajectory on three different days. The trajectory is in the J2000 inertial frame; the orbit model's output is in its own frame (TEME). The measure's wording leaves open what a day is and which state vectors are samples. The element-set publisher blocks addresses that ask too often.

**Choice.** A tool in TypeScript under `verification/station/`, run directly by Node (`node verification/station/run.ts`), so that it imports the site's own functions (`buildRecord`, `propagateTeme`, the CSV reader) with no second language and no build step. The frame conversion is written here, in the verification folder, as the IAU-76/FK5 reduction with the full 106-term nutation series, its table generated from a saved reference source and its result held to a published worked example. A day is one run, named by its UTC date, and counts only with a trajectory file no earlier counted day used. Every state vector that meets the conditions is a sample. The tool makes one request per publisher per run, never retries, refuses a second request to the element-set publisher within 2 hours, and keeps both raw files so that any day can be computed again. A header comment line it does not recognise holds the day until a person has read it.

**Alternatives.** Python: comfortable for numerical work, but the positions must come from the site's code, so every run would cross into Node and back. Comparing in the Earth-fixed frame: it would reuse the site's own rotation, but needs the Earth's exact rotation angle and pole position for the trajectory side, which is a larger and less certain conversion than the one avoided. A shortened nutation series: a few lines instead of a table, at the price of an error that would have to be bounded separately. Choosing 30 spread samples out of those available: fewer rows, and a choice someone could question. Counting a day by the date of its samples: two runs on one trajectory file could then pass as two days.

**Consequences.** The comparison uses the same code path as the site up to the orbit model's output and not beyond: the Earth-fixed step is not covered by it. The frame conversion lives outside `src/` because the site does not need it; if the site ever does, it moves to `src/core` and the comparison imports it. The cost of the strict readings: a day can only be taken within about a day of NASA replacing its file, which happens about three times a week, so most days give no samples and collecting three days takes a week or more of looking. The tests of this part are named `*.verify.ts` and run with `npm run verify`, without network. The saved runs and one reference file add under a megabyte per day to the repository.

## 14. Orbit records are built in operation mode `a`

**Context.** The published orbit model has two operation modes. The published verification output was produced in mode `a`, which follows the code the element sets are made with as far as that is publicly understood. The orbit library defaults to mode `i`, and its reader of two-line element sets is fixed to it.

**Choice.** `OPERATION_MODE = 'a'` in `src/orbit/record.ts`, passed to the library's reader of the CSV fields. The site never uses the library's two-line reader.

**Alternatives.** Mode `i`: the library's default and smoother for some deep-space orbits, but one published case then differs from its reference by hundreds of metres (`evidence/orbit-model/cases.md`, second and third columns), so the declared measure could not be met and the model would differ from the one the element sets are fitted to.

**Consequences.** The site's path meets the published cases at the size of their last printed digit. The cost: the site does not run the library's default, so a reader comparing with other software built on the same library must set the mode to see the same numbers.

## 15. Sidereal time and the model's time argument are computed in `src/core`, from milliseconds

**Context.** The library computes the time since an epoch, and sidereal time, through Julian dates. A Julian date near the present holds an instant to about 40 microseconds, which is about 0.3 m along a low orbit: a third of the approved tolerance spent on bookkeeping. And `src/core` may not import the library.

**Choice.** The epoch is read from its text to the microsecond (`parseUtcTimestamp`), the model's time argument is a difference of milliseconds (`minutesSinceEpoch`), and Greenwich sidereal time is computed in `src/core/time.ts` with the same 1982 expression the library uses, from centuries since J2000.0 that never pass through a Julian date.

**Alternatives.** Call the library's own date path and sidereal time: less code, but the loss above, and the frame rule would live in a dependency instead of in one tested function.

**Consequences.** One statement of each rule, with a test that it agrees with the library to the precision the library's own path has. The cost: the sidereal-time expression exists twice, here and inside the library, held together by that test.

## 16. The worker contract gains fields, a pass request and a fourth failure

**Context.** Decision 9 fixed the first form of the messages before the orbit code existed. Writing it showed what was missing: the page states how many objects are above, needs height for its bands, velocity and compass direction for a picked object, and the next pass of the station.

**Choice.** In `src/orbit/protocol.ts`, all additions and nothing renamed or removed: the `frame` response also carries `velocitiesEcefKmS`, `azimuthDeg`, `altitudeKm`, `above`, `failure`, `placedCount`, `aboveCount` and `futureEpochCount`; the `loaded` response also carries `malformedLines`; a `pass` request and response are added; the failure `duplicate` is added (two rows with one catalogue number: the first is used, the second listed); a `path` of `steps` intervals holds `steps + 1` positions; an `observer` request has no response unless the place is not on the Earth, which gives an `error`.

**Alternatives.** Let the page derive `above` and the counts from the single-precision arrays: fewer bytes per message, but the horizon rule would then be applied twice, once in each precision, and could disagree at the edge.

**Consequences.** The rule is applied once, in double precision, in the worker. The cost: 22 bytes more per object per update (velocity 12, compass direction 4, height 4, the two marks 1 each) on top of the 21 of the first form, and `docs/interfaces.md`, section 4, must be brought in line with the type file.

## 17. The published verification cases live beside their harness, with their own record

**Context.** The cases come from an archive that also holds source code and compiled programs, which are not to be copied. The raw-data record (`data/raw/sources.json`) requires every file it lists to be present in `data/raw`, and the archive is not kept.

**Choice.** The two files needed are kept unchanged in `verification/sgp4/reference/` with `source.json`, which records the address, time, size and SHA-256 of the archive and the size and SHA-256 of each file. The harness refuses a file whose SHA-256 is neither the recorded one nor the one of the same content with line feeds as line endings, and the evidence says which form it found.

**Alternatives.** Keep them under `data/raw`: byte-exact by the repository's rules, but the raw folder is the pipeline's input and its record could not name the archive they came from.

**Consequences.** The harness, its reference and its provenance are in one folder. The cost: the two files have carriage returns, and the repository's rule for text outside `data/` and `evidence/` turns them into line feeds on commit, which is why the second SHA-256 is accepted. Marking `verification/sgp4/reference/**` as `-text` in `.gitattributes` would keep the bytes as downloaded.

## 18. A miss against a declared measure is pinned, not hidden

**Context.** One published case cannot be compared at its single listed time, because the reference file carries a stale line there (`docs/orbit.md`, section 5.5). The tolerance was approved before measuring and is not to be changed afterwards.

**Choice.** The case stays in the run and counts as a miss in the evidence. `verification/sgp4/published-cases.verify.ts` names it in a list of known misses and asserts its exact shape, so `npm run verify` passes with the miss recorded and fails if any other case misses or if this one changes.

**Alternatives.** Drop the case, or read the measure so that it passes: either would make the total look better and neither is what the measure says. Let the verification run fail: honest, but then the whole check could never pass and a new fault would hide behind the old one.

**Consequences.** The published total is "all but one", with the cause in writing and a script that shows it. The cost: a list of known misses exists, and it must stay short and argued.

## 19. The snapshot gains two files and one column, and `meta.json` is its manifest

**Context.** The page colours and counts its points by kind, operator and launch year before the catalogue is loaded, and its year dial needs a yearly series. Decision 7 named five files, none of which holds either without loading the whole catalogue.

**Choice.** `drawn.csv` (catalogue number, kind, operator, launch year; one row per row of `elements.csv`, in the same order) and `history.csv` (payloads and rocket bodies in Earth orbit at each year's end, and launched in each year). `catalogue.csv` gains a last column, `launch_year`. `meta.json` lists the SHA-256, size and row count of every other snapshot file and so is the manifest; no separate manifest file exists.

**Alternatives.** Let the page read kind and launch year from `catalogue.csv`: no new file, but the first picture would wait for the largest file of the snapshot. Put the kind into `elements.csv` as an eighteenth column: one file, but it would no longer be the publisher's format, and a live refresh would not have the column. Compute the history in the browser with a question: no file, but the dial would wait for the database.

**Consequences.** The first picture needs `elements.csv` and `drawn.csv` only. The cost: the same facts are in two files (`drawn.csv` repeats four columns of `catalogue.csv`), kept equal by a test and by a check that stops the build; and the list of snapshot files in `docs/interfaces.md`, section 2, and in `src/core/snapshot.ts` must gain the two names and the column, which this decision records and those files do not yet show.

## 20. The drawn objects stay in the publisher's CSV, after measuring three formats

**Context.** Decision 7 chose CSV before anything was measured and said it would be replaced if it did not fit. `node pipeline/measure/object-formats.mjs` built the same objects three ways (the shipped CSV files, one JSON document of column arrays, one binary file of typed arrays), checked that all three decode to bit-identical numbers, and measured size and parse time. The figures are in `evidence/pipeline/object-format.md`.

**Choice.** The CSV files stay.

**Alternatives.** The JSON document: about a quarter smaller under gzip and several times faster to parse, but its numbers are printed again by the program that writes it, and it is a second format beside the one a live refresh returns. The binary file: by far the fastest to parse and no smaller once compressed, because 64-bit floats compress badly; it cannot be read by eye and fixes a byte order.

**Consequences.** One parser serves the snapshot and a live refresh, and every shipped line is a line of a downloaded file, which a test asserts. The cost is measured, not assumed: under gzip the two CSV files take longer to arrive than the JSON document would, and at the connection speed of the declared first-paint measure that difference is close to two seconds of a ten-second allowance; with brotli it is about one second. Parsing costs more too, off the main thread. If the first-paint measure is missed when it is measured, the JSON document is the measured replacement, and it changes the worker's `load` message as well as the snapshot.

## 21. A rule is one SQL view, and rows are removed in a fixed order

**Context.** Every dropped or reclassified row must be counted under the one rule that caused it, and each rule must be stated once.

**Choice.** Each rule is a file in `pipeline/sql/rules/` that creates one view and carries its own sentence and effect in two header lines, which the accounting prints. The rules that remove rows are applied in a fixed order (unreadable, duplicate, not in the catalogue, decayed, docked, not in Earth orbit), each reading only the rows the earlier ones let through. A check requires every row read to be kept or removed exactly once, and the build stops unless rows read equal rows kept plus rows removed.

**Alternatives.** One query with a long `CASE`: fewer files, but the order of the branches would be the only statement of precedence and no rule could be read or tested alone. Tagging each row with every rule it breaks: more information, but a row could then be counted twice and the balance would no longer be a plain sum.

**Consequences.** A reader opens one short file per rule, and a rule with no rows in the current files still has a file, a test and a line in the accounting. The cost: a row that breaks two rules is reported under the first only (a duplicate copy of a docked object counts as a duplicate), and the order is part of the meaning of every count.

## 22. The questions are answered over a database rebuilt from the shipped bytes

**Context.** The page's answer to a question must equal the pipeline's. The pipeline's working tables hold more than the page will ever load, and typed differently.

**Choice.** After writing `catalogue.csv` and `elements.csv` the pipeline creates an empty database from `pipeline/sql/schema.sql`, loads those bytes into it, and runs `pipeline/sql/questions/` there. A question may return whole numbers and text only; a fraction stops the build.

**Alternatives.** Run the questions on the working database: no second load, but an answer could then depend on a column or a type the browser never sees. Allow fractions: richer answers, but two engines print the same fraction differently, and the comparison with the page would need a tolerance.

**Consequences.** An answer in `answers.json` depends on nothing but the two shipped files and the question's text, whose SHA-256 is recorded beside it. The cost: a share or an average is returned as its two whole numbers and put into words by the page; and the browser's tables must have the shape of `schema.sql`, with empty text where the catalogue has no value, which the database part has to follow.

## 23. One list of rule breaks and one runner for the whole repository

**Context.** The tests that guard a rule are shown to fail by breaking the rule once. The pipeline, the orbit code and the station comparison each had a list of such breaks and a runner of their own, beside the first list in `tools/`, writing four evidence files in three forms.

**Choice.** `tools/rule-breaks.json` is the one list: each entry names its part, the rule, the file, the edit and the test command that must notice. `node tools/prove-tests-fail.mjs` runs all of it and writes `evidence/tests-can-fail/report.md` and `report.json`; `--part <name>` runs one part and writes nothing. The three other lists, their runners, the pipeline's `prove-rules` command and their evidence files are removed.

**Alternatives.** Keep a runner per part: each could be run alone in seconds, but a reader had to find four lists to see which rules are guarded, and the reports could not be compared.

**Consequences.** One place answers "which rules have a test that was seen to fail". The cost: the full run takes about a quarter of an hour, most of it the pipeline's tests run once per rule, and while it runs source files are broken for a few seconds each, so nothing else may run in the repository. The captured names of failing tests carry no timings, so two runs differ only in their date.

## 24. An element set is readable only in one exact form, and a catalogue date must exist

**Context.** The rule `unreadable` said a field must be written as a number and the epoch must be a date and time, but tested only which characters a field contains: `.`, `1.2.3` and `--` passed as numbers, and `2026-13-45T99:99:99` followed by any text passed as an epoch. The rule `duplicate` compares epochs as text, which is right only if every epoch has one form. The catalogue check accepted any ten characters shaped like a date.

**Choice.** The shape of a number is stated once, in `pipeline/sql/rules/unreadable.sql`: an optional sign, digits with at most one decimal point and at least one digit, optionally an exponent with at least one digit. The epoch must be `YYYY-MM-DDTHH:MM:SS.ffffff` with a date that exists and a time of day that exists. The ephemeris type, the element set number and the revolution number must be whole numbers, as the tables the questions read declare them. A row with several faults is counted once, under the first. A catalogue launch or decay date must exist in the calendar, and a build with no year to count stops with a message instead of an error of the program.

**Alternatives.** Leave the rule loose and narrow its sentence: honest, but the accounting would then count as readable a row the orbit code refuses. Accept several epoch forms and compare instants: more forgiving, but SQL would need to parse time, and the publisher writes one form.

**Consequences.** The count the accounting prints beside the sentence is what the sentence says. The cost: a publisher's change of form, even a harmless one such as fewer digits of fraction, makes every row unreadable and stops the page's data from being refreshed until the rule is changed on purpose. The site's own reader, used for a live refresh, is more lenient and is not this rule.

## 25. The figures of a download are checked by a second count, not pinned by hand

**Context.** The figures of the first download were typed into a reference file and compared with the build. The file named a script that had counted them and was not in the repository, it covered a dozen figures out of hundreds, and a data refresh needed someone to count again by unstated means.

**Choice.** `pipeline/tests/recount.py` counts everything a second time from the raw CSV files in plain Python: no SQLite, no SQL file, no function of the pipeline. `pipeline/tests/test_recount.py` requires the build to equal it in every row of every table, every rejected and reclassified row, the counts by kind and all the answers, for whatever raw files are present and for hand-made rows that touch every rule. The reference file is removed.

**Alternatives.** Keep pinned figures and add more of them: no second statement of the rules, but each refresh would again depend on a count nobody can repeat. Compare with the publisher's own totals: independent, but the publisher counts objects around other bodies as in orbit and does not publish the other figures.

**Consequences.** After a refresh nothing is edited: the test either passes or names the table that differs. The cost: the rules exist a second time, in Python, as a check; a rule that both statements get wrong the same way is not found, and a change of a rule is made in two places. Each question also has a hand-made catalogue with a known answer, so its SQL is tested without the second count.

## 26. The tests that need real objects read the snapshot

**Context.** The orbit code's tests, the precondition test of the orbit library and the saved pair of the station comparison read one raw file, the group the publisher calls active. The page loads the snapshot, which also holds debris and rocket bodies and is sorted and de-duplicated.

**Choice.** They read `data/snapshot/elements.csv`. `tests/unit/snapshot-contract.test.ts` holds the site's description of the snapshot (`src/core/snapshot.ts`) to the files the pipeline wrote: the file names, the columns of each table, the fields of the manifest.

**Alternatives.** Keep the raw file: the orbit tests would not depend on the pipeline having run, but they would exercise half of what the page draws and a parser path (carriage returns) the page does not meet from the snapshot.

**Consequences.** A change of the snapshot that the orbit code cannot read, or that the contract does not describe, fails a test. The cost: the unit tests need the snapshot to be present and current, so the pipeline is part of what must work before they can; one test that assumed working satellites only (more above from the equator than from a pole) was replaced by one that holds for every kind of object.

## 27. The drawn objects stay in the publisher's CSV, with the cost stated (restates decision 20)

**Context.** Decision 20 kept CSV after measuring three formats and gave as the reason against the smaller one that its numbers are printed again. That is true of that candidate only. Three more were measured that copy every field as the publisher wrote it: ten of the seventeen columns as CSV, the same ten written one column after another, and all seventeen written one column after another. The figures are in `evidence/pipeline/object-format.md`.

**Choice.** The CSV files stay, for two reasons that are not about size: the contract fixes the format a live refresh returns, so one reader serves both, and every shipped line is a line of a downloaded file. This decision replaces the reasoning of decision 20, not its choice.

**Alternatives.** All seventeen columns written column by column: the same text, nothing lost, smaller under compression than the shipped form, and a second reader beside the one for a live refresh. Ten columns: smaller again, but the `elements` table the questions may read would lose seven columns, which is a change of the question contract. The JSON document and the binary file of decision 20.

**Consequences.** The measured cost is accepted knowingly: of the six candidates the shipped form takes longest to arrive under gzip, and at the connection speed of the declared first-paint measure its transfer alone uses most of the time allowed for the points to move. That measure is at risk on a host that serves gzip only, and less so with brotli. It has not been measured; when it is, a miss is reported as a miss, and the column-by-column form of all seventeen columns is the measured replacement that keeps the publisher's text. Adopting it changes the snapshot contract and the worker's `load` message and is not done without a decision of its own.

## 28. The contract pages now describe the snapshot and the worker as they are (completes decisions 16 and 19)

**Context.** Decision 19 added two snapshot files and a column, and decision 16 added fields and a request to the worker's messages; both recorded that `docs/interfaces.md` and `src/core/snapshot.ts` did not yet show the additions.

**Choice.** `docs/interfaces.md` sections 2 to 4 and 7 and `src/core/snapshot.ts` are brought in line: seven files, `drawn.csv` and `history.csv` with their columns, `launch_year`, the manifest's fields including the count of epochs later than the download, the worker's additions, and every evidence topic with its command.

**Alternatives.** None considered: a contract page that is behind its code is a fault.

**Consequences.** The additions were all appended, so the schema version stays 1. `meta.element_epochs.newest` is documented as not being the date of the data, because some element sets are issued ahead of time; the page shows the download time.

## 29. A run of the station comparison is decided apart from the network, and three days do not share their hours (adds to decision 13)

**Context.** The rules of a run that matter most are about requests: which address, how often, and when nobody is asked. They lived in the command-line script, where no test could reach them, and the address itself was pinned by nothing. Two counted days could cover almost the same hours if the trajectory file was issued twice within a day. A person could remove samples from any day by naming a manoeuvre time.

**Choice.** `verification/station/take-day.ts` holds the decisions of a run and takes the clock, the requests and the files as arguments; `run.verify.ts` gives it made-up ones and counts the requests. The trajectory file must carry no key the comparison does not know and header times that can be read, before the second publisher is asked. A day does not count when the span of its samples overlaps the span of an earlier counted day. A manoeuvre time from a person is accepted only with the unrecognised header line it was read from, and both are recorded. The guard reads the time on disk of a saved file only for a run whose request is not in the record.

**Alternatives.** Test the script by running it against a local server: closer to the real thing, but a server on a work machine for a test is more than the rule needs. Count days by the UTC date of their samples: simpler to say, but two runs either side of midnight would still share most of their hours.

**Consequences.** Removing the guard, the one-run rule, or the order of the two requests fails a test, and so does a change of the address to the supplemental element sets. The cost: the reading of a real failed response (a refusal, a timeout) is still untested, and a day's evidence file changed shape (`person_inputs.manoeuvres`), so a day recorded earlier is computed again from its saved files.

## 30. Wording that must stay out is searched for with a list kept outside the repository

**Context.** `conventions.md` says what must not be written here: who or what produced the work, an employer or client, another repository of the project, how the work was organised, a machine's paths. A search needs the words, and a list of them inside the repository would itself be what it forbids.

**Choice.** `tools/wording-check.mjs` describes the categories and takes the words from a list given on the command line and kept elsewhere. It writes `evidence/repository/wording-check.md`: the categories, the number of patterns in each, the SHA-256 of the list, the files searched and not searched, and each match as a file and a line, never as a word.

**Alternatives.** Keep the list in the repository in a disguised form: one command for anyone, but disguise is not absence. Search by hand before publishing: nothing to maintain, and nothing to show.

**Consequences.** The evidence can be kept and read without carrying what was searched for. The cost: the check cannot run for someone who has not the list, so it is not part of `npm run check`; the evidence proves only that a list with that SHA-256 found nothing, and a word that is not in the list is not found. Files that are a publisher's own are not searched, and the evidence names them.

## 31. A recorded download time is the server's, where its headers were saved

**Context.** `data/raw/sources.json` is entered by hand. For two files the time entered was the requesting machine's clock, one second before the `Date` line of the saved response headers.

**Choice.** Where the response headers of a file are saved, `retrieved_utc` is the server's `Date` line and `http_status` the status of its first line, and `python -m pipeline raw --check` fails when the record says otherwise. The two entries were corrected by one second each.

**Alternatives.** Allow a few seconds of difference: no entry to correct, and a rule nobody can state exactly.

**Consequences.** A typed time or status can no longer disagree with the saved response. The cost: for a file whose headers were not saved the entry is still taken on trust, and the evidence says which files those are by listing no headers file for them.

## 32. The first picture loads the element sets written column by column (closes decision 27)

**Context.** Decision 27 kept the publisher's CSV for the drawn objects and left open whether the first-paint measure could be met with it: the sentence and the Earth within 3 seconds and points moving within 10 seconds, on a connection of 1.6 megabits a second with 150 ms delay. With the page built, it was measured on 2 December 2026 with the same script that now writes `evidence/first-paint/report.md`. Loading `elements.csv`, with gzip: the Earth after 3.3 seconds and the points after 10.9, two misses. With brotli: the Earth after 3.03 seconds, a miss by a few hundredths, and the points after 9.3. `elements.csv` is 4,350,154 bytes, 1,563,756 with gzip and 1,248,976 with brotli; at that speed its transfer alone is 7.8 seconds with gzip.

**Choice.** The pipeline writes an eighth file, `elements.columns.txt`: the rows of `elements.csv` once more, one column after another, every field the same text. It is the same size as stored, 1,306,816 bytes with gzip and 1,099,325 with brotli. The page's first picture loads it; the orbit worker rebuilds the CSV text from it and reads that with its one reader (`loadColumns` in the worker's messages). `elements.csv` stays the canonical file: the questions are answered from it, the tests of the orbit code read it, a live refresh arrives in its form, and a test in the pipeline and one in the site hold the two files to the same text, character for character. Two changes of order go with it: the element sets are asked for at once, beside the two small pictures of the Earth and not after them, and those pictures are made smaller. The result is in `evidence/first-paint/report.md`: every limit is met with gzip and with brotli.

**Alternatives.** Keep the CSV alone and require a host that serves brotli: nothing to add, but the Earth still missed by a hair and the choice of host would be made by a file format. Ten of the seventeen columns, column by column: smaller again by about a sixth, but it is no longer the same text as `elements.csv`, so nothing could hold the two equal, and the worker would need a second reader. A binary file of numbers: fastest to read, measured in decision 20 as no smaller once compressed, and its numbers are printed again. Load the first part of the CSV, draw those points, then the rest: points would move sooner, and the number in the sentence would have to wait anyway.

**Consequences.** The measure is met on this machine with either compression, and decision 27 is closed. The costs: the element sets are shipped twice, 4.3 megabytes more in the repository and on the host, though a visitor loads one of them for the picture and the other only with the questions; the snapshot has eight files and the worker one more message, both added without changing what existed, so the schema version stays 1; and the margin with gzip is a few tenths of a second, measured on one machine, so a slower processor, which spends longer between the last byte and the first point, can miss. A host that sends the files uncompressed misses by far, and the evidence says so.

## 33. The first screen arrives in a fixed order, and the number's place is held open

**Context.** The first screen needs, from smallest to largest: its words, two typefaces, the drawing code, pictures of the Earth, and the element sets. On a slow connection the last takes most of ten seconds. What a visitor sees meanwhile had to be designed, and nothing may move when a later piece arrives.

**Choice.** The sentence is in the page itself, so it is read before any script runs; where its number will stand, a space of the number's width is held open with a quiet amber line. With the drawing code and two small pictures of the Earth (1024 pixels wide) the page draws the Earth, the observer's mark, the horizon ring and the pinned labels, and the camera's opening move begins. With the element sets the worker places every object, the points appear and the number is written. Only then does the page ask for what the first picture does not need: what each object is (`drawn.csv`; until it arrives every point outside the amber ones wears the faintest tone), the large pictures of the Earth (4096 pixels), and the past positions for the trails. The typefaces have fallbacks made from faces a device already has, scaled to the same width, and every line height is a multiple of the font size, so the words do not move when the shipped faces arrive.

**Alternatives.** A drawn picture of the Earth shipped as an image, shown until WebGL is ready: one more request before anything is seen, and a picture with a date in it. Show nothing until everything is there: nothing moves, and nothing is seen for ten seconds. Write a number into the page at build time: it would be a number for another moment, on a page whose first two words are "right now".

**Consequences.** The sentence is on screen in well under a second and nothing shifts afterwards; both are held by end-to-end tests that hold the element sets and the typefaces back. The cost: for the first seconds the sentence has no number, a state the design of the finished screen does not show and this decision had to invent; the points first appear in one tone and take their classes a moment later; and the small pictures of the Earth are drawn enlarged, visibly soft, until the large ones replace them.

## 34. One file draws; poses, projection and packing are plain numbers

**Context.** The picture is drawn with WebGL through a library, which cannot run in a unit test. Later parts of the page need more of the picture than the first screen does: poses blended by scroll, other colourings, emphasis, picking, dragging, a still picture.

**Choice.** `src/scene/globe-scene.ts` is the only file that uses the drawing library, and it decides nothing: it is given a camera pose, typed arrays and a few strengths, and draws. Everything it is given is computed in files without the library and tested without a canvas: `camera-pose.ts` (poses and their blending), `projection.ts` (where a place falls in the window, with a test that it agrees with the library's own camera), `attributes.ts` (the worker's marks to point states, and the trails). All objects are one draw call; their arrays are allocated once and each answer of the worker is copied into them. A trail is drawn through positions the worker computed for past instants, kept by the page: ten `frame` requests for the past when the page starts, then one kept every eight seconds, so no message was added for trails. The contract for what later parts need is written in `docs/interfaces.md`, section 8, and only what the first screen uses is built.

**Alternatives.** Let the scene own the camera and expose the library's objects: less code now, and every later part would be written against the library. Ask the worker for trails with a message of their own: fewer objects computed for the past, and a larger contract for something the existing message already answers. Draw trails as a fading copy of earlier pictures: no past positions needed, and not the real path.

**Consequences.** A label lands on the pixel where the canvas draws its place because both use the same matrices, and that is tested. The costs: the projection is written twice, once here and once inside the library, and only a test keeps them equal; the page holds eleven past instants of every object's position, about four megabytes; the trails appear a moment after the points, when the past has been computed (decision 36 moved that request to right after the first answer); and what the canvas itself shows is checked by a person looking at captures, not by a test.

## 35. The page tells a test about itself only when asked

**Context.** An end-to-end test must compare the number in the sentence with the worker's own count, and know when the picture is drawn and the opening move has ended. None of that can be read from a canvas.

**Choice.** The page keeps a small record of itself: objects loaded, answers received, the last count, pictures drawn, whether the move has ended. It is put on the window, as `__constellationProbe`, only when the address carries `?probe`. An ordinary visit has no such object, and a test holds that.

**Alternatives.** A separate build for tests: the tests would then not run against what is deployed. Read the count from the page's text alone: a test that compares the page with itself.

**Consequences.** The tests run against the deployed build. The cost: the record is kept on every visit whether or not it is shown, a few numbers, and anyone can add `?probe` and read it; it holds nothing a visitor is not already shown or could not count.

## 36. The opening move waits for the points, the trails wait for nothing, and every missing part has a stated outcome (adds to decision 33)

**Context.** Decision 33 fixed the order in which the first screen arrives. Looked at on a slow connection and with single requests made to fail, four things were wrong with it. The camera's opening move began with the Earth and had ended before any object was on screen, so the one move of the page was spent on an empty Earth and the points then appeared on a still picture. The trails were asked for after `drawn.csv` and the large pictures of the Earth, so they came about nine seconds after the points although they need only the worker. One `catch` covered every later step, so a missing `drawn.csv` was reported as the objects failing and stopped the trails. And when the element sets or the worker's script did not arrive, the page waited for ever with the number's place held open.

**Choice.** The Earth is shown at the far end of the opening move and holds there; the move begins with the worker's first answer, so it always carries the points. Right after that answer the page asks the worker for the past instants of the trails, and asks again whenever answers stopped for longer than two trail steps (a tab that was hidden): the old past is let go first, so no trail joins old places to new ones. The trails come up over 0.6 seconds. The classes and the large pictures are asked for on their own, each with its own outcome and its own message. If the element sets or the worker fail before a first answer, the page takes the state `no-objects`: the sentence closes up and reads "Right now, objects are above Penang.", which is true; the small line says the number could not be computed here; the ring's label is hidden; the Earth still settles in. A worker that has failed refuses every later request at once. Without WebGL the small line states the rule of the number and says that this browser cannot draw the picture, and no label is shown. The class `has-picture` now means only that the Earth is drawn from its pictures. With reduced motion nothing here moves: no opening move, no fade.

**Alternatives.** Keep the move with the Earth and fade the points in when they come: the move would still be spent before there is anything to follow. Show a number written at build time when the data fails: a number for another moment under the words "right now". Retry a failed request: on a static page a second identical request to the page's own address seldom fares better, and the visitor's reload does the same with everything else fresh. Hide the whole sentence when the number is missing: the page would say nothing at all.

**Consequences.** On a fast connection the Earth holds still for about a second before the move starts; on a slow one for as long as the element sets take. Each failure state is held by an end-to-end test that aborts the request. The costs: two more states whose words (`noObjectsLine` and `ruleLineWithoutPicture` in `src/core/stop-one-words.ts`) the design of the finished screen never showed, so they need the owner's eye; a failure is said once and not retried; a WebGL context lost after the start is still not handled; and between answers a point now moves on along its velocity for five seconds at most and then holds, which is seen only when answers stop. The canvas now fades in over 0.45 seconds, not 0.9, because the first-paint measure counts the Earth from when it is fully shown; `evidence/first-paint/report.md` records both moments. That report now also measures gzip at level 6, what a host applies while serving: the limits are met there by about a tenth of a second on one machine, and a run on the same machine under other load missed the ten seconds by up to 0.3, so decision 32's "the measure is met" stands only without margin.

## 37. What a colour means is switched on the GPU, by three attributes and the fields of one look (replaces the sketch in `interfaces.md`, section 8)

**Context.** From the second stop on, the colour of a point changes its meaning with the scroll: above the observer, then whose, then launched by the dial's year, then junk. There are about 29,000 points and the change must follow the scroll frame by frame. The contract sketched beforehand was general: `setColouring(name, codes, palette)` and `setColourMix(name, amount)`, any number of colourings by name.

**Choice.** Each object carries three more attributes beside its class and state: its group (Starlink, other working satellite, everything else), its launch year and a junk mark. They are written once, when `drawn.csv` has arrived (`setStoryAttributes`). What is shown is decided by fields of the scene's one look, which the page sets from the scroll: `whose`, `history`, `dialYear`, `yearFade`, `fresh`, `junk`. The vertex shader blends from one meaning to the next. On the year dial a point is lit when the dial's year has reached its launch year, at its position of this second; no array is rebuilt or rewritten while the page scrolls. The named general contract was not built.

**Alternatives.** The general contract by name: a shader cannot take a variable number of attributes, so it would be a fixed set behind a general-looking interface, or a shader rebuilt per colouring. Rewriting a colour array on the page's side as the scroll moves: 29,000 colours written per frame on the dial, and a second place where a meaning is decided. One uniform for the whole story instead of one per change: the changes overlap (stop 2's colours go out while the year comes in), which one number cannot say.

**Consequences.** A scripted scroll through both stops runs at the display's rate on the machine it was measured on (`docs/architecture.md`, section 7). The costs: `SceneLook` has nine fields and every caller sets all of them; the next colouring (the dashboard's, an answer's objects) means one more attribute and one more blend in the same shader, which grows with each; and the launch year is stored as a 16-bit whole number, enough for any year.

## 38. The words of the second and third stops count what is drawn this second; only the junk sentence counts the catalogue

**Context.** The snapshot states how many objects of each kind have element sets. The picture draws those the orbit model can place at this instant, which is a few fewer (three at the time of writing), and which ones changes with time. A key that says "Starlink 11,181" beside a picture drawing 11,180 would be wrong by the page's own standard.

**Choice.** After each answer of the worker the page counts, in one pass over its `placed` marks, the objects drawn: working satellites, Starlink among them, the three junk kinds, and the objects launched by each year (`countDrawn` in `src/core/story-words.ts`). The sentence of the second stop, both keys, the dial's count line and the dial's sentence come from that count, through the fraction rule. "Launched since" is the rule of the question `working_launched_since.sql`, applied to the same count. Starlink is the pipeline's `operator` column, which is its name rule; the page never looks at a name. The junk sentence and its small line are the exception the design settled: they state the three kinds over everything catalogued in Earth orbit, from `meta.json`, because that is the true share of what is tracked; the key under it counts the points. The curve is `history.csv` as written.

**Alternatives.** State the snapshot's counts everywhere: no counting in the page, and a key that can disagree with the picture. Add the counts to `meta.json`: they are already there for every object with elements, and the count of this second cannot be in a file.

**Consequences.** The key always sums to the points on the screen, and an end-to-end test holds every figure to a count made in Node from the snapshot's files with the orbit logic at the page's instant. The costs: the page loads `history.csv` and `meta.json` before the later screens can be written, and until then their blocks are not shown; a figure can change by one while it is read; and unit tests hold the page's counting equal to `answers.json` only for the case where every object is placed.

## 39. Scroll lengths live in the style sheet, the story is a pure function of the scroll, and the reader's place survives a resize

**Context.** The first screen had one stretch of scroll, its length a constant in the script. The story now has four stretches and three rests; their lengths decide where a press of Space lands, and they must be the design's. A window that changed size while scrolled left the reader somewhere else in the story (`interfaces.md`, section 9, said so).

**Choice.** The lengths are custom properties in `page.css` and the style sheet lays out the sections and a mark at the end of each stretch. The page reads the marks when the window changes size and gives the driver its stretches. Everything shown is then a pure function of the four stretches' values (`src/story/story-plan.ts`): colours, camera shares, words. With reduced motion each change is one cut placed where no words are on the screen, the camera does not float, and the dial alone still follows the scroll, because there scrolling is the control and nothing travels. Before the layout is read again after a change of size, the reader's place is taken as a stretch between two landmarks and a share of it; after, the page scrolls to that place. The page handles no key: the lengths are chosen so that the browser's own Space and PageDown land on words.

**Alternatives.** Lengths in the script: one place less to read, and the style sheet's section heights would repeat them. Scroll snapping: the browser would fight the dial. Handling keys in the page: a second way to scroll that every browser's own shortcuts would then disagree with.

**Consequences.** Scrolling back undoes scrolling down exactly, which a unit test holds for the plan and an end-to-end test for the page. The costs: the keyboard landings depend on browsers scrolling 87.5 percent of the window for a press, which is tested in Chrome only; a window under 560 pixels tall, where the sections stop shrinking, was not tried; and the lengths can be read in the style sheet and in the table of `interfaces.md`, section 9, which must change together.

## 40. The program that draws the objects is made with the first picture, not with the first objects

**Context.** The second and third stops made the page larger before its first points: 8,777 bytes more of markup, styles and code, and a longer vertex shader for the points (decision 37). Measured as the first-paint measure states, the points then arrived after 10.09 and 10.15 seconds with gzip, over the limit of 10. The page as it stood before, built and measured on the same day, gave 9.96 seconds: the limit was already met without margin (decision 36). At the throttled speed the added bytes are about 0.04 seconds of that. A larger cost, present before this part too, was the browser making the points' shader program at the moment the first objects were drawn.

**Choice.** From its first picture the scene draws one point that is never seen (its state is "not drawn"), with the points' own material and the same attributes of the same types. The browser therefore makes that program while the element sets are still on their way, and the first picture with objects waits for no shader. The stand-in is removed when the real arrays are allocated.

**Alternatives.** Ask the drawing library to compile ahead of time without drawing: not tried, because a graphics layer may leave part of the work for the first draw with real attributes, and a draw is certain. Load the later stops' code and markup after the first picture: saves a few thousand bytes, about a twentieth of a second, and splits the page's own file in two. Require a host that serves brotli: within the limits by more than a second, and a choice of host made by a measure.

**Consequences.** Measured again: the points after 9.87 seconds at the middle run and 9.90 at the slowest with gzip level 6, and 10.00 at the slowest with level 9; with brotli 8.87. That is earlier than the page was before the later stops, measured on the same day. The costs: one more draw call of one clipped point until the objects arrive; the measure still has no margin with gzip, and each later part that adds bytes before the points will meet this limit again; and the gain was measured on one machine with one graphics path.

## 41. The picture's colours are read by a test, and the later stops are not there to be read before their numbers (adds to decisions 37 to 39)

**Context.** Three gaps were found in the second and third stops by reading the built page. First, every test of the colours stopped at what the page hands to the picture: with the junk test in the vertex shader turned round, so that green fell on everything that is not junk, and with the group marks written into the junk attribute, every test still passed. Second, the fixed words of three sentences stood in `index.html` round empty places for their numbers, hidden by opacity only, so a screen reader, a search of the page or a failed download gave "everything tracked in orbit is debris, spent rocket bodies, or satellites that no longer work", which is false. Third, two things happened in one frame or not at all: a story whose files arrived after the reader switched its words and colours on at once, and for a visitor with reduced motion the cue at the foot of the first screen stayed lit until the travel's cut, rode up the screen with the first stop and crossed the ring's label.

**Choice.** An end-to-end test (`tests/e2e/story-colours.spec.ts`) reads the picture itself. It runs the orbit logic in Node for the instant of a screenshot, projects every object through the camera the page reports, and reads the pixels at objects that stand against black space with no other bright object within 7 pixels: Starlink pink, other working satellites blue and the rest faint at stop 2; lit and dark either side of a dial year; green on exactly the three junk kinds at the junk. Starlink flies in one crowded shell, so it alone is also read in front of the Earth and may have one of its own beside it. The three blocks of words carry the `hidden` attribute in the page and lose it in the step that writes their numbers; the style sheet keeps a hidden block in the layout but out of sight, so nothing the script measures moves. From that step the words and the two colour meanings that need the story's files come in together over 1.2 seconds, at once with reduced motion, and the probe calls the story ready only when they are in. The cue fades by the share of the travel the reader has scrolled (`ScrollDriver.scrolled`), whatever the motion setting.

**Alternatives.** Compare whole pictures with stored ones: the day and night line and every object move with the clock, so a stored picture is wrong a second later. Count pixels of each colour: the count changes by about a tenth when the junk is inverted, too little to hold a rule. Write each whole sentence from `src/core` so the page's markup holds no words at all: the stricter answer, not taken here because the sentences carry coloured spans whose markup would then move into the script; the words are still in the page's source for a reader of the source. Start the arrival from the scroll instead of the clock: the story would no longer be a function of scroll alone in any case, since the files' arrival is an event in time.

**Consequences.** Eight more rules in `tools/rule-breaks.json`, each proved to fail its test, among them the two edits that passed before. The colour test needs a picture drawn in headless Chrome and reads at most a few thousand single objects, not all of them: it holds that the three attributes reach the right points with the right meaning, not every point. The limits a pixel must pass are written for the present colours and must change with them. The page's source still contains the fixed words of the three sentences. The arrival is the one thing in the story that depends on the clock and not on the scroll; it happens once.

## 42. The station measure loses its condition on the trajectory file's creation time, after its first run, and says so (amends decision 13)

**Context.** The measure of the station comparison was fixed on 2026-12-02, before any measurement: every sample within 10 km, 30 samples on each of three days, 90 in all, each sample within 12 hours of the element set's epoch and within 12 hours of the trajectory file's creation time, and not after a listed manoeuvre. The second window assumed that NASA publishes a new file about daily. That was not checked when the measure was written; the file is replaced about three times a week. On the first run, the same day, the file had been created 31.5 hours before the element set's epoch, no time lay inside both windows, and the run gave no sample. Under that rule most days would give none, and a day that did would have to be picked by watching for a fresh file.

**Choice.** On 2026-12-03, after that run, the condition on the file's creation time was removed. A sample lies within 12 hours of the element set's epoch and not after a listed manoeuvre; the tolerance and the counts stand. The file's age at every sample is recorded in the day's evidence, and its smallest, median and largest are reported for each day beside the result. The first run's saved files were computed again under the amended rule, without a new request. The amendment is written out wherever the result is shown: in `evidence/station/summary.md`, by the code that writes it, and in `station.md`, section 2. What had been seen when the rule was changed is part of that statement: no result of the measure, since the first run had no sample to give, and one comparison outside the measure, on the saved pair of files used to show that the comparison can fail: 83 samples, 0.04 to 1.09 km.

**Alternatives.** Keep the rule and wait for runs within about 20 hours of a new file: the measure stays untouched, three days would take a week or more of watching, and the choice of day would follow the publisher's timetable. Widen the window on the creation time to 48 hours: still a figure chosen after a run, and chosen to fit it. Remove the condition and say nothing of it: the result would read as a measure fixed in advance, which it no longer wholly is. Compare against a second published trajectory with a daily file: none is known for this object.

**Consequences.** Three rules more in `tools/rule-breaks.json` and one reworded: the file's age is recorded, the amendment is stated with the result, and a file fetched by two runs is said to be the same. The costs. A condition of a declared measure was changed after a first run; the measure can no longer be called fixed before measuring without this qualification, and it is not called so. Further from its creation time the trajectory file is a longer prediction, so the comparison says less about the element set and the site's computing alone and more about the two predictions together: on the first day the file was 19.5 to 43.5 hours old at the samples. The reading of decision 29, that counted days do not share hours, was written when the creation window kept a day's samples near its own file; it now excludes any run whose element set's epoch is less than 24 hours after the previous counted day's. The run of 2026-12-03 met that: 293 samples from a new file, 14 of them in hours the day before had covered, and it is not counted. That reading was left as it is, because relaxing a second rule on the day its result was seen would be the same act this decision has to account for.

## 43. The dashboard is loaded after the first picture and builds itself; its data waits until it is reached

**Context.** The first points arrive without margin: with gzip they were measured between 9.87 and 10.15 seconds against a limit of 10 (decisions 36 and 40), and decision 40 said that each later part that adds bytes before the points would meet the limit again. The dashboard is the largest part after the picture: about 33,000 bytes of script and 13,000 of styles before compression, a list of 1,251 cities and a grid of the Earth of 444,361 bytes. None of it is needed for the first screen.

**Choice.** The page's own file holds one empty, hidden block for the dashboard, one mark, and the stretch of scroll that leads to it. Everything else is `src/dashboard/dashboard.ts`, asked for by a dynamic import after the first picture, once what each object is has arrived; its style sheet comes with it and it builds its own elements. The modules only the dashboard uses (its words, the ticker, the places, the cities, picking, its camera) are imported by nothing that the first screen imports, so the build puts them in the dashboard's file. `cities.csv` and `places.json` are asked for when the reader first scrolls into the way home, or at once on the direct address, and never before.

**Alternatives.** Put the dashboard's markup in `index.html` like the second and third stops: the words would be in the page's source, and their bytes would arrive before the points. Ask for the data when the dashboard's script arrives: the first pick would never wait, and a reader who never scrolls that far would download half a megabyte for nothing. Ask for the grid only at the first pick: the first sentence would wait for a download the reader can see.

**Consequences.** Measured again with the dashboard built (`evidence/first-paint/report.md`): 3,694 bytes more are sent before the points with gzip at level 6, which is the stretch of scroll, the observer that can change, the hooks, the dashboard's own values of the picture and the placing of the ring's label. The points arrived after 9.74 seconds at the slowest of three runs with gzip level 6, 9.76 with level 9 and 8.54 with brotli: earlier than the measurement before it, by more than the bytes explain. The Earth was fully shown after 2.97 seconds at the slowest run with gzip level 6, where the measurement before gave 2.95: later by two hundredths of a second, and inside the limit of 3 by three hundredths. Two measurements of nearly the same bytes have differed by half a second before, so this shows that the dashboard did not move the points, and that the Earth, which waits for the page's own script, has next to no margin left; it does not show that either is met reliably. An end-to-end test holds the order: every request for the dashboard's files comes after the first points, and none for its data before the reader reaches it. The costs: the dashboard's words are not in the page's source; a reader who scrolls straight to the end can arrive before the dashboard's script and then sees the first window without notes until it comes; a picked object's sentence waits for the grid on a slow connection.

## 44. The place under an object and the nearest city come from two files the pipeline makes from Natural Earth

**Context.** A picked object's sentence says which country or sea it is over, and a visitor's line names the nearest large city. Both need geography the catalogue does not hold, and a visitor's location must not leave the browser, so neither can be asked of a service.

**Choice.** `pipeline/geography.py` makes two more snapshot files from the Natural Earth files already in `data/raw/naturalearth`. `cities.csv` is every populated place of the 1:50 million file, largest first. `places.json` is a grid of a tenth of a degree over the whole Earth: each cell takes the country its centre lies in, the smaller where two overlap, else the marine area, else no name; rows are written as runs of equal cells. Names are copied as the source writes them. The page decides only the article ("the Andaman Sea", "Malaysia") and sets the two oceans the source writes in capitals like the others (`placeWords` in `src/core/places.ts`). Both files are in the manifest with size, SHA-256 and rows; the accounting has a section with the cells of each kind; `python -m pipeline check` and `repeat` cover them like every other output. The pipeline's tests check the real grid against the outlines themselves with a second point-in-outline test written apart from the pipeline's filling of rows.

**Alternatives.** Test the outlines in the browser: exact at every border, and megabytes of outlines to download. A grid of a quarter of a degree: about a fifth of the size, and wrong within a quarter of a degree of a border. A binary file: smaller before compression, and the one output that is not text, outside the writers of `pipeline/files.py`. Only the largest cities: a shorter list, and a visitor in a smaller country is told of a city in the next one.

**Consequences.** The snapshot is ten files. `places.json` is 444,361 bytes, about 95,000 when a server compresses it with gzip; `cities.csv` is 53,473 and about 25,000. The rule about rows does not apply to these two (no row of the catalogue is dropped or kept by them), so they are made in Python, not SQL, and say so. Within a tenth of a degree of a border the grid can name the neighbour; George Town itself falls in a cell whose centre is in the Strait of Malacca.

## 45. Picking and the dashboard's camera are plain functions beside the scene, and the picked object's marks are drawn over the picture (replaces part of the sketch in `interfaces.md`, section 8)

**Context.** `interfaces.md` sketched, before any of it was built, a `setEmphasis` member of the scene, picking beside `projectPoint` in `projection.ts`, and a drag camera in `camera-pose.ts`. Those two files and the scene are part of the first picture's load (decision 43).

**Choice.** Picking is `src/scene/picking.ts` and the dashboard's camera is `src/scene/dashboard-view.ts`: pure functions with their tests beside them, loaded with the dashboard. They stay in `src/scene`, not `src/core`, because they are about the picture (a projector, a pose) and `src/core` may not import those. The scene gains one field of its look, `dim`, and nothing else: the picked object's ring is an element, and its point and its line are drawn on a 2D canvas over the picture through `projectPoint`, which already places the labels on the pixel where the canvas draws a place. The line is cut where the Earth hides it by the same test the labels use.

**Alternatives.** Draw the line in the scene with a wide-line material: one more shader program before or after the first picture, and five more files of the drawing library. `setEmphasis` with a per-object attribute: right for many objects (an answer's objects, later), more than one picked object needs. Picking by reading the picture's pixels back: exact to the pixel, and a stall of the graphics pipeline on every pointer move.

**Consequences.** The first picture's files grew by `dim` only. The search goes through every object for each pointer move under a mouse; at 29,401 objects the frame rate measured on one machine stayed at the display's rate at rest, while dragging and while following (`tools/capture-dashboard.mjs`; not evidence). The line is 1.5 CSS pixels of a 2D canvas, not anti-aliased against the scene's depth: where it passes behind the Earth it ends at a step of the path, a few pixels from the true edge. The scene's sketch of `setEmphasis` stays for the part that lights an answer's objects.

## 46. A picked object is said in two sentences, a station is not called a satellite, and Penang's count is the worker's

**Context.** The first wording of a picked object joined two facts in one clause: "is 940 km from Penang and above it now, over the Andaman Sea". "Above it" is the horizon rule and "over" is the ground under the object; read together they contradict each other whenever the object is over another country. A shortcut's sentence called the space station "a working satellite", which is the catalogue's class and not what anyone calls it. And a visitor's line needs Penang's count at the visitor's second, while the worker counts for one observer.

**Choice.** The distance ends the first sentence. A second says the two facts side by side: "It is in Penang's sky now, and over Indonesia." A shortcut's sentence opens with the button's plain name, and each shortcut says whether its sentence states a kind: the two stations do not; Hubble and MEASAT 3D do, from the catalogue's class. Penang's count is asked of the worker: the page sends Penang as the observer, the visitor's instant, and the visitor as the observer again, in one step.

**Alternatives.** Count Penang's sky on the page from the positions the picture holds: no second pass of the orbit model, and the horizon rule applied a second time, to a single-precision copy, which `interfaces.md` section 4 forbids. A new kind of request that counts for a second observer: cleaner on the wire, and a change of the worker's contract for one line of text. Call a station "a crewed station": true today, typed in, and wrong the day one is empty.

**Consequences.** The rule stays in one place. While a visitor is away from Penang the worker places every object twice a second. Both counts carry one instant, and an end-to-end test counts both again in Node at that instant for a location near London and one near São Paulo. The wording differs from the settled design's first sentence on purpose; `docs/dashboard.md` section 2 has the reason.

## 47. A Starlink point is read as rose at the strength its place among the pixels allows, and a station reads plainly however it was picked (amends decisions 41 and 46)

**Context.** The test that reads Starlink's colour from the picture at stop 2 failed about one run in three. It was run alone 20 times on the commit that added the dashboard and 20 times on the commit before it, recording every sample: 14 and 13 runs passed, and the share of Starlink samples read as pink was 0.928 and 0.925 of 1,041 and 1,113, against the 0.9 the test asks for. The dashboard did not change the picture at stop 2. Of the 159 samples not read as pink, 152 were rose at less than full strength (red between 157 and 200, where the test asked for more than 200) and 7 were washed towards white by something under them; none was another colour, none had the fade unfinished (`look.whose` was 1 in all 40 runs), none stood against black space (every Starlink sample is in front of the Earth). A point is 2.9 pixels across and soft, so its brightest pixel shows full strength only when the point's centre is near a pixel's centre, and 0.60 of it when the centre falls on the corner of four pixels. The test's own position for an object is not exact enough to say which, so the share of full-strength samples moved with the instant, on both sides of 0.9. Separately, the owner of the project decided that a space station is never called "a working satellite", also when picked by a click or with the keyboard, and that a place with no name stays as latitude and longitude.

**Choice.** The picture is left as it is. The test reads a Starlink sample as pink when it is rose with red of at least 150 (the least a single point can show is 153), or as before when red is full; and it asks, as a second condition, that at least 0.7 of the Starlink samples are at full strength, so Starlink drawn weaker than the design fails although every sample is still rose. `pickedIdentity` in `src/core/dashboard-words.ts` decides the name and the kind of every picked object from the one list of shortcuts: the two stations read by their plain name and without a kind however they were reached.

**Alternatives.** Lower the share from 0.9: it would let through one sample in five of another colour. Sample only points whose centre is on a pixel's centre: the position worked out in Node differs from the drawn one by up to about half a pixel, so the test cannot tell which those are. Draw Starlink larger or harder so that every point reaches full strength: a change of the settled picture to suit a test. Give every shortcut's plain name to a clicked object: Hubble picked by a click would change from the catalogue's name, which was not asked for.

**Consequences.** Replayed over the 40 recorded pictures, the lowest share read as pink is 0.980 and the lowest share at full strength 0.818. Breaking the colour, or drawing Starlink at 0.7 of its strength, fails the test (`tools/rule-breaks.json`, part `settled`). The few samples washed towards white are still counted as wrong and stay within the tenth the test allows.

## 48. The page's furniture is drawn and composed from files the repository already holds, and no outside address is guessed

**Context.** The page gains a name, a marker of places with addresses, a section stating three verification results, a foot of rules, icons and link-preview tags. Each of these could be typed in: a drawing of the name, the results as sentences, the rules as text, a site address in a tag. The project's claim is that what the page says can be traced.

**Choice.** The name and the icon are drawn by `tools/draw-logo.mjs` from the serif file the site ships, read with `fontkit`, a development dependency. The results come to the page through `src/generated/proof.json`, which `tools/write-proof.mjs` writes from the evidence files; the verdict of the station comparison is the one `verification/station` gives, not a second reckoning. The foot's paragraphs are functions in `src/core/foot-words.ts` of the constants and counts the screens use. The places are one list in `src/core/page-places.ts`, and the marker shows a place when its section is on the page. `src/core/published.ts` holds the site's address and the address of the repository's files, both unset: evidence files are named without a link and no link-preview picture is given an address until they are set. Unit tests run both scripts with `--check`, so a drawing or a figure that no longer follows from its source stops `npm run check`.

**Alternatives.** Import the evidence files into the page directly: no generated file, but the bundle would carry every sample of every day, and the page would repeat the verdict's logic. Read the evidence at build time in `vite.config.ts`: nothing to keep in step, but the figures would exist only inside a build and no test could read what the page will say. Ship heavier weights of the serif for the icon: closer to a bold C, three more downloaded files for four small pictures; the regular outline with a stroke is used instead and `docs/chrome.md` says so. A web manifest: it would give the 512 pixel icon a use, and a browser may ask for it while the first picture loads. A relative address for the link-preview picture: services that make previews need a whole address.

**Consequences.** After new evidence, `node tools/write-proof.mjs` must be run, and the check says so when it was not. The paragraph on the place grid states the unnamed share of the Earth's surface, about 0.8 percent, counted by the script from the grid with each cell weighed by its latitude; as a share of cells it is 1.2 percent, which would overstate it. The foot has thirteen titled paragraphs. Until the site is public, a link preview shows the title and the description and no picture.

## 49. The database in the browser is SQLite compiled to WebAssembly (settles decision 8)

**Context.** Decision 8 left the engine open until it was measured. The two candidates were installed from the npm registry in a folder outside the repository, sql.js 1.17.0 and @duckdb/duckdb-wasm 1.33.1-dev57.0, and `tools/measure-database-choice.mjs` ran both in Chrome through a worker, served as published from 127.0.0.1 with no isolation headers: `evidence/database-choice/report.md`. The machine was doing other work during the three runs, so the times are of a busy machine and are for comparing the two, not for quoting alone.

**Choice.** sql.js. Its engine is 310,254 bytes with brotli against 5,767,293; with the catalogue a visitor who reaches the questions is sent 834,323 bytes against 6,291,362. Both opened and loaded the 71,478 rows within about three seconds in their slowest run (2665 ms and 2785 ms), both gave every answer of `answers.json`, both ran in a worker on a plain static host and neither asked for another address. It is also the engine the pipeline uses, so the dialect is the same on both sides by construction.

**Alternatives.** DuckDB-Wasm: its later runs of each question were several times faster (single milliseconds against tens), and it loads a CSV file by itself. It was not chosen because the questions are six and each is pressed by hand, so tens of milliseconds are not felt, while about five megabytes more are; its browser module also asks for 139 files as published and needs a second library for its results, its counts arrive as 64-bit values the page would have to narrow, and an empty field must be told not to become NULL. Its WebAssembly memory could not be read: the engine did not start with the reading hook in place, and the report gives the engine's own figure instead. The other build of sql.js that carries its WebAssembly inside the script: one request fewer, a third more bytes.

**Consequences.** The engine arrives as a dependency and is added to `NOTICE.md`; its WebAssembly file is served by the build under a hashed name, so nothing is kept in `public/`. The package has no type declarations: `src/db/sql-js.d.ts` declares the part used. Filling the table row by row is the slower half of the start (the report has both halves); it is done in the worker, off the page's thread, and only when the reader reaches the section. `elements` is left empty in the browser, so a later question that reads it must first pay for loading it. The cost of the choice is the faster engine's speed, which a page with typed-in queries would want.

## 50. An answer counts what the globe draws that second, lights its objects through a second query, and the scene takes the emphasis as an attribute and three fields of the look

**Context.** The story's sentences at the second and third stops count the objects placed that second. Offered again as queries, they must return the same numbers, and the catalogue file says only which objects have an element set, which is not the same thing for the few whose position cannot be computed. An answer must also show on the globe which objects it is about. `interfaces.md` section 8 had sketched `setEmphasis(indices, style, dimOthers)`.

**Choice.** `catalogue` has a column `drawn`, described in `pipeline/sql/schema.sql`: equal to `has_elements` when loaded, and before each question the page clears it for the objects with no position that second (`pipeline/sql/drawn/`). `starlink_share` and `working_launched_since` count `drawn = 1`. Each question the page offers has a file in `pipeline/sql/lights/` returning the catalogue numbers its answer is about; the pipeline records their count and a SHA-256 of the numbers in `answers.json`. The scene's `setEmphasis(indices, style)` marks those objects in one attribute; how far the points have taken the section's look, how far the dust recedes and the pulse of an arrival are fields of `setLook`, because they change every frame and the marks do not.

**Alternatives.** Have the page count the story's numbers itself and show the catalogue's: two numbers for one sentence. Send the page's list of drawn objects into the query as a table: the SQL the reader is shown would then not be the SQL that ran. Light the objects from the answer's row: three of six answers return counts, not objects. Keep `dimOthers` in the call: the call would be made sixty times a second to animate one number.

**Consequences.** In the pipeline `drawn` equals `has_elements`, so `answers.json` holds the answer for the moment every object is placed; the browser's answer differs from it by exactly the objects it could not place, and the end-to-end test compares with the story's numbers of the same second. Two lights files first named the catalogue before their one-row result and took minutes in SQLite; they now name the one row first with `CROSS JOIN`, and `pipeline/sql/README.md` has the rule. Picking and dragging on this section's globe are not built: the dashboard owns both, and they are not shared yet.

## 51. The questions follow a shorter rest of the dashboard, the foot is told of the database, and the station's line states what its amendment costs (amends decisions 48 and 50)

**Context.** The questions and the page's furniture were built side by side and then joined. Four things did not meet. The dashboard still rested for a whole window, as it had while it was the page's end, so a second press of Space at the dashboard moved within the rest and changed nothing. The foot had a way to be told of the database and nobody told it, and its credits did not name the database's library although the page ships it. At the hand-over the ring and the trails went out with the points' change of meaning, about twice as early as the camera moved. And the station's line said that its rule was amended without saying what the amendment costs, which the amended measure requires wherever the result is shown.

**Choice.** `--s4-hold` is 55 percent of a window: the hand-over to the questions is complete by 55 percent of its stretch, so the keyboard's own presses from the top land on the dashboard and then on the questions complete. `AskHost.opened` tells the page when the database is built and `src/main.ts` passes it to `Foot.setDatabase`, whichever of the two parts arrived first; the credits name `sql.js (SQLite)` from the start. `askShares` returns `leaves`, equal to the camera's share, and the ring, its label, the trails and the air's strength follow it; `look` remains for the points alone. `amendmentWords` in `src/core/proof-words.ts` says, from `src/generated/proof.json`: that the condition was removed after a first run without a sample, that a comparison outside the measure had been seen by then and what it gave, that a counted day is that first run judged again when it is, and how many hours after NASA's file was made the counted samples lie. The foot's last line takes the paragraphs' reading weight under a hairline. The sentence of the foot that says the questions have no text box matched the wording check's list; it is kept and listed among the accepted matches with its reason, because it says what the page is not and names no tool.

**Alternatives.** Keep the whole window of rest and make the hand-over longer: every place below would move again and one press would still not reach the questions. Name the database's library only once it is built: a reader who never reaches the questions would read credits that leave out a library the page carries. Type the amendment's figures into the sentence: they would not follow the evidence. Reword the foot's sentence to pass the check: it is the plainest statement of what the section is not.

**Consequences.** Every place below the dashboard is 45 percent of a window higher than before. A test presses Space and Page Down from where the keyboard lands on the dashboard and requires the questions complete. A test reads `pipeline/sql/rules/object_class.sql` and `operator.sql` and holds the status codes and the name prefix the foot states to them. The dashboard's test of returning from the top no longer compares the lower edge of the live notes, whose text is of another second and may take another line; every other edge is compared as before. Picking and dragging on the questions' globe remain not built (decision 50).

## 52. Picking and dragging are one unit with two hosts, and the place's label steps aside for the nearest object's ring (replaces the last sentences of decisions 50 and 51)

**Context.** Decisions 50 and 51 left picking and dragging at the dashboard only, inside the dashboard's own module. The questions light objects on the far side of the Earth, where a reader cannot look without turning the globe, and cannot ask what a lit point is without picking it. At the dashboard the nearest object is by nature almost overhead, so its ring landed on the place's label and its clock.

**Choice.** The press, the object under the pointer, the picked object with its ring, its sentence and its line, the arrow keys and Escape moved out of `src/dashboard/dashboard.ts` into `src/touch/picture-touch.ts`. A host gives it its block, its elements for the words and its data, and owns its camera: it is told that a drag began, by how many pixels the pointer moved, and whether the globe coasts. The dashboard is the first host and behaves as before; its end-to-end tests were not changed. The questions are the second, through `src/touch/questions-touch.ts`, with the turn of the whole Earth as two angles (`src/scene/ask-view.ts`). There the picked object's sentence takes the questions' place; its control reads "Clear this object" while an answer is open; Escape lets the object go before it closes the answer; leaving the section lets go and brings the view home. The place grid is asked for once and shared (`placeLookup`). The place's label takes its side from `labelSide` in `src/scene/label-side.ts`: right, below, above, moved only when the ring is within 22 pixels of it and returned once the right is clear by 2.5 times that.

**Alternatives.** A second copy of the picking code in the questions' section: two places for one rule of what a click means. Let the unit own both cameras: the dashboard's view follows objects and the questions' turns the Earth, and a unit that knew both would know its hosts. Move the rings' look into a style sheet of the unit's own: the order of two style sheets would then decide which of two equal rules wins for the way back with reduced motion; the look stays in the dashboard's sheet, with the questions' block named beside the dashboard's. Step the label out when the ring is on it: the name of the place observed from would vanish exactly where the reader is looking.

**Consequences.** `src/main.ts` asks for the unit with the questions' script, after the first picture, and only where there is a picture; `AskHost.picture` is `null` without one and the section then builds nothing for it. The page asks the dashboard where the place's label stands, so the rule's code arrives with the dashboard and not before the first points. Two instances of the unit listen on the window; each returns at once while its screen is not the one at rest. The unit has no unit test of its own, being wiring: the rules it calls have, and each host has end-to-end tests. Not done: a phone's layout for the picked object at the questions, dimming the other points there, and stepping the place's label aside for the picked object's ring.

## 53. A phone gets its own layout by the window and a lighter picture by what the device can do; no level draws fewer objects; still pictures stand in where nothing can be drawn (builds the still-picture mode sketched in `interfaces.md`, section 8, otherwise than sketched)

**Context.** The page was built for a desk. On a phone its sentence column is 44 percent of a narrow window, its dashboard has no room for six notes round a picture, a finger has no hover and must be able to scroll past a pinned canvas, and a phone's graphics processor pays for every pixel of a full-screen picture at three device pixels a point. Without WebGL the page had words and numbers and an empty ground.

**Choice.** Two decisions, kept apart in `src/core/device-level.ts`. The layout follows the window (`PHONE_QUERY`, at most 760 px wide; `SIDEWAYS_QUERY`): the sentence at the top, the Earth fitted by measurement into the room below it (`fitEarth`, `fittedPose`), the instrument at the bottom, the dashboard as a pinned first screen and notes that scroll over the picture, made from the same elements moved, not from a second set. The picture follows what the device can do (`pickLevel`): a finger as the main pointer, or at most 4 threads or 4 GB reported, gives `lighter` (1.5 canvas pixels a point, 5-piece trails, answers every 2 seconds); the page counts the pictures it really draws and steps down once to `lightest` (1 pixel, no trails, every second frame while the page runs fast) after two 3-second windows under 27 a second. The user-agent string is read by nothing. Every level draws every object, so every count means the same on every device, and the words that depend on the interval are composed from the level. Where no picture can start, or the address asks, 14 photographs of the page's own picture stand in (`src/still/still.ts`, made by `tools/capture-stills.mjs`, with the instant recorded and said on the first screen); the numbers stay live. With JavaScript off the page itself holds the first still picture and one sentence without a number. The phone's first rules are in `public/phone.css`, which only a window they apply to asks for; the rest sit at the end of each part's own sheet and arrive with it.

**Alternatives.** Draw fewer objects on a phone: it would make "drawn" mean two things in three sentences, two colour keys and the dial. Decide by the user-agent string: it names a product, not a capability, and a tablet with a trackpad or a phone with a mouse would be guessed wrong. A second `GlobeScene` for the still pictures, as section 8 of `interfaces.md` sketched: the page already ran with no scene, so a stand-in scene would have been a second place to keep every member in step for no gain. Put the phone's rules in the page's first sheet: every desk would pay for them before its first picture. `dvh` for the pinned blocks: the layout would shift each time the browser's bar moves. Drag the globe with a finger: a drag must scroll the page.

**Consequences.** The first script grew by the level's rules, the fitting and the stills' wiring, and the page's own file by a three-line script and the no-script block: `evidence/first-paint/report.md` has the bytes before the points and the times after it. To keep the Earth inside its limit with that growth the canvas's fade-in was shortened from 450 to 400 milliseconds; the measure's own definition, the Earth counted from when it is fully shown, is unchanged, and the result still has little margin. A desk that is made as narrow as a phone gets the phone's sheet a moment late. Everything here was seen in Chrome's emulation of a phone on one machine (`docs/phone.md`): nothing has been run on a real phone, in another engine, or with a slowed graphics processor. The Earth's large pictures are not made smaller for the lighter picture. Not done: a picked object's phone layout at the questions has no end-to-end test; a WebGL context lost after the start is not handled.

## 54. On a phone the notes pass under the name on its own ground, a long SQL text scrolls in its own box, and a picked object is never under its own sentence (completes decision 53)

**Context.** A review of the phone layout in an emulated phone found four things. The dashboard's notes were printed above and through the name's row as they scrolled up. The real SQL texts, 11 to 21 lines, pushed an answer's buttons up until the Earth was fitted into 61 px, and on a 360 by 780 window ran through the credit and off a pinned screen. The first screen's words were still at two thirds of their strength when the first note reached them. An object picked high in the picture lay under its own sentence.

**Choice.** The root element is given `notes-under` while any note is under the name's row, and the row's dark ground, which the foot already used, is shown for it and for `notes-up`. The first screen's words give way from the top edge of the notes' block, not from the first note. The SQL's text is a scrolling box of at most 38 percent of the small viewport that also gives way inside the answer's column, so the engine's line is always above the credit; while it is open the Earth keeps the place the answer gave it and the place's label is not shown. `sentencePlace` in `src/scene/picking.ts` sends a picked object's sentence to the bottom of the pinned picture while the ring is within 26 px of it, and brings it back when the ring is 70 px clear. With JavaScript off, a style rule in the `noscript` block takes the story's words out of the page, since they would stand there with empty numbers. Where there is no picture, an answer's line now names the objects its totals are of, as the line beside a picture does. The questions' block takes a finger as the picture does (`touch-action: pan-y pinch-zoom`).

**Alternatives.** Fit the Earth to the room the SQL leaves: that is what made it a dot. `overscroll-behavior: contain` on the SQL's box: the page keeps the rule that no sheet sets it. Shorten the SQL texts: they are the files' own text, shown as they are run. Move the phone's wiring out of the first script to win back first-paint margin: a larger change to the first script than these fixes should carry; not done.

**Consequences.** The index page grew by one style rule inside `noscript` and the first script by a few lines; `evidence/first-paint` has the times after it. `tools/measure-phone-frames.mjs` scrolls the page twice, the second time with a longer and quicker drag, and names every case under the target. The first-paint reports call the number of element sets by its name. Not done: the first pick of a visit still takes one long frame; scrolling by touch with the processor slowed six times is at or under the target and was not profiled; the still pictures were not looked at in windows that are not 16 to 10; the foot's line about when the still pictures were made keeps its approved wording though the 14 pictures were made over about half a minute.

## 55. A browser renews the orbit data for itself, once in six hours at most, into the places the snapshot's objects already hold (replaces the sentence of decision 1 that says the request is not sent)

**Context.** The page was required to draw from its bundled snapshot first and then to ask the publisher for newer orbit data: at most once in six hours for a visitor, in CSV, with no retry, any failure ending the attempt for that visit, and the date of the data shown. The rule was written and tested and no code sent the request, so every position came from the shipped data however old it was. The publisher allows one download per data update for each network address, answers a repeat with a refusal, blocks an address that keeps asking, sends no cache headers with its element sets, and discourages downloading everything. The first picture has about 35 milliseconds of margin against its declared limit.

**Choice.** Nothing of the refresh is loaded or run before the first points are drawn and the first picture has settled; its script arrives through a dynamic import when the browser is next idle. A worker of its own then does the work (`src/data/refresh.worker.ts`, the order of events in `src/data/live-refresh.ts`, every rule in `src/core/refresh.ts`). It reads one IndexedDB record and, in the same transaction, stores the time of a new round when one may be asked for: no stored round, or one that began six hours ago or more. A stored round younger than that with its data is used and nothing is requested. A round asks the three documented queries the snapshot was built from, one after another, each once. Any status other than 200, any request that does not complete, and any body that is not the expected CSV (the seventeen column names exactly, every row with seventeen fields, a whole catalogue number and an epoch in the one fixed form, and between half and twice the rows of the snapshot's file of that query) ends the round: no retry, no later attempt in the visit, and, because the time was stored first, none on a reload within six hours. What had arrived is not used. Three whole answers are stored as fetched, reduced to one element set for each object by the pipeline's duplicate rule, stated a second time in `src/core` and held to the SQL by a shared list of cases and by the snapshot's own raw files, and handed to the orbit worker. The worker joins them by catalogue number to the objects it already holds and replaces their records in place: an object the new data does not hold, or holds unusably, is from then on not placed; an object the snapshot does not draw is counted and not drawn. The page's credit and the foot's credit state the date of the element sets in use from one function. `data=snapshot` in the address turns all of it off; without a parameter it is on only for a built page on a public address, and off in the development server and on the loopback address unless `data=live` asks for it.

**Alternatives.**

- Fetch and read on the page's own thread: no third worker, but reading and checking four megabytes of text holds up pictures for tens of milliseconds. Fetch inside the orbit worker: one worker fewer, but its answers are matched to requests by their order, and a refresh that takes seconds would either block the once-a-second answers or break that order.
- Rebuild the worker's arrays in the order of the new data, adding the objects the catalogue knows: more objects could be drawn, but every part that holds an array by object (the picture's classes and colours, the story's counts, the dashboard, the questions' lights, a picked object) would have to be rebuilt in the same instant, and what an added object is would come from a catalogue row written before it had an element set. Keeping the snapshot's places makes the change invisible to all of them and keeps the picture, the scroll and a picked object as they are.
- The Cache API: made for answers kept under their addresses, with no place for the time of a round that failed. `localStorage`: too small for the texts and not usable from a worker. One IndexedDB record holds the time and the texts, is written whole or not at all, and lets the reading and the claiming of a round be one transaction, which is what stops two tabs from each making a round.
- Store the merged element sets, not the three texts: a third of the size, but what is stored would no longer be exactly what the publisher sent, and a change of the duplicate rule would not apply to it.
- Keep an older stored round when a new one fails, since it is still newer than the snapshot: fresher positions for that visitor, but a second rule about which of three dates is in use and when a stored round stops being trusted. Not done.
- Drop an unreadable row and use the rest, as the pipeline does: the pipeline's dropped rows are counted and read by a person; in a browser nobody reads them, so a body that is not entirely as expected is refused whole.
- On by default everywhere, with a parameter to turn it off in each test and tool: every existing test, capture and measurement would have to carry the parameter, and one that forgot it would send real requests from a developer's network address, which the publisher counts and may block. Off on the loopback address makes forgetting harmless.
- Ask the publisher whether one data update has happened before asking for data: the element queries send no cache headers, so there is nothing cheaper to ask.

**Consequences.** A visitor whose round succeeds sees positions from element sets a few hours old at most, and the page says so. The costs:

- No request has been sent to the publisher by this code, by decision: every test answers the three addresses from the repository's raw files with a few rows changed. The saved headers of the two name searches allow a browser to read them; those of the active group, downloaded without an origin, do not say. If a browser may not read one of the three, every round ends there and every visitor stays on the snapshot, which is the state before this decision.
- Visitors behind one network address share the publisher's allowance, so in an office or on a campus the second visitor within a data update is refused and waits six hours. A deployment with many visitors sends the publisher up to three requests for each of them every six hours; the publisher has not been asked whether it welcomes that.
- Only objects the snapshot draws are drawn. An object catalogued after the snapshot, or one that gained an element set since, is counted and not drawn, and what each object is stays as the snapshot recorded it. The catalogue's figures and the questions' answers keep the snapshot's date.
- A browser whose storage cannot be used never refreshes. A stored round older than six hours is never used.
- The name and the period in the sentence about one object still come from the snapshot's element sets.
- The browser stores about four megabytes of public text for each visitor whose round succeeded. This is the first thing the site stores; `conventions.md` and the project's `README.md` now say exactly what it is.
- The orbit worker's script, which the first picture waits for, grew by the join; the page's first script grew by the wiring. `evidence/first-paint` has to be measured again before its figures are quoted.
- The contract changed in three places together: `OrbitRequest` gained `reload`, `OrbitResponse` gained `reloaded`, and `OrbitFailure` gained `withdrawn` (`interfaces.md`, section 4). The dashboard gained `dataChanged`, so that an object that moved with its data is not reported as a rise or a set.

## 56. The main page ends in three lines and one link, and everything else that explains a number is a second page of plain text written at build time (replaces the foot of decisions 48 and 51)

**Context.** The main page ended in two long sections: "How we know it is right" as three columns of full sentences with their evidence files, and "How these numbers are counted" as thirteen paragraphs rewritten every second from the counts of that second. Together they were several windows of small type under a page whose every screen is one sentence. A reader who wanted the proof had to find three figures in three paragraphs; a reader who wanted a rule had to scroll past the proof. The page had no place that could be read without its script, and nothing stated what the frame-rate and first-paint measurements were taken on except the repository. The first picture has about 35 milliseconds of margin against its declared limit.

**Choice.** The foot of the main page is one window tall and holds: the heading; three lines, each a figure and the one sentence it begins (`proofSummary` in `src/core/proof-words.ts`: the cases that pass out of all with the misses counted, the days of the station comparison out of three with "not complete" until all are counted and the largest difference, the rows unaccounted for with whether two runs gave identical output); one link to the method page; a short credit with the date of the orbit data in use; and the line that says what the device is showing. It is still built by a script that arrives after the first picture.

`method.html` is a second entry of the build with no script. Its text is written into the file when the site is built, by `src/method/method-html.ts` from the sentences of `src/core`: the three subjects in full, the rules, what was measured and on what, every evidence file, and the sources with their terms. `tools/write-proof.mjs` writes a second file for it, `src/generated/method.json`, from the snapshot, the evidence of the measurements, the record of downloads and the installed packages, and its `--check` holds both generated files to their sources.

A page written at build time cannot count this second. Where a paragraph stated a count of this second it now states the count of the bundled data, taken by the same counting functions with every object of the orbit file as placed, and names the day of that data; a note above the rules says whose counts they are. The count of what is above the observer has no such figure and is not stated there.

**Alternatives.**

- Keep the long foot and fold it behind a control: the page would stay as long for a reader who opens it, and nothing would be readable without the script.
- Build the method page in the browser from the same script as the foot, so its counts are this second's: it would load the orbit worker and the element sets, or else state no counts at all, and would be blank with JavaScript off. Its subject is rules and evidence, which do not change between two seconds.
- Compose the method page's text by hand in HTML: no script at build time, but every figure in it would be typed, which the project does not allow.
- Link the method page's style sheet to the main page's sheet, to share the colours by reference: both pages would then load a common file, the main page would ask for two style sheets before its first picture, and that picture has no margin to spare. The method page's sheet takes the typefaces by importing the main page's font sheet into its own text and states eight values the main page states; a unit test holds each equal to the main page's.
- Put the measurement results into `proof.json`: one generated file, but the main page's foot would carry figures it never shows.
- Leave the first-paint and frame-rate results to the repository's README: a visitor of the site would have no way to see what they were measured on.

**Consequences.**

- The main page's first load is unchanged in what it asks for: one style sheet, one script, the orbit worker. `index.html` grew by one paragraph inside `noscript`, the link to the method page, which is the one thing a browser without JavaScript can now read further. The foot's own script and style sheet are smaller.
- The page's length changed, so every stretch after the questions is measured from a shorter end. At a desk's sizes the whole foot is on screen at the page's end and its text never reaches the name's row; on a phone it can be taller than the window, and the name's row then stands on its own ground as before.
- The foot takes the pointer over its whole window, so the picture cannot be dragged there. Its two links take focus only while the foot is on screen, as the dashboard's and the questions' controls do on theirs; a reader who moves by Tab alone scrolls to the foot first.
- The method page's counts are as old as the bundled data and say so. After a new snapshot, a new measurement or any new evidence file, `node tools/write-proof.mjs` must be run again and the site built; `npm run check` stops until then, because the list of evidence files is part of the generated file.
- What the method page says of the questions' database is the engine and version of the measurement in `evidence/database-choice/`; an end-to-end test holds it to what a browser builds.
- What it says of the refresh is the rule's two constants in words. It does not know whether a reader's own page has fetched newer data.
- The questions no longer tell the foot of their database: `AskHost.opened` and `Foot.setDatabase` are gone (`interfaces.md`, section 11).
- `evidence/first-paint` and `evidence/frame-rate` were measured on the page with the long foot. The frame-rate measure has a case at rest on the foot and a scroll to it; both are to be measured again before their figures are quoted for this page.
- Seen only in Chrome, at a desk's sizes and in windows as wide as a phone; the print style has been looked at as a picture of the print media rules, not on paper.

## 57. A round that fails keeps what an earlier round brought, a redirect ends a round, a body must end whole and hold eight tenths of the snapshot's rows, and a private address does not refresh (amends decision 55)

**Context.** Decision 55 built the refresh with four gaps. A redirect was followed by the browser before the page saw any status, so one answer could cost the publisher several requests where the rule is one. A round that began overwrote the texts of the round before it, so a browser holding orbit data seven hours old that was then refused fell back to the bundled data of the snapshot's day, although the publisher refuses a second request inside one of its updates and updates only two or three times a day. A body cut at the end of a row, or inside its last field, read as a whole file as long as it kept half the snapshot's rows. And a built page served from a private network address, as when a phone on the same network is given the page, would have asked the publisher for real. A picked object that left the data kept its sentence, which was then never computed again, and its path was asked for and failed once a second.

**Choice.**

- Every request is sent with the options of `REQUEST_OPTIONS` in `src/core/refresh.ts`, which now state that a redirect is an error. A redirect therefore ends the round as a request that did not complete, after one request.
- The stored record gains `filesAtMs`, the time of the round that brought its texts. A round that begins stores its own time and leaves the texts and their time in place; only a round that succeeds replaces them. When a round fails, and while a failed round is waited out, the page uses the texts the browser holds, if they are newer than the snapshot's own orbit data and not dated in the future (`storedDataUsable`), and states their age and then their day. No request is added: the plan of when to ask is unchanged.
- A body must end with a line ending, and must hold at least eight tenths of the rows of the snapshot's file of the same query (`PLAUSIBLE_ROWS`).
- With no parameter in the address a page refreshes only on a public address: `isPrivateHost` adds the private ranges of IPv4, the unspecified address and names ending in `.localhost` to the loopback address.
- An object can be picked, and stays picked, only while the orbit worker places it (`canBePicked`). One that is no longer placed is let go exactly as "Clear" lets it go, and a shortcut whose object has no position is disabled and says so in its title. A path that was asked for just before the data changed and fails because its object has left is not told as a fault: a failed path waits for the worker's next answer and is told only if the object is still placed in it.

**Alternatives.**

- Follow redirects and count them: the browser does not report them to the page before it has followed them.
- Keep falling back to the snapshot after a failed round, as decision 55 chose: one rule fewer about which date is in use, at the cost that the visitors most likely to be refused, those who come back after the interval and before the publisher's next update, see the oldest data the page has.
- Use kept texts only up to some age: a second constant with no reason for its value. Texts newer than the snapshot are better than the snapshot at any age, and the page states their date.
- Require the row count of the snapshot within a few percent: a body cut between two rows would nearly always be caught, but the catalogue moves by more than that between a snapshot and a visit months later, and every visitor would then be refused.
- Say in the sentence that the picked object is no longer in the data: a sentence for a state that lasts until the reader picks again, where letting go is what every other way of leaving a pick already does.

**Consequences.**

- The browser stores three fields instead of two. Storage still holds only public texts and two times.
- A browser the publisher keeps refusing computes from data that grows older without limit until a round succeeds or a newer snapshot is shipped. The date on the page is the only sign of it.
- Texts older than the shipped snapshot are dropped at the next round, and are not used before it.
- A redirect has not been seen in a test: the test tool cannot answer a request with one. That it ends the round is held by a unit test of the options and of the worker's one call, not by a browser.
- A body cut exactly between two rows that keeps eight tenths of the rows is still taken for whole. A query that lost more than a fifth of its objects since the snapshot is refused until a new snapshot is made; none of the three is expected to.
- A site served on a private network for its own users never refreshes unless its address carries `data=live`.
- A reader whose picked object leaves the data sees the sentence and the ring go, and a followed view come home, without a word of why; the disabled shortcut's title is the only statement of it.

## 58. The foot says which picture a device is shown in two short sentences, and what is lighter in it is a paragraph of the method page (amends decision 56)

**Context.** The foot's last line said, for a lighter picture, everything that is lighter in it and what the page had measured of itself. Every touch device is shown the lighter picture, so every phone had that paragraph: about ten lines, longer than the three lines and the link above it together, and at 390 by 844 the foot was taller than the window, where decision 56 made it one window tall.

**Choice.** `deviceLine` states the picture and why it was chosen, and that every object with a position is still drawn and counted: two sentences. What is lighter is `lighterParagraph` in `src/core/method-words.ts`, the fourteenth paragraph of the method page's rules, composed from the settings of `src/core/device-level.ts`: which devices are shown the lighter picture, the pixel ratio, the trails, the interval, the target, when the page steps down and what the lightest picture is. The sentences for the full picture and for still pictures are unchanged.

**Alternatives.** Keep the paragraph and fold it behind a control: one more control on a screen that has two links. Drop the reason as well: the reason is what tells a reader on a laptop with a touch screen why the picture differs.

**Consequences.**

- The foot no longer states what the page measured itself drawing. `probe.render.measuredRate` still holds it for a test, and `data-render` on the root element still names the level.
- The method page states the settings of the levels, not what a reader's own device is shown; the foot states that.
- The method page's publishers' lines now name the record of downloads, `data/raw/PROVENANCE.md`, where the files a publisher's terms speak of are listed, and its paragraph on the space station says that its times may come from newer orbit data.
- An end-to-end test holds the foot to the window's height at both phone sizes.

## 59. First paint measured with the refresh and the short foot: the points miss their limit with gzip, and the page was not changed for it

**Context.** Decisions 55 and 56 left `evidence/first-paint` and `evidence/frame-rate` describing the page before them. Both were measured again on the built page: 730 bytes more are sent before the points with gzip at level 6 (the wiring of the refresh in the first script, the join in the orbit worker, one paragraph in the page's own file), which is about four milliseconds at the throttled speed.

**What was found.** In a desktop window, with gzip as a host applies it, the points moved after 9,943, 9,952 and 10,063 milliseconds: the slowest run is 63 over the limit of 10,000, so the case is a miss. The Earth was fully shown after 2,981 at its slowest, inside 3,000. With gzip at level 9 the points were inside by 3 milliseconds, and with brotli by more than a second. In a window the size of a phone's with the lighter picture, both limits are missed with gzip at either level, the Earth by 23 and 3 milliseconds and the points by 76 and 29, and both are met with brotli. The measurement before this one, taken a day earlier on the page without the refresh, had every compressed case inside its limits.

To tell the change from the day, the page as it was before decisions 55 and 56 was built again and measured in the same hour by the same script: its points came after 10,057 milliseconds at the middle run and 10,071 at the slowest with gzip at level 6, later than the page with the refresh in either of its two measurements of that hour (9,952 and 9,927 at the middle run). Those trial reports were not kept. Between the two days the installed Chrome had gone from 158.0.8127.89 to 158.0.8127.108. So the two changes are not what moved the points; what the measuring machine and its browser give on a day is, by two or three tenths of a second, which is more than the margin ever was.

**Choice.** The measurement is kept as it was taken, with its miss, and the README, the method page and this documentation state it. Nothing was taken out of the first script to win the time back, and the measurement was not repeated until it passed.

**Alternatives.** Keep the earlier evidence, which passes: it describes a page that is no longer the one built. Repeat the measurement and keep a run that passes: a second run of the same build in that hour did pass, at 9,961 milliseconds, and choosing between two runs by their result is not measuring. Change the limit: a tolerance is not changed after the measurement.

**Consequences.**

- The declared first-paint measure is not met with gzip in the kept evidence. It is met with brotli in both windows, so the deployment needs a host that serves brotli (`README.md`, section 8 of `docs/README.md`).
- The desktop frame rate was measured again with the short foot: 59.4 to 60.1 pictures a second in every case of three runs, the longest frame 33.5 milliseconds, met (`evidence/frame-rate/desktop.md`). The frame rate of the lighter picture (`evidence/phone/frame-rate.md`) was not measured again and still describes the page with the long foot.
- The way to margin with gzip is still the one decision 54 named and did not take: fewer bytes in the first script.

## 60. The hosted workflow runs on Linux only, and leaves out the end-to-end tests that draw the globe

**Context.** The first run of the workflow on hosted runners (4 December 2026) ran `npm run check` on Linux and on Windows, once for the push and once for the pull request. On Linux every step before the end-to-end tests passed, including the pipeline's comparison of a fresh build with the shipped snapshot; of the 165 end-to-end tests 130 passed and 35 failed after 36 minutes. The 35 draw the globe, and a hosted runner has no graphics processor, so the picture is computed by the processor alone. On Windows both runs were still going after three hours and were cancelled. The workflow had no time limit.

**Choice.** The workflow runs `npm run check:hosted` on Linux only, for a pull request and for a push to `main`, with a limit of 20 minutes and a newer run cancelling an older one of the same branch. `check:hosted` is typecheck, lint, the README figures, the unit tests, the pipeline tests, the pipeline check, the repeatability check, the verification tests, the build, and the end-to-end tests of the method page, which has no script and draws nothing. `npm run check`, with every end-to-end test, stays the check a development machine with a graphics processor must pass before a change is published.

**Alternatives weighed.** Keep Windows: the development machine is Windows and already passes; a second Windows run adds cost and no new evidence. Keep every end-to-end test with longer limits: the run was slow and unsteady without a graphics processor, and a check that fails for the runner's reasons teaches nothing about the change. Run a chosen handful of globe tests: which ones pass there was not stable enough to choose from one run.

**Consequences.**

- A green workflow no longer means every test passed on a hosted runner. It means the code, the data pipeline and the orbit model pass on a second operating system, and the page builds. The picture, the scroll, picking and the phone layout have evidence from one development machine only; the README says so.
- The repeatability check now also runs on Linux, which the first workflow did not do.
- Nothing runs on a hosted Windows runner.

## 61. The first points wait for the orbit columns alone, the names follow in a second file, and the page itself asks for the small pictures of the Earth (replaces the file of decision 32 and what decision 59 concluded about gzip)

**Context.** Decision 59 kept a first-paint measurement that missed with gzip as a host applies it: the points by 63 milliseconds in a desktop window, and the Earth and the points by up to 76 in a window the size of a phone's. The host that will serve the page compresses with gzip, so "use brotli" was not an answer. Two things stood before the first picture that it did not need. The element file of decision 32 held all seventeen columns of every row, and the points are computed from twelve of them; the other five, the names among them, were 209,828 bytes of the 1,327,103 the file took with gzip at level 6. And the two small pictures of the Earth were asked for by the script, so they began only after the script had arrived and run.

**Choice.** The pipeline no longer writes `elements.columns.txt`. It writes `elements.orbit.txt`, the twelve columns an orbit is computed from with the catalogue number, and `elements.other.txt`, the other five. Both are in the form of decision 32, every field the publisher's own text; they share no column and together rebuild `elements.csv`, which stays the canonical file, character for character. The first picture loads the first file only. The worker rebuilds a CSV text from it with the five other columns empty and reads it with the same reader; the records, the model's own state and every position are the same as from `elements.csv`, bit for bit, and a test holds that. The second file is asked for after the first points, once `drawn.csv` has arrived or failed, as the names are needed only by the dashboard and by the touch of the questions' globe.

Nothing in the second file says which row is which, so before a name is read the page holds both files to each other and to the SHA-256 that `meta.json` lists for each (`checkElementFiles` in `src/data/element-facts.ts`). Two files of different snapshots, which a publication between the two requests or a cache could hand the page, are then never read together, even when they hold equally many rows.

When the names do not arrive, or arrive as another file than the manifest lists, the outcome is one and is said once, to the console and to the probe: the page stays live, the story and the foot are written, the questions are written without a globe to touch, and the dashboard is not written, because its sentences name single objects. On the direct address of the dashboard the story is not on the page, so the reader then has the globe, the questions and the foot, and no dashboard. This is the stated outcome decision 36 asks for; like a missing `drawn.csv` it has no words on the page.

`index.html` asks for the two small pictures of the Earth with preload links, so they travel beside the first script and not after it, and the script asks for the orbit columns before it sets the picture up.

The schema version of the snapshot is raised to 2, as section 2.7 of `interfaces.md` requires when a file is removed. The measuring tool counts `elements.other.txt` among what follows the points, and refuses to state the bytes before the points if the browser's own record shows that it, `drawn.csv` or a large picture was asked for before them.

**Alternatives weighed.** Keep one file and require brotli: the host serves gzip. Repeat the catalogue number in the second file, so a name could be matched by number: more bytes in that file, the two files would share a column, and a matching number does not show that two files are of one snapshot either; the comparison with the manifest does. Mount the dashboard without names and write a catalogue number where a name would stand: new sentences nobody has read, for a state that should be rare. Preload the element file as well: it is the largest thing on the line and already asked for as early as the script can; a preload would make it compete with the script itself. Fewer bytes in the first script, the way decision 54 and decision 59 named: still open, and no longer needed for the measure.

**Consequences.**

- The declared first-paint measure is met with gzip as a host applies it in the kept evidence, in both windows: `evidence/first-paint/report.md` (the Earth fully shown at 2,555 milliseconds and the points at 8,635 at the slowest of three runs) and `evidence/first-paint/phone.md` (2,615 and 8,699). 1,436,248 bytes are sent before the points with gzip at level 6, against 1,644,964 before. The sentences of decision 59 that the measure is not met with gzip and that the deployment needs brotli no longer hold; a host that compresses `.txt` files with gzip is enough.
- Five trial measurements of this change were looked at before the kept one, each written to a folder that is not evidence, and at least one earlier report was overwritten there. Four were inside both limits. One, in a desktop window, had the Earth fully shown at 3,015 milliseconds, 15 outside its limit; which build it measured was not recorded, and it may have been one without the preload. The kept measurement was taken once, after the full check had passed on that build, and was not repeated; the documents, the evidence and the generated figures were written afterwards, the check was run again, and the build made then was not measured. The margin for the Earth is about four tenths of a second on one machine; decision 59 found that a day can move a result by two or three tenths.
- The snapshot is eleven files. `elements.orbit.txt` is 3,289,915 bytes and `elements.other.txt` 1,060,239; with gzip at level 6 they are 1,117,275 and 210,192.
- The questions and the dashboard are written only once the request for the names has ended, one way or the other. A request that neither ends nor fails holds both back and says nothing; no test covers a connection that stalls for ever.
- The page hashes about four megabytes of text once, after the first points. Where the browser offers no digest, on a page not served over a secure connection, only the columns and the row counts are compared.
- Where no picture is drawn (no WebGL, or the still pictures), the two small pictures of the Earth are downloaded and not used, as they were before; the page now commits to them before its script can know.
- After a live refresh the names are still the snapshot's, as before: the refresh replaces orbits, object by object.
- The frame rate was not measured again: nothing drawn each frame was changed. `evidence/clean-copy/report.json` still describes the snapshot before this change, with `elements.columns.txt`; it is written by a run that installs from the package registries and was not taken again here. (Added later: the report was taken again on 4 December 2026 (UTC) and now describes the split files.)

## 62. The observer's mark is drawn whole or not at all

**Context.** The mark at the place observed from is a ring with a dot: one point of the picture, 20 pixels across, that faces the camera, with its centre lifted 0.3 percent of the Earth's radius off the ground (`OBSERVER_MARKER` in `src/scene/constants.ts`). It was tested against the Earth pixel by pixel, and every pixel of it has the depth of its centre. The mark is therefore a flat disc, and the ground under it is round. Where the camera does not stand over the place, and one pixel covers many kilometres, the ground on the side of the disc towards the middle of the Earth's disc is nearer the camera than the disc is, and the ring was not drawn there. It showed as an open ring at the junk, beside the questions and in a window the size of a phone's; it was whole where the camera stands over the place and in the close window of the first screen at a desk.

**Choice.** The mark is no longer tested against the ground. It is drawn last, over the Earth, whole. Whether it is drawn at all is decided once for each picture, in `render`: it is not drawn while the Earth stands between the camera and the observer's place, by `hiddenByEarth` in `src/scene/projection.ts`. That is the rule the place's label is already hidden by, and it is asked about the same place, so the mark and its label leave and return together. No size, colour or lift of the mark is changed.

**Alternatives weighed.** A larger lift: the ground rises through any lift near the Earth's edge, and a lift large enough for the whole-Earth views would stand the mark visibly off its place in the close window. Test only the centre in the vertex program and move the point out of the picture: the same result, with the rule written a second time in the shader's language, where no unit test reaches it. Draw the ring as a figure lying on the ground: it would be seen as an ellipse at a slant and would no longer keep its size on the screen, which the settled picture does.

**Consequences.**

- The ring is closed in every view in which the place is in front of the Earth. `tests/e2e/place-mark.spec.ts` reads the picture at the junk, beside the questions and on the first screen of a phone-sized window, and holds that the dot and sixteen directions of the ring are drawn. Beside the questions it then turns the Earth until the place is on the far side and holds that nothing of the mark is drawn.
- At the Earth's edge the mark now goes in one picture, whole, where it used to be eaten away over a few degrees.
- The two edits that break this were each made once and seen to fail that test: with the test against the ground put back, the ring is open in all three views; without the rule of the far side, the dot is drawn through the Earth. Neither is an entry of `tools/rule-breaks.json`, so the kept report of that list does not cover them.
- The pictures of the walkthrough and of the README were taken again. So were the 14 still pictures in `public/stills/`, shown where the moving picture cannot be drawn, with `node tools/capture-stills.mjs`: they are photographs of the picture, and those of the tall shape that look at the place at a slant showed the ring open. They are of another instant now, so the sky in them and the time the first screen's small line states for them are those of the new record, `public/stills/stills.json`.

## 63. The site is published on GitHub Pages by a workflow, from a public repository (replaces, in decision 60, the check of a push to `main`)

**Context.** The site is static files and needs a host that costs nothing and compresses text. Decision 61 brought the declared first-paint measure inside its limits with gzip as a host applies it: the Earth by 445 milliseconds at the slowest of three runs, on one machine (`evidence/first-paint/report.md`). GitHub Pages is a free static host for a public repository and, by its publisher's account, serves text files with gzip; that it does so for each file of this site is not shown (see the consequences). Until this decision `src/core/published.ts` held no address, so the page linked no evidence file and carried no address of a link-preview picture.

**Choice.** `.github/workflows/deploy.yml` publishes the site at `https://lejie710.github.io/constellation/` on every push to `main`, and when it is started by hand from `main`; its job does not run for any other branch. One job on a hosted Linux runner installs from the lockfiles, runs `npm run check:hosted`, and uploads the `dist/` folder that check built and tested, which GitHub Pages then serves. A failing check ends the run before anything is uploaded. The two addresses of `src/core/published.ts` are set: the site's own, and `https://github.com/lejie710/constellation/blob/main/`, under which a file of the repository is read. `.github/workflows/check.yml` now runs for a pull request only: the deployment runs the same check on `main`, so a push to `main` is checked once and not twice. The repository's Pages source is set to "GitHub Actions" by hand in its settings, and the site is taken down there (`README.md` of this folder, section 8).

**Alternatives weighed.** A host that serves brotli, publishing from a private repository: brotli has the larger margin in the kept measurement, and the repository could stay private; it needs a new account with another company and that company's access to the repository. Not taken, because gzip meets the measure and the page's claim is that its working can be read, which a public repository serves. Keep `check.yml` on a push to `main` beside the deployment: the same commands twice for every merge. Have the deployment wait for `check.yml` and use its result: two workflows tied together by an event, to save a check of a few minutes. A build step of its own after the check: the folder published would then not be the folder the tests ran against.

**Consequences.**

- Every evidence file named on the method page is a link to that file in the repository, and both pages carry the tags of the link-preview picture with whole addresses (`chrome.md`, sections 4 and 5). The links name the `main` branch, so a file moved there is a broken link on the site until the next deployment.
- The repository must be public: the free host serves only from a public one, and the evidence links can be read only there. The two addresses carry the name of the account that publishes the site; `conventions.md`, section 1, names them as the one exception to its rule.
- The margin is gzip's: 445 milliseconds for the Earth, on one machine, where decision 61 records measurements of the same page that differed by two or three tenths of a second. Nothing has been measured on the published address, and that the host compresses every file the first paint waits for, `data/elements.orbit.txt` among them, is not shown.
- What is published has passed the checks that need no graphics processor, on Linux. The end-to-end tests that draw the globe are not run before a deployment (decision 60); they are run by `npm run check` on a development machine before a change is merged, and nothing in the workflow holds that they were.
- Each of the two pages' own files grew by the six tags of the link-preview picture, which arrive before the first picture. The first-paint measurement and the bytes it states were not taken again after this change.
- The first visits from the published address will be the first requests for newer orbit data sent to the publisher itself; `data.md`, section 8, says what the page does with each answer or refusal.
- The link-preview picture, `public/card.png`, is the one made on 2 December 2026 and was not taken again: it was drawn before decision 62, so the mark at the observer's place, about ten pixels wide in it, has its ring open. `NOTICE.md` states its size and SHA-256. No tool of this repository makes the card.
- When this decision was written the workflow had not run. No deployment, no visit to the published address and no measurement there is claimed anywhere in this repository.

## 64. First paint measured on the published site: the Earth misses its limit by 340 milliseconds, and the limit is not moved (replaces what decisions 61 and 63 say of the published address)

**Context.** Decision 63 published the site on GitHub Pages and left two things unshown: a measurement at the published address, and whether the host compresses the file the first points wait for. The site has been published at `https://lejie710.github.io/constellation/` since 6 December 2026. The same day `tools/measure-first-paint.mjs` was given a mode, `--live`, that builds and serves nothing: it loads the published site from its own host with a cold cache, three times on the throttled connection and three times unthrottled, and writes `evidence/first-paint/live.md` and `live.json`. The limits are the ones written down before any first-paint measurement: throttled, the Earth fully shown within 3,000 milliseconds and the points moving within 10,000; unthrottled, the points within 3,000. A case is judged by its slowest run. The browser was started so that it could find no host but the site's own, so that the page's refresh could not reach the publisher of the orbit data during a measurement. No request to another host was seen from the page itself. The tool as it ran watched the page's own requests only, and the request for newer orbit data is made by a worker, so whether the worker tried was not seen. The tool has since been changed to watch the requests of the workers as well and to end as an error if another host answers; the measurement was not taken again.

**What was found.** The host answered with gzip for `data/elements.orbit.txt` and declared 1,464,807 bytes for what it sent before the points, against 1,436,248 when the same site was served locally with gzip at level 6. Throttled, the Earth was fully shown after 3,009, 3,057 and 3,340 milliseconds: every run is outside 3,000 and the slowest by 340, so the case is a miss. The points moved after 9,480, 9,679 and 9,702 milliseconds, inside 10,000 by 298 at the slowest. Unthrottled, the points moved after 2,206 milliseconds at the slowest, inside 3,000. In the local measurement of decision 61 (2,555 and 8,635 milliseconds) the site was served by the measuring machine itself, so the throttle's 150 milliseconds were the whole delay of a request. From the published host the machine's real connection lies under the throttle and adds its own delay: the sentence, painted after 640 milliseconds at the middle run locally, was painted after 1,188 there.

**Choice.** The measurement is kept as it was taken, with its miss, and the README and this documentation state it: on the published site the declared first-paint measure is not met for the Earth. The limit stays 3,000 milliseconds. The page was not changed to win the time back, and the measurement was not repeated until it passed. The local measurement stays in the evidence and stays true as what it is, the built site served on `127.0.0.1`.

**Alternatives weighed.** Move the limit to what the published site gives: a tolerance is not changed after its measurement. Judge the case by its middle run: that run, at 3,057 milliseconds, is outside as well, and the rule that a case is judged by its slowest run was written down first. Repeat the measurement at another hour and keep a run that passes: choosing between runs by their result is not measuring (decision 59). State the local measurement as the result and leave the published one out, since the real connection under the throttle makes the published case harsher than the local one: the measure is about what a visitor waits for, and the published site is what a visitor loads. Take bytes out of what stands before the Earth, or shorten the fade-in of the canvas again (decision 53): either may bring the Earth inside, neither was tried, and a changed page would have to be published and measured there again before anything could be said of it.

**Consequences.**

- The README's table of measures, its limits and section 9 of `README.md` of this folder state the miss on the published site first, and the local result as a local result. What decision 61 says of the measure being met holds for the local measurement only. What decision 63 says, that nothing has been measured on the published address and that the host's compression is not shown, no longer holds.
- The cost: the measure of what a visitor waits for is stated as missed on the one address a visitor uses, by 340 milliseconds of 3,000, and stays so until the page is made lighter before the Earth, published and measured there again.
- That the host compresses is shown for the element file by its answer. For the other files sent before the points it is shown only by the sum of their declared lengths, 28,559 bytes more than the local gzip at level 6; the encoding of each was not recorded one by one.
- The measurement was taken once, from one machine over its own connection, in a desktop window. Not measured on the published site: a window the size of a phone's with the lighter picture, a real slow connection, a real phone, a second machine, another day. A run on another day or network will differ.
- The method page is not changed. It states first paint as measured locally, from `evidence/first-paint/report.json` and `phone.json`, and does not state the measurement of the published site; its sentence that a host's own compression settings were not measured is true of the measurement it stands under and no longer of the project (`chrome.md`, section 7).
- `node tools/readme-figures.mjs` holds the README's figures of the published measurement to `evidence/first-paint/live.json`, as it holds the local ones to `report.json`.
- No request went to the publisher of the orbit data during the measurement, so whether the publisher answers a browser is still not shown.
- No file of this repository records a run of the workflow that publishes the site; that the site is served is shown by the measurement alone.

## 65. The second counted day of the station comparison is a miss, and the limit, the rule and the day stand (follows decision 42)

**Context.** The measure of the station comparison, as amended by decision 42: every sample within 10 km, at least 30 samples on each of 3 different days, 90 in all, each sample within 12 hours of the element set's epoch and not after a manoeuvre the trajectory file lists. One day was counted, 2026-12-02: 360 samples, the largest difference 3.71 km. The run of 2026-12-03 does not count (decision 42). On 2026-12-07 a run was made, and it counts as the second day: its trajectory file had not been used and its hours had not been covered. NASA's file had been created on 2026-12-04 at 21:27 UTC, 47.5 hours before the element set's epoch, and its header lists no event and no manoeuvre. Decision 42 is what makes such a day countable: under the first rule a file of that age gave no sample, and decision 42 named the cost then, that further from its creation time the file is a longer prediction and a difference found there says more about the two predictions together.

**What was found.** 360 samples: the smallest difference 3.31 km, the median 6.69 km, the largest 10.40 km, and 28 samples beyond 10 km. The file was 35.5 to 59.5 hours old at the samples; on 2026-12-02 it had been 19.5 to 43.5 hours old. The difference lies almost wholly along the orbit: 3.30 to 10.40 km along-track, within 0.30 km radially and within 0.51 km across. It rises through the day's 24 hours with a swing each orbit, from 3.42 km at the first sample to 10.35 km at the last, and the 28 are among the last 50 samples, where the file was 56.2 to 59.5 hours old and the element set 8.7 to 11.9 hours past its epoch. Over the file ages both counted days cover, 35.5 to 43.5 hours, the difference was 2.57 to 3.71 km on the first day and 3.31 to 6.71 km on the second. Within a day the file's age and the element set's age rise together, so the day does not show which of the two predictions had drifted, and nothing in the evidence shows or rules out a burn that the file did not list. The cause is not known.

**Choice.** The day stands as recorded and is reported as a miss. The measure asks for every sample within 10 km, so with 2 of 3 days counted it is a miss already, and it is stated so wherever the result is shown: not complete, 720 samples on counted days, 28 beyond the limit, the largest difference 10.40 km. The limit stays 10 km. The rule is not amended again. The day is not discarded, not taken again and not computed again with other inputs. A third day is still to be taken, by the procedure as it is written (`station.md`, section 4), to complete the count; it cannot turn the miss into a pass. No cause is stated, since the evidence shows none.

**Alternatives weighed.** Have waited for a fresher file before taking the day: the amended rule does not ask for it, decision 42 declined a rule under which the choice of day follows the publisher's timetable, and once the result is seen it is no longer a choice about waiting but about which result to keep. Discard the day, or count it as not a day: a run is left out only by the rules written before it (a file or hours an earlier counted day used, fewer than 30 samples, a held header), and none applies; leaving it out for its result is choosing between runs by their result (decision 59). Amend the measure again, with a limit on the file's age that the 28 samples fail: that is a figure chosen after the result and chosen to fit it, the second change to one measure, and decision 42 already refused to relax a second rule on the day its result was seen. Raise the limit above 10.40 km: a tolerance is not changed after its measurement. Call the miss NASA's, because the file was old: the evidence does not separate the file's drift from the element set's, so that would be an explanation the measurement does not give. Stop at two days, since the verdict is settled: the measure would then stay incomplete as well as missed, and the third day adds evidence either way.

**Consequences.**

- The README's table of measures, its limits and its numbers in full, section 9 of `README.md` of this folder, `architecture.md` and `station.md` state the miss. `node tools/readme-figures.mjs` holds the README's new figures to `src/generated/proof.json` and to the two counted days' evidence files.
- The page says it without a change to its code. `src/generated/proof.json` is written from the evidence by `tools/write-proof.mjs`, and the words for a counted sample beyond the limit before the measure is complete were already written and tested (`stationSummary` and `stationLine` in `src/core/proof-words.ts`): the foot's line ends "A miss already: 28 samples are further than the 10 km limit.", and the method page says "28 samples are further than the limit already, so this will be a miss."
- The cost: the project's one comparison of a computed position against another publisher's is a miss by its own declared limit, by 0.40 km at the largest sample, and stays one. What it shows of the site's chain is weaker than a pass would have been: on this day the difference is almost wholly along the orbit and grows through the day. That is the kind of difference an ageing prediction of a low orbit gives, and also the kind a fault that grows with time would give; the day cannot tell them apart. Its size, beyond the few kilometres the limit was reasoned from (`station.md`, section 2), is not explained. The amendment of decision 42 let a long prediction count, and this is where that was paid for.
- The picture of the foot in `WALKTHROUGH.md` was taken on 2026-12-05 and still reads "1 of 3 days". It was not taken again, because the tool that takes it takes all twelve pictures anew at the moment it runs; the walkthrough says so under the picture.
- Not done: no examination of the miss beyond reading the day's own evidence. The element set and NASA's file were not compared against a third source, and earlier or later element sets were not fetched.
