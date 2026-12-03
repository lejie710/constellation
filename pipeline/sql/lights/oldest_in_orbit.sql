-- The object the answer to oldest_in_orbit is about.
SELECT norad_cat_id
FROM catalogue
WHERE in_earth_orbit = 1
ORDER BY launch_date, norad_cat_id
LIMIT 1
