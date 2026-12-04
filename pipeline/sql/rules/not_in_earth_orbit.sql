-- rule: An element set of an object that has not decayed, is not docked and still fails the Earth-orbit rule (another centre or another orbit type) is dropped.
-- effect: dropped
CREATE VIEW rule_not_in_earth_orbit AS
SELECT u.source_file, u.file_order, u.row_number, u.NORAD_CAT_ID, u.OBJECT_NAME,
       'orbit centre ' || c.orbit_center || ', orbit type ' || c.orbit_type AS detail
FROM gp_unique AS u
JOIN catalogue_classified AS c ON c.norad_cat_id = u.catalogue_number
WHERE NOT c.in_earth_orbit AND NOT c.has_decayed AND NOT c.is_docked;
