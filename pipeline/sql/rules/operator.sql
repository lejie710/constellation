-- rule: An object is counted for an operator when its catalogue name begins with that operator's prefix, in capitals as the catalogue writes it; the only prefix in use is STARLINK.
-- effect: derives
-- This is the project's own rule. The catalogue has no operator field: its
-- owner column is a country or organisation code, and Starlink rows carry US.
CREATE VIEW rule_operator AS
SELECT
    row_number,
    CASE
        WHEN substr(OBJECT_NAME, 1, 8) = 'STARLINK' THEN 'Starlink'
        ELSE ''
    END AS operator
FROM raw_satcat;
