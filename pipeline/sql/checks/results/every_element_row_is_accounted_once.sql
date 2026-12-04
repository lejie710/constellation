-- Stops the pipeline unless every element-set row that was read is either kept
-- or named by exactly one rule.
WITH outcomes AS (
    SELECT file_order, row_number, 1 AS kept, 0 AS rejected FROM gp_kept
    UNION ALL
    SELECT file_order, row_number, 0, 1 FROM rejects
),
per_row AS (
    SELECT file_order, row_number, sum(kept) AS kept, sum(rejected) AS rejected
    FROM outcomes
    GROUP BY file_order, row_number
)
SELECT r.source_file || ' row ' || r.row_number || ': kept ' || coalesce(p.kept, 0)
       || ' time(s), rejected ' || coalesce(p.rejected, 0) || ' time(s)' AS problem
FROM raw_gp AS r
LEFT JOIN per_row AS p ON p.file_order = r.file_order AND p.row_number = r.row_number
WHERE coalesce(p.kept, 0) + coalesce(p.rejected, 0) <> 1
ORDER BY r.file_order, r.row_number;
