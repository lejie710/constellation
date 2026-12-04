-- The two tables every catalogue question reads, as the pipeline creates them
-- before it loads data/snapshot/catalogue.csv and data/snapshot/elements.csv
-- and runs the files in questions/. A database in the browser that loads the
-- same two files into tables of this shape gives the same answers.
--
-- An empty field stays empty text, never NULL: a question asks
-- `decay_date = ''`, not `decay_date IS NULL`.
--
-- `drawn` is the one column that is not in the file. After loading,
-- drawn/reset.sql makes it equal to `has_elements`, and there the pipeline
-- leaves it. The page keeps it equal to what its picture shows that second:
-- before a question runs it resets the column and then clears it, with
-- drawn/clear.sql, for each object whose position could not be computed. A
-- question that says "drawn" therefore counts exactly the points on the globe.
CREATE TABLE catalogue (
    norad_cat_id INTEGER PRIMARY KEY,
    object_name TEXT NOT NULL,
    object_id TEXT NOT NULL,
    object_type TEXT NOT NULL,
    ops_status_code TEXT NOT NULL,
    owner TEXT NOT NULL,
    launch_date TEXT NOT NULL,
    decay_date TEXT NOT NULL,
    orbit_center TEXT NOT NULL,
    orbit_type TEXT NOT NULL,
    data_status_code TEXT NOT NULL,
    in_earth_orbit INTEGER NOT NULL,
    object_class TEXT NOT NULL,
    operator TEXT NOT NULL,
    has_elements INTEGER NOT NULL,
    launch_year INTEGER NOT NULL,
    drawn INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE elements (
    OBJECT_NAME TEXT NOT NULL,
    OBJECT_ID TEXT NOT NULL,
    EPOCH TEXT NOT NULL,
    MEAN_MOTION REAL NOT NULL,
    ECCENTRICITY REAL NOT NULL,
    INCLINATION REAL NOT NULL,
    RA_OF_ASC_NODE REAL NOT NULL,
    ARG_OF_PERICENTER REAL NOT NULL,
    MEAN_ANOMALY REAL NOT NULL,
    EPHEMERIS_TYPE INTEGER NOT NULL,
    CLASSIFICATION_TYPE TEXT NOT NULL,
    NORAD_CAT_ID INTEGER PRIMARY KEY,
    ELEMENT_SET_NO INTEGER NOT NULL,
    REV_AT_EPOCH INTEGER NOT NULL,
    BSTAR REAL NOT NULL,
    MEAN_MOTION_DOT REAL NOT NULL,
    MEAN_MOTION_DDOT REAL NOT NULL
);
