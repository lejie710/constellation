-- The copies of each object numbered by the rule `duplicate`, stored once, and
-- from them one element set per catalogue number: the copy ranked first.
CREATE TABLE gp_ranked AS
SELECT * FROM rule_duplicate_rank;

CREATE INDEX gp_ranked_number ON gp_ranked (catalogue_number, copy_rank);

CREATE TABLE gp_unique AS
SELECT * FROM gp_ranked WHERE copy_rank = 1;

CREATE UNIQUE INDEX gp_unique_number ON gp_unique (catalogue_number);
