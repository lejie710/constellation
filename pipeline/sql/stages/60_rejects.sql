-- Every element-set row that does not reach `elements`, with the one rule that
-- removed it. The rules are applied in this order and each reads only the rows
-- the ones before it let through, so no row can be named twice:
-- unreadable, duplicate, not_in_catalogue, decayed, docked, not_in_earth_orbit.
CREATE TABLE rejects AS
SELECT 'unreadable' AS rule_id, source_file, file_order, row_number,
       NORAD_CAT_ID AS norad_cat_id, OBJECT_NAME AS object_name, detail
FROM rule_unreadable
UNION ALL
SELECT 'duplicate', source_file, file_order, row_number, NORAD_CAT_ID, OBJECT_NAME, detail
FROM rule_duplicate
UNION ALL
SELECT 'not_in_catalogue', source_file, file_order, row_number, NORAD_CAT_ID, OBJECT_NAME, detail
FROM rule_not_in_catalogue
UNION ALL
SELECT 'decayed', source_file, file_order, row_number, NORAD_CAT_ID, OBJECT_NAME, detail
FROM rule_decayed
UNION ALL
SELECT 'docked', source_file, file_order, row_number, NORAD_CAT_ID, OBJECT_NAME, detail
FROM rule_docked
UNION ALL
SELECT 'not_in_earth_orbit', source_file, file_order, row_number, NORAD_CAT_ID, OBJECT_NAME, detail
FROM rule_not_in_earth_orbit;
