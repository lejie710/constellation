-- The series behind the year dial: for each year from the first launch to the
-- last date in the catalogue, the payloads and rocket bodies in Earth orbit at
-- the end of that year (rule `history_in_orbit_at_year_end`) and those launched
-- in it. Debris is left out for the reason given in that rule.
CREATE TABLE history AS
SELECT
    h.year,
    h.through_date,
    sum(h.object_type = 'PAY') AS payloads_in_earth_orbit,
    sum(h.object_type = 'R/B') AS rocket_bodies_in_earth_orbit,
    (SELECT count(*) FROM catalogue_classified AS c
      WHERE c.launch_year = h.year AND c.object_type = 'PAY') AS payloads_launched,
    (SELECT count(*) FROM catalogue_classified AS c
      WHERE c.launch_year = h.year AND c.object_type = 'R/B') AS rocket_bodies_launched
FROM rule_history_in_orbit_at_year_end AS h
GROUP BY h.year, h.through_date
ORDER BY h.year;
