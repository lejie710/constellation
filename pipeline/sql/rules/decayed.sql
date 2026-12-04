-- rule: An element set of an object the catalogue records as decayed is dropped.
-- effect: dropped
CREATE VIEW rule_decayed AS
SELECT u.source_file, u.file_order, u.row_number, u.NORAD_CAT_ID, u.OBJECT_NAME,
       'decay date ' || c.decay_date AS detail
FROM gp_unique AS u
JOIN catalogue_classified AS c ON c.norad_cat_id = u.catalogue_number
WHERE c.has_decayed;
