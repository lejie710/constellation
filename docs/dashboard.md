# The dashboard

The last stop of the page: the first screen's window over the observer again, handed to the visitor. This page says what it shows, where each part lives, in what order it loads, and what is not done. The contracts it shares with the rest are in `interfaces.md`; the reasons are decisions 43 to 46 in `decisions.md`.

## 1. What it shows

Six quiet notes round the picture, one control, one row of names, and three things a visitor can do to the picture. Every sentence and count is composed in `src/core/dashboard-words.ts` from the snapshot and the orbit worker's answers; nothing is typed into the page.

| Element              | On the page                                                                                                                                          | Its number comes from                                                                                                                                                  |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The count            | "Right now, 1,561 objects are above Penang."                                                                                                         | `aboveCount` of the worker's answer: the horizon rule, decided in the worker                                                                                           |
| The sky looking up   | A small dome on a 2D canvas: north at the top, east on the left, the horizon on the rim, the 10 degree ring in amber, one caption                    | Azimuth and elevation of every placed object from the same answer (`skyDomePoint`). Between two answers a point moves on at the rate the last two answers give         |
| Rises and sets       | Three lines, newest first: time, name, "rose NW" or "set SSW". A crossing just shown ticks the dome's rim                                            | `crossingsBetween` two answers; `Ticker` shows at most one in two seconds, chosen among those that waited, and drops one that waited more than four seconds            |
| The space station    | "The space station rises above 10° in 39:39." or "... is above 10° now, for another 02:05.", and the line "A pass time, not a promise of seeing it." | The worker's next-pass search for catalogue number 25544 (`stationWords`). When a pass ends the search is made again                                                   |
| The nearest object   | "The nearest is STARLINK-2103, 469 km away.", with a hairline from the note to the object                                                            | The least range among the placed objects (`nearestIndex`)                                                                                                              |
| What is overhead     | One thin strip as long as the count, and a word and a number for each kind: working satellites with how many are Starlink, rocket bodies, debris     | `countOverhead`: the objects above the observer by their class in `drawn.csv`; Starlink by the pipeline's name rule. A kind with none is left out; there is no "other" |
| The location control | "Use my location" and "Stays in your browser."                                                                                                       | Section 3                                                                                                                                                              |
| The four names       | "Go to: The space station, China's space station, Hubble, MEASAT 3D"                                                                                 | `SHORTCUTS`: catalogue numbers 25544, 48274, 20580 and 52904, defined once and held to the snapshot by `tests/unit/dashboard-data.test.ts`                             |
| The cue              | "Below: ask the catalogue"                                                                                                                           | Fixed words. What it points at is not built yet                                                                                                                        |

The picture behind the notes is the first screen's, a shade quieter, because here it is read for minutes with words over it: the dust is fainter and finer (opacity 0.55, 0.5 and 0.45 at 2.4, 2.2 and 2 pixels, against 0.85, 0.7 and 0.6 at 2.7 on the first screen), an object above is 5 pixels across, the ring is at 0.8 and the trails at 0.4. The colours are the same. The values are named in `src/scene/dashboard-look.ts` and are reached evenly over the same part of the way home in which the ring and the trails return.

The horizon ring's label stands just inside the ring at the ring's leftmost point on screen, level with it, and never on the notes of the left margin. It belongs to the ring's line: where keeping clear of the notes would put it more than 140 pixels from that line, as after a drag that takes the ring's edge under the notes, it is not shown. It also gives way to the words at the top and the foot and to the place's own label, and the place's label steps out when a turned view puts the place under the notes.

Until the dashboard is the screen at rest its block is inert: nothing in it takes focus, so Tab on the first screen does not reach controls that are not shown and does not move the page.

## 2. A picked object

A click or a tap picks the drawn object nearest the pointer within 14 pixels for a mouse, 18 for a pen and 26 for a finger. An object hidden behind the Earth is never picked, and one seen past the Earth's edge on the far side counts as half as far again, so the near one wins (`nearestObject` in `src/scene/picking.ts`). A press that travelled more than 5 pixels is a drag and never picks.

The picked object gets a fine ring that follows it, its path over the next revolution as a thin line, and two sentences in the place of the two notes, which step out while the bottom row recedes and every other point is drawn at 60 percent of its strength:

> DELTA 1 DEB, a piece of debris from a launch in 1973, is 1,719 km from Penang. It is in Penang's sky now, and over Indonesia.

| Part                          | From                                                                                                                                                                                              |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The name                      | `OBJECT_NAME` of the element sets, or a plain name (`pickedIdentity`): the two space stations always read by theirs, Hubble by its own only through its shortcut                                  |
| The kind                      | `object_class` of `drawn.csv`, in plain words, the three payload states each said exactly. The two space stations have none, however they were reached: a space station is not called a satellite |
| The launch year               | `launch_year` of `drawn.csv`. For debris the words are "from a launch in": the catalogue gives debris the date of the launch it came from                                                         |
| The distance                  | The straight line from the observer to the object where the picture draws it now: the worker's last answer moved on along the object's own velocity                                               |
| "in Penang's sky" or "not in" | The worker's own mark for the horizon rule at its last answer                                                                                                                                     |
| "over Indonesia"              | The point on the ground under the object, looked up in the place grid (`src/core/places.ts`). Where the grid names nothing: latitude and longitude                                                |
| ", where it stays"            | Only when the path over one revolution keeps within 1 degree of where the object is now and ends within 0.2 degrees of where it began, seen from the Earth's centre                               |

Two decisions about these words were made by the owner of the project and are held by tests:

1. The space station and China's space station are never called "a working satellite", whether reached by their shortcut, by a click on the picture or with the arrow keys. Their sentence opens with the plain name and leaves the kind out: "The space station, launched in 1998, is ...". The plain names are defined once, in `SHORTCUTS` of `src/core/dashboard-words.ts`, and `pickedIdentity` there decides the name and the kind of every picked object; `src/core/dashboard-words.test.ts` and "a space station picked by a click" in `tests/e2e/dashboard.spec.ts` hold it.
2. A place with no name stays as it is: where the grid names nothing under the object, the sentence gives latitude and longitude ("over 10.1° S, 142.4° E"), and no nearest name is looked for.

The two facts of the second sentence are said side by side on purpose. "In Penang's sky" is the horizon rule; "over Indonesia" is the ground under the object. An object can be over another country and still be in the observer's sky, and joined in one clause the two read as a contradiction.

Under it one small line says what the line is: "The line is where it flies in the next 93 minutes, once round the Earth.", or for an object that stays, "It goes once round in 23 hours 56 minutes, in step with the turning Earth, so its path is a point." The path is the worker's `path` answer: 289 positions over one period of the published mean motion, asked for again with every answer of the worker so that it starts at the object. It is drawn on a 2D canvas over the picture through the same projection the labels use, and the Earth hides the part behind it.

A block of words is wider and taller than its words. The empty part of it is picture: an object seen there is picked by a click, and a press there can begin a drag. A press on the words themselves, within 3 pixels sideways and 5 above and below each line, or on a control, the dome or the strip, is theirs and picks nothing.

A picked object is let go by a click on empty space, by Escape or by "Clear". With the keyboard: Tab reaches the picture, which then shows an outline and one line, and the left and right arrows step through the objects above the observer, row by row across the picture; each step is said once to a screen reader.

A shortcut flies the camera to its object, picks it and follows it. For a low object the camera keeps the home window, moved over the ground under the object. For a high one it stands further out than the object and nearly straight above it, and narrows its view so the Earth still fills the picture (`dashboardPose` in `src/scene/dashboard-view.ts`). The same name again, or "Clear", lets go and brings the view home.

A mouse or a pen can drag the globe: the camera goes round the Earth with north kept up, stops short of the poles, and coasts a little after a release. A finger does not drag: on a touch screen a drag scrolls the page. While the view is away from home, "Back to Penang" (or "Back to your location") is shown top right. Leaving the dashboard by scrolling lets go of what was picked and brings the view home, so the story is the same whichever way a reader comes to it.

## 3. A visitor's own location

"Use my location" asks the browser once, on that press. With a location the observer changes everywhere: the worker, the mark and the ring, the window (the camera glides there), the label, which reads "You" and has no clock beside it (the clock is Penang's), and the heading, here and on the first screen, which reads "above your location"; the smaller lines say "you". One line states the visitor's count, the nearest city of the bundled list, and Penang's count at the same second:

> 1,481 above you, less than 1 km from London; 1,567 above Penang.

Penang's count is the worker's own: for the instant of the visitor's answer the worker is asked once more with Penang as the observer, so the horizon rule is applied in one place and in double precision. While a visitor is away from Penang the worker therefore computes every object twice a second. The button becomes "Back to Penang".

When the visitor says no the page shows "Location not shared. Still showing Penang." and nothing else changes; when the browser cannot say, "Location not available. Still showing Penang." The location is kept in a variable of the page for as long as the page is open. It is written to no storage and sent nowhere: the city is found in a list the page already holds, and an end-to-end test holds that nothing is stored and no request leaves the page's own address.

## 4. Where it lives, and when it loads

| Path                          | Holds                                                                                                                                           |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/core/dashboard-words.ts` | Every sentence, label and count; the four shortcuts; the rule for "stays"; the dome's mapping                                                   |
| `src/core/ticker.ts`          | Crossings between two answers, and the ticker's rate limit                                                                                      |
| `src/core/places.ts`          | Reading the place grid, the lookup, and a place's name in words                                                                                 |
| `src/core/cities.ts`          | Reading the city list, distance along the ground, the nearest city                                                                              |
| `src/scene/picking.ts`        | Which object a click means; what counts as a click                                                                                              |
| `src/scene/dashboard-view.ts` | The dashboard's camera as plain numbers: the home window, the drag, the limits at the poles, coasting, following, gliding                       |
| `src/data/element-facts.ts`   | Each object's name and period, read from the element sets the first picture already loaded                                                      |
| `src/dashboard/dashboard.ts`  | The wiring: it builds the dashboard's elements, listens to the pointer and the keys, asks the worker, and draws the dome, the ring and the line |
| `src/dashboard/dashboard.css` | The look, with the settled values                                                                                                               |
| `pipeline/geography.py`       | The city list and the place grid, from the Natural Earth files                                                                                  |
| `tests/e2e/dashboard.spec.ts` | The built page in Chrome                                                                                                                        |
| `tools/capture-dashboard.mjs` | Pictures of every state at three window sizes, and the frame rate at rest, while dragging and while following                                   |

The first points have no time to spare (`evidence/first-paint/report.md`), so nothing of the dashboard is loaded before them:

1. `index.html` holds one empty, hidden block for it and one mark. The page's own script holds the stretch of scroll that leads to it, and nothing else.
2. After the first picture, once what each object is has arrived, the page asks for `src/dashboard/dashboard.ts` with a dynamic import. Its style sheet comes with it.
3. The dashboard builds its elements, and its block stays hidden until the first answer of the worker has written every number.
4. `cities.csv` and `places.json` are asked for when the reader first scrolls into the way home, or at once on the direct address. A picked object's sentence waits for the grid; if the grid does not arrive the place is given as latitude and longitude, and without the city list a visitor's line gives the two counts and no city. Either failure is written to the console and to `problems` in the probe.

The direct address `?view=dashboard` opens on the dashboard: the story's sections are not shown, every stretch of the story counts as complete, and a quiet "See the story" link stands under the credit.

## 5. The scroll

The dashboard follows the junk's rest. Over the stretch `home` (70 percent of the window's height) the junk's words go, the story's colours go out so that a point means again what it meant on the first screen, the camera returns from the whole Earth to the first window, and the ring, its label and the trails come back. The dashboard then rests for 55 percent of a window, so that from its rest one press of Space or Page Down lands on the questions complete. With reduced motion the stretch is one cut at its middle. From the junk's rest one press of Space lands on the dashboard in full.

## 6. What is not done, and what is not verified

- The phone layout is not built. At a narrow window the dashboard keeps the desktop arrangement.
- Picking and dragging exist at the dashboard only. "Ask the catalogue", which the cue points at, is not built.
- Without WebGL the dashboard's notes are written but there is no picture to pick from; the row of names is still shown and does nothing useful there. This state has no test.
- The layout is held by an end-to-end test against the settled design's values at three window sizes, and no picture comparison is recorded in the repository: `tools/capture-dashboard.mjs` writes pictures of every state into the git-ignored `captures/` for reading by eye. No test compares pictures.
- The picked object's place is looked up in a grid of a tenth of a degree: within a tenth of a degree of a border it can name the neighbour. About 0.8 percent of the Earth's surface (78,734 cells, mostly water along coasts and in narrow straits, which lies between the land outlines and the marine areas) has no name in the grid; an object over such a cell is given by latitude and longitude.
- The dashboard's listeners on the window (pointer and key) and its size observer are added once and stay for the life of the page; away from the dashboard each returns at once, and leaving it resets the press, the hover, the pick and the cursor. No test presses or drags on the picture of the earlier stops to hold that nothing changes there.
- The frame rate was measured by `tools/capture-dashboard.mjs` on one machine with an integrated graphics card; the figures are in `captures/dashboard-report.json`, which is not committed and is not evidence.
- Not run in a browser other than Chrome, and not on a touch screen: the rule that a finger does not drag is in the code and has no end-to-end test.
- A visitor far to the north or south gets the first window clamped at 85 degrees of latitude; this view was not looked at.
