-- Stops the pipeline when a catalogue row cannot be read as the format says:
-- seventeen fields, a whole catalogue number used by no other row, a launch
-- date, and a decay date that is a date or empty. A date is YYYY-MM-DD and
-- must exist in the calendar: SQLite's date() gives back the text it was
-- given only for a real date. Every catalogue row must reach the output, so
-- such a row is never dropped quietly; and an object counts as decayed when
-- its decay date is not empty, so stray text there must stop the build.
SELECT 'catalogue row ' || row_number || ': ' || field_count || ' fields instead of 17' AS problem
FROM raw_satcat
WHERE field_count <> 17
UNION ALL
SELECT 'catalogue row ' || row_number || ': the catalogue number is not a whole number: '
       || coalesce(NORAD_CAT_ID, '')
FROM raw_satcat
WHERE field_count = 17 AND (NORAD_CAT_ID = '' OR NORAD_CAT_ID GLOB '*[^0-9]*')
UNION ALL
SELECT 'catalogue number ' || NORAD_CAT_ID || ' is on ' || count(*) || ' rows'
FROM raw_satcat
WHERE field_count = 17
GROUP BY CAST(NORAD_CAT_ID AS INTEGER)
HAVING count(*) > 1
UNION ALL
SELECT 'catalogue row ' || row_number || ': the launch date is not a date: ' || LAUNCH_DATE
FROM raw_satcat
WHERE field_count = 17
  AND (LAUNCH_DATE NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
       OR date(LAUNCH_DATE) IS NOT LAUNCH_DATE)
UNION ALL
SELECT 'catalogue row ' || row_number || ': the decay date is not a date or empty: ' || DECAY_DATE
FROM raw_satcat
WHERE field_count = 17
  AND DECAY_DATE <> ''
  AND (DECAY_DATE NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
       OR date(DECAY_DATE) IS NOT DECAY_DATE);
