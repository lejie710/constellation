-- Element-set rows that did not reach the output, by rule and by the file the
-- row was read from.
SELECT rule_id, source_file, count(*) AS element_rows
FROM rejects
GROUP BY rule_id, source_file
ORDER BY rule_id, source_file;
