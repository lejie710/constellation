-- The catalogue table that is shipped: one row for every catalogue row, with
-- the rule columns and whether the object has an element set in `elements`,
-- which is what "drawn" means.
CREATE TABLE catalogue AS
SELECT
    c.norad_cat_id,
    c.object_name,
    c.object_id,
    c.object_type,
    c.ops_status_code,
    c.owner,
    c.launch_date,
    c.decay_date,
    c.orbit_center,
    c.orbit_type,
    c.data_status_code,
    c.in_earth_orbit,
    c.object_class,
    c.operator,
    k.catalogue_number IS NOT NULL AS has_elements,
    c.launch_year
FROM catalogue_classified AS c
LEFT JOIN gp_kept AS k ON k.catalogue_number = c.norad_cat_id
ORDER BY c.norad_cat_id;
