-- rule: A kept object that arrived in the publisher's active group but is not a working payload in the catalogue keeps the catalogue's kind and is listed.
-- effect: noted
CREATE VIEW rule_active_group_not_working AS
SELECT
    e.catalogue_number AS norad_cat_id,
    e.OBJECT_NAME AS object_name,
    'active group' AS name_suggests,
    c.object_type AS catalogue_object_type,
    c.object_class
FROM gp_kept AS e
JOIN catalogue_classified AS c ON c.norad_cat_id = e.catalogue_number
WHERE c.object_class <> 'payload_working'
  AND e.catalogue_number IN (
        SELECT r.catalogue_number
        FROM gp_readable AS r
        JOIN raw_files AS f ON f.path = r.source_file
        WHERE f.file_order = 1);
