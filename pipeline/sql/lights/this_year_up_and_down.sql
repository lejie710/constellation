-- The objects the answer to this_year_up_and_down can show: those that went
-- up in the catalogue's last year and are still in Earth orbit. What came down
-- is no longer there to light. The last day is named first, so that it is
-- worked out once and not again for every row of the catalogue.
WITH last_day AS (
    SELECT CASE WHEN max(decay_date) > max(launch_date) THEN max(decay_date)
                ELSE max(launch_date) END AS day
    FROM catalogue
)
SELECT c.norad_cat_id
FROM last_day CROSS JOIN catalogue AS c
WHERE c.in_earth_orbit = 1
  AND substr(c.launch_date, 1, 4) = substr(last_day.day, 1, 4)
ORDER BY c.norad_cat_id
