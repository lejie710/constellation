-- The objects the answer to starlink_share is about: the working satellites
-- drawn that belong to Starlink under the name rule.
SELECT norad_cat_id
FROM catalogue
WHERE object_class = 'payload_working' AND drawn = 1 AND operator = 'Starlink'
ORDER BY norad_cat_id
