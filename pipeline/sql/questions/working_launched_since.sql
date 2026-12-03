-- The latest year such that at least half of the working satellites drawn were
-- launched in that year or later, with how many that is. `drawn` is what the
-- picture shows this second (see schema.sql).
WITH per_year AS (
    SELECT launch_year, count(*) AS launched
    FROM catalogue
    WHERE object_class = 'payload_working' AND drawn = 1
    GROUP BY launch_year
),
running AS (
    SELECT
        launch_year,
        sum(launched) OVER (ORDER BY launch_year DESC) AS launched_since,
        (SELECT sum(launched) FROM per_year) AS working_drawn
    FROM per_year
)
SELECT launch_year AS since_year, launched_since, working_drawn
FROM running
WHERE launched_since * 2 >= working_drawn
ORDER BY launch_year DESC
LIMIT 1
