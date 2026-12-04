-- Every catalogue row with the columns the site uses, renamed to lower case,
-- and beside them what the catalogue rules say about it. Source text is copied
-- as written; only the catalogue number and the launch year become numbers.
CREATE TABLE catalogue_classified AS
SELECT
    CAST(c.NORAD_CAT_ID AS INTEGER) AS norad_cat_id,
    c.OBJECT_NAME AS object_name,
    c.OBJECT_ID AS object_id,
    c.OBJECT_TYPE AS object_type,
    c.OPS_STATUS_CODE AS ops_status_code,
    c.OWNER AS owner,
    c.LAUNCH_DATE AS launch_date,
    c.DECAY_DATE AS decay_date,
    c.ORBIT_CENTER AS orbit_center,
    c.ORBIT_TYPE AS orbit_type,
    c.DATA_STATUS_CODE AS data_status_code,
    o.has_decayed,
    o.is_docked,
    o.in_earth_orbit,
    k.object_class,
    p.operator,
    CAST(substr(c.LAUNCH_DATE, 1, 4) AS INTEGER) AS launch_year
FROM raw_satcat AS c
JOIN rule_in_earth_orbit AS o ON o.row_number = c.row_number
JOIN rule_object_class AS k ON k.row_number = c.row_number
JOIN rule_operator AS p ON p.row_number = c.row_number;

CREATE INDEX catalogue_classified_number ON catalogue_classified (norad_cat_id);
