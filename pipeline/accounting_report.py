"""The accounting report: every count of a build, for people and for scripts.

``as_json`` and ``as_markdown`` turn the summary of a build into the two files
of ``evidence/pipeline``. Both are part of what ``python -m pipeline check``
compares with a fresh build, so neither can drift from the snapshot. Every
number here was counted by SQL during the build; nothing is typed in.
"""

COMMAND = "python -m pipeline build"


def number(value: object) -> str:
    """A whole number with commas between groups of three digits; anything else as text."""
    if isinstance(value, bool) or not isinstance(value, int):
        return "" if value is None else str(value)
    return f"{value:,}"


def md_table(columns: list[str], rows: list[list]) -> list[str]:
    lines = ["| " + " | ".join(columns) + " |", "|" + "---|" * len(columns)]
    for row in rows:
        lines.append("| " + " | ".join(number(value).replace("|", "\\|") for value in row) + " |")
    return lines


def as_json(summary: dict) -> dict:
    return {
        "command": COMMAND,
        "element_sets": summary["accounting"],
        "derived_rules": summary["derived_rules"],
        "reports": summary["reports"],
        "counts": summary["meta"]["counts"],
        "inputs": summary["meta"]["inputs"],
        "outputs": summary["meta"]["outputs"],
        "history_first_and_last": summary["history_first_and_last"],
        "geography": summary["geography"],
    }


def as_markdown(summary: dict) -> str:
    accounting = summary["accounting"]
    meta = summary["meta"]
    reports = summary["reports"]
    removing = [rule for rule in accounting["rules"] if rule["effect"] in ("dropped", "merged")]
    listing = [rule for rule in accounting["rules"] if rule["effect"] not in ("dropped", "merged")]
    removed = sum(rule["rows"] for rule in removing)

    lines = [
        "# Accounting of the data pipeline",
        "",
        f"Written by `{COMMAND}`. Do not edit it by hand: `python -m pipeline check` fails when "
        "it differs from what a fresh build writes. Every number below was counted by the SQL "
        "in `pipeline/sql` during the build. The same figures, for scripts, are in "
        "`accounting.json`; the rows behind them are in `rejects.csv` and `reclassified.csv`.",
        "",
        "## 1. Inputs",
        "",
    ]
    lines += md_table(
        ["File", "Downloaded (UTC)", "Bytes", "SHA-256"],
        [[f"`{i['path']}`", i["retrieved_utc"], i["bytes"], f"`{i['sha256']}`"] for i in meta["inputs"]],
    )
    lines += [
        "",
        "## 2. Element sets: rows in, rows out",
        "",
    ]
    lines += md_table(
        ["File", "Rows read"],
        [[f"`{i['path']}`", i["rows_read"]] for i in accounting["inputs"]]
        + [["**All element-set files**", accounting["rows_read"]]],
    )
    lines += [
        "",
        "Rules that remove a row, in the order they are applied. A row is counted under the "
        "first rule that removes it and under no other.",
        "",
    ]
    lines += md_table(
        ["Rule", "Effect", "Rows", "The rule", "SQL"],
        [[f"`{r['id']}`", r["effect"], r["rows"], r["rule"], f"`{r['sql_file']}`"] for r in removing],
    )
    lines += [
        "",
        "The balance:",
        "",
        "```",
        f"rows read                 {number(accounting['rows_read']):>8}",
        f"rows kept (elements.csv)  {number(accounting['rows_kept']):>8}",
        f"rows removed by a rule    {number(removed):>8}",
        f"unaccounted               {number(accounting['unaccounted']):>8}",
        "",
        f"{number(accounting['rows_read'])} = {number(accounting['rows_kept'])} + {number(removed)}",
        "```",
        "",
        "Removed rows by rule and by the file they were read from "
        f"(`{reports['rejects_by_rule_and_file']['sql_file']}`):",
        "",
    ]
    lines += md_table(
        ["Rule", "File", "Rows"],
        [[f"`{r[0]}`", f"`{r[1]}`", r[2]] for r in reports["rejects_by_rule_and_file"]["rows"]],
    )
    lines += [
        "",
        "Merged copies, and how often the tie rule was needed "
        f"(`{reports['duplicate_ties']['sql_file']}`):",
        "",
    ]
    lines += md_table(
        ["Kept from", "Merged from", "Copies merged", "Equal epochs", "Older epochs",
         "Differing in another field"],
        [[f"`{r[0]}`", f"`{r[1]}`", *r[2:]] for r in reports["duplicate_ties"]["rows"]],
    )
    lines += [
        "",
        "## 3. Kept objects whose kind is not what the name or the group suggests",
        "",
        "These rows are kept. Their kind comes from the catalogue; each is listed in "
        "`reclassified.csv`.",
        "",
    ]
    lines += md_table(
        ["Rule", "Effect", "Rows", "The rule", "SQL"],
        [[f"`{r['id']}`", r["effect"], r["rows"], r["rule"], f"`{r['sql_file']}`"] for r in listing],
    )
    catalogue = accounting["catalogue"]
    lines += [
        "",
        "## 4. The catalogue",
        "",
        f"`{catalogue['path']}`: {number(catalogue['rows_read'])} rows read, "
        f"{number(catalogue['rows_kept'])} rows written to `catalogue.csv`, "
        f"{number(catalogue['unaccounted'])} unaccounted. No catalogue row is dropped: a row that "
        "cannot be read stops the build.",
        "",
        "Rules that give a catalogue row a value without removing anything:",
        "",
    ]
    lines += md_table(
        ["Rule", "The rule", "SQL"],
        [[f"`{r['id']}`", r["rule"], f"`{r['sql_file']}`"] for r in summary["derived_rules"]],
    )
    outside = reports["catalogue_outside_earth_orbit"]
    outside_total = sum(row[1] for row in outside["rows"])
    counts = meta["counts"]
    lines += [
        "",
        f"Rows that are not in Earth orbit, by the reason (`{outside['sql_file']}`):",
        "",
    ]
    lines += md_table(["Reason", "Catalogue rows"], outside["rows"] + [["**Total**", outside_total]])
    lines += [
        "",
        "```",
        f"catalogue rows       {number(counts['catalogued']):>8}",
        f"in Earth orbit       {number(counts['in_earth_orbit']):>8}",
        f"not in Earth orbit   {number(outside_total):>8}",
        "",
        f"{number(counts['catalogued'])} = {number(counts['in_earth_orbit'])} + {number(outside_total)}",
        "```",
        "",
        "Objects in Earth orbit by kind: catalogued, drawn (has an element set in "
        "`elements.csv`), and counted but not drawn "
        f"(`{reports['catalogue_by_class']['sql_file']}`). The last column is the part of the "
        "not-drawn objects that the catalogue itself flags as having no elements available.",
        "",
    ]
    by_class = reports["catalogue_by_class"]["rows"]
    totals = ["**Total**"] + [sum(row[i] for row in by_class) for i in range(1, 5)]
    lines += md_table(
        ["Kind", "In Earth orbit", "Drawn", "Not drawn", "Not drawn, flagged by the catalogue"],
        [[f"`{row[0]}`", *row[1:]] for row in by_class] + [totals],
    )
    case = dict(zip(reports["working_status_and_case"]["columns"],
                    reports["working_status_and_case"]["rows"][0]))
    lines += [
        "",
        "Working payloads and the case of the status code "
        f"(`{reports['working_status_and_case']['sql_file']}`): "
        f"{number(case['working_under_the_rule'])} under the rule, which compares without regard "
        f"to case; {number(case['working_if_case_mattered'])} if the status were compared exactly "
        f"as written. The difference is {number(case['lower_case_status'])} row(s) whose status is "
        "a lower-case letter:",
        "",
    ]
    lines += md_table(
        ["Catalogue number", "Name", "Designator", "Status as written"],
        [[str(row[0]), *row[1:]] for row in reports["working_lower_case_rows"]["rows"]],
    )
    starlink = dict(zip(reports["operator_starlink"]["columns"],
                        reports["operator_starlink"]["rows"][0]))
    lines += [
        "",
        f"The operator rule (`{reports['operator_starlink']['sql_file']}`): of "
        f"{number(starlink['working'])} working payloads in Earth orbit, "
        f"{number(starlink['working_starlink'])} carry a name beginning STARLINK; of the "
        f"{number(starlink['working_drawn'])} that are drawn, "
        f"{number(starlink['working_starlink_drawn'])}. The owner code US, which is a country "
        f"and not an operator, is on {number(starlink['working_owner_us'])} working payloads.",
        "",
        "## 5. The history series",
        "",
        "`history.csv`, first and last year (payloads and rocket bodies only; the reason is in "
        "`pipeline/sql/rules/history_in_orbit_at_year_end.sql`):",
        "",
    ]
    lines += md_table(
        ["Year", "Counted to", "Payloads in Earth orbit", "Rocket bodies in Earth orbit",
         "Payloads launched", "Rocket bodies launched"],
        [[str(row[0]), *row[1:]] for row in summary["history_first_and_last"]],
    )
    geography = summary["geography"]
    grid = geography["grid"]
    lines += [
        "",
        "## 6. Places on the Earth",
        "",
        "`cities.csv` and `places.json` are made from the Natural Earth files and from nothing "
        "else (`pipeline/geography.py`). No row is dropped: every populated place of the file "
        f"is a row of `cities.csv`, {number(geography['cities'])} of them. The grid of "
        f"`places.json` has one cell every {grid['cell_degrees']} of a degree, "
        f"{number(grid['cells'])} cells, each named by the place its centre lies in: a country, "
        "or else a marine area, the smaller where two overlap.",
        "",
    ]
    lines += md_table(
        ["File", "Bytes", "SHA-256"],
        [[f"`{i['path']}`", i["bytes"], f"`{i['sha256']}`"] for i in geography["inputs"]],
    )
    lines += [""]
    lines += md_table(
        ["Of the grid", "Count"],
        [
            ["Country outlines read", grid["country_features"]],
            ["Marine outlines read", grid["marine_features"]],
            ["Country names in the grid's list", grid["country_names"]],
            ["Marine names in the grid's list", grid["marine_names"]],
            ["Cells whose centre is in a country", grid["cells_in_a_country"]],
            ["Cells whose centre is in a marine area and in no country", grid["cells_in_a_marine_area"]],
            ["Cells with no name", grid["cells_without_a_name"]],
            ["Runs of equal cells the file holds", grid["runs"]],
        ],
    )
    lines += [
        "",
        "## 7. Outputs",
        "",
    ]
    lines += md_table(
        ["File in `data/snapshot`", "Rows or entries", "Bytes", "SHA-256"],
        [[f"`{name}`", o["rows"], o["bytes"], f"`{o['sha256']}`"]
         for name, o in sorted(meta["outputs"].items())],
    )
    lines += [
        "",
        "`meta.json` holds the same checksums and is therefore not in its own list.",
    ]
    return "\n".join(lines) + "\n"
