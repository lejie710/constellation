-- The element sets the site draws: one per object, the object in the catalogue
-- and in Earth orbit. `gp_kept` keeps where each row came from; `elements` is
-- the table that is shipped, with the publisher's seventeen columns and every
-- field as the text that was read.
CREATE TABLE gp_kept AS
SELECT u.*
FROM gp_unique AS u
JOIN catalogue_classified AS c ON c.norad_cat_id = u.catalogue_number
WHERE c.in_earth_orbit;

CREATE UNIQUE INDEX gp_kept_number ON gp_kept (catalogue_number);

CREATE TABLE elements AS
SELECT
    OBJECT_NAME, OBJECT_ID, EPOCH, MEAN_MOTION, ECCENTRICITY, INCLINATION,
    RA_OF_ASC_NODE, ARG_OF_PERICENTER, MEAN_ANOMALY, EPHEMERIS_TYPE,
    CLASSIFICATION_TYPE, NORAD_CAT_ID, ELEMENT_SET_NO, REV_AT_EPOCH, BSTAR,
    MEAN_MOTION_DOT, MEAN_MOTION_DDOT
FROM gp_kept
ORDER BY catalogue_number;
