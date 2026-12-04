-- Stops the pipeline when an object in Earth orbit has no kind under the rule
-- `object_class`: an object type other than PAY, R/B, DEB or UNK, or a payload
-- whose status is none of + P B S X - or empty. The rows are named; a kind is
-- never guessed.
SELECT 'catalogue number ' || norad_cat_id || ' (' || object_name || '): object type '
       || object_type || ' with status "' || ops_status_code || '" has no kind' AS problem
FROM catalogue_classified
WHERE in_earth_orbit AND object_class IS NULL
ORDER BY norad_cat_id;
