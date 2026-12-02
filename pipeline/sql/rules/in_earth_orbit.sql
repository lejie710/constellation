-- rule: An object is in Earth orbit when the catalogue gives it no decay date, the orbit centre EA (Earth) and the orbit type ORB (in orbit).
-- effect: derives
-- The three conditions are also given one by one, so that a rule which drops
-- an element set can say which of them failed without stating them again.
CREATE VIEW rule_in_earth_orbit AS
SELECT
    row_number,
    DECAY_DATE <> '' AS has_decayed,
    DECAY_DATE = '' AND ORBIT_TYPE = 'DOC' AS is_docked,
    DECAY_DATE = '' AND ORBIT_CENTER = 'EA' AND ORBIT_TYPE = 'ORB' AS in_earth_orbit
FROM raw_satcat;
