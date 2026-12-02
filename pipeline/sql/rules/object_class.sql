-- rule: An object in Earth orbit is exactly one of six kinds: a payload is working when its status is one of + P B S X in either case, not working when it is -, and of unrecorded status when it is empty; R/B is a rocket body, DEB is debris, UNK is unknown.
-- effect: derives
-- An object that is not in Earth orbit has no kind (empty text). A payload in
-- Earth orbit with any other status gets NULL here, and the check
-- payload_status_is_known stops the pipeline: a kind is never guessed.
CREATE VIEW rule_object_class AS
SELECT
    c.row_number,
    CASE
        WHEN NOT o.in_earth_orbit THEN ''
        WHEN c.OBJECT_TYPE = 'PAY' AND upper(c.OPS_STATUS_CODE) IN ('+', 'P', 'B', 'S', 'X')
            THEN 'payload_working'
        WHEN c.OBJECT_TYPE = 'PAY' AND c.OPS_STATUS_CODE = '-' THEN 'payload_not_working'
        WHEN c.OBJECT_TYPE = 'PAY' AND c.OPS_STATUS_CODE = '' THEN 'payload_status_not_recorded'
        WHEN c.OBJECT_TYPE = 'R/B' THEN 'rocket_body'
        WHEN c.OBJECT_TYPE = 'DEB' THEN 'debris'
        WHEN c.OBJECT_TYPE = 'UNK' THEN 'unknown'
    END AS object_class
FROM raw_satcat AS c
JOIN rule_in_earth_orbit AS o ON o.row_number = c.row_number;
