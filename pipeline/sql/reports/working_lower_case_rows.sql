-- The working payloads in Earth orbit whose status is written as a lower-case
-- letter: the rows a comparison that minds the case would miss.
SELECT norad_cat_id, trim(object_name) AS object_name, object_id, ops_status_code
FROM catalogue_classified
WHERE in_earth_orbit
  AND object_class = 'payload_working'
  AND ops_status_code <> upper(ops_status_code)
ORDER BY norad_cat_id;
