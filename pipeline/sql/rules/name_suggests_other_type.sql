-- rule: A kept object whose name contains R/B or DEB, the words the two name searches ask for, but whose catalogue type is not that one, takes its kind from the catalogue and is listed as reclassified.
-- effect: reclassified
-- Where a name holds both words, the one written last is taken as the name's
-- suggestion: a name ending in "R/B DEB" reads as debris of a rocket body.
CREATE VIEW rule_name_suggests_other_type AS
SELECT
    e.catalogue_number AS norad_cat_id,
    e.OBJECT_NAME AS object_name,
    s.name_suggests,
    c.object_type AS catalogue_object_type,
    c.object_class
FROM gp_kept AS e
JOIN catalogue_classified AS c ON c.norad_cat_id = e.catalogue_number
JOIN (
    SELECT
        catalogue_number,
        CASE
            WHEN instr(OBJECT_NAME, 'DEB') > instr(OBJECT_NAME, 'R/B') THEN 'DEB'
            ELSE 'R/B'
        END AS name_suggests
    FROM gp_kept
    WHERE instr(OBJECT_NAME, 'DEB') > 0 OR instr(OBJECT_NAME, 'R/B') > 0
) AS s ON s.catalogue_number = e.catalogue_number
WHERE s.name_suggests <> c.object_type;
