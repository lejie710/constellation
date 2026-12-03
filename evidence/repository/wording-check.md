# Wording check of the repository

Written by `node tools/wording-check.mjs --words <word list kept outside the repository>`. Not edited by hand.

Every file git would hold was searched for wording that must not be in this repository (`docs/conventions.md`, section 1). The words searched for are not written here or anywhere in the repository; they are in a list kept outside it, identified below by its SHA-256. A match is given as a file and a line, never as the word or the text of the line. Line 0 means the path of the file itself.

- Run: 2026-12-03T13:47:16Z
- Word list: 7358 bytes, SHA-256 `a79582403315ac71ded39e613be309fb9a6332ed53900396b77b71402119b9d2`
- Files git would hold: 398. Searched: 339. Not searched as binary: 14. Not searched as a publisher's own: 45. The path of every file was searched.
- Result: **no match besides 3 accepted with a stated reason**

## What was searched for

| Category | Patterns | Matches |
| --- | ---: | ---: |
| Names of machine-assistance tools, their models and their makers, and wording that says such a tool took part in the work | 30 | 0 |
| Names of the owner's employer, its products and programmes, and of any client | 16 | 0 |
| Any other repository or planning document of the project, by name or by description | 13 | 0 |
| The design drafts made before the build, by name or by version | 5 | 0 |
| Wording about how or when the work was organised, reviewed or handed over, as opposed to what was made | 21 | 0 |
| Account names, paths of a particular machine, and addresses for electronic mail | 7 | 0 |

## Not searched

Files that are a publisher's own, kept byte for byte or written by a tool from a registry. Their text is not this project's wording, and names in them are data.

| Path | Files | Why |
| --- | ---: | --- |
| `data/raw/celestrak/` | 14 | the publisher's data and documentation pages |
| `data/raw/nasa/` | 2 | the publisher's imagery |
| `data/raw/naturalearth/` | 8 | the publisher's map data |
| `data/snapshot/elements.csv` | 1 | lines of the publisher's files, unchanged |
| `data/snapshot/elements.columns.txt` | 1 | the same lines of the publisher's files, column by column |
| `data/snapshot/catalogue.csv` | 1 | the publisher's catalogue with derived columns |
| `verification/sgp4/reference/SGP4-VER.TLE` | 1 | published test data |
| `verification/sgp4/reference/tforverf.out` | 1 | published test data |
| `verification/station/runs/` | 8 | the publishers' files of each comparison run |
| `verification/station/fixtures/` | 2 | a publisher's file and its headers |
| `verification/station/reference/erfa_nut80.c` | 2 | a library's source file |
| `package-lock.json` | 1 | written by the package manager from the registry |
| `evidence/downloads/` | 3 | lists of third-party packages and their addresses |

## Matches

None.

## Matches accepted with a reason

Each was read and is kept for the reason given, which is stated in `tools/wording-check.mjs` and applies to that file and that line only.

| Category | File | Line | Why it is kept |
| --- | --- | ---: | --- |
| assistance | `src/core/foot-words.test.ts` | 244 | The test of that sentence, holding the same words |
| assistance | `src/core/foot-words.ts` | 292 | The sentence the foot shows about the questions. It says what the page is not: every answer is fixed SQL. It names no tool and says nothing of how the page was made |
| employer | `verification/station/oem.verify.ts` | 138 | A column heading in a test's copy of the layout of a publisher's table, where two letters stand for a height. It names nobody |

## What this does not show

A search finds the wording it was given. It does not judge whether a date in a file is evidence or a note of when work was done: that takes reading each date, which this search does not do.
