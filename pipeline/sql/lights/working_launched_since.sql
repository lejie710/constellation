-- The objects the answer to working_launched_since is about: the working
-- satellites drawn that were launched in the answer's year or later.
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
SELECT norad_cat_id
FROM catalogue
WHERE object_class = 'payload_working' AND drawn = 1
  AND launch_year >= (SELECT launch_year FROM running
                      WHERE launched_since * 2 >= working_drawn
                      ORDER BY launch_year DESC
                      LIMIT 1)
ORDER BY norad_cat_id
