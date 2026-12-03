# The name, the places, the proof and the foot

What stands round the story on every screen and under it at the end: the name top left, the marker of places on the right edge, "How we know it is right", and "How these numbers are counted". This page says what each is, where its values come from and how it is checked. The contracts other parts rely on are in `interfaces.md`, section 11.

## 1. The name and the icon

The name is the word Constellation in Newsreader at regular weight, the serif of the page's sentences, with the dot of the i in the page's amber. It is drawn as SVG paths, not set as text, so it is on the page before any typeface has loaded and looks the same when a typeface fails.

`node tools/draw-logo.mjs` makes the drawing from the typeface file the site ships, `public/fonts/newsreader-latin-400-normal.woff2`, read with the `fontkit` package (a development dependency; nothing of it is shipped). It takes each letter's outline and the typeface's own spacing and kerning, sets every letter 30 units of 2000 further from the one before, as type for a small size is set, closes the gap after the capital C by 16 units because the C is open on its right, takes the dot off the i and puts it back in amber, 1.14 times its size and growing upward from its own foot. The drawing box is 1800 units tall with the baseline 1760 units down it; the style sheet sets the name by those two figures. The script writes `src/assets/wordmark.svg`, and the build writes that file into `index.html`.

The tab icon is the capital C of the same file on a dark tile with an amber point in its opening. The site ships the typeface at regular weight only, and a regular C is a hairline at 16 pixels, so the script draws the C with an outline of its own colour: 26 units of the 512-unit tile for the small drawing (`public/favicon.svg`), 8 for the large ones (`src/assets/icon-large.svg`, and `icon-touch.svg` on a square tile for a phone's home screen). `node tools/draw-icons.mjs` shows each drawing in the installed Chrome at exactly 16, 32, 180 and 512 pixels and saves the pictures into `public/`. `index.html` links the SVG, the two small PNG files and the 180 pixel one. The 512 pixel picture is made and not linked: it is what a web manifest would name, and the page has no manifest, because a browser may ask for one while the first picture is loading.

`node tools/draw-logo.mjs --check` fails when a drawing is not what the script gives; a unit test runs it (`tests/unit/generated-files.test.ts`).

The name is a link to the top (`#now`), or to the dashboard on its direct address. Its letters are at 80 percent of the ink and its type size is 1.3 percent of the window's width, between 17 and 24 pixels. It stands in the top margin above the place where every screen's sentence starts, so it never lies on a sentence.

## 2. The places

| Place    | Address     | Where the page rests                                                            |
| -------- | ----------- | ------------------------------------------------------------------------------- |
| Now      | `#now`      | The top                                                                         |
| Whose    | `#whose`    | The second screen, where the travel to the whole Earth ends                     |
| How      | `#how`      | The year dial at its first year, so the reader turns it                         |
| Overhead | `#overhead` | The dashboard at rest                                                           |
| Ask      | `#ask`      | The section of the questions at rest. The foot belongs to the page's last place |

`src/core/page-places.ts` states the list, where each place rests and which place a scroll position belongs to, as pure functions of the measured layout. A place begins once the reader is 0.6 of the way through the travel (Whose) or 0.4 of the way into the stretch that leads to it (the others): by then its words have arrived or are arriving.

`src/chrome/chrome.ts` builds the marker from that list into the page's header: a `nav` landmark labelled "Places on this page" holding one real link per place. A place is shown only when a section with its id is on the page, so the marker has four places until the section of the questions exists and five after, with no other change. The current place's mark is longer and brighter and its link carries `aria-current`. The names show while the pointer or the keyboard is on the marker. Tab reaches the name first and then the places in order.

- A press on a place up to 1.6 windows away scrolls there, so the story's own travel is seen. Further than that the page goes dark for about a third of a second and comes back at the place. With reduced motion every press is a cut.
- The address follows the reader with `history.replaceState`: nothing is added to the history. A page opened without a place in its address keeps it bare until the reader moves to another place.
- An address with a place in it opens there. The page holds that place for four seconds against layout that arrives late, or until the reader uses the wheel, a key, the pointer or a finger.
- On the direct address `?view=dashboard` the story is not on the page: Now, Whose and How are ordinary links to the story's own address, the dashboard rests at the top, and the query stays in the address.

The page goes on below the dashboard, so the dashboard can be left downwards as well as upwards. It is the screen at rest only while its block is pinned; once the page scrolls on below that, it lets go of what was picked, brings the view home and takes no key or press, exactly as when the reader scrolls back up into the story. An end-to-end test picks an object, scrolls to the page's end and back, and requires nothing to be picked.

When the foot has risen over 0.72 of the window the fixed credit and the labels pinned to the picture step out (class `is-foot` on the root element), so nothing shows through the reading text; when its text passes under the name's row, that row stands on a ground of the page's dark (class `is-reading` on the header).

## 3. How we know it is right

Three lines, one for each declared measure the page can state: the orbit model against its published cases, the space station against NASA's published trajectory, and the catalogue pipeline's repeatability with its accounting of rows.

No figure in them is typed in. `node tools/write-proof.mjs` reads the evidence files and writes `src/generated/proof.json`, which the foot's script imports:

| Figure                                                                | Read from                                                                                                                                      |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Cases, cases passed, the cases that missed                            | `evidence/orbit-model/cases.json`, the totals of the path the site's own code takes                                                            |
| Whether a miss is the reference file's repeated line                  | `evidence/orbit-model/case-<n>-diagnosis.json`                                                                                                 |
| Days counted, samples, largest difference, result                     | The day files of `evidence/station/`, judged by `verification/station/summary.ts`: the verdict is the one `evidence/station/summary.md` states |
| Files compared and files that differed                                | `evidence/pipeline/repeatability.json`                                                                                                         |
| Rows read, kept and unaccounted for                                   | `evidence/pipeline/accounting.json`                                                                                                            |
| The share of the Earth's surface the place grid leaves without a name | Counted from `data/snapshot/places.json`, each cell weighing the cosine of its latitude, and held to the accounting's count of such cells      |

The file carries no time of writing, so the same evidence gives the same bytes. `node tools/write-proof.mjs --check` fails when the file is not what the evidence gives now, and a unit test runs it: after a new day of the station comparison, or any new evidence, run the script again or `npm run check` stops.

`src/core/proof-words.ts` composes the lines. A case that missed is called a miss and named; when its examination found that the reference file's line repeats the last line of the case before, the line says so in those words, and otherwise says nothing about a cause. The station's line gives the days so far out of three and says "not complete" until three days are counted, gives the samples and the largest difference of the counted days beside the limit, says already when a sample beyond the limit will make the measure a miss, and always says that one condition of the rule was amended: that it was removed after the first run gave no sample under it, what the comparison outside the measure that had been seen by then gave, that a counted day is that first run judged again when it is, and how many hours after NASA's file was made the counted samples lie. Those figures come from `verification/station/measure.ts` and the day files through `src/generated/proof.json`. The pipeline's line words a file that differed or a row no rule explains as a miss. The unit tests cover a day count of 0, 1, 2 and 3 and each measure missing.

Each line names its evidence file. `src/core/published.ts` holds the one place an outside address is set: `repositoryFilesUrl`, under which a file of the repository can be read, and `siteUrl`, the site's own address. Both are unset. While the first is unset an evidence file is printed as its path in plain text, with no link; once it is set every path becomes a link under that address, with no other change.

## 4. How these numbers are counted

Thirteen short titled paragraphs, composed by `src/core/foot-words.ts` from the same constants and counts the screens use, and written by `src/chrome/foot.ts` each time the page has counted, which is once a second. A paragraph is rewritten only when its text changed.

| Paragraph                                | Composed from                                                                                                                                                                                                 |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What is drawn, and what is not           | The objects placed this second, the manifest's counts of the catalogue, of what is drawn and of what is not, the catalogue's last day                                                                         |
| What "above" means                       | `MIN_ELEVATION_DEG`, the ring's height, and this second's objects above the observer sorted by `ALTITUDE_BANDS`                                                                                               |
| Working, not working, no status recorded | The status codes of the pipeline's rule and the manifest's count of satellites with no status                                                                                                                 |
| Starlink, counted by name                | `STARLINK_NAME_PREFIX` and this second's counts                                                                                                                                                               |
| The year dial                            | The sentence's own rule (`sinceYear`), the catalogue's last day and last launch                                                                                                                               |
| What counts as junk                      | `catalogueJunk` and the manifest's counts by kind; this second's count of junk drawn                                                                                                                          |
| What counts as in Earth orbit            | The rule in words                                                                                                                                                                                             |
| The space station                        | `MIN_ELEVATION_DEG` and the day the orbit data was downloaded                                                                                                                                                 |
| The overhead notes                       | `MIN_ELEVATION_DEG` and `TICKER_MIN_GAP_MS`                                                                                                                                                                   |
| Picking an object, and its line          | `STAYS_ENDS_WITHIN_DEG`, the grid's cell and its unnamed share of the surface from `proof.json`, the number of shortcuts, the words of the way home                                                           |
| Your location                            | The location control's own words, and the rows of `cities.csv` from the manifest                                                                                                                              |
| The questions                            | the interval of the picture's level (`LEVELS` in `src/core/device-level.ts`); the database's engine, version and rows once the questions' part hands them over (`Foot.setDatabase`), and no figure until then |
| Sources, dates and credits               | The manifest's two dates; the names of the sources, the libraries (the database's among them) and the typefaces                                                                                               |

Under them one line says what this device is showing: the full picture and how often it is computed; the lighter or the lightest picture, why, and what is lighter in it; or still pictures, when they were made, and that the numbers are still computed (`docs/phone.md`).

The foot's script and the figures of the proof are loaded after the first picture, with the dashboard's, never before. The section carries the `hidden` attribute in `index.html` until it is written, and the page measures its length again when the section takes its room.

## 5. Link preview

`index.html` carries the title, the description with its number written by the build, `og:type`, `og:site_name` and `twitter:card`. The picture of the preview is `public/card.png`, 1200 by 627 pixels: the first screen's window as the application drew it on 2 December 2026 at 13:20 UTC, under the question the page answers and with the name. A preview needs the picture's whole address, so its tags (`og:image` with its size and description, `twitter:image`, `og:url`) are written by the build from `siteUrl` in `src/core/published.ts`, and are not written while that is unset. No tag points at a guessed address.

## 6. How it is checked

| What                                                                                                                                                                                                                                                                                                   | Where                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| Every line of the proof, with each day count and each measure missing                                                                                                                                                                                                                                  | `src/core/proof-words.test.ts`                    |
| Every paragraph of the foot                                                                                                                                                                                                                                                                            | `src/core/foot-words.test.ts`                     |
| Where each place rests, which place a position belongs to, what an address names                                                                                                                                                                                                                       | `src/core/page-places.test.ts`                    |
| The link preview's tags and the evidence links, unset and set                                                                                                                                                                                                                                          | `src/core/published.test.ts`                      |
| `proof.json` equals the evidence; the drawings are what the script gives                                                                                                                                                                                                                               | `tests/unit/generated-files.test.ts`              |
| Each address lands on its place; the marker and the address follow the scroll; Tab order; presses near and far; reduced motion; the direct address; the proof's text against the evidence files; the foot; no request before the first points; the layout at 1440 by 900, 1280 by 720 and 1920 by 1080 | `tests/e2e/chrome.spec.ts`                        |
| Pictures of the name, the marker with its names, the proof, the foot and the page's end                                                                                                                                                                                                                | `node tools/capture-chrome.mjs`, into `captures/` |

Two older tests took the page's end for the dashboard's rest, which it was until the page went on below it. The dashboard's tests now scroll to where the way home ends, and the story's layout test compares the story's landmarks without the page's end, whose place depends on the length of the foot's text.

## 7. Limits

- On a phone the name and a thin line of five pieces share one row at the top, and the line is not pressed (`docs/phone.md`). It has been seen only in Chrome's emulation of a phone.
- Without JavaScript the name is on the page and the marker, the proof and the foot are not.
- The icon's heavier C is the regular outline with a stroke round it, not a bold cut of the typeface.
- The fifth place and the database line of the foot depend on the section of the questions: the marker and the foot take them as soon as that section and its database exist.
- Until the two addresses in `src/core/published.ts` are set, evidence files are named without links and link previews have no picture.
