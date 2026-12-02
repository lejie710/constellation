-- rule: An element set whose catalogue number has no row in the catalogue is dropped, because what the object is can only come from the catalogue.
-- effect: dropped
CREATE VIEW rule_not_in_catalogue AS
SELECT u.source_file, u.file_order, u.row_number, u.NORAD_CAT_ID, u.OBJECT_NAME,
       'no catalogue row with this number' AS detail
FROM gp_unique AS u
LEFT JOIN catalogue_classified AS c ON c.norad_cat_id = u.catalogue_number
WHERE c.norad_cat_id IS NULL;
