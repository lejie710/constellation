# The tests can fail

Written by `node tools/prove-tests-fail.mjs` from `tools/rule-breaks.json`. Not edited by hand.

For each rule: one edit that breaks it, the test command run and required to fail, the file put back byte for byte. Then each command run once more on the restored files and required to pass.

- Run: 2026-12-02T21:30:16Z
- System: win32-x64, Node v24.22.0
- Rules broken: 75. Tests failed, and passed again after restoring, for 75 of them.
- Result: **pass**

## After restoring every file

| Command | Exit status |
| --- | --- |
| `node tools/py.mjs -m pytest pipeline/tests -q -x -rfE` | 0 |
| `npm run test` | 0 |
| `npx vitest run src/core src/orbit` | 0 |
| `npx vitest run --config vitest.verify.config.ts verification/sgp4` | 0 |
| `npx vitest run --config vitest.verify.config.ts verification/station` | 0 |
| `npm run test:e2e` | 0 |

## The data pipeline

| Rule | File | The edit | Tests failing while broken | Proved |
| --- | --- | --- | --- | --- |
| Pipeline output uses a single line feed as its line ending on every system. (`output-line-ending`) | `pipeline/files.py` | `LINE_END = "\n"` became `LINE_END = "\r\n"` | 1 | yes |
| JSON output has its keys sorted, so the same value always gives the same bytes. (`output-json-key-order`) | `pipeline/files.py` | `sort_keys=True` became `sort_keys=False` | 1 | yes |
| A raw input whose bytes differ from the recorded SHA-256 stops the pipeline. (`raw-file-unchanged`) | `pipeline/rawfiles.py` | `elif files.sha256_file(raw / name) != recorded[name]:` became `elif False:` | 1 | yes |
| A code meaning comes from the visible part of the saved page; what is commented out is not published. (`code-table-from-page`) | `pipeline/codes.py` | `return re.sub(r"(?s)<!--.*?-->", "", page)` became `return page` | 1 | yes |
| The status recorded for a download is the status its saved response headers show. (`raw-record-agrees-with-saved-headers`) | `pipeline/rawfiles.py` | `if status != entry["http_status"]:` became `if False:` | 1 | yes |
| A payload's status is compared without regard to case, so a status written as a lower-case letter still counts. (`working-status-any-case`) | `pipeline/sql/rules/object_class.sql` | `upper(c.OPS_STATUS_CODE) IN` became `c.OPS_STATUS_CODE IN` | 1 | yes |
| A payload is working when its status is one of + P B S X. (`working-status-set`) | `pipeline/sql/rules/object_class.sql` | `('+', 'P', 'B', 'S', 'X')` became `('+', 'P', 'B', 'S')` | 1 | yes |
| An object is in Earth orbit only when its orbit type is ORB; a docked object is not. (`earth-orbit-needs-orbit-type`) | `pipeline/sql/rules/in_earth_orbit.sql` | `DECAY_DATE = '' AND ORBIT_CENTER = 'EA' AND ORBIT_TYPE = 'ORB' AS in_earth_orbit` became `DECAY_DATE = '' AND ORBIT_CENTER = 'EA' AS in_earth_orbit` | 1 | yes |
| An object with a decay date is not in Earth orbit, whatever its centre and orbit type say. (`earth-orbit-needs-no-decay-date`) | `pipeline/sql/rules/in_earth_orbit.sql` | `DECAY_DATE = '' AND ORBIT_CENTER = 'EA' AND ORBIT_TYPE = 'ORB' AS in_earth_orbit` became `ORBIT_CENTER = 'EA' AND ORBIT_TYPE = 'ORB' AS in_earth_orbit` | 1 | yes |
| Of two element sets for one object, the one with the newest epoch is kept. (`duplicate-newest-epoch-wins`) | `pipeline/sql/rules/duplicate.sql` | `ORDER BY r.EPOCH DESC,` became `ORDER BY r.EPOCH ASC,` | 1 | yes |
| Between two element sets with equal epochs, the one from the first file in reading order is kept. (`duplicate-tie-first-file-wins`) | `pipeline/sql/rules/duplicate.sql` | `r.file_order ASC, r.row_number ASC` became `r.file_order DESC, r.row_number ASC` | 1 | yes |
| An object counts for Starlink only when its name begins with STARLINK. (`operator-by-name-prefix`) | `pipeline/sql/rules/operator.sql` | `substr(OBJECT_NAME, 1, 8) = 'STARLINK'` became `instr(OBJECT_NAME, 'STARLINK') > 0` | 1 | yes |
| An object that decayed on or before a year's last day was not in Earth orbit at the end of that year. (`history-decayed-in-the-year-is-not-in-orbit-at-its-end`) | `pipeline/sql/rules/history_in_orbit_at_year_end.sql` | `c.decay_date > y.through_date` became `c.decay_date >= y.through_date` | 1 | yes |
| An orbital field with two decimal points is not written as a number, and the element set is unreadable. (`unreadable-number-has-one-decimal-point`) | `pipeline/sql/rules/unreadable.sql` | `AND digits NOT GLOB '*.*.*'` became `AND 1` | 1 | yes |
| An orbital field without a digit is not written as a number. (`unreadable-number-needs-a-digit`) | `pipeline/sql/rules/unreadable.sql` | `digits GLOB '*[0-9]*'` became `1` | 1 | yes |
| An orbital field whose exponent has no digit is not written as a number. (`unreadable-exponent-needs-digits`) | `pipeline/sql/rules/unreadable.sql` | `(exponent_digits <> '' AND exponent_digits NOT GLOB '*[^0-9]*')` became `1` | 1 | yes |
| An epoch whose date does not exist in the calendar is not a date and time. (`unreadable-epoch-is-a-real-date`) | `pipeline/sql/rules/unreadable.sql` | `AND date(substr(EPOCH, 1, 10)) IS substr(EPOCH, 1, 10)` became `AND 1` | 1 | yes |
| An epoch is readable in one form only, with six digits of fraction, so that comparing epochs as text compares instants. (`unreadable-epoch-has-one-form`) | `pipeline/sql/rules/unreadable.sql` | `:[0-5][0-9].[0-9][0-9][0-9][0-9][0-9][0-9]'` became `:[0-5][0-9]*'` | 1 | yes |
| An element set whose ephemeris type, element set number or revolution number is not a whole number is unreadable. (`unreadable-whole-number-fields`) | `pipeline/sql/rules/unreadable.sql` | `WHERE value = '' OR value GLOB '*[^0-9]*';` became `WHERE 0;` | 1 | yes |
| A catalogue row whose decay date is neither empty nor a date stops the build. (`catalogue-decay-date-is-a-date-or-empty`) | `pipeline/sql/checks/inputs/catalogue_rows_are_well_formed.sql` | `  AND DECAY_DATE <> ''` became `  AND 0` | 1 | yes |
| A catalogue row whose launch date does not exist in the calendar stops the build. (`catalogue-dates-exist-in-the-calendar`) | `pipeline/sql/checks/inputs/catalogue_rows_are_well_formed.sql` | `OR date(LAUNCH_DATE) IS NOT LAUNCH_DATE` became `OR 0` | 1 | yes |
| The question objects_by_kind counts as drawn only the objects that have an element set. (`question-objects-by-kind-counts-the-drawn`) | `pipeline/sql/questions/objects_by_kind.sql` | `sum(has_elements) AS drawn` became `count(*) AS drawn` | 1 | yes |
| The question starlink_share counts as drawn only the Starlink satellites that have an element set. (`question-starlink-share-of-the-drawn`) | `pipeline/sql/questions/starlink_share.sql` | `WHEN has_elements = 1 AND operator = 'Starlink'` became `WHEN operator = 'Starlink'` | 1 | yes |
| The question working_launched_since names the latest year from which at least half were launched. (`question-working-launched-since-is-half`) | `pipeline/sql/questions/working_launched_since.sql` | `launched_since * 2 >= working_drawn` became `launched_since * 3 >= working_drawn` | 1 | yes |
| The question junk_share does not count a payload with no status recorded as junk. (`question-junk-share-leaves-out-no-status`) | `pipeline/sql/questions/junk_share.sql` | `IN ('debris', 'rocket_body', 'payload_not_working')` became `IN ('debris', 'rocket_body', 'payload_not_working', 'payload_status_not_recorded')` | 1 | yes |
| The question largest_debris_cloud names the object with the most pieces still in orbit. (`question-largest-debris-cloud-is-the-largest`) | `pipeline/sql/questions/largest_debris_cloud.sql` | `ORDER BY pieces_in_orbit DESC,` became `ORDER BY pieces_in_orbit ASC,` | 1 | yes |
| The question oldest_in_orbit counts a year only once its anniversary has been reached. (`question-oldest-in-orbit-counts-full-years`) | `pipeline/sql/questions/oldest_in_orbit.sql` | `THEN 1 ELSE 0 END` became `THEN 0 ELSE 0 END` | 1 | yes |
| The catalogue's last day is the later of its last launch date and its last decay date. (`question-this-year-ends-on-the-last-day`) | `pipeline/sql/questions/this_year_up_and_down.sql` | `WHEN max(decay_date) > max(launch_date) THEN max(decay_date)` became `WHEN max(decay_date) < max(launch_date) THEN max(decay_date)` | 1 | yes |
| The column-by-column output holds the columns in the order of its first line. (`element-columns-in-column-order`) | `pipeline/files.py` | `for at in range(width))` became `for at in reversed(range(width)))` | 1 | yes |
| The column-by-column output writes an empty value as the CSV does: as nothing. (`columns-empty-value-as-csv`) | `pipeline/files.py` | `"" if row[at] is None else str(row[at])` became `str(row[at])` | 1 | yes |

## The page

| Rule | File | The edit | Tests failing while broken | Proved |
| --- | --- | --- | --- | --- |
| A count is printed as a whole number with commas between groups of three digits. (`count-wording`) | `src/core/phrases.ts` | `(\d{3})+$)/g, ','` became `(\d{3})+$)/g, '.'` | 3 | yes |
| The number in the first sentence is the orbit worker’s own count of the objects above the observer. (`sentence-states-the-workers-count`) | `src/main.ts` | `elCount.textContent = formatCount(frame.aboveCount);` became `elCount.textContent = formatCount(frame.placedCount);` | 2 | yes |
| A point is lit when the worker marked the object as above the observer, and only then. (`point-state-from-the-workers-marks`) | `src/scene/attributes.ts` | `: above[i] === 1` became `: above[i] === 0` | 1 | yes |
| Trails are drawn for the objects above the observer and for no others. (`trails-for-objects-above-only`) | `src/scene/attributes.ts` | `if (head.above[i] !== 1) continue;` became `if (head.above[i] === 1) continue;` | 3 | yes |
| With reduced motion the camera does not move in: it stands at the designed height at once. (`no-opening-move-with-reduced-motion`) | `src/scene/camera-pose.ts` | `if (reducedMotion) return 1;` became `if (reducedMotion) return OPENING.startFactor;` | 1 | yes |
| With reduced motion the picture does not glide after the scroll: it is where the scroll is. (`scroll-does-not-glide-with-reduced-motion`) | `src/story/scroll-driver.ts` | `if (reducedMotion) return targetPx;` became `if (!reducedMotion) return targetPx;` | 4 | yes |
| A label pinned to the picture is placed with the same projection the canvas is drawn with. (`labels-land-where-the-canvas-draws`) | `src/scene/projection.ts` | `m[11] = -1;` became `m[11] = -0.9;` | 5 | yes |
| The small line says "most" only when more than half of the lit points are outside the picture. (`small-line-says-most-above-half`) | `src/core/stop-one-words.ts` | `window.outside > MOST_SHARE * window.above` became `window.outside >= MOST_SHARE * window.above` | 1 | yes |
| The count in the public description is the number of drawn objects rounded to the nearest thousand. (`description-count-is-rounded`) | `src/core/phrases.ts` | `return formatCount(Math.round(count / 1000) * 1000);` became `return formatCount(Math.floor(count / 1000) * 1000);` | 1 | yes |
| What an object is reaches the picture by its catalogue number, never by its position in a file. (`classes-matched-by-catalogue-number`) | `src/data/drawn-csv.ts` | `const row = rowOf.get(objectIds[i] ?? 0);` became `const row = i < drawn.noradIds.length ? i : undefined;` | 2 | yes |
| The element sets written column by column are read back as exactly the text of elements.csv. (`element-columns-rebuild-the-csv`) | `src/orbit/element-columns.ts` | `field.includes(',') || field.includes('"')` became `field.includes('"')` | 1 | yes |
| A row of drawn.csv with three fields is refused, never read with its year taken for its operator. (`drawn-row-has-four-fields`) | `src/data/drawn-csv.ts` | `last <= second) {` became `last < second) {` | 1 | yes |
| After the orbit worker has failed every request is refused at once, so the page never waits for an answer that cannot come. (`failed-worker-refuses-requests`) | `src/data/orbit-client.ts` | `if (this.#failed !== null) return Promise.reject(this.#failed);` became `` | 1 | yes |
| A pause longer than a trail can bridge is recognised, so old places are never joined to new ones. (`trail-history-knows-a-gap`) | `src/scene/attributes.ts` | `timeMs > last.timeMs + 2 * this.#stepMs` became `timeMs < 0` | 1 | yes |
| The number in the sentence is the count of the newest answer, held against the orbit logic run outside the page at the same instant. (`sentence-shows-the-newest-answer`) | `src/main.ts` | `elCount.textContent = formatCount(frame.aboveCount);` became `elCount.textContent = formatCount(probe.frames === 0 ? frame.aboveCount : probe.aboveCount);` | 1 | yes |
| When the objects cannot be computed the sentence stands without a number and the page says so. (`no-objects-state-is-shown`) | `src/main.ts` | `elRule.textContent = noObjectsLine();` became `` | 3 | yes |
| The cue at the foot of the first screen is gone once the reader has scrolled. (`cue-fades-with-scroll`) | `src/main.ts` | `elCue.style.opacity = String(Math.round(cue * 100) / 100);` became `` | 1 | yes |

## The orbit code

| Rule | File | The edit | Tests failing while broken | Proved |
| --- | --- | --- | --- | --- |
| The frame is turned by Greenwich sidereal time as the orbit model defines it. (`sidereal-time`) | `src/core/time.ts` | `67_310.548_41 +` became `67_550.548_41 +` | 4 | yes |
| The model's time argument is minutes from the element set's epoch. (`time-unit`) | `src/orbit/propagate.ts` | `(timeMs - record.epochMs) / MS_PER_MINUTE` became `(timeMs - record.epochMs) / 1000` | 35 | yes |
| Records are built in the operation mode the published cases were produced in. (`operation-mode`) | `src/orbit/record.ts` | `export const OPERATION_MODE = 'a';` became `export const OPERATION_MODE = 'i';` | 4 | yes |
| Going from the model's frame to the Earth-fixed frame turns positions backwards by sidereal time. (`frame-rotation-direction`) | `src/core/frames.ts` | `const y = -positionTemeKm.x * sinGmst + positionTemeKm.y * cosGmst;` became `const y = positionTemeKm.x * sinGmst + positionTemeKm.y * cosGmst;` | 18 | yes |
| An object is above the horizon when its elevation is greater than ten degrees, not when it equals ten degrees. (`horizon-rule-strict`) | `src/core/observer-geometry.ts` | `return elevationDeg > minElevationDeg;` became `return elevationDeg >= minElevationDeg;` | 11 | yes |
| A share is named by a simple fraction only when it is within three percentage points of it. (`fraction-reach`) | `src/core/phrases.ts` | `export const FRACTION_REACH = { numerator: 3, denominator: 100 } as const;` became `export const FRACTION_REACH = { numerator: 4, denominator: 100 } as const;` | 4 | yes |
| Azimuth is measured clockwise from north. (`azimuth-from-north`) | `src/core/observer-geometry.ts` | `north: { x: -sinLat * cosLon, y: -sinLat * sinLon, z: cosLat },` became `north: { x: sinLat * cosLon, y: sinLat * sinLon, z: -cosLat },` | 8 | yes |
| An observer's height above the ellipsoid is part of where the observer is. (`observer-height`) | `src/core/observer-geometry.ts` | `positionEcefKm: geodeticToEcef(observer.latitudeDeg, observer.longitudeDeg, observer.heightKm),` became `positionEcefKm: geodeticToEcef(observer.latitudeDeg, observer.longitudeDeg, 0),` | 3 | yes |
| A pass is looked for up to the end of the search horizon and not beyond it. (`pass-search-ends-at-its-horizon`) | `src/orbit/passes.ts` | `const nextMs = Math.min(t + step, end);` became `const nextMs = t + step;` | 1 | yes |
| A set in the last part of the search horizon, shorter than one coarse step, is found. (`pass-search-finds-a-set-in-its-last-stretch`) | `src/orbit/passes.ts` | `for (let t = from; t < end; t += step) {` became `for (let t = from; t + step <= end; t += step) {` | 1 | yes |

## The space station comparison

| Rule | File | The edit | Tests failing while broken | Proved |
| --- | --- | --- | --- | --- |
| The computed position is brought from the orbit model frame into the trajectory file frame before the two are compared. (`station-frame-conversion-applied`) | `verification/station/compare.ts` | `fault === 'skip_frame_conversion' ? temeKm : temeToJ2000(temeKm, sample.timeMs);` became `temeKm;` | 4 | yes |
| The equinox angle is taken out of the orbit model frame, not put in twice. (`station-frame-conversion-direction`) | `verification/station/frames.ts` | `rot3(-equinoxOffsetRad(t, equinox))` became `rot3(equinoxOffsetRad(t, equinox))` | 2 | yes |
| Every sample must be within 10 km. (`station-tolerance`) | `verification/station/measure.ts` | `export const TOLERANCE_KM = 10;` became `export const TOLERANCE_KM = 100;` | 4 | yes |
| A sample lies within 12 hours of the element set epoch and of the trajectory file creation time. (`station-sample-window`) | `verification/station/measure.ts` | `export const WINDOW_HOURS = 12;` became `export const WINDOW_HOURS = 24;` | 4 | yes |
| A day with fewer than 30 samples does not count. (`station-samples-per-day`) | `verification/station/measure.ts` | `export const MIN_SAMPLES_PER_DAY = 30;` became `export const MIN_SAMPLES_PER_DAY = 29;` | 1 | yes |
| No sample is later than a manoeuvre the trajectory file lists. (`station-no-sample-after-a-manoeuvre`) | `verification/station/selection.ts` | `: nearBoth.filter((state) => state.timeMs <= earliestManoeuvreMs);` became `: nearBoth;` | 2 | yes |
| A header comment line the tool does not recognise keeps the day from counting until a person has read it. (`station-unread-comment-holds-the-day`) | `verification/station/day.ts` | `if (comments.unrecognised.length > 0 && !person.acceptComments) {` became `if (comments.unrecognised.length > 1000 && !person.acceptComments) {` | 1 | yes |
| The element-set publisher is not asked twice within 2 hours. (`station-publisher-guard`) | `verification/station/fetch.ts` | `export const ELEMENT_SET_MIN_INTERVAL_HOURS = 2;` became `export const ELEMENT_SET_MIN_INTERVAL_HOURS = 0;` | 2 | yes |
| A key in the trajectory file that the comparison does not know is reported, and the run stops. (`station-unknown-key-stops-the-run`) | `verification/station/oem.ts` | `if (!KNOWN_STATION_KEYS[block].includes(key)) {` became `if (key === '') {` | 2 | yes |
| A header time of the trajectory file that cannot be read is reported before the second publisher is asked. (`station-header-times-are-read-before-the-second-request`) | `verification/station/oem.ts` | `      parseUtc(found); ` became `      void found; ` | 2 | yes |
| The element set compared is the standard one for the station, never the supplemental one made from the trajectory itself. (`station-standard-element-set-address`) | `verification/station/fetch.ts` | `/NORAD/elements/gp.php?CATNR=25544&FORMAT=csv` became `/NORAD/elements/supplemental/sup-gp.php?CATNR=25544&FORMAT=csv` | 2 | yes |
| A run makes no request when the element-set publisher was asked less than 2 hours ago. (`station-guard-is-consulted-before-any-request`) | `verification/station/take-day.ts` | `if (!guard.allowed) {` became `if (!guard.allowed && taking.nowMs < 0) {` | 1 | yes |
| A second run on one UTC date makes no request. (`station-one-run-per-utc-date`) | `verification/station/take-day.ts` | `if (taking.runExists(date)) {` became `if (taking.runExists(date) && taking.nowMs < 0) {` | 1 | yes |
| When the trajectory request fails, the element-set publisher is not asked. (`station-second-publisher-not-asked-after-a-failed-request`) | `verification/station/take-day.ts` | `if (!trajectory.ok) {` became `if (!trajectory.ok && taking.nowMs < 0) {` | 1 | yes |
| When the trajectory file is not what the comparison was written for, the element-set publisher is not asked. (`station-second-publisher-not-asked-for-an-unexpected-file`) | `verification/station/take-day.ts` | `if (problem !== null) {` became `if (problem !== null && taking.nowMs < 0) {` | 4 | yes |
| A day whose samples cover hours an earlier counted day covered does not count. (`station-days-do-not-share-their-hours`) | `verification/station/measure.ts` | `if (sharing !== undefined) {` became `if (sharing !== undefined && usedSpans.length < 0) {` | 1 | yes |
| A manoeuvre time supplied by a person is accepted only with the unrecognised header line it was read from. (`station-manoeuvre-time-needs-its-line`) | `verification/station/day.ts` | `if (!Number.isInteger(manoeuvre.fromUnrecognisedLine) || line === undefined) {` became `if (!Number.isInteger(manoeuvre.fromUnrecognisedLine)) {` | 1 | yes |
| The time on disk of a saved element-set file is used by the guard only when its request is not in the record. (`station-guard-does-not-read-a-copied-file-time`) | `verification/station/fetch.ts` | `if (!recordedDates.has(saved.runDate)) times.push(saved.modifiedMs);` became `times.push(saved.modifiedMs);` | 1 | yes |

The names of the first failing tests of each rule are in `report.json`. A pipeline rule is run with the test command set to stop at its first failure, so its count is 1 or the number of tests that could not start.
