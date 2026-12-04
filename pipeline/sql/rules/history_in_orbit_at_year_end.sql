-- rule: An object was in Earth orbit at the end of a year when it was launched on or before that year's last day and either is in Earth orbit today, or decayed after that day with the orbit centre EA; the catalogue's last year ends on the last date in the file.
-- effect: derives
-- The second case extends today's rule to the past: an object that has since
-- come down around the Earth was in Earth orbit from its launch to its decay.
-- Never counted: objects that left for another centre, and docked objects,
-- because the catalogue does not say when they stopped orbiting the Earth.
-- Only payloads and rocket bodies are counted. A debris row carries the launch
-- date of the launch it came from, not the date of the break-up that made it,
-- so a yearly debris count would be wrong for every year before the break-up.
CREATE VIEW rule_history_in_orbit_at_year_end AS
WITH RECURSIVE
bounds AS (
    SELECT
        CAST(substr(min(launch_date), 1, 4) AS INTEGER) AS first_year,
        CASE WHEN max(decay_date) > max(launch_date) THEN max(decay_date)
             ELSE max(launch_date) END AS last_date
    FROM catalogue_classified
),
years(year) AS (
    SELECT first_year FROM bounds
    UNION ALL
    SELECT year + 1 FROM years, bounds
    WHERE year < CAST(substr(bounds.last_date, 1, 4) AS INTEGER)
),
year_ends AS (
    SELECT
        years.year,
        CASE WHEN years.year || '-12-31' < bounds.last_date THEN years.year || '-12-31'
             ELSE bounds.last_date END AS through_date
    FROM years, bounds
)
SELECT
    y.year,
    y.through_date,
    c.norad_cat_id,
    c.object_type
FROM year_ends AS y
JOIN catalogue_classified AS c
  ON c.launch_date <= y.through_date
 AND (c.in_earth_orbit
      OR (c.has_decayed AND c.decay_date > y.through_date AND c.orbit_center = 'EA'))
WHERE c.object_type IN ('PAY', 'R/B');
