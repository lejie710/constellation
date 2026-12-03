# SQL of the pipeline

The joining, classifying and counting is done here, in SQL a reader can open, not in Python. Python loads the raw files into SQLite, runs these files in order and writes the results out.

| Folder       | Holds                                                                                                                                            | Naming                                                |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| `rules/`     | One file for each rule. Each creates a view that states the rule; a rule that removes or lists rows has the identifier used in `accounting.json` | `rule_identifier.sql`                                 |
| `stages/`    | The steps that turn the loaded raw tables into the tables of the snapshot, each creating one table from the views                                | `NN_what_it_does.sql`, run in the order of the number |
| `checks/`    | Queries that must return no row. `inputs/` runs before the stages, `results/` after them; a row that comes back stops the build and is printed   | `what_must_hold.sql`                                  |
| `reports/`   | Queries whose result is printed in `evidence/pipeline/accounting.md`                                                                             | `what_it_counts.sql`                                  |
| `questions/` | The catalogue questions the page offers. The site runs the same text in the browser, so each file is written once                                | `question_identifier.sql`                             |
| `lights/`    | For each question the page offers, the objects its answer is about: one column, `norad_cat_id`. The page lights those it draws                   | the question's own file name                          |
| `drawn/`     | The two statements that keep the column `drawn` equal to what the picture shows: `reset.sql` and `clear.sql` (see `schema.sql`)                  |                                                       |
| `schema.sql` | The two tables a question reads, as the pipeline creates them before loading the shipped CSV files                                               |                                                       |

Rules for every file:

- One statement of a rule lives in one file. Another file that needs the rule reads the view or table that file makes.
- A file in `rules/` starts with two lines the pipeline reads: `-- rule:` followed by the rule in one sentence, and `-- effect:` followed by `dropped`, `merged`, `reclassified`, `noted` or `derives`. The sentence is the one the accounting prints, so it exists once.
- Rule files are run before any stage and in no particular order: each only creates a view, and a view reads its tables when it is used, not when it is made.
- A file in `questions/` holds a single `SELECT` with no semicolon that uses only the tables `catalogue` and `elements` and only SQL that SQLite accepts without extensions, because it must give the same answer in the browser's database. It returns whole numbers and text only. Dates are ISO 8601 text; an empty field is empty text, not NULL.
- A question or a lights file that needs a one-row result beside the catalogue (the last day, the largest group) names that result first and joins the catalogue to it with `CROSS JOIN`. SQLite keeps that order, so the one row is worked out once; written the other way round it was worked out again for every row of the catalogue, and one such file took minutes.
- Two columns of one table must not differ only by case: SQLite reads `NORAD_CAT_ID` and `norad_cat_id` as one name. The working tables of the element sets therefore carry the number as `catalogue_number`.
- Each file starts with a comment that says, in one or two sentences, what it answers or decides.

The flow, the rules in short and the outputs are described in `docs/data.md`.
