-- rule: An element set is unreadable when its row does not have seventeen fields, its catalogue number is not a whole number, its epoch is not a real date and time written as YYYY-MM-DDTHH:MM:SS.ffffff, one of its nine orbital fields is not written as a number, or its ephemeris type, element set number or revolution number is not a whole number.
-- effect: dropped
-- "Written as a number" is one shape, stated once below: an optional sign,
-- digits with at most one decimal point and at least one digit, and
-- optionally the letter E, an optional sign and at least one digit.
-- A whole number is one or more digits and nothing else.
--
-- The epoch has one fixed form so that comparing two epochs as text compares
-- the instants (the rule `duplicate` relies on this). The date must exist in
-- the calendar: SQLite's date() gives back the text it was given only for a
-- real date. A second of 60 is not accepted; the site's reader refuses it too.
--
-- rule_unreadable_problem holds one row for each thing wrong with a row;
-- rule_unreadable names each unreadable row once, with the first thing wrong.
CREATE VIEW rule_unreadable_problem AS
WITH
decimal_fields AS (
    SELECT file_order, row_number, 1 AS field_order, 'MEAN_MOTION' AS field, MEAN_MOTION AS value
    FROM raw_gp WHERE field_count = 17
    UNION ALL SELECT file_order, row_number, 2, 'ECCENTRICITY', ECCENTRICITY
    FROM raw_gp WHERE field_count = 17
    UNION ALL SELECT file_order, row_number, 3, 'INCLINATION', INCLINATION
    FROM raw_gp WHERE field_count = 17
    UNION ALL SELECT file_order, row_number, 4, 'RA_OF_ASC_NODE', RA_OF_ASC_NODE
    FROM raw_gp WHERE field_count = 17
    UNION ALL SELECT file_order, row_number, 5, 'ARG_OF_PERICENTER', ARG_OF_PERICENTER
    FROM raw_gp WHERE field_count = 17
    UNION ALL SELECT file_order, row_number, 6, 'MEAN_ANOMALY', MEAN_ANOMALY
    FROM raw_gp WHERE field_count = 17
    UNION ALL SELECT file_order, row_number, 7, 'BSTAR', BSTAR
    FROM raw_gp WHERE field_count = 17
    UNION ALL SELECT file_order, row_number, 8, 'MEAN_MOTION_DOT', MEAN_MOTION_DOT
    FROM raw_gp WHERE field_count = 17
    UNION ALL SELECT file_order, row_number, 9, 'MEAN_MOTION_DDOT', MEAN_MOTION_DDOT
    FROM raw_gp WHERE field_count = 17
),
whole_fields AS (
    SELECT file_order, row_number, 10 AS field_order, 'EPHEMERIS_TYPE' AS field, EPHEMERIS_TYPE AS value
    FROM raw_gp WHERE field_count = 17
    UNION ALL SELECT file_order, row_number, 11, 'ELEMENT_SET_NO', ELEMENT_SET_NO
    FROM raw_gp WHERE field_count = 17
    UNION ALL SELECT file_order, row_number, 12, 'REV_AT_EPOCH', REV_AT_EPOCH
    FROM raw_gp WHERE field_count = 17
),
-- A decimal field cut at its first E into the part before and the part after.
cut AS (
    SELECT file_order, row_number, field_order, field,
        CASE WHEN instr(upper(value), 'E') > 0
             THEN substr(value, 1, instr(upper(value), 'E') - 1) ELSE value END AS before_e,
        CASE WHEN instr(upper(value), 'E') > 0
             THEN substr(value, instr(upper(value), 'E') + 1) END AS after_e
    FROM decimal_fields
),
-- Both parts with one leading sign taken off. No E: exponent_digits is NULL.
unsigned AS (
    SELECT file_order, row_number, field_order, field,
        CASE WHEN substr(before_e, 1, 1) IN ('+', '-')
             THEN substr(before_e, 2) ELSE before_e END AS digits,
        CASE WHEN substr(after_e, 1, 1) IN ('+', '-')
             THEN substr(after_e, 2) ELSE after_e END AS exponent_digits
    FROM cut
)
SELECT file_order, row_number, 0 AS problem_order,
       field_count || ' fields instead of 17' AS detail
FROM raw_gp
WHERE field_count <> 17
UNION ALL
SELECT file_order, row_number, 1, 'the catalogue number is not a whole number'
FROM raw_gp
WHERE field_count = 17 AND (NORAD_CAT_ID = '' OR NORAD_CAT_ID GLOB '*[^0-9]*')
UNION ALL
SELECT file_order, row_number, 2, 'the epoch is not a date and time'
FROM raw_gp
WHERE field_count = 17
  AND NOT (
      EPOCH GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9].[0-9][0-9][0-9][0-9][0-9][0-9]'
      AND substr(EPOCH, 12, 2) < '24'
      AND date(substr(EPOCH, 1, 10)) IS substr(EPOCH, 1, 10)
  )
UNION ALL
SELECT file_order, row_number, 2 + field_order, field || ' is not written as a number'
FROM unsigned
WHERE NOT (
      digits GLOB '*[0-9]*'
      AND digits NOT GLOB '*[^0-9.]*'
      AND digits NOT GLOB '*.*.*'
      AND (exponent_digits IS NULL
           OR (exponent_digits <> '' AND exponent_digits NOT GLOB '*[^0-9]*'))
  )
UNION ALL
SELECT file_order, row_number, 2 + field_order, field || ' is not a whole number'
FROM whole_fields
WHERE value = '' OR value GLOB '*[^0-9]*';

CREATE VIEW rule_unreadable AS
WITH first_problem AS (
    SELECT file_order, row_number, detail,
           row_number() OVER (
               PARTITION BY file_order, row_number ORDER BY problem_order
           ) AS problem_rank
    FROM rule_unreadable_problem
)
SELECT
    g.source_file, g.file_order, g.row_number,
    coalesce(g.NORAD_CAT_ID, '') AS NORAD_CAT_ID,
    coalesce(g.OBJECT_NAME, '') AS OBJECT_NAME,
    p.detail
FROM first_problem AS p
JOIN raw_gp AS g ON g.file_order = p.file_order AND g.row_number = p.row_number
WHERE p.problem_rank = 1;
