-- Marks of pictures that were refused only because Wikimedia serves them from another host now. No picture is removed.
DELETE FROM photos WHERE type IS NULL;
