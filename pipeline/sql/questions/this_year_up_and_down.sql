-- How many objects went up and how many came down in the catalogue's last
-- year, which is not a full year: it ends on the last day in the catalogue,
-- the later of its last launch date and its last decay date.
WITH last_day AS (
    SELECT CASE WHEN max(decay_date) > max(launch_date) THEN max(decay_date)
                ELSE max(launch_date) END AS day
    FROM catalogue
)
SELECT
    CAST(substr(last_day.day, 1, 4) AS INTEGER) AS year,
    (SELECT count(*) FROM catalogue
      WHERE substr(launch_date, 1, 4) = substr(last_day.day, 1, 4)) AS went_up,
    (SELECT count(*) FROM catalogue
      WHERE substr(decay_date, 1, 4) = substr(last_day.day, 1, 4)) AS came_down,
    last_day.day AS counted_to
FROM last_day
