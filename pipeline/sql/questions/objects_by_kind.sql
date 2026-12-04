-- What is in Earth orbit, by kind: how many the catalogue holds and how many
-- of them have orbit data and are drawn.
SELECT
    object_class,
    count(*) AS in_earth_orbit,
    sum(has_elements) AS drawn
FROM catalogue
WHERE in_earth_orbit = 1
GROUP BY object_class
ORDER BY in_earth_orbit DESC, object_class
