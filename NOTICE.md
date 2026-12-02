# Notices

What in this repository is whose, and on what terms.

## This project's own work

| What                                                                                                         | Terms                                          |
| ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| Source code (`src/`, `pipeline/`, `tools/`, `tests/`, `verification/`, configuration files)                  | MIT, see `LICENSE`                             |
| Text (the page's wording, this documentation) and images made for the project (wordmark, icons, screenshots) | Copyright 2026 Le Jie Tan, all rights reserved |

## Third-party data and imagery

Every downloaded file is kept unchanged in `data/raw/` with its address, time, size and SHA-256 in `data/raw/PROVENANCE.md`. This table says what each source is and on what terms it is used.

| Source                               | What is used                                                                          | Terms                                                                                                                                                                                                                                                              | Credit                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| CelesTrak (celestrak.org)            | Orbit element sets, the satellite catalogue, and the documentation pages of its codes | No licence is stated on the publisher's pages, for the element sets or for the catalogue, which is the publisher's own compilation. Used with credit. That this use is allowed is this project's reading of those pages, not a permission the publisher has stated | CelesTrak, from data published through Space-Track.org |
| NASA Earth Observatory               | Blue Marble Next Generation (December 2004) and Earth at Night, Black Marble 2016     | Published for public use with credit. The NASA name and insignia are not used and no endorsement is implied                                                                                                                                                        | NASA Earth Observatory                                 |
| Natural Earth (naturalearthdata.com) | Coastlines, country outlines, marine areas, populated places                          | Public domain                                                                                                                                                                                                                                                      | Made with Natural Earth                                |

## Third-party software shipped with the site

| Library      | Version | Licence | Copyright                                                                |
| ------------ | ------- | ------- | ------------------------------------------------------------------------ |
| three        | 0.187.0 | MIT     | Copyright 2010-2026 three.js authors                                     |
| satellite.js | 7.2.0   | MIT     | Copyright 2013 Shashwat Kandadai, UCSC Jack Baskin School of Engineering |

The versions are those pinned in `package.json`; `verification/sgp4/library.verify.ts` fails if the installed orbit library is a different one.

The orbit model is SGP4 as described in: Vallado, Crawford, Hujsak and Kelso, "Revisiting Spacetrack Report #3", AIAA 2006-6753.

## Typefaces shipped with the site

In `public/fonts/`, as Latin subsets in WOFF2 form, one file per weight the page uses, each family with its licence text beside it. The size and SHA-256 of every file are in `evidence/downloads/fonts.json`, written by `node tools/record-fonts.mjs`. The address and time of their download were not recorded; the record says so.

| Family        | Files                                                 | Licence                                               | Copyright                                                                                                                                                                                                                                                                      |
| ------------- | ----------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Newsreader    | `newsreader-latin-400-normal.woff2`                   | SIL Open Font Licence 1.1, `LICENSE-Newsreader.txt`   | Copyright 2020 The Newsreader Project Authors (github.com/productiontype/Newsreader)                                                                                                                                                                                           |
| Sofia Sans    | `sofia-sans-latin-300-normal.woff2`, `-400-`, `-600-` | SIL Open Font Licence 1.1, `LICENSE-SofiaSans.txt`    | Copyright 2019 The Sofia Sans Project Authors (github.com/lettersoup/Sofia-Sans)                                                                                                                                                                                               |
| Cascadia Mono | `cascadia-mono-latin-400-normal.woff2`                | SIL Open Font Licence 1.1, `LICENSE-CascadiaMono.txt` | Not confirmed. The licence text shipped with this file opens with a line that does not name the typeface's authors. The upstream project is github.com/microsoft/cascadia-code; its copyright line is to be put here, and its own licence text beside the file, before release |

The drawing of the name in `src/assets/wordmark.svg` is made of outlines of Newsreader's letters and is used under the same licence.

## To be listed when added

Nothing below is in the repository yet. Each is added to the tables above, with its licence file, in the same change that adds it.

- The database engine that runs in the browser.

## Software used to build and test, not shipped

Listed with exact versions in `package.json` and `package-lock.json` (Node) and `requirements-dev.txt` (Python). Each keeps its own licence inside its package.

## Used for the space station comparison, not shipped with the site

Kept unchanged under `verification/station/`, with address, time, size and SHA-256 in `verification/station/sources.json` (files fetched by hand) and `evidence/station/downloads.json` (files fetched by the comparison tool). See `docs/station.md`.

| Source                                                                                        | What is used                                                                                                                               | Terms                                                                                                                                                                                                                                               | Credit                                                 |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| NASA, Johnson Space Center, Flight Operations Directorate, Trajectory Operations and Planning | The International Space Station trajectory file (`ISS.OEM_J2K_EPH.txt`): one copy per comparison run, and a partial copy used by the tests | Published by NASA for public use. The NASA name is used only to say where the data comes from; no endorsement is implied                                                                                                                            | NASA                                                   |
| CelesTrak (celestrak.org)                                                                     | The standard element set of catalogue number 25544, one copy per comparison run                                                            | As for the other CelesTrak data above                                                                                                                                                                                                               | CelesTrak, from data published through Space-Track.org |
| ERFA (Essential Routines for Fundamental Astronomy), version 2.0.1                            | The source file `nut80.c`, kept as the reference from which the table of the IAU 1980 nutation series is generated                         | BSD 3-Clause. Copyright (C) 2013-2023, NumFOCUS Foundation; derived, with permission, from the SOFA library of the International Astronomical Union. The full notice and conditions are at the end of `verification/station/reference/erfa_nut80.c` | ERFA, NumFOCUS Foundation                              |

The conversion between reference frames follows the same paper as the orbit model: Vallado, Crawford, Hujsak and Kelso, "Revisiting Spacetrack Report #3", AIAA 2006-6753, Appendix C.

## Used to verify the orbit model, not shipped with the site

| Source                                                                                                                                                       | What is used                                                                                                                                                                                                                                                                        | Terms                                                                                                                                                                                                                                                                                    | Credit                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Vallado, Crawford, Hujsak and Kelso, "Revisiting Spacetrack Report #3", AIAA 2006-6753; code archive published at celestrak.org/publications/AIAA/2006-6753/ | Two files of the archive, kept unchanged in `verification/sgp4/reference/`: the verification element sets (`SGP4-VER.TLE`) and the expected output of the FORTRAN test program (`tforverf.out`). The paper, the source code and the compiled programs of the archive are not copied | No licence is stated on the publication page or in the archive. The files are test data published with the paper for verifying an implementation and are used for that, with the citation. That this use is allowed is this project's reading, not a permission the publisher has stated | The authors of the paper; CelesTrak |

The address, time, size and SHA-256 of the download are in `verification/sgp4/reference/source.json`.

## Data derived from the sources above and shipped with the site

The files in `data/snapshot/` are made by `python -m pipeline build` from the CelesTrak element sets and catalogue listed above and from nothing else. `elements.csv` holds lines of the downloaded element-set files unchanged; `catalogue.csv`, `drawn.csv` and `history.csv` hold catalogue columns and values derived from them by the rules in `pipeline/sql/rules/`. `elements.columns.txt` holds the fields of `elements.csv` once more in another order. They are used on the same terms and with the same credit as the CelesTrak data above. How they are made is in `docs/data.md`; what went in and what came out is in `evidence/pipeline/accounting.md`.

The four pictures of the Earth in `public/earth/` are the two NASA Earth Observatory images listed above, scaled down to 4096 and to 1024 pixels wide by `node tools/prepare-earth-textures.mjs` and changed in no other way. `public/earth/textures.json` names each source and each output with its size and SHA-256 and the browser that did the scaling. They are used on the same terms and with the same credit: NASA Earth Observatory.
