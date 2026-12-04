-- The oldest object still in Earth orbit, and for how many full years it has
-- been up, counted to the last day in the catalogue: the later of its last
-- launch date and its last decay date.
WITH last_day AS (
    SELECT CASE WHEN max(decay_date) > max(launch_date) THEN max(decay_date)
                ELSE max(launch_date) END AS day
    FROM catalogue
)
SELECT
    c.object_name,
    c.norad_cat_id,
    c.object_class,
    c.launch_date,
    CAST(substr(last_day.day, 1, 4) AS INTEGER) - c.launch_year
        - CASE WHEN substr(last_day.day, 6, 5) < substr(c.launch_date, 6, 5) THEN 1 ELSE 0 END
        AS full_years_up,
    last_day.day AS counted_to
FROM catalogue AS c, last_day
WHERE c.in_earth_orbit = 1
ORDER BY c.launch_date, c.norad_cat_id
LIMIT 1
