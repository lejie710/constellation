-- The objects the answer to largest_debris_cloud is about: every piece of
-- debris in Earth orbit that carries the answer's name and launch date. The
-- one-row answer is named first, so that it is worked out once and not again
-- for every row of the catalogue.
WITH largest AS (
    SELECT object_name, launch_date, count(*) AS pieces_in_orbit
    FROM catalogue
    WHERE object_class = 'debris'
    GROUP BY object_name, launch_date
    ORDER BY pieces_in_orbit DESC, object_name, launch_date
    LIMIT 1
)
SELECT c.norad_cat_id
FROM largest CROSS JOIN catalogue AS c
WHERE c.object_class = 'debris'
  AND c.object_name = largest.object_name
  AND c.launch_date = largest.launch_date
ORDER BY c.norad_cat_id
