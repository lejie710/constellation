-- The operator rule against the working payloads: how many working payloads in
-- Earth orbit carry a name beginning STARLINK, catalogued and drawn, and how
-- many carry the owner code US, which is not the same thing.
SELECT
    sum(object_class = 'payload_working') AS working,
    sum(object_class = 'payload_working' AND operator = 'Starlink') AS working_starlink,
    sum(object_class = 'payload_working' AND has_elements) AS working_drawn,
    sum(object_class = 'payload_working' AND has_elements AND operator = 'Starlink')
        AS working_starlink_drawn,
    sum(object_class = 'payload_working' AND owner = 'US') AS working_owner_us,
    sum(operator = 'Starlink') AS starlink_in_earth_orbit_any_kind
FROM catalogue
WHERE in_earth_orbit;
