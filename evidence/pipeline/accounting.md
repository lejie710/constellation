# Accounting of the data pipeline

Written by `python -m pipeline build`. Do not edit it by hand: `python -m pipeline check` fails when it differs from what a fresh build writes. Every number below was counted by the SQL in `pipeline/sql` during the build. The same figures, for scripts, are in `accounting.json`; the rows behind them are in `rejects.csv` and `reclassified.csv`.

## 1. Inputs

| File | Downloaded (UTC) | Bytes | SHA-256 |
|---|---|---|---|
| `data/raw/celestrak/gp_active.csv` | 2026-12-01T01:56:06Z | 2,531,343 | `d91108091f02686be20609657590601b0f788c8929a0d736f6d9b633f05fe361` |
| `data/raw/celestrak/gp_name_deb.csv` | 2026-12-01T01:40:33Z | 1,536,892 | `6a6e99c815d6d0d9b27cc44624d37c1053b139fa5ecc9aac70aa5cd9ddf832cb` |
| `data/raw/celestrak/gp_name_rb.csv` | 2026-12-01T01:40:21Z | 317,174 | `906313978a3428bd517c7d147c28b7cfaefaa4d77432b879f1e4604a2a9765ff` |
| `data/raw/celestrak/satcat.csv` | 2026-12-01T01:39:17Z | 6,812,699 | `1494b40da6a82e11254cf65a94182e7d879a8b5aa7a7ab9a677e667302374858` |

## 2. Element sets: rows in, rows out

| File | Rows read |
|---|---|
| `data/raw/celestrak/gp_active.csv` | 16,927 |
| `data/raw/celestrak/gp_name_deb.csv` | 10,306 |
| `data/raw/celestrak/gp_name_rb.csv` | 2,204 |
| **All element-set files** | 29,437 |

Rules that remove a row, in the order they are applied. A row is counted under the first rule that removes it and under no other.

| Rule | Effect | Rows | The rule | SQL |
|---|---|---|---|---|
| `unreadable` | dropped | 0 | An element set is unreadable when its row does not have seventeen fields, its catalogue number is not a whole number, its epoch is not a real date and time written as YYYY-MM-DDTHH:MM:SS.ffffff, one of its nine orbital fields is not written as a number, or its ephemeris type, element set number or revolution number is not a whole number. | `pipeline/sql/rules/unreadable.sql` |
| `duplicate` | merged | 22 | Where one catalogue number has more than one element set, the newest epoch is kept; between equal epochs the first file in reading order (the active group, then the debris search, then the rocket-body search) and then the earlier row is kept, and every other copy is merged into it. | `pipeline/sql/rules/duplicate.sql` |
| `not_in_catalogue` | dropped | 0 | An element set whose catalogue number has no row in the catalogue is dropped, because what the object is can only come from the catalogue. | `pipeline/sql/rules/not_in_catalogue.sql` |
| `decayed` | dropped | 0 | An element set of an object the catalogue records as decayed is dropped. | `pipeline/sql/rules/decayed.sql` |
| `docked` | dropped | 14 | An element set of an object the catalogue records as docked to another object is dropped, because a docked object has no orbit of its own to draw. | `pipeline/sql/rules/docked.sql` |
| `not_in_earth_orbit` | dropped | 0 | An element set of an object that has not decayed, is not docked and still fails the Earth-orbit rule (another centre or another orbit type) is dropped. | `pipeline/sql/rules/not_in_earth_orbit.sql` |

The balance:

```
rows read                   29,437
rows kept (elements.csv)    29,401
rows removed by a rule          36
unaccounted                      0

29,437 = 29,401 + 36
```

Removed rows by rule and by the file they were read from (`pipeline/sql/reports/rejects_by_rule_and_file.sql`):

| Rule | File | Rows |
|---|---|---|
| `docked` | `data/raw/celestrak/gp_active.csv` | 14 |
| `duplicate` | `data/raw/celestrak/gp_name_rb.csv` | 22 |

Merged copies, and how often the tie rule was needed (`pipeline/sql/reports/duplicate_ties.sql`):

| Kept from | Merged from | Copies merged | Equal epochs | Older epochs | Differing in another field |
|---|---|---|---|---|---|
| `data/raw/celestrak/gp_active.csv` | `data/raw/celestrak/gp_name_rb.csv` | 3 | 3 | 0 | 0 |
| `data/raw/celestrak/gp_name_deb.csv` | `data/raw/celestrak/gp_name_rb.csv` | 19 | 19 | 0 | 0 |

## 3. Kept objects whose kind is not what the name or the group suggests

These rows are kept. Their kind comes from the catalogue; each is listed in `reclassified.csv`.

| Rule | Effect | Rows | The rule | SQL |
|---|---|---|---|---|
| `name_suggests_other_type` | reclassified | 16 | A kept object whose name contains R/B or DEB, the words the two name searches ask for, but whose catalogue type is not that one, takes its kind from the catalogue and is listed as reclassified. | `pipeline/sql/rules/name_suggests_other_type.sql` |
| `active_group_not_working` | noted | 0 | A kept object that arrived in the publisher's active group but is not a working payload in the catalogue keeps the catalogue's kind and is listed. | `pipeline/sql/rules/active_group_not_working.sql` |

## 4. The catalogue

`data/raw/celestrak/satcat.csv`: 71,478 rows read, 71,478 rows written to `catalogue.csv`, 0 unaccounted. No catalogue row is dropped: a row that cannot be read stops the build.

Rules that give a catalogue row a value without removing anything:

| Rule | The rule | SQL |
|---|---|---|
| `history_in_orbit_at_year_end` | An object was in Earth orbit at the end of a year when it was launched on or before that year's last day and either is in Earth orbit today, or decayed after that day with the orbit centre EA; the catalogue's last year ends on the last date in the file. | `pipeline/sql/rules/history_in_orbit_at_year_end.sql` |
| `in_earth_orbit` | An object is in Earth orbit when the catalogue gives it no decay date, the orbit centre EA (Earth) and the orbit type ORB (in orbit). | `pipeline/sql/rules/in_earth_orbit.sql` |
| `object_class` | An object in Earth orbit is exactly one of six kinds: a payload is working when its status is one of + P B S X in either case, not working when it is -, and of unrecorded status when it is empty; R/B is a rocket body, DEB is debris, UNK is unknown. | `pipeline/sql/rules/object_class.sql` |
| `operator` | An object is counted for an operator when its catalogue name begins with that operator's prefix, in capitals as the catalogue writes it; the only prefix in use is STARLINK. | `pipeline/sql/rules/operator.sql` |

Rows that are not in Earth orbit, by the reason (`pipeline/sql/reports/catalogue_outside_earth_orbit.sql`):

| Reason | Catalogue rows |
|---|---|
| decayed | 35,866 |
| orbit centre SU, orbit type ORB | 204 |
| orbit centre MO, orbit type ORB | 37 |
| orbit centre EM, orbit type ORB | 23 |
| orbit centre MA, orbit type ORB | 17 |
| docked to another object | 14 |
| orbit centre EL1, orbit type ORB | 6 |
| orbit centre VE, orbit type ORB | 6 |
| orbit centre EL2, orbit type ORB | 5 |
| orbit centre SS, orbit type ORB | 5 |
| orbit centre JU, orbit type ORB | 1 |
| orbit centre ME, orbit type ORB | 1 |
| **Total** | 36,185 |

```
catalogue rows         71,478
in Earth orbit         35,293
not in Earth orbit     36,185

71,478 = 35,293 + 36,185
```

Objects in Earth orbit by kind: catalogued, drawn (has an element set in `elements.csv`), and counted but not drawn (`pipeline/sql/reports/catalogue_by_class.sql`). The last column is the part of the not-drawn objects that the catalogue itself flags as having no elements available.

| Kind | In Earth orbit | Drawn | Not drawn | Not drawn, flagged by the catalogue |
|---|---|---|---|---|
| `payload_working` | 17,482 | 16,913 | 569 | 545 |
| `payload_not_working` | 1,479 | 5 | 1,474 | 25 |
| `payload_status_not_recorded` | 1,478 | 8 | 1,470 | 41 |
| `rocket_body` | 2,307 | 2,170 | 137 | 65 |
| `debris` | 12,539 | 10,305 | 2,234 | 211 |
| `unknown` | 8 | 0 | 8 | 0 |
| **Total** | 35,293 | 29,401 | 5,892 | 887 |

Working payloads and the case of the status code (`pipeline/sql/reports/working_status_and_case.sql`): 17,482 under the rule, which compares without regard to case; 17,481 if the status were compared exactly as written. The difference is 1 row(s) whose status is a lower-case letter:

| Catalogue number | Name | Designator | Status as written |
|---|---|---|---|
| 55786 | STARLINK-5823 | 2023-028AX | p |

The operator rule (`pipeline/sql/reports/operator_starlink.sql`): of 17,482 working payloads in Earth orbit, 11,181 carry a name beginning STARLINK; of the 16,913 that are drawn, 11,181. The owner code US, which is a country and not an operator, is on 13,186 working payloads.

## 5. The history series

`history.csv`, first and last year (payloads and rocket bodies only; the reason is in `pipeline/sql/rules/history_in_orbit_at_year_end.sql`):

| Year | Counted to | Payloads in Earth orbit | Rocket bodies in Earth orbit | Payloads launched | Rocket bodies launched |
|---|---|---|---|---|---|
| 1957 | 1957-12-31 | 2 | 0 | 2 | 1 |
| 2026 | 2026-11-30 | 20,439 | 2,307 | 3,847 | 130 |

## 6. Places on the Earth

`cities.csv` and `places.json` are made from the Natural Earth files and from nothing else (`pipeline/geography.py`). No row is dropped: every populated place of the file is a row of `cities.csv`, 1,251 of them. The grid of `places.json` has one cell every 0.1 of a degree, 6,480,000 cells, each named by the place its centre lies in: a country, or else a marine area, the smaller where two overlap.

| File | Bytes | SHA-256 |
|---|---|---|
| `data/raw/naturalearth/ne_50m_populated_places_simple.geojson` | 850,767 | `8e70756b39fae9bcdc1e332bfc510c024c5edd3a13203ffd20092ee37b61d978` |
| `data/raw/naturalearth/ne_50m_admin_0_countries.geojson` | 3,083,490 | `3e458fc036ad0a66411f2c1e6cac49c5d7bfb81cb1123bc513b22511a2b7fdeb` |
| `data/raw/naturalearth/ne_50m_geography_marine_polys.geojson` | 1,163,418 | `6fe58083e0cc5c7fad9e396970e28a8580bbd8770cfa4d1d7b5a34423e912f97` |

| Of the grid | Count |
|---|---|
| Country outlines read | 242 |
| Marine outlines read | 118 |
| Country names in the grid's list | 242 |
| Marine names in the grid's list | 117 |
| Cells whose centre is in a country | 2,141,862 |
| Cells whose centre is in a marine area and in no country | 4,259,404 |
| Cells with no name | 78,734 |
| Runs of equal cells the file holds | 50,665 |

## 7. Outputs

| File in `data/snapshot` | Rows or entries | Bytes | SHA-256 |
|---|---|---|---|
| `accounting.json` | 8 | 3,307 | `91d3d3fc42e8a81717208272f429e45220fda2d621223047de5684fd730bcd6f` |
| `answers.json` | 7 | 4,701 | `fd50f61043eaee0d791f66b28684af38d72e75ad1a73b73077abe88d55e659e6` |
| `catalogue.csv` | 71,478 | 5,922,160 | `b064a4f08b4e93335e01704c45b93bb466bd8e2eb4ca5bf4ffcaaa4b18e6556d` |
| `cities.csv` | 1,251 | 53,473 | `83dbd573aafe09ad4a57ccb6a02add277b878296dee00034feffb6626d6e7e26` |
| `drawn.csv` | 29,401 | 811,124 | `197311991cd1f78d19944d758083e2d2759a2b46142f3cf7500879fff6f78f1d` |
| `elements.csv` | 29,401 | 4,350,154 | `f2b6fa3a150b7dda0c51139cd2608da14e4dbdb4de8ae374615b9d4fba958e39` |
| `elements.orbit.txt` | 29,401 | 3,289,915 | `b6687077da544df0e6b536b99a0fc62124e7c2a4ccc0c5538175124fa4347af2` |
| `elements.other.txt` | 29,401 | 1,060,239 | `62b3ae573dc6071c6175f912124271cd47141c134c48f1fdb64a31e51a232452` |
| `history.csv` | 70 | 2,380 | `09b048059b9554222a8b822a9bf445383303776e6112a9fc633b5e23d1b2c85d` |
| `places.json` | 50,665 | 444,361 | `7f3d9b3e15e2911c10784614f00b4d2f7bcfdf043d83f89b88aaa9d381368556` |

`meta.json` holds the same checksums and is therefore not in its own list.
