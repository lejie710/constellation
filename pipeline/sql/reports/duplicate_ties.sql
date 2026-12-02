-- The copies merged by the rule `duplicate`, by the pair of files involved and
-- by whether the tie rule was needed (equal epochs) and whether the copy
-- differed from the one kept in any field.
SELECT
    k.source_file AS kept_from,
    d.source_file AS merged_from,
    count(*) AS copies_merged,
    sum(d.EPOCH = k.EPOCH) AS equal_epochs,
    sum(d.EPOCH < k.EPOCH) AS older_epochs,
    sum(j.detail LIKE '%other fields differ%') AS differing_in_other_fields
FROM gp_ranked AS d
JOIN gp_ranked AS k ON k.catalogue_number = d.catalogue_number AND k.copy_rank = 1
JOIN rejects AS j ON j.file_order = d.file_order AND j.row_number = d.row_number
WHERE d.copy_rank > 1
GROUP BY k.source_file, d.source_file
ORDER BY k.source_file, d.source_file;
