-- What the page needs to know about each drawn object before the catalogue
-- table is loaded: its kind, its operator and its launch year. One row per row
-- of `elements`, in the same order, so row n here describes row n there.
CREATE TABLE drawn AS
SELECT
    c.norad_cat_id,
    c.object_class,
    c.operator,
    c.launch_year
FROM catalogue AS c
WHERE c.has_elements
ORDER BY c.norad_cat_id;
