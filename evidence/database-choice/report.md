# The database in the browser: two engines measured

Written by `node tools/measure-database-choice.mjs --engines <folder> --runs 3`, where the folder holds both packages installed from the npm registry. Both engines were served on 127.0.0.1 as published, without bundling and without cross-origin isolation headers, and driven from a page through a worker. Each of the 3 runs for an engine is a new browser context with a cold cache.

- Measured: 2026-12-03T09:38:24.622Z
- System: Windows_NT 10.0.26100, x64, 16 logical processors
- Browser: Chrome 158.0.8127.89, headless
- Packages: sql.js 1.17.0; @duckdb/duckdb-wasm 1.33.1-dev57.0 with apache-arrow 17.0.0, which its browser module imports
- Data: `data/snapshot/catalogue.csv`, 5,922,160 bytes (801,861 gzip level 9, 524,069 brotli quality 11), loaded into the tables of `pipeline/sql/schema.sql`, then `pipeline/sql/drawn/reset.sql`
- Questions: the 7 files of `pipeline/sql/questions/`, unchanged, each run once and then 9 times more

What was to be measured was written down before the measurement: bytes sent, time to open and load, time of each question, memory, and whether the engine runs in a worker on a plain static host. No limit was declared; the figures are for choosing between the two.

## Bytes a visitor is sent

| Engine | Files asked for | Engine, raw | Engine, gzip 9 | Engine, brotli 11 | Engine and catalogue, gzip 9 | Engine and catalogue, brotli 11 |
|---|---|---|---|---|---|---|
| SQLite 3.54.1 | 2 | 751,972 | 360,275 | 310,254 | 1,162,136 | 834,323 |
| DuckDB v1.5.4 | 139 | 37,360,526 | 8,468,506 | 5,767,293 | 9,270,367 | 6,291,362 |

The engine's files are every file the page and its worker asked for other than the catalogue, as published. The largest of each:

- SQLite 3.54.1: `sql.js/dist/sql-wasm.wasm` 688,280 bytes (290,779 brotli); `sql.js/dist/sql-wasm.js` 63,692 bytes (19,475 brotli)
- DuckDB v1.5.4: `@duckdb/duckdb-wasm/dist/duckdb-eh.wasm` 35,913,747 bytes (5,452,859 brotli); `@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js` 773,223 bytes (155,857 brotli); `@duckdb/duckdb-wasm/dist/duckdb-browser.mjs` 32,000 bytes (7,398 brotli)

## Time to open and load

| Engine | Open the engine, median ms | Load the catalogue, median ms | Open and load, slowest run ms | Rows loaded | WebAssembly memory afterwards, bytes |
|---|---|---|---|---|---|
| SQLite 3.54.1 | 483 | 1910 | 2665 | 71,478 | 22,151,168 |
| DuckDB v1.5.4 | 2124 | 439 | 2785 | 71,478 | not read; the engine reports 18,556,928 for its own buffers |

"Open" is from creating the worker to the empty tables being there, and includes fetching and compiling the engine from 127.0.0.1. "Load" is fetching the catalogue and filling the table. Memory is the size of the WebAssembly memory the engine holds in its worker after the load and the questions; it leaves out the worker's own script heap. The second engine did not start with the hook that reads that size in place, so for it the figure is what the engine reports of its own buffers (`duckdb_memory()`), which is less than the memory it holds.

## Time of each question

| Question | SQLite 3.54.1: first run, ms | later runs, median ms | equals `answers.json` | DuckDB v1.5.4: first run, ms | later runs, median ms | equals `answers.json` |
|---|---|---|---|---|---|---|
| `junk_share` | 92 | 93 | yes | 27 | 7.6 | yes |
| `largest_debris_cloud` | 120 | 102 | yes | 80 | 14 | yes |
| `objects_by_kind` | 86 | 93 | yes | 22 | 6.4 | yes |
| `oldest_in_orbit` | 129 | 86 | yes | 35 | 20 | yes |
| `starlink_share` | 43 | 43 | yes | 7.4 | 6.2 | yes |
| `this_year_up_and_down` | 205 | 178 | yes | 52 | 22 | yes |
| `working_launched_since` | 53 | 47 | yes | 28 | 7.3 | yes |

Times are taken on the page, from sending the question to the worker to having its rows.

## On a plain static host

| Engine | Ran in a worker | Page was cross-origin isolated | Requests to another address |
|---|---|---|---|
| SQLite 3.54.1 | yes | no | none |
| DuckDB v1.5.4 | yes | no | none |

Not measured here: a phone, a slow connection, a second machine, another browser, and either engine after bundling.
