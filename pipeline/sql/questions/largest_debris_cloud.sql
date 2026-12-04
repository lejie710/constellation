-- Which single object left the most debris still in Earth orbit. Pieces of one
-- object share its name and its launch date in the catalogue.
SELECT
    object_name,
    launch_date,
    count(*) AS pieces_in_orbit,
    (SELECT count(*) FROM catalogue WHERE object_class = 'debris') AS all_debris_in_orbit
FROM catalogue
WHERE object_class = 'debris'
GROUP BY object_name, launch_date
ORDER BY pieces_in_orbit DESC, object_name, launch_date
LIMIT 1
