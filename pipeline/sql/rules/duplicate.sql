-- rule: Where one catalogue number has more than one element set, the newest epoch is kept; between equal epochs the first file in reading order (the active group, then the debris search, then the rocket-body search) and then the earlier row is kept, and every other copy is merged into it.
-- effect: merged
-- Every epoch that reaches this rule has the one fixed form the rule
-- `unreadable` requires, so comparing the text compares the instants. rule_duplicate_rank numbers the copies of each object from the
-- one that is kept (1) onwards. Stage 30 stores that numbering once as the
-- table gp_ranked, which both the kept copy and the merged copies are read from.
CREATE VIEW rule_duplicate_rank AS
SELECT
    r.*,
    row_number() OVER (
        PARTITION BY r.catalogue_number
        ORDER BY r.EPOCH DESC, r.file_order ASC, r.row_number ASC
    ) AS copy_rank
FROM gp_readable AS r;

CREATE VIEW rule_duplicate AS
SELECT
    d.source_file, d.file_order, d.row_number, d.NORAD_CAT_ID, d.OBJECT_NAME,
    CASE WHEN d.EPOCH = k.EPOCH THEN 'same epoch as the copy kept'
         ELSE 'older epoch than the copy kept' END
    || CASE WHEN d.OBJECT_NAME = k.OBJECT_NAME AND d.OBJECT_ID = k.OBJECT_ID
             AND d.MEAN_MOTION = k.MEAN_MOTION AND d.ECCENTRICITY = k.ECCENTRICITY
             AND d.INCLINATION = k.INCLINATION AND d.RA_OF_ASC_NODE = k.RA_OF_ASC_NODE
             AND d.ARG_OF_PERICENTER = k.ARG_OF_PERICENTER AND d.MEAN_ANOMALY = k.MEAN_ANOMALY
             AND d.EPHEMERIS_TYPE = k.EPHEMERIS_TYPE
             AND d.CLASSIFICATION_TYPE = k.CLASSIFICATION_TYPE
             AND d.NORAD_CAT_ID = k.NORAD_CAT_ID AND d.ELEMENT_SET_NO = k.ELEMENT_SET_NO
             AND d.REV_AT_EPOCH = k.REV_AT_EPOCH AND d.BSTAR = k.BSTAR
             AND d.MEAN_MOTION_DOT = k.MEAN_MOTION_DOT
             AND d.MEAN_MOTION_DDOT = k.MEAN_MOTION_DDOT
            THEN ', every other field identical'
            ELSE ', other fields differ' END
    || '; kept: ' || k.source_file || ' row ' || k.row_number AS detail
FROM gp_ranked AS d
JOIN gp_ranked AS k ON k.catalogue_number = d.catalogue_number AND k.copy_rank = 1
WHERE d.copy_rank > 1;
