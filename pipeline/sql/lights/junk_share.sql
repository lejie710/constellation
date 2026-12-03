-- The objects the answer to junk_share is about: everything in Earth orbit
-- that the catalogue records as debris, a rocket body or a payload that is
-- not working, drawn or not.
SELECT norad_cat_id
FROM catalogue
WHERE in_earth_orbit = 1
  AND object_class IN ('debris', 'rocket_body', 'payload_not_working')
ORDER BY norad_cat_id
