-- Catalogue rows that are not in Earth orbit, by the first condition of the
-- Earth-orbit rule that they fail.
SELECT
    CASE
        WHEN has_decayed THEN 'decayed'
        WHEN is_docked THEN 'docked to another object'
        ELSE 'orbit centre ' || orbit_center || ', orbit type ' || orbit_type
    END AS reason,
    count(*) AS catalogue_rows
FROM catalogue_classified
WHERE NOT in_earth_orbit
GROUP BY reason
ORDER BY catalogue_rows DESC, reason;
