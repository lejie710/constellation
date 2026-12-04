-- Sets `drawn` back to what the snapshot says: an object is drawn when it has
-- an element set. Run once after the catalogue is loaded, and before each
-- time the page marks the objects that have no position this second.
UPDATE catalogue SET drawn = has_elements WHERE drawn <> has_elements
