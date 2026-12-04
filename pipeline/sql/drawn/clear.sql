-- Marks one object as not drawn this second: it has an element set, but no
-- position could be computed from it for this moment. The page runs this once
-- for each such object, with the object's catalogue number.
UPDATE catalogue SET drawn = 0 WHERE norad_cat_id = ?
