# Conventions

The rules for anyone who changes this repository. The project's claim is that every number on the page can be traced and checked; these rules are what keeps that true.

## 1. Language and what stays out

- Everything is in English: code, comments, tests, documentation, file names, commit messages.
- Write what was made and why. Do not write how the work was organised, reviewed or handed over, or who or what produced it.
- No employer or client is named anywhere, and no other repository or planning document of the project.
- No account name, no path of a particular machine and no address for electronic mail. The one exception is the project's own two public addresses, which carry the name of the account that publishes it: they are set in `src/core/published.ts` and written where a document says where the site is published.
- A date appears only where it is evidence: when a file was downloaded, when a measurement was taken.
- The site has no analytics, no cookies and no tracker. A visitor's location is used in the browser and is never sent or stored. The one thing the site stores in a browser is public orbit data it fetched from the publisher and the time it fetched it (`data.md`, section 8); nothing about the visitor is stored. A change that would break any of these is not made.
- A page served from the loopback address, from an address of a private network or by the development server does not ask the publisher for anything unless its address carries `data=live`. No test, tool or measurement of this repository sends a request to the publisher: a test of the refresh intercepts the three addresses and answers from files in the repository.
- The site is served during development on `127.0.0.1` only.

The first four points are searched for: `node tools/wording-check.mjs --words <list>` reads a word list that is kept outside the repository, so that the repository does not carry the words it must not contain, and writes where it found a match, as file and line, to `evidence/repository/wording-check.md`. Run it before anything is published. Files that are a publisher's own are not searched; the evidence names them.

## 2. Names

| Thing                    | Rule                                                              | Example                                             |
| ------------------------ | ----------------------------------------------------------------- | --------------------------------------------------- |
| TypeScript files         | lower case, words joined by hyphens; a test beside its module     | `observer-geometry.ts`, `observer-geometry.test.ts` |
| Worker entry files       | end in `.worker.ts`                                               | `propagate.worker.ts`                               |
| Verification runs        | end in `.verify.ts`, under `verification/`                        | `verification/sgp4/published-cases.verify.ts`       |
| End-to-end tests         | end in `.spec.ts`, under `tests/e2e/`                             | `tests/e2e/story.spec.ts`                           |
| Python modules and tests | lower case with underscores; tests start with `test_`             | `pipeline/tests/test_files.py`                      |
| SQL files                | lower case with underscores; stages start with a two-digit number | `pipeline/sql/stages/10_load_catalogue.sql`         |
| A quantity               | carries its unit in its name                                      | `elevationDeg`, `rangeKm`, `timeMs`, `durationS`    |
| Raw files                | the publisher's folder, then a name that says what was asked for  | `data/raw/celestrak/gp_name_deb.csv`                |
| Test names               | a sentence that says what must hold                               | `refuses a value that is not a count`               |

Spelling in prose is British (`catalogue`, `colour`); identifiers follow the same spelling so that a word is searched for once.

## 3. Where a rule lives

A rule is anything the page's numbers or wording depend on: which rows count as in Earth orbit, what makes a payload working, what above the horizon means, how a count is printed.

- A rule is stated once, in one place, and has a test that fails when the rule is broken.
- A rule about catalogue rows lives in SQL, in `pipeline/sql/rules/`, one file per rule. The site reads the result from the snapshot and does not decide again.
- A rule about the present moment (time, frames, observer geometry, wording) lives in `src/core/`, as one named constant or one function.
- Nothing is typed in that can be computed. A count in the documentation or on the page comes from a file a script wrote. A code's meaning comes from the saved documentation page, not from memory.
- Every row that is dropped, merged or reclassified is counted under the one named rule that caused it. Rows read equal rows kept plus rows the rules account for; the pipeline stops when they do not.
- When something is unknown or undocumented, it is shown as unknown: an owner code with no documented meaning is shown as the raw code, never guessed.

A test must be able to fail. For the rules the project's question depends on, this is shown: `tools/rule-breaks.json` is the one list for the whole repository, with for each rule one small edit that breaks it and the test command that must notice. `node tools/prove-tests-fail.mjs` applies each edit, requires the tests to fail, restores the source and requires them to pass, and writes `evidence/tests-can-fail/report.md`. Add an entry when you add such a rule. While it runs, source files are broken for a few seconds each: run nothing else in the repository at the same time.

## 4. How evidence is written

- Every measured or verified claim has a file under `evidence/<topic>/`.
- The file is written by a script, never by hand, and holds the command that made it, so anyone can make it again.
- A measurement states what it was taken on (system, browser, device) and when.
- A tolerance is written down before the measurement. A result outside it is reported as a miss; the tolerance is not changed afterwards.
- A claim that could not be verified is written as not verified. A check that could not run says so in its output instead of passing silently.
- Documentation quotes evidence by path. It does not restate a number that the evidence file already holds unless a script copies it.

## 5. How a download is recorded

Raw data:

1. Download the file once. Follow the publisher's rules: for CelesTrak that is one download per data update per network address, no retry, and stop on any response other than success. Save the response headers beside the file as `<name>.headers.txt` when the tool can.
2. Put the file under `data/raw/<publisher>/` and never edit it.
3. Add an entry to `data/raw/sources.json`: the address, the time in UTC (the `Date` line of the saved headers), the response status, the size the server reported, what the file is, and a note if something needs saying. Add the publisher's terms if the publisher is new, and add the source to `NOTICE.md`.
4. Run `python -m pipeline raw --record`. It writes `SHA256SUMS` and `PROVENANCE.md`.
5. From then on `python -m pipeline raw --check`, which is part of `npm run check`, fails if the file changes, disappears, is joined by a file nobody listed, or was recorded with a status or a time its saved headers do not show.

Software:

- Node packages are added with an exact version (`npm install --save-exact`). The lockfile fixes every archive by address and SHA-512. Then run `node tools/record-npm-downloads.mjs`, which records the size, SHA-256 and time of each archive downloaded to the machine in `evidence/downloads/npm-packages.json`.
- Python test tools are named with an exact version in `requirements-dev.in`. `python tools/pin_python_tools.py` writes `requirements-dev.txt` with a hash for every package and records the download in `evidence/downloads/python-packages.json`. The pipeline itself uses the standard library only.
- A package that ships with the site is added to `NOTICE.md` with its licence in the same change.
- Nothing is added on speculation. A dependency arrives with the code that needs it.

## 6. Bytes and line endings

- Text in the repository uses LF. `.gitattributes` enforces it; `.editorconfig` tells editors.
- Files in `data/` and `evidence/` are never converted, formatted or linted. Raw files keep the bytes they arrived with.
- Pipeline output is written only through `pipeline/files.py`.
- Do not open a file in `data/raw/` with a tool that saves it back.

## 7. Changing shared files

- A part lives in its own folder (`architecture.md`, section 3). The files every part shares are few: `package.json`, `tools/rule-breaks.json`, `docs/interfaces.md`, `docs/decisions.md`, `NOTICE.md`.
- A change to a contract is made in `docs/interfaces.md`, in its type file and in `docs/decisions.md` together.
- Add a decision at the end of `docs/decisions.md` with the next number. Do not rewrite an earlier one; add a new one that replaces it and say so.
- Before a change is committed, `npm run check` passes.
