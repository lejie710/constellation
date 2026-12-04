-- Working payloads in Earth orbit counted two ways: comparing the status
-- without regard to case, as the rule `object_class` does, and comparing it
-- exactly as written. The difference is the working payloads whose status is
-- written as a lower-case letter.
SELECT
    sum(object_class = 'payload_working') AS working_under_the_rule,
    sum(object_class = 'payload_working' AND ops_status_code = upper(ops_status_code))
        AS working_if_case_mattered,
    sum(object_class = 'payload_working' AND ops_status_code <> upper(ops_status_code))
        AS lower_case_status
FROM catalogue_classified
WHERE in_earth_orbit;
