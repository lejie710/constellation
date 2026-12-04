# The tests can fail

Written by `node tools/prove-tests-fail.mjs` from `tools/rule-breaks.json`. Not edited by hand.

For each rule: one edit that breaks it, the test command run and required to fail, the file put back byte for byte. Then each command run once more on the restored files and required to pass.

- Run: 2026-12-04T21:00:38Z
- System: win32-x64, Node v24.22.0
- Rules broken: 292. Tests failed, and passed again after restoring, for 292 of them.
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
| `npm run build && npx playwright test tests/e2e/story.spec.ts` | 0 |
| `npm run build && npx playwright test tests/e2e/story-colours.spec.ts` | 0 |
| `npx vitest run src/story/story-plan.test.ts` | 0 |
| `npx vitest run src/core/dashboard-words.test.ts` | 0 |
| `npm run build && npx playwright test tests/e2e/dashboard.spec.ts` | 0 |
| `npx vitest run src/scene/dashboard-look.test.ts` | 0 |
| `npx vitest run src/core/ticker.test.ts` | 0 |
| `npx vitest run src/core/cities.test.ts` | 0 |
| `npx vitest run src/core/places.test.ts` | 0 |
| `npx vitest run src/scene/picking.test.ts` | 0 |
| `npx vitest run src/scene/dashboard-view.test.ts` | 0 |
| `npx vitest run src/core/proof-words.test.ts` | 0 |
| `npx vitest run tests/unit/generated-files.test.ts` | 0 |
| `npx vitest run src/core/published.test.ts src/core/proof-words.test.ts` | 0 |
| `npx vitest run src/core/published.test.ts` | 0 |
| `npx vitest run src/core/page-places.test.ts` | 0 |
| `npx vitest run src/core/method-words.test.ts` | 0 |
| `npm run build && npx playwright test tests/e2e/chrome.spec.ts` | 0 |
| `npx vitest run src/core/foot-words.test.ts` | 0 |
| `npx vitest run tests/unit/method-shell.test.ts` | 0 |
| `npx vitest run src/method/method-html.test.ts` | 0 |
| `npx vitest run tests/unit/page-shell.test.ts` | 0 |
| `npx vitest run src/core/answer-words.test.ts` | 0 |
| `npx vitest run src/ask/ask-plan.test.ts` | 0 |
| `npx vitest run tests/unit/catalogue-questions.test.ts` | 0 |
| `npm run build && npx playwright test tests/e2e/ask.spec.ts` | 0 |
| `npx vitest run tests/unit/page-states-pipeline-rules.test.ts` | 0 |
| `npx vitest run src/scene/label-side.test.ts` | 0 |
| `npm run build && npx playwright test tests/e2e/place-label.spec.ts` | 0 |
| `npx vitest run src/scene/ask-view.test.ts` | 0 |
| `npx vitest run src/scene/picture-touch-rules.test.ts` | 0 |
| `npm run build && npx playwright test tests/e2e/ask-touch.spec.ts` | 0 |
| `npx vitest run src/core/device-level.test.ts` | 0 |
| `npx vitest run src/core/stop-one-words.test.ts` | 0 |
| `npx vitest run tests/unit/phone-sheet.test.ts` | 0 |
| `npm run build && npx playwright test tests/e2e/phone.spec.ts` | 0 |
| `npm run build && npx playwright test tests/e2e/phone.spec.ts -g "own dark ground"` | 0 |
| `npm run build && npx playwright test tests/e2e/phone.spec.ts -g "short phone"` | 0 |
| `npm run build && npx playwright test tests/e2e/phone.spec.ts -g "JavaScript off"` | 0 |
| `npm run build && npx playwright test tests/e2e/phone.spec.ts -g "picked high"` | 0 |
| `node tools/readme-figures.mjs` | 0 |
| `npx vitest run src/core/refresh.test.ts` | 0 |
| `npx vitest run tests/unit/refresh-real-files.test.ts` | 0 |
| `npx vitest run src/data/live-refresh.test.ts` | 0 |
| `npx vitest run src/orbit/reload.test.ts` | 0 |
| `npm run build && npx playwright test tests/e2e/refresh.spec.ts -g "before the first points"` | 0 |
| `npm run build && npx playwright test tests/e2e/refresh.spec.ts -g "arrives whole"` | 0 |
| `npm run build && npx playwright test tests/e2e/refresh.spec.ts -g "without moving the reader"` | 0 |
| `npm run build && npx playwright test tests/e2e/refresh.spec.ts -g "keeps only the fetched texts"` | 0 |
| `npm run build && npx playwright test tests/e2e/refresh.spec.ts -g "with the data site blocked"` | 0 |
| `npm run build && npx playwright test tests/e2e/refresh.spec.ts -g "a round that is refused"` | 0 |
| `npm run build && npx playwright test tests/e2e/refresh.spec.ts -g "lets go of a picked object"` | 0 |
| `npm run build && npx playwright test tests/e2e/phone.spec.ts -g "every resting place has its words"` | 0 |
| `npx vitest run src/orbit/element-columns.test.ts` | 0 |
| `npx vitest run src/data/element-facts.test.ts` | 0 |
| `npm run build && npx playwright test tests/e2e/first-screen.spec.ts -g "wait for the orbit columns alone"` | 0 |
| `npm run build && npx playwright test tests/e2e/first-screen.spec.ts -g "names of the objects"` | 0 |
| `npm run build && npx playwright test tests/e2e/first-screen.spec.ts -g "asked for by the page itself"` | 0 |
| `npm run build && npx playwright test tests/e2e/first-screen.spec.ts -g "not those of the manifest|holds fewer rows"` | 0 |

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
| The question starlink_share counts as drawn only the Starlink satellites that are drawn. (`question-starlink-share-of-the-drawn`) | `pipeline/sql/questions/starlink_share.sql` | `WHEN drawn = 1 AND operator = 'Starlink'` became `WHEN operator = 'Starlink'` | 1 | yes |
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
| A count is printed as a whole number with commas between groups of three digits. (`count-wording`) | `src/core/phrases.ts` | `(\d{3})+$)/g, ','` became `(\d{3})+$)/g, '.'` | 40 | yes |
| The number in the first sentence is the orbit worker’s own count of the objects above the observer. (`sentence-states-the-workers-count`) | `src/main.ts` | `elCount.textContent = formatCount(frame.aboveCount);` became `elCount.textContent = formatCount(frame.placedCount);` | 6 | yes |
| A point is lit when the worker marked the object as above the observer, and only then. (`point-state-from-the-workers-marks`) | `src/scene/attributes.ts` | `: above[i] === 1` became `: above[i] === 0` | 1 | yes |
| Trails are drawn for the objects above the observer and for no others. (`trails-for-objects-above-only`) | `src/scene/attributes.ts` | `if (head.above[i] !== 1) continue;` became `if (head.above[i] === 1) continue;` | 3 | yes |
| With reduced motion the camera does not move in: it stands at the designed height at once. (`no-opening-move-with-reduced-motion`) | `src/scene/camera-pose.ts` | `if (reducedMotion) return 1;` became `if (reducedMotion) return OPENING.startFactor;` | 1 | yes |
| With reduced motion the picture does not glide after the scroll: it is where the scroll is. (`scroll-does-not-glide-with-reduced-motion`) | `src/story/scroll-driver.ts` | `if (reducedMotion) return targetPx;` became `if (!reducedMotion) return targetPx;` | 4 | yes |
| A label pinned to the picture is placed with the same projection the canvas is drawn with. (`labels-land-where-the-canvas-draws`) | `src/scene/projection.ts` | `m[11] = -1;` became `m[11] = -0.9;` | 10 | yes |
| The small line says "most" only when more than half of the lit points are outside the picture. (`small-line-says-most-above-half`) | `src/core/stop-one-words.ts` | `window.outside > MOST_SHARE * window.above` became `window.outside >= MOST_SHARE * window.above` | 1 | yes |
| The count in the public description is the number of drawn objects rounded to the nearest thousand. (`description-count-is-rounded`) | `src/core/phrases.ts` | `return formatCount(Math.round(count / 1000) * 1000);` became `return formatCount(Math.floor(count / 1000) * 1000);` | 1 | yes |
| What an object is reaches the picture by its catalogue number, never by its position in a file. (`classes-matched-by-catalogue-number`) | `src/data/drawn-csv.ts` | `const row = rowOf.get(objectIds[i] ?? 0);` became `const row = i < drawn.noradIds.length ? i : undefined;` | 2 | yes |
| The element sets written column by column are read back as exactly the text of elements.csv. (`element-columns-rebuild-the-csv`) | `src/orbit/element-columns.ts` | `field.includes(',') || field.includes('"')` became `field.includes('"')` | 1 | yes |
| A row of drawn.csv with three fields is refused, never read with its year taken for its operator. (`drawn-row-has-four-fields`) | `src/data/drawn-csv.ts` | `last <= second) {` became `last < second) {` | 1 | yes |
| After the orbit worker has failed every request is refused at once, so the page never waits for an answer that cannot come. (`failed-worker-refuses-requests`) | `src/data/orbit-client.ts` | `if (this.#failed !== null) return Promise.reject(this.#failed);` became `` | 1 | yes |
| A pause longer than a trail can bridge is recognised, so old places are never joined to new ones. (`trail-history-knows-a-gap`) | `src/scene/attributes.ts` | `timeMs > last.timeMs + 2 * this.#stepMs` became `timeMs < 0` | 1 | yes |
| The number in the sentence is the count of the newest answer, held against the orbit logic run outside the page at the same instant. (`sentence-shows-the-newest-answer`) | `src/main.ts` | `elCount.textContent = formatCount(frame.aboveCount);` became `elCount.textContent = formatCount(probe.frames === 0 ? frame.aboveCount : probe.aboveCount);` | 3 | yes |
| When the objects cannot be computed the sentence stands without a number and the page says so. (`no-objects-state-is-shown`) | `src/main.ts` | `elRule.textContent = noObjectsLine();` became `` | 3 | yes |
| The cue at the foot of the first screen is gone once the reader has scrolled. (`cue-fades-with-scroll`) | `src/main.ts` | `fade(elCue, 'cue', shows.cue);` became `` | 6 | yes |

## The orbit code

| Rule | File | The edit | Tests failing while broken | Proved |
| --- | --- | --- | --- | --- |
| The frame is turned by Greenwich sidereal time as the orbit model defines it. (`sidereal-time`) | `src/core/time.ts` | `67_310.548_41 +` became `67_550.548_41 +` | 4 | yes |
| The model's time argument is minutes from the element set's epoch. (`time-unit`) | `src/orbit/propagate.ts` | `(timeMs - record.epochMs) / MS_PER_MINUTE` became `(timeMs - record.epochMs) / 1000` | 35 | yes |
| Records are built in the operation mode the published cases were produced in. (`operation-mode`) | `src/orbit/record.ts` | `export const OPERATION_MODE = 'a';` became `export const OPERATION_MODE = 'i';` | 4 | yes |
| Going from the model's frame to the Earth-fixed frame turns positions backwards by sidereal time. (`frame-rotation-direction`) | `src/core/frames.ts` | `const y = -positionTemeKm.x * sinGmst + positionTemeKm.y * cosGmst;` became `const y = positionTemeKm.x * sinGmst + positionTemeKm.y * cosGmst;` | 18 | yes |
| An object is above the horizon when its elevation is greater than ten degrees, not when it equals ten degrees. (`horizon-rule-strict`) | `src/core/observer-geometry.ts` | `return elevationDeg > minElevationDeg;` became `return elevationDeg >= minElevationDeg;` | 11 | yes |
| A share is named by a simple fraction only when it is within three percentage points of it. (`fraction-reach`) | `src/core/phrases.ts` | `export const FRACTION_REACH = { numerator: 3, denominator: 100 } as const;` became `export const FRACTION_REACH = { numerator: 4, denominator: 100 } as const;` | 7 | yes |
| Azimuth is measured clockwise from north. (`azimuth-from-north`) | `src/core/observer-geometry.ts` | `north: { x: -sinLat * cosLon, y: -sinLat * sinLon, z: cosLat },` became `north: { x: sinLat * cosLon, y: sinLat * sinLon, z: -cosLat },` | 8 | yes |
| An observer's height above the ellipsoid is part of where the observer is. (`observer-height`) | `src/core/observer-geometry.ts` | `positionEcefKm: geodeticToEcef(observer.latitudeDeg, observer.longitudeDeg, observer.heightKm),` became `positionEcefKm: geodeticToEcef(observer.latitudeDeg, observer.longitudeDeg, 0),` | 3 | yes |
| A pass is looked for up to the end of the search horizon and not beyond it. (`pass-search-ends-at-its-horizon`) | `src/orbit/passes.ts` | `const nextMs = Math.min(t + step, end);` became `const nextMs = t + step;` | 1 | yes |
| A set in the last part of the search horizon, shorter than one coarse step, is found. (`pass-search-finds-a-set-in-its-last-stretch`) | `src/orbit/passes.ts` | `for (let t = from; t < end; t += step) {` became `for (let t = from; t + step <= end; t += step) {` | 1 | yes |

## The space station comparison

| Rule | File | The edit | Tests failing while broken | Proved |
| --- | --- | --- | --- | --- |
| The computed position is brought from the orbit model frame into the trajectory file frame before the two are compared. (`station-frame-conversion-applied`) | `verification/station/compare.ts` | `fault === 'skip_frame_conversion' ? temeKm : temeToJ2000(temeKm, sample.timeMs);` became `temeKm;` | 5 | yes |
| The equinox angle is taken out of the orbit model frame, not put in twice. (`station-frame-conversion-direction`) | `verification/station/frames.ts` | `rot3(-equinoxOffsetRad(t, equinox))` became `rot3(equinoxOffsetRad(t, equinox))` | 2 | yes |
| Every sample must be within 10 km. (`station-tolerance`) | `verification/station/measure.ts` | `export const TOLERANCE_KM = 10;` became `export const TOLERANCE_KM = 100;` | 4 | yes |
| A sample lies within 12 hours of the element set epoch; the trajectory file creation time selects nothing (the measure as amended on 2026-12-03). (`station-sample-window`) | `verification/station/measure.ts` | `export const WINDOW_HOURS = 12;` became `export const WINDOW_HOURS = 24;` | 7 | yes |
| The age of the trajectory file at each sample is the sample time minus the file creation time. (`station-trajectory-file-age-recorded`) | `verification/station/compare.ts` | `trajectoryAgeHours: (sample.timeMs - creationMs) / 3_600_000,` became `trajectoryAgeHours: (sample.timeMs - epochMs) / 3_600_000,` | 2 | yes |
| The amendment statement says that the dropped condition rested on an assumption that had not been checked. (`station-amendment-admits-the-unchecked-assumption`) | `verification/station/measure.ts` | `which had not been checked.` became `as expected.` | 1 | yes |
| The summary states that the sample rule was amended after the first run, what had been seen, and what the change costs. (`station-amendment-stated-with-the-result`) | `verification/station/summary.ts` | `for (const paragraph of amendmentParagraphs()) {` became `for (const paragraph of amendmentParagraphs().slice(0, 0)) {` | 1 | yes |
| When two days fetched the same trajectory file, the summary says that they compare different element sets against the same prediction. (`station-unchanged-file-is-said`) | `verification/station/summary.ts` | `if (sameFileAs.length > 0) {` became `if (sameFileAs.length > 1000) {` | 1 | yes |
| A day with fewer than 30 samples does not count. (`station-samples-per-day`) | `verification/station/measure.ts` | `export const MIN_SAMPLES_PER_DAY = 30;` became `export const MIN_SAMPLES_PER_DAY = 29;` | 1 | yes |
| No sample is later than a manoeuvre the trajectory file lists. (`station-no-sample-after-a-manoeuvre`) | `verification/station/selection.ts` | `: nearEpoch.filter((state) => state.timeMs <= earliestManoeuvreMs);` became `: nearEpoch;` | 2 | yes |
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

## story

| Rule | File | The edit | Tests failing while broken | Proved |
| --- | --- | --- | --- | --- |
| Only a working satellite is counted for Starlink; one recorded as not working is part of everything else. (`story-starlink-is-working-only`) | `src/core/story-words.ts` | `if (classCode !== WORKING) return STORY_GROUP.rest;` became `` | 5 | yes |
| Junk is debris, rocket bodies and payloads recorded as not working, and nothing else. (`story-junk-is-three-kinds`) | `src/core/story-words.ts` | `  OBJECT_CLASSES.indexOf('payload_not_working'), ` became `` | 4 | yes |
| The counts of the second and third stops are of the objects the worker placed this second. (`story-counts-only-what-is-placed`) | `src/core/story-words.ts` | `if (placed[i] !== 1) continue;` became `` | 2 | yes |
| The year of "launched since" is the latest from which at least half of the working satellites drawn were launched. (`story-since-year-is-half-or-more`) | `src/core/story-words.ts` | `if (since * 2 >= working) return { year: firstYear + k, since, working };` became `if (since * 2 > working) return { year: firstYear + k, since, working };` | 2 | yes |
| The dial's count line names the catalogue's last day for its last, unfinished year. (`story-last-year-names-the-catalogue-day`) | `src/core/story-words.ts` | `return year === lastYear` became `return year < 0` | 1 | yes |
| The junk sentence counts over everything catalogued in Earth orbit, not over what is drawn. (`story-junk-is-over-the-catalogue`) | `src/core/story-words.ts` | `inEarthOrbit: counts.in_earth_orbit,` became `inEarthOrbit: counts.drawn,` | 2 | yes |
| Every year of the dial has the same length of scroll, the last one included. (`dial-every-year-same-scroll`) | `src/core/year-dial.ts` | `const yearExact = firstYear + share * years;` became `const yearExact = firstYear + share * (years - 1);` | 3 | yes |
| Between two years the marker stands on the line between their values. (`dial-marker-on-the-curve`) | `src/core/year-dial.ts` | `((values[k1] ?? 0) - (values[k0] ?? 0)) * (clamped - k0)` became `0` | 1 | yes |
| A history file with a missing year is refused, because the dial gives every year the same scroll. (`history-years-follow-each-other`) | `src/data/history-csv.ts` | `else if (Number(year) !== firstYear + row - 1) {` became `else if (row < 0) {` | 1 | yes |
| Each object's group, junk mark and launch year are matched by catalogue number, never by row. (`story-attributes-by-catalogue-number`) | `src/data/drawn-csv.ts` | `const row = rowByNumber.get(objectIds[i] ?? 0);` became `const row = i < drawn.noradIds.length ? i : undefined;` | 2 | yes |
| With reduced motion the dial still follows the scroll. (`scroll-dial-follows-with-reduced-motion`) | `src/story/scroll-driver.ts` | `if (reducedMotion && segment.reducedMotion !== 'follow') {` became `if (reducedMotion) {` | 2 | yes |
| The reader's place is kept as a stretch and a share of it, so another window height returns to the same place in the story. (`scroll-place-is-a-share-of-a-stretch`) | `src/story/scroll-driver.ts` | `return Math.round(from + place.share * ((marksPx[stretch + 1] ?? from) - from));` became `return Math.round(from + place.share * 100);` | 2 | yes |
| Colour comes to mean whose in the middle of the travel to the second stop. (`story-colours-switch-to-whose`) | `src/story/story-plan.ts` | `whose: story * smoothBetween(COLOUR_TURNS.whose[0], COLOUR_TURNS.whose[1], scroll.travel.eased),` became `whose: 0,` | 3 | yes |
| At the last year the dial's count line gives way to the sentence: one sentence and one small line. (`story-count-line-gives-way`) | `src/story/story-plan.ts` | `count: round2(1 - arrival),` became `count: 1,` | 1 | yes |
| The third stop's camera steps add up from the whole-Earth view. (`story-camera-steps-add-up`) | `src/scene/camera-pose.ts` | `HISTORY_TRAVEL.dial[of] * shares.dial +` became `` | 1 | yes |
| The key of the second stop states the counts of this second's answer, held against the orbit logic run outside the page. (`story-key-states-this-seconds-count`) | `src/main.ts` | `put(byId('whose-net'), formatCount(now.starlink));` became `put(byId('whose-net'), formatCount(now.working));` | 1 | yes |
| A block of words is not shown before its numbers exist. (`story-words-wait-for-their-numbers`) | `src/main.ts` | `fade(elWhose, 'whose', shows.whose * told);` became `fade(elWhose, 'whose', shows.whose);` | 2 | yes |
| For a visitor who asked for reduced motion the camera does not float. (`story-no-float-with-reduced-motion`) | `src/main.ts` | `reduced ? 0 : travel,` became `travel,` | 6 | yes |
| A window that changes size scrolls the reader back to the same place in the story. (`story-place-kept-on-resize`) | `src/main.ts` | `window.scrollTo(0, kept);` became `` | 1 | yes |
| The dial is two window heights of scroll, as the design settles it. (`story-dial-is-two-windows`) | `src/styles/page.css` | `--s3-dial: 200vh;` became `--s3-dial: 350vh;` | 5 | yes |
| The year shown is the year the scroll stands on. (`story-year-readout-follows-the-dial`) | `src/main.ts` | `put(elYear, String(shownYear));` became `put(elYear, String(shownYear - 1));` | 6 | yes |

## story-picture

| Rule | File | The edit | Tests failing while broken | Proved |
| --- | --- | --- | --- | --- |
| The picture draws green on exactly the objects marked as junk. (`picture-green-is-junk`) | `src/scene/shaders.ts` | `int junk = aJunk > 0.5 ? 1 : 0;` became `int junk = aJunk > 0.5 ? 0 : 1;` | 1 | yes |
| The junk marks of the objects are what the picture's junk attribute holds. (`picture-junk-marks-reach-their-buffer`) | `src/scene/globe-scene.ts` | `(pointJunk.array as Uint8Array).set(junk);` became `(pointJunk.array as Uint8Array).set(groups);` | 1 | yes |
| At stop 2 the picture draws Starlink in its own colour and other working satellites in theirs. (`picture-group-colours-in-order`) | `src/scene/globe-scene.ts` | `uGroupColour: { value: WHOSE_POINTS.map(styleColour) },` became `uGroupColour: { value: WHOSE_POINTS.map(styleColour).reverse() },` | 1 | yes |
| On the dial the picture lights an object once the year has reached its launch year, not before. (`picture-lit-by-launch-year`) | `src/scene/shaders.ts` | `float age = uYear - aYear;` became `float age = aYear - uYear;` | 2 | yes |

## story-fix

| Rule | File | The edit | Tests failing while broken | Proved |
| --- | --- | --- | --- | --- |
| A sentence that needs a number is not in the page to be read, by eye, screen reader or search, until the number is written. (`story-no-sentence-without-its-number`) | `index.html` | `<div class="beat beat--junk" id="beat-junk" hidden>` became `<div class="beat beat--junk" id="beat-junk">` | 2 | yes |
| A story whose files arrive after the reader comes in over a moment, words and colours together, not in one frame. (`story-arrives-over-a-moment`) | `src/main.ts` | `: smoothBetween(0, 1, (tickMs - toldAtMs) / STORY_ARRIVES_MS);` became `: 1;` | 1 | yes |
| With reduced motion the cue still fades with the share of the travel scrolled, not with the travel's cut. (`cue-leaves-with-the-first-scroll-in-reduced-motion`) | `src/story/story-plan.ts` | `cue: round2(1 - between(WORD_FADES.cueOut, scroll.travelScrolled)),` became `cue: round2(1 - between(WORD_FADES.cueOut, scroll.travel.raw)),` | 1 | yes |
| With reduced motion the page gives the cue the share of the travel actually scrolled, so it is gone before it could cross the ring's label. (`cue-gone-before-the-ring-label-in-reduced-motion`) | `src/main.ts` | `travelScrolled: scroll.scrolled('travel'),` became `travelScrolled: scroll.value('travel').raw,` | 1 | yes |

## dashboard

| Rule | File | The edit | Tests failing while broken | Proved |
| --- | --- | --- | --- | --- |
| Where two areas overlap, the smaller names the cell of the place grid. (`places-smaller-area-wins`) | `pipeline/geography.py` | `for area in sorted(areas, key=lambda a: (-a["area"], a["name"])):` became `for area in sorted(areas, key=lambda a: (a["area"], a["name"])):` | 1 | yes |
| A cell whose centre is in a country is named by the country, not by the sea around it. (`places-country-before-sea`) | `pipeline/geography.py` | `for areas in (marine_areas, country_areas):` became `for areas in (country_areas, marine_areas):` | 1 | yes |
| A cell belongs to an area only when its centre is inside the outline. (`places-cell-by-its-centre`) | `pipeline/geography.py` | `first = max(math.ceil((start + 180) * CELLS_PER_DEGREE - 0.5), 0)` became `first = max(math.floor((start + 180) * CELLS_PER_DEGREE - 0.5), 0)` | 1 | yes |
| A corner of an outline that lies exactly on a row's centre line is counted once, so every row has an even number of crossings. (`places-corner-on-a-row-centre-counted-once`) | `pipeline/geography.py` | `first = math.floor((90 - high) * CELLS_PER_DEGREE - 0.5)` became `first = math.floor((90 - high) * CELLS_PER_DEGREE - 0.5) + 1` | 1 | yes |
| A picked object's sentence ends in one full stop, also where the place name ends in its own. (`picked-sentence-ends-in-one-full-stop`) | `src/core/dashboard-words.ts` | `(sentence.endsWith('.') ? sentence : '${sentence}.')` became `'${sentence}.'` | 1 | yes |
| For a visitor the heading says "above your location"; only the smaller lines say "you". (`heading-names-a-visitors-location-in-full`) | `src/core/dashboard-words.ts` | `where === 'home' ? HOME_NAME : 'your location';` became `where === 'home' ? HOME_NAME : 'you';` | 1 | yes |
| The dashboard's controls cannot take focus until the dashboard is the screen at rest. (`dashboard-unreachable-until-at-rest`) | `src/dashboard/dashboard.ts` | `container.inert = !active;` became `container.inert = false;` | 3 | yes |
| At the dashboard the ring's label is shown only where it stands within a stated distance of the ring's line. (`ring-label-stays-on-the-ring-or-is-not-shown`) | `src/main.ts` | `left - ringX <= RING_LABEL_CLEAR.maxFromRingPx &&` became `left - ringX <= Infinity &&` | 1 | yes |
| The clock beside the place's name is shown only while the sky is observed from Penang. (`clock-only-beside-the-pages-own-place`) | `src/main.ts` | `elPlace.classList.toggle('has-clock', leaving > 0.5 && observerIsHome);` became `elPlace.classList.toggle('has-clock', leaving > 0.5);` | 2 | yes |
| At the dashboard the dust, the ring and the trails have their own quieter values, reached evenly from the first screen's. (`dashboard-dust-is-fainter-than-the-first-screens`) | `src/scene/dashboard-look.ts` | `const t = Math.min(1, Math.max(0, share));` became `const t = 0;` | 2 | yes |
| The empty part of a block of words is picture: an object seen there is picked by a click, and a click on the words picks nothing. (`empty-part-of-a-word-block-is-picture`) | `src/touch/picture-touch.ts` | `return !onWords(target, x, y);` became `return false;` | 1 | yes |
| The nearest object is drawn larger and paler over its own point, so it can be told from its neighbours inside its ring. (`nearest-object-drawn-larger-and-paler`) | `src/dashboard/dashboard.ts` | `drawMarked(context, nearest);` became `` | 1 | yes |
| The city list is sorted by population, largest first, whatever the order of the source file. (`cities-largest-first`) | `pipeline/geography.py` | `rows.sort(key=lambda row: (-row[4], row[0], row[1], row[2], row[3]))` became `rows.sort(key=lambda row: (row[0], row[1], row[2], row[3]))` | 1 | yes |
| Of the working satellites overhead, only those the name rule gives to Starlink are counted as Starlink. (`overhead-starlink-by-the-name-rule`) | `src/core/dashboard-words.ts` | `if (groups[i] === STORY_GROUP.starlink) starlink++;` became `if (groups[i] !== STORY_GROUP.rest) starlink++;` | 4 | yes |
| The nearest object is one the worker could place. (`nearest-is-a-placed-object`) | `src/core/dashboard-words.ts` | `if (placed[i] === 1 && km < bestKm) {` became `if (km < bestKm) {` | 1 | yes |
| A shortcut whose name says what it is has no kind in its sentence: a space station is never called a satellite. (`station-is-not-called-a-satellite`) | `src/core/dashboard-words.ts` | `return { name: unsaid.plainName ?? catalogueName, kind: null };` became `return { name: unsaid.plainName ?? catalogueName, kind };` | 2 | yes |
| The ticker shows at most one crossing in each gap. (`ticker-one-in-each-gap`) | `src/core/ticker.ts` | `timeMs - this.#lastShownMs < TICKER_MIN_GAP_MS) return null;` became `timeMs - this.#lastShownMs < 0) return null;` | 2 | yes |
| The nearest city is the one the least distance away along the ground. (`nearest-city-least-distance`) | `src/core/cities.ts` | `if (best === null || distanceKm < best.distanceKm) best = { city, distanceKm };` became `if (best === null || distanceKm > best.distanceKm) best = { city, distanceKm };` | 2 | yes |
| A lookup in the place grid takes the run that begins at or before the column. (`place-lookup-run-at-or-before`) | `src/core/places.ts` | `if ((grid.runs[middle * 2] ?? 0) <= column) low = middle;` became `if ((grid.runs[middle * 2] ?? 0) < column) low = middle;` | 4 | yes |
| An object hidden behind the Earth is never picked. (`pick-never-behind-the-earth`) | `src/scene/picking.ts` | `if (!projectPoint(projector, sx, sy, sz, scratch).visible) continue;` became `projectPoint(projector, sx, sy, sz, scratch);` | 1 | yes |
| A press that travelled is a drag and never a click. (`drag-never-picks`) | `src/scene/picking.ts` | `return travelledPx <= limit && heldMs <= CLICK_WITHIN_MS;` became `return heldMs <= CLICK_WITHIN_MS;` | 2 | yes |
| A drag turns the window north and south only as far as its room: the poles are never crossed. (`drag-stops-short-of-the-poles`) | `src/scene/dashboard-view.ts` | `turnedLatitudeDeg: clamp(view.turnedLatitudeDeg + latitudeDeg, min, max),` became `turnedLatitudeDeg: view.turnedLatitudeDeg + latitudeDeg,` | 1 | yes |
| A visitor's count and Penang's count are of the same second. (`both-counts-of-the-same-second`) | `src/dashboard/dashboard.ts` | `const home = orbit.frame(frame.timeMs);` became `const home = orbit.frame(frame.timeMs + 600_000);` | 2 | yes |
| The city list and the place grid are asked for only when the dashboard is reached. (`dashboard-data-only-when-reached`) | `src/main.ts` | `if (direct) dash.reached();` became `dash.reached();` | 1 | yes |
| The dashboard's block is not in the page to be read until its numbers are written. (`dashboard-hidden-until-its-numbers`) | `index.html` | `<div class="stop__pinned" id="dash" hidden></div>` became `<div class="stop__pinned" id="dash"></div>` | 1 | yes |
| On the way home the story's colours go out, so a point means what it meant on the first screen. (`way-home-puts-the-story-colours-out`) | `src/story/story-plan.ts` | `const story = 1 - smoothBetween(COLOUR_TURNS.home[0], COLOUR_TURNS.home[1], scroll.home.eased);` became `const story = 1;` | 2 | yes |

## settled

| Rule | File | The edit | Tests failing while broken | Proved |
| --- | --- | --- | --- | --- |
| At stop 2 a Starlink point is rose wherever its centre falls among the pixels; another colour is not taken for it. (`picture-starlink-is-rose`) | `src/scene/constants.ts` | `{ colour: '#ff5c8a', opacity: 1, sizePx: 2.9 },` became `{ colour: '#5cff8a', opacity: 1, sizePx: 2.9 },` | 1 | yes |
| At stop 2 Starlink is drawn at full strength: most of its points reach it in their brightest pixel. (`picture-starlink-at-full-strength`) | `src/scene/constants.ts` | `{ colour: '#ff5c8a', opacity: 1, sizePx: 2.9 },` became `{ colour: '#ff5c8a', opacity: 0.7, sizePx: 2.9 },` | 1 | yes |
| A space station reads by its plain name and without a kind, also when picked by a click or with the keyboard. (`station-never-called-a-satellite`) | `src/core/dashboard-words.ts` | `if (unsaid !== undefined) return` became `if (unsaid !== undefined && reachedBy !== null) return` | 2 | yes |
| The dashboard names a picked object through the one naming rule, so a clicked space station reads by its plain name on the page. (`station-plain-name-reaches-the-page`) | `src/touch/picture-touch.ts` | `      OBJECT_CLASSES[host.classCodes[picked.index] ?? -1] ?? null,       picked.shortcut,` became `      OBJECT_CLASSES[host.classCodes[picked.index] ?? -1] ?? null,       null,` | 4 | yes |
| Where the grid names no place under a picked object, the sentence gives latitude and longitude. (`unnamed-place-reads-as-coordinates`) | `src/core/dashboard-words.ts` | `? coordinateWords(facts.groundLatitudeDeg, facts.groundLongitudeDeg)` became `? 'open water'` | 1 | yes |

## chrome

| Rule | File | The edit | Tests failing while broken | Proved |
| --- | --- | --- | --- | --- |
| A measure that missed is worded as a miss on the page. (`proof-miss-worded-as-miss`) | `src/core/proof-words.ts` | `? 'One is a miss: ${named}'` became `? 'One differs: ${named}'` | 2 | yes |
| A measure that is not complete says not complete, with the days so far. (`proof-incomplete-says-so`) | `src/core/proof-words.ts` | `days so far: not complete.'` became `days so far.'` | 4 | yes |
| The station's line always says that one condition of its rule was amended after the first run. (`proof-amendment-always-said`) | `src/core/proof-words.ts` | `  text += amendmentWords(proof);` became `  text += '';` | 4 | yes |
| The figures of the proof, on the main page's foot and on the method page, are what the evidence files give, not typed in. (`proof-figures-are-the-evidence`) | `tools/write-proof.mjs` | `  passed: totals.passed,` became `  passed: totals.cases,` | 1 | yes |
| An evidence file has no link until the repository has a public address. (`evidence-named-not-linked-while-unset`) | `src/core/published.ts` | `return published.repositoryFilesUrl === null ? null : published.repositoryFilesUrl + path;` became `return String(published.repositoryFilesUrl) + path;` | 2 | yes |
| The page carries no address of a link-preview picture while the site has none. (`link-preview-needs-the-site-address`) | `src/core/published.ts` | `if (published.siteUrl === null) return '';` became `if (published.siteUrl === '') return '';` | 2 | yes |
| A scroll position belongs to the next place once that place's words have arrived. (`place-begins-with-its-words`) | `src/core/page-places.ts` | `whose: 0.6,` became `whose: 0.9,` | 1 | yes |
| A way of more than 1.6 windows between two places is cut, not scrolled. (`place-far-way-is-cut`) | `src/core/page-places.ts` | `export const NEAR_WINDOWS = 1.6;` became `export const NEAR_WINDOWS = 16;` | 1 | yes |
| The method page states the horizon rule from the page's own constant. (`method-states-the-horizon-rule`) | `src/core/method-words.ts` | `'An object is above a place when it is more than ${String(minElevationDeg)}° above that place’s horizon. '` became `'An object is above a place when it is more than 10° above that place’s horizon. '` | 1 | yes |
| The share of the place grid without a name is stated as a share of the Earth's surface. (`method-unnamed-share-is-of-the-surface`) | `src/core/method-words.ts` | `percentWords(grid.surfaceWithoutNameShare, 1)` became `percentWords(grid.cellsWithoutName, grid.cells)` | 1 | yes |
| The drawing of the name is what the script gives from the shipped typeface. (`logo-is-drawn-from-the-typeface`) | `tools/draw-logo.mjs` | `const POINT_SCALE = 1.14;` became `const POINT_SCALE = 1.5;` | 1 | yes |
| The address follows the reader's place without adding to the history. (`address-follows-without-history`) | `src/chrome/chrome.ts` | `window.history.replaceState(` became `window.history.pushState(` | 1 | yes |
| The marker distinguishes the place the reader is at. (`marker-marks-the-current-place`) | `src/chrome/chrome.ts` | `if (key === place) link.setAttribute('aria-current', 'location');` became `if (key === place) link.setAttribute('data-current', 'location');` | 14 | yes |
| A page opened with a place in its address goes to that place. (`address-with-a-place-opens-there`) | `src/chrome/chrome.ts` | `    held = first; ` became `    held = null; ` | 6 | yes |
| Under the foot the credit and the pinned labels step out. (`foot-covers-the-picture`) | `src/chrome/chrome.ts` | `root.classList.toggle('is-foot', covered);` became `root.classList.toggle('is-foot', false);` | 2 | yes |
| Scrolling on below the dashboard leaves it: what was picked is let go and its controls are out of reach under the foot. (`dashboard-left-below`) | `src/main.ts` | `const atRest = homeShare === 1 && scroll.shownPx <= dashRestEndPx + PLACE_KEPT_WITHIN_PX;` became `const atRest = homeShare === 1;` | 1 | yes |

## method

| Rule | File | The edit | Tests failing while broken | Proved |
| --- | --- | --- | --- | --- |
| The foot's line of the orbit model counts the cases that missed, in the word miss. (`foot-line-counts-misses-plainly`) | `src/core/proof-words.ts` | `${missed === 1 ? 'is a miss' : 'are misses'}.'),` became `${missed === 1 ? 'differs' : 'differ'}.'),` | 2 | yes |
| The foot's line of the space station says not complete until every day is counted. (`foot-line-says-not-complete`) | `src/core/proof-words.ts` | `sentence += ' so far, not complete${largest}.';` became `sentence += ' so far${largest}.';` | 4 | yes |
| The foot's line of the catalogue words a row no rule explains as a miss. (`foot-line-words-pipeline-miss`) | `src/core/proof-words.ts` | `(unaccounted === 0 ? 'unaccounted for; ' : 'unaccounted for, a miss; ') +` became `(unaccounted === 0 ? 'unaccounted for; ' : 'unaccounted for; ') +` | 1 | yes |
| The main page's foot has one link that opens the method page. (`foot-links-to-the-method-page`) | `src/chrome/foot.ts` | `  link.href = METHOD_PAGE;` became `  link.href = '#now';` | 2 | yes |
| The foot takes the pointer, so its links can be pressed over the picture. (`foot-takes-the-pointer`) | `src/chrome/foot.css` | `  pointer-events: auto;   /* The picture stays behind it, dimmed: the foot is for reading. */` became `  pointer-events: none;   /* The picture stays behind it, dimmed: the foot is for reading. */` | 2 | yes |
| The foot is one window tall, so the page ends on it with nothing of the questions left above. (`foot-is-the-last-screen`) | `src/chrome/foot.css` | `  min-height: var(--screen);   display: flex;` became `  min-height: 0;   display: flex;` | 1 | yes |
| The foot's credit states the day of the orbit data in use. (`credit-states-the-data-day`) | `src/core/foot-words.ts` | `', orbit data downloaded ${dataDay}'` became `', orbit data downloaded'` | 2 | yes |
| The method page has no script: nothing of the globe, the worker or the database is loaded by it. (`method-page-has-no-script`) | `method.html` | `    <link rel="stylesheet" href="/src/method/method.css" />` became `    <link rel="stylesheet" href="/src/method/method.css" />     <script type="module" src="/src/main.ts"></script>` | 2 | yes |
| The counts the method page states are the bundled snapshot's: every object of the orbit file, counted as the main page counts. (`method-counts-are-the-snapshots`) | `tools/write-proof.mjs` | `const everyObject = new Uint8Array(drawnRows.noradIds.length).fill(1);` became `const everyObject = new Uint8Array(drawnRows.noradIds.length).fill(0);` | 1 | yes |
| The method page says that its counts are those of the bundled data, with the date of that data. (`method-states-whose-counts`) | `src/core/method-words.ts` | `those of the data the site ships with: orbit data downloaded ${dataDay}, catalogue of ${catalogueDay}. '` became `those of the data the site ships with. '` | 1 | yes |
| A first-paint case slower than a limit written down before measuring is printed as a miss. (`method-first-paint-miss-is-a-miss`) | `src/core/method-words.ts` | `each.worstEarthMs > limits.throttled.earthMs || each.worstPointsMs > limits.throttled.pointsMs;` became `each.worstEarthMs > limits.throttled.pointsMs || each.worstPointsMs > limits.throttled.pointsMs;` | 1 | yes |
| A figure under the target in a harsher case than the declared one is printed as a miss of that case, not of the measure. (`method-harsher-case-is-not-the-declared-one`) | `src/core/method-words.ts` | `(rate) => rate.rate === frames.declaredRate && rate.underTarget > 0,` became `(rate) => rate.underTarget > 0,` | 1 | yes |
| Words written into the method page are written as text: a character that means something in HTML becomes an entity. (`method-text-is-written-as-text`) | `src/method/method-html.ts` | `    .replaceAll('<', '&lt;')` became `    .replaceAll('<', '<')` | 1 | yes |
| The method page lists every evidence file there is. (`method-lists-every-evidence-file`) | `tools/write-proof.mjs` | `const evidence = filesUnder('evidence');` became `const evidence = filesUnder('evidence/pipeline');` | 1 | yes |
| The method page's colours and margins are the main page's own values. (`method-colours-are-the-main-pages`) | `src/method/method.css` | `  --quiet: #a9b4c4;` became `  --quiet: #a9b4c5;` | 1 | yes |
| The method page's link preview names the method page's own address. (`method-link-preview-has-its-own-address`) | `src/core/published.ts` | `'<meta property="og:url" content="${published.siteUrl}${page}" />',` became `'<meta property="og:url" content="${published.siteUrl}" />',` | 1 | yes |
| Without JavaScript the main page offers the method page, which needs none. (`without-script-offers-the-method-page`) | `index.html` | `<a id="without-script-method" href="method.html" style="color: #f4eee3"` became `<a id="without-script-method" href="index.html" style="color: #f4eee3"` | 1 | yes |
| The foot's links take focus only while the foot is on screen: Tab from another screen does not move the page. (`foot-links-only-on-screen`) | `src/chrome/chrome.ts` | `  if (foot !== null) foot.inert = true;` became `  if (foot !== null) foot.inert = false;` | 1 | yes |
| The paragraph on the lighter picture states the interval the level computes at, not a fixed second. (`interval-wording-from-the-level`) | `src/core/method-words.ts` | `'and positions are recomputed ${everyWords(lighter.intervalMs)}, not` became `'and positions are recomputed ${everyWords(full.intervalMs)}, not` | 1 | yes |
| The foot says which picture a device is shown and why in two short sentences; what is lighter is the method page’s to say. (`foot-device-line-is-two-short-sentences`) | `src/core/foot-words.ts` | `    'All ${count} objects with a position are still drawn and counted.'   );` became `    'All ${count} objects with a position are still drawn and counted, so every number means the same as on a desktop.'   );` | 2 | yes |
| On a phone the foot is no taller than the window: its heading and its last line are on one screen. (`foot-is-one-window-on-a-phone`) | `src/chrome/foot.css` | `    padding: 15vh var(--edge) calc(var(--credit) + 26px);` became `    padding: 40vh var(--edge) calc(var(--credit) + 26px);` | 2 | yes |
| The method page states which devices are shown the lighter picture, from the rule’s own thresholds. (`method-says-what-is-lighter`) | `src/core/method-words.ts` | `'A touch device, and a device that reports at most ${formatCount(WEAK_THREADS)} processor threads` became `'A touch device, and a device that reports at most ${formatCount(8)} processor threads` | 1 | yes |
| The method page does not say the station’s times come from the bundled data alone: a page may have fetched newer. (`station-times-may-be-from-newer-data`) | `src/core/method-words.ts` | `, or from newer orbit data once the page has fetched some, and drift as that ages.'` became `, and drift as that ages.'` | 1 | yes |

## questions

| Rule | File | The edit | Tests failing while broken | Proved |
| --- | --- | --- | --- | --- |
| The largest debris cloud is named by its parent: the catalogue's ending for a piece of debris is taken off. (`answer-debris-parent-name`) | `src/core/answer-words.ts` | `name.endsWith(DEBRIS_NAME_ENDING)` became `name.endsWith('no such ending')` | 1 | yes |
| The line under an answer gives each reason an object is not drawn its own count. (`answer-lit-line-reasons`) | `src/core/answer-words.ts` | `const absent = total - lit - noPosition;` became `const absent = total - lit;` | 3 | yes |
| Only an object placed this second is lit; one with an element set and no position is counted as such. (`answer-lit-only-placed`) | `src/ask/ask-plan.ts` | `if (placed !== null && placed[index] === 1) indices.push(index);` became `if (placed !== null) indices.push(index);` | 1 | yes |
| Before a question runs, drawn is cleared for every object the picture could not place. (`database-drawn-follows-picture`) | `src/db/sqlite-catalogue.ts` | `for (const noradId of noradIds) clear.run([noradId]);` became `for (const noradId of noradIds.slice(0, 0)) clear.run([noradId]);` | 1 | yes |
| The page's database runs a single statement that reads and nothing else. (`database-reads-only`) | `src/db/sqlite-catalogue.ts` | `return READS.test(statement) && !statement.includes(';');` became `return READS.test(statement);` | 1 | yes |
| The Starlink share counts the working satellites drawn that second, not every one with an element set. (`question-starlink-counts-drawn`) | `pipeline/sql/questions/starlink_share.sql` | `sum(drawn) AS working_drawn` became `sum(has_elements) AS working_drawn` | 1 | yes |
| The junk answer lights all three kinds of junk. (`lights-junk-three-kinds`) | `pipeline/sql/lights/junk_share.sql` | `'debris', 'rocket_body', 'payload_not_working'` became `'debris', 'rocket_body'` | 1 | yes |
| The largest debris cloud is one name from one launch: pieces of the same name from another launch are not lit. (`lights-debris-one-launch`) | `pipeline/sql/lights/largest_debris_cloud.sql` | `  AND c.launch_date = largest.launch_date ` became `` | 1 | yes |
| The database is built when the reader reaches the questions, not before. (`database-built-when-reached`) | `src/main.ts` | `if (asked.hand > 0 && !askReached && ask !== null) {` became `if (!askReached && ask !== null) {` | 1 | yes |
| Leaving the questions lets the open answer go. (`answer-let-go-on-leaving`) | `src/ask/ask.ts` | `if (show === 0 && openId !== null) clear();` became `if (show === 0 && openId === null) clear();` | 1 | yes |
| The questions' column is as wide as the design states. (`ask-column-width`) | `src/ask/ask.css` | `width: min(41vw, 800px);` became `width: min(46vw, 800px);` | 3 | yes |
| An answer's sentence on the page is the one composed from the pipeline's row. (`answer-sentence-from-pipeline-row`) | `src/core/answer-words.ts` | `figure(text(row, 'object_name')),` became `figure(text(row, 'object_class')),` | 1 | yes |

## joined

| Rule | File | The edit | Tests failing while broken | Proved |
| --- | --- | --- | --- | --- |
| The dashboard rests for 55 percent of a window, so that one press of Space or Page Down from it lands on the questions complete. (`dashboard-rest-length`) | `src/styles/page.css` | `--s4-hold: 55vh;` became `--s4-hold: 100vh;` | 2 | yes |
| The method page states the rows, the engine and the engine's version of the questions' database. (`method-states-the-database`) | `src/core/method-words.ts` | `rows, ${database.engine} ${database.version}. '` became `rows, ${database.engine}. '` | 1 | yes |
| The credits name every library the site ships, the questions' database's among them, as pinned. (`credits-name-every-shipped-library`) | `tools/write-proof.mjs` | `const libraries = Object.entries(readJson('package.json').dependencies).map(([name, pinned]) => {` became `const libraries = Object.entries(readJson('package.json').dependencies).slice(0, 2).map(([name, pinned]) => {` | 1 | yes |
| At the hand-over to the questions the ring, its label and the trails go with the camera, not with the points' change of meaning. (`ring-leaves-with-camera`) | `src/ask/ask-plan.ts` | `leaves: smoothBetween(0, 1, hand),` became `leaves: between(ASK_HAND_OVER.look),` | 1 | yes |
| The foot's last line stands apart under a hairline with room above it. (`foot-device-line-apart`) | `src/chrome/foot.css` | `  padding-top: clamp(8px, 1.2vh, 12px);   border-top: 1px solid var(--hair); } .foot__device:empty {` became `  padding-top: clamp(8px, 1.2vh, 12px);   border-top: 0 solid var(--hair); } .foot__device:empty {` | 1 | yes |
| Where the station's result is shown, a counted day that is the first run is said to be that run judged again under the amended rule. (`station-first-run-judged-again`) | `src/core/proof-words.ts` | `day.counted && day.date === firstRunOn` became `day.counted && day.date !== firstRunOn` | 3 | yes |
| Where the station's result is shown, the age of NASA's file at the counted samples is stated. (`station-file-age-stated`) | `src/core/proof-words.ts` | `if (fileAgeHours !== null)` became `if (fileAgeHours === null)` | 11 | yes |
| The file age the page states is the one the station's evidence files give. (`station-file-age-from-evidence`) | `src/generated/proof.json` | `"smallest": 19.539283,` became `"smallest": 9.539283,` | 1 | yes |
| The status codes the method page names for a working satellite are exactly those of the pipeline's rule. (`page-working-codes-are-pipelines`) | `src/core/method-words.ts` | `WORKING_STATUS_CODES = ['+', 'P', 'B', 'S', 'X']` became `WORKING_STATUS_CODES = ['+', 'P', 'B', 'S']` | 1 | yes |
| The name prefix the page states for Starlink is the one the pipeline's rule counts. (`page-starlink-prefix-is-pipelines`) | `src/core/story-words.ts` | `STARLINK_NAME_PREFIX = 'STARLINK'` became `STARLINK_NAME_PREFIX = 'STARLINK-'` | 1 | yes |

## touch

| Rule | File | The edit | Tests failing while broken | Proved |
| --- | --- | --- | --- | --- |
| The place's label leaves its side when the nearest object's ring lands on it. (`place-label-steps-aside-when-hit`) | `src/scene/label-side.ts` | `if (ringOnLabel(current, mark, ring, box)) {` became `if (ringOnLabel(current, mark, ring, box) && current !== 'right') {` | 2 | yes |
| The place's label tries the right, then below, then above, and never the left. (`place-label-sides-in-order`) | `src/scene/label-side.ts` | `export const LABEL_SIDES = ['right', 'below', 'above'] as const;` became `export const LABEL_SIDES = ['right', 'above', 'below'] as const;` | 2 | yes |
| The place's label goes back to the right only once that place is clear by 2.5 times the margin. (`place-label-returns-when-well-clear`) | `src/scene/label-side.ts` | `returnFactor: 2.5,` became `returnFactor: 1,` | 1 | yes |
| Where the nearest object is not marked, the place's label stands on the right. (`place-label-right-without-a-ring`) | `src/scene/label-side.ts` | `if (ring === null) return 'right';` became `if (ring === null) return current;` | 1 | yes |
| At the dashboard the page stands the place's label where the rule says, not always on the right. (`place-label-is-placed-by-the-page`) | `src/dashboard/dashboard.ts` | `placeLabelSide = labelSide(placeLabelSide, mark, ringAt, box);` became `placeLabelSide = 'right';` | 1 | yes |
| A drag on the questions' globe never takes the camera past its limit at the poles. (`questions-globe-clear-of-the-poles`) | `src/scene/ask-view.ts` | `Math.min(Math.max(0, ASK_POLE_LATITUDE_DEG - base), turn.latitudeDeg + latitudeDeg),` became `turn.latitudeDeg + latitudeDeg,` | 1 | yes |
| With reduced motion the questions' globe is home in one cut. (`questions-globe-way-back-cuts-with-reduced-motion`) | `src/scene/ask-view.ts` | `const keep = cut ? 0 : Math.exp(-ASK_HOME_RATE * Math.max(0, dtS));` became `const keep = Math.exp(-ASK_HOME_RATE * Math.max(0, dtS));` | 1 | yes |
| The way back of the questions' globe ends exactly at home. (`questions-globe-way-back-arrives`) | `src/scene/ask-view.ts` | `    ? ASK_HOME     : next;` became `    ? next     : next;` | 2 | yes |
| The arrow keys step through the objects row by row, left to right, as a page is read. (`arrow-keys-step-in-rows`) | `src/scene/picking.ts` | `.sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0]);` became `.sort((a, b) => a[2] - b[2] || a[0] - b[0]);` | 1 | yes |
| A step past the last object goes to the first, and a step back from the first to the last. (`arrow-keys-wrap`) | `src/scene/picking.ts` | `: (at + direction + order.length) % order.length;` became `: Math.max(0, Math.min(order.length - 1, at + direction));` | 1 | yes |
| A press on a line of words, or within the ground it keeps, is on the words and not on the picture. (`words-keep-their-ground`) | `src/scene/picking.ts` | `x >= box.left - WORDS_GROUND.sidePx &&` became `x >= box.left &&` | 1 | yes |
| A globe let go does not coast with reduced motion. (`no-coasting-with-reduced-motion`) | `src/scene/picking.ts` | `return !cancelled && !reducedMotion && sinceLastMoveMs < COAST_IF_MOVED_WITHIN_MS;` became `return !cancelled && sinceLastMoveMs < COAST_IF_MOVED_WITHIN_MS;` | 1 | yes |
| Beside an open answer the picked object's control reads "Clear this object", so no two controls have one name. (`picked-control-named-beside-an-answer`) | `src/core/answer-words.ts` | `answerOpen ? ASK_CONTROLS.clearObject : ASK_CONTROLS.clear;` became `answerOpen ? ASK_CONTROLS.clear : ASK_CONTROLS.clear;` | 1 | yes |
| At the questions Escape lets the picked object go and leaves the answer open; the next Escape closes the answer. (`questions-escape-lets-the-object-go-first`) | `src/touch/questions-touch.ts` | `escapeFirst: true,` became `escapeFirst: false,` | 1 | yes |
| Leaving the questions lets go of what was picked on their globe and finds the view at home. (`questions-leaving-clears-the-pick`) | `src/ask/ask.ts` | `      picture?.setShown(show);` became `      if (show > 0) picture?.setShown(show);` | 1 | yes |
| On the questions' globe a press that travels becomes a drag that turns the Earth, and picks nothing. (`questions-drag-does-not-pick`) | `src/touch/picture-touch.ts` | `    if (!press.drag && press.type !== 'touch' && far > starts) {` became `    if (!press.drag && press.type !== 'touch' && far > starts * 1000) {` | 2 | yes |

## phone

| Rule | File | The edit | Tests failing while broken | Proved |
| --- | --- | --- | --- | --- |
| A device whose main pointer is a finger gets the lighter picture. (`touch-device-gets-the-lighter-picture`) | `src/core/device-level.ts` | `if (facts.coarsePointer) return { level: 'lighter', reason: { kind: 'touch' } };` became `if (facts.coarsePointer && facts.threads <= 4) return { level: 'lighter', reason: { kind: 'touch' } };` | 1 | yes |
| A device reporting at most 4 processor threads gets the lighter picture. (`weak-device-gets-the-lighter-picture`) | `src/core/device-level.ts` | `export const WEAK_THREADS = 4;` became `export const WEAK_THREADS = 3;` | 1 | yes |
| Where the browser cannot draw, the page shows still pictures whatever the address asks. (`no-webgl-means-still-pictures`) | `src/core/device-level.ts` | `if (!facts.webgl) return { level: 'still', reason: { kind: 'no-webgl' } };` became `if (!facts.webgl && facts.asked === null) return { level: 'still', reason: { kind: 'no-webgl' } };` | 1 | yes |
| The lighter picture draws at most 1.5 canvas pixels for each CSS pixel. (`lighter-picture-pixel-ratio`) | `src/core/device-level.ts` | `lighter: { pixelRatio: 1.5,` became `lighter: { pixelRatio: 2,` | 2 | yes |
| The picture steps down only after two measured windows in a row were too slow. (`step-down-needs-two-slow-windows`) | `src/core/device-level.ts` | `export const STEP_DOWN_WINDOWS = 2;` became `export const STEP_DOWN_WINDOWS = 1;` | 3 | yes |
| A window counts as slow below 27 pictures a second, and not at 27 or more. (`step-down-below-27-pictures`) | `src/core/device-level.ts` | `export const STEP_DOWN_FPS = 27;` became `export const STEP_DOWN_FPS = 30;` | 1 | yes |
| The page measures the pictures it really drew, not its animation frames. (`page-measures-pictures-not-frames`) | `src/core/device-level.ts` | `if (drew) this.drawn++;` became `this.drawn++;` | 1 | yes |
| The lightest picture leaves frames out only while the page runs at 56 frames a second or more. (`lightest-skips-frames-only-when-fast`) | `src/core/device-level.ts` | `if (every <= 1 || frameRate < SKIP_ABOVE_FPS) return true;` became `if (every <= 1) return true;` | 1 | yes |
| A level the address asked for is never stepped down. (`forced-level-never-steps-down`) | `src/core/device-level.ts` | `if (choice.level !== 'lighter' || choice.reason.kind === 'asked') return choice;` became `if (choice.level !== 'lighter') return choice;` | 1 | yes |
| On a phone the Earth is at most 82 percent of the window wide. (`earth-fitted-within-the-width`) | `src/core/device-level.ts` | `widthShare: 0.82,` became `widthShare: 1,` | 1 | yes |
| The time the still pictures were made is said on Penang's own day. (`still-pictures-time-is-penangs`) | `src/core/stop-one-words.ts` | `const local = madeMs + PENANG_UTC_OFFSET_HOURS * MS_PER_HOUR;` became `const local = madeMs;` | 1 | yes |
| Every selector of the phone layout's sheet begins with html, so it wins whichever sheet arrives first. (`phone-sheet-wins-in-either-order`) | `public/phone.css` | `  html .words {` became `  .words {` | 1 | yes |
| A finger on the picture scrolls the page and two fingers zoom: the picture takes no gesture. (`picture-takes-no-gesture`) | `public/phone.css` | `touch-action: pan-y pinch-zoom;` became `touch-action: none;` | 2 | yes |
| The page never stops a visitor from zooming. (`zoom-is-not-disabled`) | `index.html` | `viewport-fit=cover" />` became `viewport-fit=cover, maximum-scale=1" />` | 1 | yes |
| With JavaScript off nothing can be computed, so the page shows no number. (`no-number-without-javascript`) | `index.html` | `          With JavaScript switched off, only this still picture can be shown.` became `          About 29,000 objects. With JavaScript switched off, only this still picture can be shown.` | 2 | yes |
| Only the still picture of the place on screen and the next one are asked for. (`next-still-picture-fetched-ahead`) | `src/still/still.ts` | `if (following !== undefined) picture(following);` became `for (const each of STILL_PLACES) picture(each);` | 2 | yes |
| On a phone the location control comes before the line it adds, so it stays under the finger. (`dashboard-phone-order`) | `src/dashboard/dashboard.ts` | `rest.append(noteNearest, noteStation, go, domeRow, kinds, loc, elBoth, more);` became `rest.append(noteNearest, noteStation, go, domeRow, kinds, elBoth, loc, more);` | 3 | yes |
| A phone turned upright again is back at the place in the story the reader left. (`sideways-keeps-the-readers-place`) | `src/main.ts` | `      ? keptPlace` became `      ? null` | 1 | yes |
| Over a still picture a press picks nothing: there is no object in it to pick. (`still-picture-picks-nothing`) | `src/dashboard/dashboard.ts` | `} else touch.setActive(host.hasPicture);` became `} else touch.setActive(true);` | 2 | yes |

## phone-fixes

| Rule | File | The edit | Tests failing while broken | Proved |
| --- | --- | --- | --- | --- |
| On a phone, while any note of the dashboard is under the name’s row, the row stands on its own dark ground. (`notes-under-the-name-keep-its-ground`) | `src/dashboard/dashboard.ts` | `document.documentElement.classList.toggle('notes-under', under);` became `document.documentElement.classList.toggle('notes-under', false);` | 1 | yes |
| On a phone the first screen’s words give way from the top edge of the notes’ block, so they are mostly gone when the first note reaches them. (`first-screen-words-go-from-the-notes-block`) | `src/dashboard/dashboard.ts` | `const top = restTopPx - window.scrollY;` became `const top = firstNotePagePx - window.scrollY;` | 1 | yes |
| On a phone the SQL text is read in a box of its own that scrolls, so the engine’s line stays above the credit. (`sql-box-scrolls-on-a-phone`) | `src/ask/ask.css` | `    overflow-y: auto;` became `    overflow-y: visible;` | 1 | yes |
| On a phone the Earth is not fitted to the room an open SQL text leaves: it stays as the answer had it. (`earth-stays-while-the-sql-is-read`) | `src/main.ts` | `(elAsk.classList.contains('has-pick') || elAsk.classList.contains('is-sql'))` became `elAsk.classList.contains('has-pick')` | 1 | yes |
| With JavaScript off the story’s words, which would lack their numbers, are not in the page: only the one sentence is. (`without-script-only-the-one-sentence`) | `index.html` | `body > :not(noscript) {` became `body > .none {` | 1 | yes |
| Where there is no picture, the line under an answer still says which objects its two totals are of. (`no-picture-line-says-which-objects`) | `src/core/answer-words.ts` | `${formatCount(total)} ${words}have a position now; ${rest}` became `${formatCount(total)} have a position now; ${rest}` | 1 | yes |
| On a phone a picked object whose ring is under its own sentence sends the sentence to the bottom of the picture. (`sentence-leaves-a-ring-under-it`) | `src/scene/picking.ts` | `const under = ringY > box.top - nearPx && ringY < box.bottom + nearPx;` became `const under = false;` | 2 | yes |
| The dashboard applies that rule: an object tapped just under the count has its sentence at the bottom, clear of its ring. (`dashboard-moves-the-sentence`) | `src/dashboard/dashboard.ts` | `container.classList.toggle('pick-low', next.low);` became `container.classList.toggle('pick-low', false);` | 1 | yes |
| On a phone the questions’ block takes a finger as the picture does: up and down scrolls, two fingers zoom, and a sideways swipe is not handed to the browser. (`questions-keep-sideways-swipes`) | `src/ask/ask.css` | `    touch-action: pan-y pinch-zoom;` became `    touch-action: auto;` | 1 | yes |

## readme

| Rule | File | The edit | Tests failing while broken | Proved |
| --- | --- | --- | --- | --- |
| A figure the README states is the one its source file gives: a number typed differently fails the check. (`readme-figures-are-the-sources`) | `README.md` | `32 of 33 published cases` became `33 of 33 published cases` | 1 | yes |

## refresh

| Rule | File | The edit | Tests failing while broken | Proved |
| --- | --- | --- | --- | --- |
| One browser asks the publisher for orbit data at most once in six hours. (`refresh-interval-six-hours`) | `src/core/refresh.ts` | `export const LIVE_REFRESH_MIN_INTERVAL_MS = 6 * MS_PER_HOUR;` became `export const LIVE_REFRESH_MIN_INTERVAL_MS = 1 * MS_PER_HOUR;` | 5 | yes |
| With data=snapshot in its address a page never asks for newer orbit data. (`refresh-off-by-address`) | `src/core/refresh.ts` | `  if (page.parameter === DATA_SNAPSHOT) return false;` became `  if (page.parameter === DATA_SNAPSHOT) return page.production;` | 1 | yes |
| A page served from the machine it is read on, or by the development server, does not ask for newer orbit data unless its address asks for it. (`refresh-off-on-loopback`) | `src/core/refresh.ts` | `  return page.production && !isPrivateHost(page.hostname);` became `  return page.production;` | 2 | yes |
| A round that did not succeed is not followed by another until six hours have passed, on a reload either. (`refresh-waits-after-a-failed-round`) | `src/core/refresh.ts` | `  return storedDataUsable(stored, nowMs, snapshotAtMs) ? 'use_stored' : 'wait';` became `  return storedDataUsable(stored, nowMs, snapshotAtMs) ? 'use_stored' : 'request';` | 3 | yes |
| Element sets fetched less than six hours ago are used from the browser’s storage and nothing is requested. (`refresh-uses-a-young-stored-round`) | `src/core/refresh.ts` | `  return storedDataUsable(stored, nowMs, snapshotAtMs) ? 'use_stored' : 'wait';` became `  return 'wait';` | 3 | yes |
| A fetched body is refused unless its first line is exactly the seventeen published column names. (`refresh-header-is-the-seventeen-columns`) | `src/core/refresh.ts` | `  if (header !== HEADER) {` became `  if (!header.startsWith('OBJECT_')) {` | 1 | yes |
| A fetched body is refused when it holds less than half or more than twice the rows of the snapshot’s file of the same query. (`refresh-row-count-is-plausible`) | `src/core/refresh.ts` | `    rows >= PLAUSIBLE_ROWS.leastShare * snapshotRows &&` became `    rows >= 0 &&` | 2 | yes |
| A fetched body is refused for one epoch that is not a real date and time in the one fixed form, which is what lets two epochs be compared as text. (`refresh-epoch-has-one-form`) | `src/core/refresh.ts` | `  return EPOCH_FORM.test(text) && parseUtcTimestamp(text) !== null;` became `  return parseUtcTimestamp(text) !== null;` | 1 | yes |
| A fetched body is refused for one row whose catalogue number is not a whole number. (`refresh-row-has-a-catalogue-number`) | `src/core/refresh.ts` | `    if (!/^\d{1,9}$/.test(number)) {` became `    if (!/^\d{0,9}/.test(number)) {` | 1 | yes |
| Of several fetched element sets for one object the newest epoch is kept, and between equal epochs the first file and then the earlier row: the copy the pipeline’s SQL rule keeps on the same cases. (`refresh-duplicate-rule-is-the-pipelines`) | `src/core/refresh.ts` | `      if (held === undefined || row.epoch > held.epoch) best.set(row.noradId, row);` became `      if (held === undefined || row.epoch >= held.epoch) best.set(row.noradId, row);` | 3 | yes |
| The page’s duplicate rule, run on the snapshot’s own raw files, keeps for every drawn object the very line the pipeline kept. (`refresh-duplicate-rule-on-the-raw-files`) | `src/core/refresh.ts` | `  const kept = [...best.values()].sort((a, b) => a.noradId - b.noradId);` became `  const kept = [...best.values()].sort((a, b) => b.noradId - a.noradId);` | 1 | yes |
| An object of the fresh data is drawn only when the snapshot draws it and its element set can be used; the others are counted. (`refresh-draws-only-what-the-snapshot-classifies`) | `src/core/refresh.ts` | `    else if (!isUsable(noradId)) unusable++;` became `    else if (noradId < 0) unusable++;` | 1 | yes |
| Any answer other than HTTP 200 ends the round: no further request, no retry, nothing used. (`refresh-stops-on-any-status-but-200`) | `src/data/live-refresh.ts` | `    if (answer.status !== 200) {` became `    if (answer.status >= 400) {` | 2 | yes |
| The time of a round is stored before its first request leaves, so that a round cut short still counts for six hours. (`refresh-round-is-stored-before-it-is-asked`) | `src/data/live-refresh.ts` | `      if (plan !== 'request') return null;` became `      return null;` | 20 | yes |
| A body that is not the expected CSV ends the round, whatever arrived before it. (`refresh-partial-round-is-not-used`) | `src/data/live-refresh.ts` | `      return ended('not_the_expected_csv', 'file ${String(i + 1)}: ${file.reason}', requests);` became `      continue;` | 5 | yes |
| A browser whose storage cannot be read asks for nothing: a round that cannot be remembered could be repeated on every load. (`refresh-needs-storage`) | `src/data/live-refresh.ts` | `    return snapshot('no_storage', 'the storage could not be used, so no round was asked for', 0);` became `    stored = null;     plan = 'request';` | 2 | yes |
| An object with no usable element set after a reload keeps its place in every array and is marked as withdrawn, never as placed. (`reload-keeps-every-object-in-its-place`) | `src/orbit/batch.ts` | `        ? ({ ok: false, reason: 'withdrawn' } as const)` became `        ? ({ ok: false, reason: 'decayed' } as const)` | 2 | yes |
| An object that is no longer in the fresh data is no longer computed from its old element set. (`reload-drops-what-left-the-data`) | `src/orbit/session.ts` | `          joined.drawn[i] === 1 ? (usable.get(noradId) ?? null) : null,` became `          joined.drawn[i] === 1 ? (usable.get(noradId) ?? null) : (this.#records[i] ?? null),` | 2 | yes |
| Fetched element sets are stated by their age in whole hours for a day, and by their day after that. (`data-date-is-an-age-for-a-day`) | `src/core/stop-one-words.ts` | `export const REFRESH_AGE_IN_HOURS_BELOW = 24;` became `export const REFRESH_AGE_IN_HOURS_BELOW = 240;` | 1 | yes |
| Nothing of the refresh is loaded or asked for before the first points are drawn and the first picture has settled. (`refresh-begins-after-the-settled-picture`) | `src/main.ts` | `    if (beginRefresh !== null && probe.live && (settled || scene === null)) {` became `    if (beginRefresh !== null && probe.live) {` | 1 | yes |
| The credit states the date of the element sets the page computes from: the age of fetched ones, the snapshot’s day otherwise. (`credit-states-the-data-in-use`) | `src/main.ts` | `        dataDate = { source: 'refresh', atMs: result.requestedAtMs };` became `        dataDate ??= { source: 'refresh', atMs: result.requestedAtMs };` | 1 | yes |
| An object that moved because its element set was replaced did not cross the horizon: the first answer from new data is not compared with the last from old. (`new-data-is-not-a-crossing`) | `src/dashboard/dashboard.ts` | `        !newData && ` became `` | 1 | yes |
| The browser’s storage holds the fetched texts, their time and the time of the last round, and nothing else. (`storage-holds-the-texts-and-the-time-only`) | `src/data/refresh-store.ts` | `  filesAtMs: round.filesAtMs, });` became `  filesAtMs: round.filesAtMs,   visitMs: Date.now(), });` | 1 | yes |
| A request to the publisher carries no cookie and no address of the page it came from. (`request-carries-no-page-address`) | `src/core/refresh.ts` | `  referrerPolicy: 'no-referrer',` became `  referrerPolicy: 'unsafe-url',` | 1 | yes |
| When the publisher cannot be reached the page computes from its bundled snapshot and shows the snapshot’s date. (`blocked-data-site-leaves-the-snapshot`) | `src/main.ts` | `        if (result.kind === 'snapshot') {           probe.data.detail = result.detail;           return;         }` became `        if (result.kind === 'snapshot') {           probe.data.detail = result.detail;           dataDate = { source: 'refresh', atMs: Date.now() };           writeCredit();           return;         }` | 1 | yes |
| A request to the publisher follows no redirect: a redirect ends the round after one request. (`refresh-follows-no-redirect`) | `src/core/refresh.ts` | `  redirect: 'error',` became `  redirect: 'follow',` | 2 | yes |
| The worker sends every request with the options the rule states, and with no others. (`refresh-worker-sends-as-the-rule-states`) | `src/data/refresh.worker.ts` | `await fetch(url, REQUEST_OPTIONS)` became `await fetch(url)` | 1 | yes |
| A page served from an address of a private network does not ask for newer orbit data unless its address asks for it. (`refresh-off-on-a-private-network`) | `src/core/refresh.ts` | `    (first === 192 && second === 168) ||` became `    (first === 192 && second === 169) ||` | 1 | yes |
| A body that does not end with a line ending was cut inside its last row and is refused whole. (`refresh-body-ends-with-a-line-ending`) | `src/core/refresh.ts` | `  if (!text.endsWith('\n')) {` became `  if (text === '') {` | 2 | yes |
| A body that holds fewer than eight tenths of the rows of the snapshot’s file of the same query is refused. (`refresh-body-holds-eight-tenths-of-the-rows`) | `src/core/refresh.ts` | `export const PLAUSIBLE_ROWS = { leastShare: 0.8, mostMultiple: 2 } as const;` became `export const PLAUSIBLE_ROWS = { leastShare: 0.5, mostMultiple: 2 } as const;` | 2 | yes |
| Texts a browser holds are used only when their round began after the snapshot’s own orbit data was downloaded. (`refresh-kept-data-is-newer-than-the-snapshot`) | `src/core/refresh.ts` | `    stored.filesAtMs > snapshotAtMs &&` became `    stored.filesAtMs > 0 &&` | 1 | yes |
| A round that begins leaves the texts of the last round that succeeded in the browser’s storage. (`refresh-failed-round-keeps-the-earlier-texts`) | `src/data/live-refresh.ts` | `        files: keep ? (held?.files ?? null) : null,` became `        files: null,` | 4 | yes |
| When a round fails, the page computes from the texts of an earlier round and not from the snapshot, with no request added. (`refresh-failed-round-uses-the-earlier-texts`) | `src/data/live-refresh.ts` | `      ? use('kept', stored?.filesAtMs ?? nowMs, held.files, sent, { reason, detail })` became `      ? snapshot(reason, detail, sent)` | 4 | yes |
| After a refused round the page shows the data of the earlier round and states its age. (`refused-round-leaves-earlier-data-on-the-page`) | `src/data/live-refresh.ts` | `    return use('stored', stored?.filesAtMs ?? nowMs, held.files, 0);` became `    return use('stored', nowMs, held.files, 0);` | 1 | yes |
| An object can be picked, and stays picked, only while the orbit worker places it. (`only-a-placed-object-can-be-picked`) | `src/scene/picking.ts` | `  return index >= 0 && placed[index] === 1;` became `  return index >= 0;` | 1 | yes |
| A picked object that the newer orbit data no longer holds is let go: no sentence stays and no path is asked for. (`picked-object-that-leaves-the-data-is-let-go`) | `src/touch/picture-touch.ts` | `      if (!canBePicked(frame.placed, picked.index)) {         clear(true);         return;       }` became `      if (!canBePicked(frame.placed, picked.index)) {         return;       }` | 1 | yes |
| A shortcut whose object has no position in the orbit data in use is disabled and says so. (`shortcut-without-a-position-cannot-be-pressed`) | `src/dashboard/dashboard.ts` | `        button.disabled = !there;` became `        button.disabled = false;` | 1 | yes |

## first-paint

| Rule | File | The edit | Tests failing while broken | Proved |
| --- | --- | --- | --- | --- |
| The two column-by-column element files share no column and together hold exactly the fields of elements.csv. (`element-files-together-are-the-csv`) | `pipeline/snapshot.py` | `(ELEMENT_OTHER_FILE, False),` became `(ELEMENT_OTHER_FILE, True),` | 1 | yes |
| The element file the first picture waits for holds every column an orbit is computed from. (`first-element-file-holds-what-the-orbit-model-reads`) | `pipeline/snapshot.py` | `    "MEAN_MOTION_DDOT", )` became `)` | 1 | yes |
| A column that two column-by-column files both hold is refused, never read from one of them silently. (`element-column-held-twice-is-refused`) | `src/orbit/element-columns.ts` | `if (held.has(name)) throw` became `if (held.size < 0) throw` | 1 | yes |
| The records built from the first element file alone, and every position computed from them, are those built from elements.csv, bit for bit. (`first-element-file-alone-gives-the-same-orbits`) | `src/orbit/element-columns.ts` | `fields[at] = csvField(ordered[at]?.[row] ?? '');` became `fields[at] = csvField(ordered[at]?.[at === 3 ? rows - 1 - row : row] ?? '');` | 4 | yes |
| Two element files that do not hold the same rows are refused, so a name is never given to another row's object. (`names-go-to-their-own-rows`) | `src/data/element-facts.ts` | `if (objectNames.length !== ids.length) {` became `if (objectNames.length < 0) {` | 2 | yes |
| The first points wait for the orbit columns alone: the second element file is asked for only after them. (`first-points-do-not-wait-for-the-names`) | `src/main.ts` | `const loaded = await orbit.loadColumns(await elementOrbit);` became `await fetchElementOther();     const loaded = await orbit.loadColumns(await elementOrbit);` | 1 | yes |
| When the names of the objects do not arrive the page stays live, says so once and writes no part that names an object. (`missing-names-are-said-once`) | `src/main.ts` | `            if (otherText === null) return;` became `            if (otherText === null) throw new Error('no names');` | 2 | yes |
| The two small pictures of the Earth are asked for by the page itself, before its first script has arrived. (`small-earth-pictures-are-asked-for-by-the-page`) | `index.html` | `    <link rel="preload" href="/earth/night-1024.jpg" as="image" /> ` became `` | 1 | yes |
| Before a name is read, each of the two element files is held to the SHA-256 the manifest lists for it, so files of two snapshots with equally many rows never give a name to another object. (`names-are-held-to-the-manifest`) | `src/data/element-facts.ts` | `if ((await sha256Hex(text)) !== listed) {` became `if (listed.length < 0) {` | 2 | yes |
| A names file that arrives but is not the one the manifest lists, or holds other rows, has the outcome of names that did not arrive: said once, the questions still written, no part that names an object. (`names-that-do-not-fit-are-the-missing-names`) | `src/main.ts` | `        await checkElementFiles(await elementOrbit, otherText, manifest.outputs); ` became `        if (otherText.length < 0) await checkElementFiles(await elementOrbit, otherText, manifest.outputs); ` | 2 | yes |

The names of the first failing tests of each rule are in `report.json`. A pipeline rule is run with the test command set to stop at its first failure, so its count is 1 or the number of tests that could not start.
