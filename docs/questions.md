# Ask the catalogue

The section after the dashboard. The story's three sentences are shown again as buttons, then three further questions. Pressing one runs a fixed SQL query in a database in the visitor's browser and shows the answer as one sentence. There is no text box and no slider: a question is a file of SQL, and the answer is the rows it returns.

## 1. What is on the screen

Composed like a stop of the story: one serif sentence top left, the buttons bottom left where the dial sat, the whole Earth to the right.

| Part                  | What it says                                                                                                                                                                          | Where the words are                          |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| The name              | "Ask the catalogue"                                                                                                                                                                   | `ASK_TITLE`                                  |
| The opening sentence  | "The sentences above are queries. Press one, and the catalogue answers it again."                                                                                                     | `ASK_INVITATION`                             |
| Three story buttons   | The sentences of the second stop, the dial's last year and the junk, read from the page as their stops show them, so a button never says another                                      | `STORY_QUESTIONS`, `src/main.ts`             |
| The line between      | "The count over Penang is not a query: it is computed from the orbits every second." The place and the interval are the page's own                                                    | `notAQueryLine`                              |
| Three further buttons | The largest debris cloud, the oldest object, this year's launches and decays                                                                                                          | `FURTHER_QUESTIONS`                          |
| The answer            | One sentence in place of the opening one, composed from the first row the query returned                                                                                              | `answerParts`                                |
| The line under it     | How many of the answer's objects are drawn and lit, and for the rest each reason with its own count                                                                                   | `litLine`                                    |
| "Show the SQL"        | The query's text as the file has it, and the engine line: engine, version, catalogue rows, milliseconds                                                                               | `engineLine`, `pipeline/sql/questions/`      |
| "Clear"               | Removes the answer. So do Escape and the same button again                                                                                                                            | `ASK_CONTROLS`                               |
| A picked object       | One sentence in the place of the questions, with the small line that says what the line on the globe is, and its own control: "Clear", or "Clear this object" while an answer is open | `pickedParts`, `pathLine`, `pickedClearWord` |

All wording is in `src/core/answer-words.ts`, with a unit test for every sentence and every form of the line under it. A sentence is composed from the row and nothing else; a row that lacks a column the sentence needs throws, and the page then says the answer could not be put into words.

One answer is open at a time; pressing another question replaces it. While the SQL is shown, the other questions and the line between step out, so the block is never taller than the window.

The keyboard follows the eye: from the pressed question Tab goes to "Show the SQL", then "Clear", then the question after it, and Shift+Tab the same way back. Enter or Space on a question answers it. After the questions Tab reaches the picture, which then shows an outline and one line, and the left and right arrows step through the objects above the observer; after the picture comes the way back, when the globe has been turned. While an object is picked the questions are not shown, so the order is the answer's two controls, the object's control, the picture. Away from the section its block is inert: nothing in it takes focus.

## 2. The questions

| File in `pipeline/sql/questions/` | Button                                              | Counts                    | Lit on the globe (`pipeline/sql/lights/`)                   |
| --------------------------------- | --------------------------------------------------- | ------------------------- | ----------------------------------------------------------- |
| `starlink_share.sql`              | The second stop's sentence                          | What is drawn that second | The working satellites drawn that are Starlink, in its rose |
| `working_launched_since.sql`      | The sentence at the dial's last year                | What is drawn that second | The working satellites drawn launched since the year        |
| `junk_share.sql`                  | The junk's sentence                                 | The catalogue             | All junk in Earth orbit, in the junk's green                |
| `largest_debris_cloud.sql`        | Which single object left the most debris in orbit?  | The catalogue             | Every piece of that name and launch date                    |
| `oldest_in_orbit.sql`             | What is the oldest thing still in orbit?            | The catalogue             | That object                                                 |
| `this_year_up_and_down.sql`       | How many went up this year, and how many came down? | The catalogue             | What went up in the last year and is still in Earth orbit   |

`objects_by_kind.sql` is answered by the pipeline and is not offered on the page.

The SQL the browser runs is the pipeline's file, imported as text (`src/db/questions.ts`): there is one copy. The answers the pipeline got are in `data/snapshot/answers.json`.

"Drawn" in a query means on the globe that second. The table `catalogue` has a column `drawn` that the page sets before every question: 1 for an object with an element set whose position was computed at the orbit worker's last answer. So the two counted story questions return exactly the numbers their stops show. `pipeline/sql/schema.sql` describes the column; decision 50 has the reasons.

What an answer lights is the answer's own second query. The line under the answer is worked out from its result and the picture: of the catalogue numbers returned, those the orbit data holds and placed are lit; those it holds and could not place are counted as having no computable position; the rest are not in the public orbit data. An answer with nothing drawable lights nothing and says so, and the dust still recedes, so the globe is seen to have answered.

## 3. The database

SQLite compiled to WebAssembly (the package sql.js), chosen against DuckDB-Wasm by measurement: `evidence/database-choice/report.md`, decision 49.

```mermaid
flowchart LR
  main["src/main.ts"] -- "after the first picture" --> ask["src/ask/ask.ts"]
  ask -- "CatalogueDb" --> client["src/db/open-catalogue-db.ts"]
  client -- "messages (protocol.ts)" --> worker["src/db/catalogue.worker.ts"]
  worker --> lite["src/db/sqlite-catalogue.ts"]
  lite -- "schema.sql, drawn/*.sql as text" --> sql["pipeline/sql"]
  worker -- "fetch" --> csv["data/catalogue.csv"]
  ask -- "questions/*.sql, lights/*.sql as text" --> sql
```

- The section's script, its style sheet and the database's small client are asked for after the first picture, with the dashboard's. An end-to-end test holds that none of them is asked for before the first points.
- The engine, its WebAssembly file and `catalogue.csv` are asked for only when the reader reaches the section. The worker fetches the file, creates the tables of `schema.sql`, fills `catalogue` and runs `drawn/reset.sql`.
- A question is refused unless it is one statement beginning with `SELECT` or `WITH`.
- The same loading code runs in Node in `tests/unit/catalogue-questions.test.ts`, over the shipped catalogue, and every answer and every list of lit objects must equal what the pipeline recorded.

## 4. The globe

The section starts where the dashboard's rest ends, so its block is pinned while the camera pulls back. The hand-over takes the first 55 percent of 70 percent of a window's height of scroll; with reduced motion it is one cut. `src/ask/ask-plan.ts` holds the plan as pure functions: the dashboard's words go first, the points change their meaning next, the section's words come last.

| Thing                    | Value                                                                               | Constant         |
| ------------------------ | ----------------------------------------------------------------------------------- | ---------------- |
| The camera               | 12 degrees north and 24 west of the observer, 9 Earth radii out, 19 degrees of view | `ASK_VIEW`       |
| Every point at rest      | Faint dust, so that any answer is seen to light up                                  | `ASK_REST_POINT` |
| An answer's points       | 3.1 pixels, or 9 when the answer is about at most 12 objects                        | `ASK_ANSWER`     |
| The rest under an answer | Their opacity times 0.42                                                            | `ASK_ANSWER`     |
| An arrival               | The answer's points are larger for about a second; not with reduced motion          | `ASK_ANSWER`     |
| The colours              | A story sentence takes its stop's colour; a further question a warm white           | `ASK_COLOURS`    |

The scene's part is `setEmphasis` and three fields of `setLook` (`interfaces.md`, section 8). Leaving the section lets the answer go.

### 4.1 Picking and dragging

An answer lights objects on the far side of the Earth, so this globe can be turned and any object on it picked. Both are the dashboard's unit, `src/touch/picture-touch.ts`, with this section as its second host (`src/touch/questions-touch.ts`): the same press, the same radius, the same ring, sentence and line, the same arrow keys (`dashboard.md`, section 2). What differs is stated here.

| Thing            | At the questions                                                                                                                                                                    |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The sentence     | In the place of the questions, bottom left, beside a lit answer at the top. The questions and the line between step out, so a question cannot be pressed until the object is let go |
| Its control      | "Clear", or "Clear this object" while an answer is open (`pickedClearWord`). The answer's own "Clear" is unchanged and closes the answer                                            |
| Escape           | Lets the picked object go and leaves the answer open; the next Escape closes the answer                                                                                             |
| A drag           | A mouse or a pen turns the whole Earth under the camera, north kept up, the camera no nearer a pole than 80 degrees; it coasts a little after a release (`src/scene/ask-view.ts`)   |
| The way back     | "Back to Penang", top right, while the view is turned: the Earth turns home at a rate of 3.2 a second, or in one cut with reduced motion                                            |
| The other points | Not dimmed: an answer's emphasis stays as it is                                                                                                                                     |
| Leaving          | Scrolling away lets go of what was picked; out of sight the view is home again                                                                                                      |

The section builds the picked object's block, the keyboard's element and the way back only where there is a picture; without WebGL none of them is on the page.

## 5. How it is checked

| Check                                                                                                                                              | Where                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Every sentence, every form of the line under it, the engine line                                                                                   | `src/core/answer-words.test.ts`          |
| The hand-over, the emphasis, which objects are lit, the camera                                                                                     | `src/ask/ask-plan.test.ts`               |
| Each question and its lit objects on hand-made catalogues; `drawn` following what is cleared                                                       | `pipeline/tests/test_questions.py`       |
| The browser's engine in Node gives the pipeline's answers from the same text                                                                       | `tests/unit/catalogue-questions.test.ts` |
| In Chrome: rows, sentences and lit sets against the pipeline's; the story's numbers of that second                                                 | `tests/e2e/ask.spec.ts`                  |
| In Chrome: nothing asked for before the first points; no address but the page's own; the layout                                                    | `tests/e2e/ask.spec.ts`                  |
| The view of the turned globe: the limit at the poles, the way back, degrees per pixel                                                              | `src/scene/ask-view.test.ts`             |
| The order of the arrow keys, the ground a line of words keeps, coasting                                                                            | `src/scene/picture-touch-rules.test.ts`  |
| In Chrome: a real click picks, with and without a lit answer; a drag turns and does not pick; Escape's order; the keyboard's order; leaving clears | `tests/e2e/ask-touch.spec.ts`            |
| Two builds give the same `answers.json`, lit objects included                                                                                      | `python -m pipeline repeat`              |

`node tools/capture-ask.mjs` takes pictures of the section at rest and of every answer at three window sizes, for looking at.

## 6. Limits

- Picking and dragging were run with a mouse in Chrome at one window size, with reduced motion so that an object is where the test last saw it. The glide of the way back, the coasting and a pen have unit tests of their rules and no end-to-end test; a finger's tap was not run.
- The rings, the line and the pointer take their look from the dashboard's style sheet. If that file did not arrive they would be on the page without it; this state has no test.
- The line of a picked object lies under the section's words, where it crosses them.
- Without a moving picture the section stands over a still picture of its Earth: the questions run and the line under an answer says how many of its objects have a position, and that they cannot be lit.
- On a phone the questions stand at the bottom and step out while an answer is shown (`docs/phone.md`); seen only in Chrome's emulation of a phone. A picked object's sentence there has no end-to-end test.
- The engine was measured on one machine in one browser while that machine was doing other work.
- The answer in `answers.json` to the two counted story questions is for the moment every object is placed; in the browser it differs by the objects that could not be placed that second, and is compared with the story's own numbers instead.
