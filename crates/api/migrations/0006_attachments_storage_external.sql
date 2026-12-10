-- Images are sealed with AES-GCM before they are stored (ADR 0019, 0024), and
-- ciphertext does not compress. EXTERNAL keeps large values out of line in
-- TOAST without trying to compress them first, which only cost CPU on every
-- upload. Applies to rows written from now on; existing rows stay as they are.
ALTER TABLE attachments ALTER COLUMN data SET STORAGE EXTERNAL;
