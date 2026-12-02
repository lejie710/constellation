-- Stops the pipeline when the tables that are shipped contradict each other:
-- an element set without a catalogue row in Earth orbit, a catalogue number
-- with two element sets, a catalogue row lost or doubled, a drawn object
-- without an element set or without a kind, or a gap in the years of the
-- history.
SELECT 'element set ' || e.NORAD_CAT_ID || ' has no catalogue row in Earth orbit marked as drawn'
       AS problem
FROM elements AS e
LEFT JOIN catalogue AS c ON c.norad_cat_id = CAST(e.NORAD_CAT_ID AS INTEGER)
WHERE c.norad_cat_id IS NULL OR NOT c.in_earth_orbit OR NOT c.has_elements
UNION ALL
SELECT 'catalogue number ' || NORAD_CAT_ID || ' has ' || count(*) || ' element sets'
FROM elements
GROUP BY CAST(NORAD_CAT_ID AS INTEGER)
HAVING count(*) > 1
UNION ALL
SELECT 'the catalogue table has ' || (SELECT count(*) FROM catalogue) || ' rows, the file had '
       || (SELECT count(*) FROM raw_satcat)
WHERE (SELECT count(*) FROM catalogue) <> (SELECT count(*) FROM raw_satcat)
UNION ALL
SELECT 'catalogue rows marked as drawn: ' || (SELECT sum(has_elements) FROM catalogue)
       || ', element sets: ' || (SELECT count(*) FROM elements)
WHERE (SELECT sum(has_elements) FROM catalogue) <> (SELECT count(*) FROM elements)
UNION ALL
SELECT 'drawn object ' || d.norad_cat_id || ' has no element set or no kind'
FROM drawn AS d
LEFT JOIN gp_kept AS k ON k.catalogue_number = d.norad_cat_id
WHERE k.catalogue_number IS NULL OR d.object_class = '' OR d.object_class IS NULL
UNION ALL
SELECT 'drawn objects: ' || (SELECT count(*) FROM drawn) || ', element sets: '
       || (SELECT count(*) FROM elements)
WHERE (SELECT count(*) FROM drawn) <> (SELECT count(*) FROM elements)
UNION ALL
SELECT 'the history has ' || count(*) || ' years between ' || min(year) || ' and ' || max(year)
FROM history
HAVING count(*) <> max(year) - min(year) + 1;
