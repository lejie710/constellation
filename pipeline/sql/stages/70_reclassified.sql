-- Every kept object whose kind, taken from the catalogue, is not what its name
-- or the group it arrived in suggests, with the rule that lists it.
CREATE TABLE reclassified AS
SELECT 'name_suggests_other_type' AS rule_id, norad_cat_id, object_name,
       name_suggests AS suggested, catalogue_object_type, object_class
FROM rule_name_suggests_other_type
UNION ALL
SELECT 'active_group_not_working', norad_cat_id, object_name,
       name_suggests, catalogue_object_type, object_class
FROM rule_active_group_not_working;
