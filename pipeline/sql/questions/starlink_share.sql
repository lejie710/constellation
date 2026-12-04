-- Of the working satellites that are drawn, how many belong to Starlink under
-- the name rule; and the same two numbers for every working satellite the
-- catalogue holds, drawn or not. `drawn` is what the picture shows this
-- second (see schema.sql), so the answer is the story's own number.
SELECT
    sum(CASE WHEN drawn = 1 AND operator = 'Starlink' THEN 1 ELSE 0 END) AS starlink_drawn,
    sum(drawn) AS working_drawn,
    sum(CASE WHEN operator = 'Starlink' THEN 1 ELSE 0 END) AS starlink_catalogued,
    count(*) AS working_catalogued
FROM catalogue
WHERE object_class = 'payload_working'
