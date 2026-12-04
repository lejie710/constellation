# Formats for the drawn objects, measured

Written by `node pipeline/measure/object-formats.mjs`. 6 ways of shipping the 29,401 drawn objects were built from the same snapshot and measured. Each was checked to decode to bit-identical numbers and the same names in the columns it carries.

- Measured: 2026-12-02T17:05:47Z
- System: Windows_NT 10.0.26100, x64, 16 logical processors; Node v24.22.0
- Compression: gzip level 9; brotli quality 11
- Parse time: median of 25 runs after 5 warm-up runs, in Node, one thread; bytes already in memory, decompression not included

| Format | Publisher's text kept | Columns of 17 | Bytes | gzip | brotli | Seconds to arrive at 1.6 Mbit/s, gzip | The same, brotli | Parse, median ms | Fastest ms | Slowest ms | Same numbers |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `csv`: elements.csv in the publisher's own form plus drawn.csv, as shipped | yes | 17 | 5,161,278 | 1,650,690 | 1,291,367 | 8.3 | 6.5 | 132.46 | 91.35 | 154.19 | yes |
| `csv-ten-columns`: ten of the seventeen columns as CSV, every field as the publisher wrote it, plus drawn.csv | yes | 10 | 4,137,160 | 1,336,721 | 1,071,689 | 6.7 | 5.4 | 122.75 | 78.55 | 157.63 | yes |
| `text-columns`: the same ten columns written one column after another, every field as the publisher wrote it, plus drawn.csv | yes | 10 | 4,137,160 | 1,174,914 | 987,375 | 5.9 | 4.9 | 113.95 | 99.06 | 145.39 | yes |
| `text-columns-all`: all seventeen columns written one column after another, every field as the publisher wrote it, plus drawn.csv | yes | 17 | 5,161,278 | 1,393,750 | 1,141,716 | 7 | 5.7 | 140.12 | 101.49 | 172.95 | yes |
| `json-columns`: one JSON document with one array per column, numbers printed by JSON.stringify | no | 17 | 4,435,289 | 1,275,831 | 1,079,272 | 6.4 | 5.4 | 27.37 | 19.45 | 47.71 | yes |
| `binary`: one file of typed arrays (64-bit floats for the orbit fields) and a block of names | no | 17 | 3,484,679 | 1,622,139 | 1,285,410 | 8.1 | 6.4 | 5.19 | 5.08 | 24.28 | yes |

The seconds to arrive are arithmetic: the compressed bytes over 1.6 megabits a second, the rate of the declared first-paint measure. They are not a measurement of a page load.

The ten columns of the two shorter candidates are OBJECT_NAME, EPOCH, MEAN_MOTION, ECCENTRICITY, INCLINATION, RA_OF_ASC_NODE, ARG_OF_PERICENTER, MEAN_ANOMALY, NORAD_CAT_ID, BSTAR: what the orbit model's propagation reads, with the name and the catalogue number. A candidate with fewer than seventeen columns cannot fill the `elements` table the catalogue questions may read.

The two files of the `csv` row separately: `elements.csv` 4,350,154 bytes, 1,563,756 with gzip, 1,248,976 with brotli; `drawn.csv` 811,124 bytes, 86,934 with gzip, 42,391 with brotli.

For scale, the file the page loads only for its questions: `catalogue.csv` 5,922,160 bytes, 801,861 with gzip, 524,069 with brotli.

Not measured here: parse time in a browser or on a phone, and the time to decompress. The choice made from these numbers is recorded in `docs/decisions.md`.
