-- The element sets that can be read: every loaded row except those the rule
-- `unreadable` names. The catalogue number is added as a whole number, which
-- is safe from here on because an unreadable number has been set aside.
CREATE TABLE gp_readable AS
SELECT g.*, CAST(g.NORAD_CAT_ID AS INTEGER) AS catalogue_number
FROM raw_gp AS g
WHERE (g.file_order, g.row_number) NOT IN (
    SELECT u.file_order, u.row_number FROM rule_unreadable AS u);

CREATE INDEX gp_readable_number ON gp_readable (catalogue_number);
