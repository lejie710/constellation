-- rule: An element set of an object the catalogue records as docked to another object is dropped, because a docked object has no orbit of its own to draw.
-- effect: dropped
CREATE VIEW rule_docked AS
SELECT u.source_file, u.file_order, u.row_number, u.NORAD_CAT_ID, u.OBJECT_NAME,
       'docked to catalogue number ' || c.orbit_center AS detail
FROM gp_unique AS u
JOIN catalogue_classified AS c ON c.norad_cat_id = u.catalogue_number
WHERE c.is_docked;
