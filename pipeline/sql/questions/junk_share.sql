-- How much of what is in Earth orbit the catalogue records as junk: debris,
-- rocket bodies and payloads recorded as not working. A payload with no status
-- recorded is not counted as junk.
SELECT
    sum(CASE WHEN object_class = 'debris' THEN 1 ELSE 0 END) AS debris,
    sum(CASE WHEN object_class = 'rocket_body' THEN 1 ELSE 0 END) AS rocket_bodies,
    sum(CASE WHEN object_class = 'payload_not_working' THEN 1 ELSE 0 END) AS not_working,
    sum(CASE WHEN object_class IN ('debris', 'rocket_body', 'payload_not_working')
             THEN 1 ELSE 0 END) AS junk,
    count(*) AS in_earth_orbit
FROM catalogue
WHERE in_earth_orbit = 1
