-- Objects in Earth orbit by kind: how many the catalogue holds, how many have
-- an element set and are drawn, and how many are counted but not drawn.
SELECT
    object_class,
    count(*) AS in_earth_orbit,
    sum(has_elements) AS drawn,
    sum(NOT has_elements) AS not_drawn,
    sum(NOT has_elements AND data_status_code <> '') AS not_drawn_flagged_no_elements
FROM catalogue
WHERE in_earth_orbit
GROUP BY object_class
ORDER BY CASE object_class
    WHEN 'payload_working' THEN 1
    WHEN 'payload_not_working' THEN 2
    WHEN 'payload_status_not_recorded' THEN 3
    WHEN 'rocket_body' THEN 4
    WHEN 'debris' THEN 5
    ELSE 6 END;
